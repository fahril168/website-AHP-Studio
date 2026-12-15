/* Workspace Module — Sensitivity Lab (Dynamic & Gradient) */
import {
  Engine,
  Charts,
  State,
  escapeHtml,
  renderApp
} from '../core/store.js';

/* ==================== SENSITIVITY LAB ==================== */
function renderSensitivityPage(container, snap) {
  const activeWeights = State.simWeights || snap.critAhp.weights;
  const simSynth = Engine.synthesize(
    activeWeights,
    snap.altLocalMatrix,
    snap.altNames,
    State.altEvalMode === 'ratings' ? State.ratingsMeans : null,
    5
  );
  const sensIdx = Math.min(State.sensCriterionIdx, snap.criteriaNames.length - 1);
  const sensData = snap.allSensitivities[sensIdx];

  container.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">Sensitivitas</h1>
      <div class="btn-group">
        <button class="btn btn-outline btn-sm" id="btn-export-grad-svg">SVG</button>
        <button class="btn btn-primary btn-sm" id="btn-export-grad-png">PNG</button>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Simulasi Bobot</h2>
          <button class="btn btn-outline btn-xs" id="btn-reset-sim-weights">Reset</button>
        </div>
        ${snap.criteriaNames.map(function (c, i) {
          const w = activeWeights[i] || 0;
          return `
            <div class="slider-row">
              <div class="slider-head">
                <span>${escapeHtml(c)}</span>
                <span class="tabular"><strong>${(w * 100).toFixed(2)}%</strong></span>
              </div>
              <input type="range" min="0" max="100" step="0.5" value="${(w * 100).toFixed(1)}" class="dyn-slider" data-c="${i}" />
            </div>
          `;
        }).join('')}
        <div class="svg-box" id="chart-dyn-sens" style="margin-top:10px;"></div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Kurva Gradien</h2></div>
        <div style="margin-bottom:12px;">
          <div class="tab-bar tab-bar-fit">
            ${snap.criteriaNames.map(function (c, i) {
              return `<button class="tab-btn ${i === sensIdx ? 'active' : ''} btn-sens-crit" data-c="${i}">${escapeHtml(c)}</button>`;
            }).join('')}
          </div>
        </div>
        <div class="svg-box" id="chart-grad-sens"></div>
      </div>
    </div>

    <div class="card">
      <div class="card-header"><h2 class="card-title">Titik Balik (Rank Reversal)</h2></div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Kriteria</th>
              <th class="num">Bobot Basis</th>
              <th class="num">Titik Flip (%)</th>
              <th>Perubahan Urutan</th>
              <th class="center">Mengubah #1?</th>
            </tr>
          </thead>
          <tbody>
            ${snap.allSensitivities.map(function (sr, cIdx) {
              if (sr.breakpoints.length === 0) {
                return `
                  <tr>
                    <td><strong>${escapeHtml(snap.criteriaNames[cIdx])}</strong></td>
                    <td class="num">${(sr.baseWeight * 100).toFixed(2)}%</td>
                    <td class="num"><em>Tidak ada</em></td>
                    <td>Urutan peringkat stabil di rentang 0%–100%</td>
                    <td class="center"><span class="status-pill pill-green"><span class="status-dot"></span>Stabil</span></td>
                  </tr>
                `;
              }
              return sr.breakpoints.map(function (bp) {
                return `
                  <tr>
                    <td><strong>${escapeHtml(snap.criteriaNames[cIdx])}</strong></td>
                    <td class="num">${(sr.baseWeight * 100).toFixed(2)}%</td>
                    <td class="num"><strong>${(bp.weight * 100).toFixed(2)}%</strong></td>
                    <td>${escapeHtml(bp.beforeOrder.join(' > '))} &rarr; <strong>${escapeHtml(bp.afterOrder.join(' > '))}</strong></td>
                    <td class="center"><span class="status-pill ${bp.isTopRankChange ? 'pill-red' : 'pill-amber'}"><span class="status-dot"></span>${bp.isTopRankChange ? 'Ya (#1 Berubah)' : 'Tidak (#2 vs #3)'}</span></td>
                  </tr>
                `;
              }).join('');
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  Charts.renderDynamicSensitivityBars(document.getElementById('chart-dyn-sens'), simSynth.items);
  Charts.renderGradientSensitivityChart(
    document.getElementById('chart-grad-sens'),
    sensData,
    snap.altNames,
    snap.criteriaNames[sensIdx],
    State.simWeights ? activeWeights[sensIdx] : null
  );
  bindSvgExportButtons('btn-export-grad-svg', 'btn-export-grad-png', '#chart-grad-sens svg', 'sensitivity-' + snap.criteriaNames[sensIdx].toLowerCase().replace(/\s+/g, '-'));

  document.querySelectorAll('.dyn-slider').forEach(function (sl) {
    sl.addEventListener('input', function () {
      const c = Number(sl.getAttribute('data-c'));
      const wc = Number(sl.value) / 100;
      State.sensCriterionIdx = c;
      State.simWeights = Engine.getWeightsAtCriterionValue(snap.critAhp.weights, c, wc);
      renderApp();
    });
  });

  document.getElementById('btn-reset-sim-weights').addEventListener('click', function () {
    State.simWeights = null;
    renderApp();
  });

  document.querySelectorAll('.btn-sens-crit').forEach(function (btn) {
    btn.addEventListener('click', function () {
      State.sensCriterionIdx = Number(btn.getAttribute('data-c'));
      renderApp();
    });
  });
}


export { renderSensitivityPage };
