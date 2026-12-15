/* Workspace Module — Dashboard & Synthesis */
import {
  Charts,
  State,
  escapeHtml,
  setActivePage,
  renderApp
} from '../core/store.js';

/* ==================== DASHBOARD & SYNTHESIS ==================== */
function renderDashboardPage(container, snap) {
  const items = snap.synth.items;
  const winner = items[0];
  const runnerUp = items[1];
  const gapPct = winner && runnerUp ? ((winner.normal - runnerUp.normal) * 100).toFixed(2) : '0.00';

  const sortedCrit = snap.criteriaNames.map(function (c, i) {
    return { name: c, w: snap.critAhp.weights[i] };
  }).sort(function (a, b) { return b.w - a.w; });

  const topRankStable = snap.allSensitivities.every(function (s) {
    return s.breakpoints.every(function (b) { return !b.isTopRankChange; });
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1 class="page-title">Hasil &amp; Synthesis AHP</h1>
        <div class="muted-small">Kuesioner: <strong>${escapeHtml(State.modelName)}</strong></div>
      </div>
      <div class="btn-group">
        <button class="btn btn-outline btn-sm" id="btn-dash-open-resp">Jawaban (${snap.cleaning ? snap.cleaning.summary.validRespondents : 0})</button>
        <button class="btn btn-outline btn-sm" id="btn-dash-export-svg">SVG</button>
        <button class="btn btn-primary btn-sm" id="btn-dash-export-png">PNG</button>
      </div>
    </div>

    <div class="kpi-grid-5">
      <div class="kpi-pastel kpi-peach">
        <div class="kpi-label">Peringkat #1</div>
        <div class="kpi-value">${escapeHtml(winner.name)}</div>
        <div class="kpi-foot">
          <span class="kpi-pill up">&#9650; ${(winner.normal * 100).toFixed(2)}%</span>
          <span class="kpi-meta-right">Ideal ${winner.ideal.toFixed(3)}</span>
        </div>
      </div>

      <div class="kpi-pastel kpi-mint">
        <div class="kpi-label">Consistency Ratio</div>
        <div class="kpi-value">${snap.critAhp.cr.toFixed(4)}</div>
        <div class="kpi-foot">
          <span class="kpi-pill ${snap.critAhp.isConsistent ? 'up' : 'down'}">${snap.critAhp.isConsistent ? '&#9650; Konsisten' : '&#9660; > 0.10'}</span>
          <span class="kpi-meta-right">&lambda;max ${snap.critAhp.lambdaMax.toFixed(3)}</span>
        </div>
      </div>

      <div class="kpi-pastel kpi-periwinkle">
        <div class="kpi-label">Kriteria Utama</div>
        <div class="kpi-value">${(sortedCrit[0].w * 100).toFixed(2)}%</div>
        <div class="kpi-foot">
          <span class="kpi-pill neutral">#1</span>
          <span class="kpi-meta-right">${escapeHtml(sortedCrit[0].name)}</span>
        </div>
      </div>

      <div class="kpi-pastel kpi-aqua">
        <div class="kpi-label">Responden Valid</div>
        <div class="kpi-value">${snap.cleaning ? snap.cleaning.summary.validRespondents : 0}</div>
        <div class="kpi-foot">
          <span class="kpi-pill up">n=${snap.cleaning ? snap.cleaning.summary.validRespondents : 0}</span>
          <span class="kpi-meta-right">${State.strictMode ? 'Strict Mode' : 'Semua'}</span>
        </div>
      </div>

      <div class="kpi-pastel kpi-blush">
        <div class="kpi-label">Stabilitas #1</div>
        <div class="kpi-value">${topRankStable ? '100%' : 'Dinamis'}</div>
        <div class="kpi-foot">
          <span class="kpi-pill ${topRankStable ? 'up' : 'down'}">${topRankStable ? '&#9650; Stabil' : '&#9660; Sensitif'}</span>
          <span class="kpi-meta-right">+${gapPct}%</span>
        </div>
      </div>
    </div>

    <div class="grid-dash">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Visualisasi</h2>
          <div class="tab-bar">
            <button class="tab-btn ${State.dashChartTab === 'radar' ? 'active' : ''}" data-dash-chart="radar">Radar</button>
            <button class="tab-btn ${State.dashChartTab === 'stacked' ? 'active' : ''}" data-dash-chart="stacked">Kontribusi</button>
            <button class="tab-btn ${State.dashChartTab === 'grouped' ? 'active' : ''}" data-dash-chart="grouped">Skor</button>
            <button class="tab-btn ${State.dashChartTab === 'criteria' ? 'active' : ''}" data-dash-chart="criteria">Bobot</button>
          </div>
        </div>
        <div class="svg-box" id="dash-main-chart"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Peringkat</h2>
          <span class="muted-small">Normals</span>
        </div>
        ${items.map(function (it) {
          return `
            <div class="rank-list-item">
              <div style="display:flex;align-items:center;gap:11px;min-width:0;">
                <div class="rank-avatar ${it.rank === 1 ? 'top1' : ''}">#${it.rank}</div>
                <div style="min-width:0;">
                  <div style="font-weight:700;font-size:13.5px;">${escapeHtml(it.name)}</div>
                  <div class="muted-small">Ideal ${it.ideal.toFixed(4)}</div>
                </div>
              </div>
              <span class="rank-pill-btn">${(it.normal * 100).toFixed(2)}%</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="grid-dash">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Synthesis</h2>
          <button class="btn btn-outline btn-xs" id="btn-goto-supermatrix">Supermatrix &rarr;</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th class="center">Rank</th>
                <th>Alternatif</th>
                <th class="num">Ideals</th>
                <th class="num">Normals</th>
                <th class="num">Raw</th>
                <th class="center">Status</th>
              </tr>
            </thead>
            <tbody>
              ${items.map(function (it) {
                return `
                  <tr>
                    <td class="center"><strong>#${it.rank}</strong></td>
                    <td><strong>${escapeHtml(it.name)}</strong></td>
                    <td class="num">${it.ideal.toFixed(6)}</td>
                    <td class="num"><strong>${it.normal.toFixed(6)}</strong></td>
                    <td class="num">${it.raw.toFixed(6)}</td>
                    <td class="center">
                      <span class="status-pill ${it.rank === 1 ? 'pill-green' : 'pill-slate'}">
                        <span class="status-dot"></span>${it.rank === 1 ? 'Terpilih' : 'Kandidat #' + it.rank}
                      </span>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2 class="card-title">Prioritas Kriteria</h2></div>
        ${sortedCrit.map(function (c, i) {
          return `
            <div style="margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
                <span><strong>${i + 1}.</strong> ${escapeHtml(c.name)}</span>
                <strong class="tabular">${(c.w * 100).toFixed(2)}%</strong>
              </div>
              <div style="height:8px;background:#f1f5f9;border-radius:999px;overflow:hidden;">
                <div style="width:${(c.w * 100).toFixed(1)}%;height:100%;background:${i === 0 ? '#f97316' : (i === 1 ? '#06b6d4' : '#0369a1')};border-radius:999px;"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;

  const chartBox = document.getElementById('dash-main-chart');
  if (State.dashChartTab === 'radar') {
    Charts.renderRadarProfileChart(chartBox, snap.criteriaNames, snap.altNames, snap.altLocalMatrix);
  } else if (State.dashChartTab === 'stacked') {
    Charts.renderStackedContributionChart(chartBox, snap.synth, snap.criteriaNames);
  } else if (State.dashChartTab === 'grouped') {
    const isRat = snap.altEvalMode === 'ratings';
    Charts.renderGroupedCriteriaScoreChart(chartBox, snap.criteriaNames, snap.altNames, isRat ? snap.ratingsMeans : snap.altLocalMatrix, isRat);
  } else {
    Charts.renderCriteriaBarChart(chartBox, snap.criteriaNames, snap.critAhp.weights);
  }

  container.querySelectorAll('[data-dash-chart]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      State.dashChartTab = btn.getAttribute('data-dash-chart');
      renderApp();
    });
  });

  document.getElementById('btn-dash-open-resp').addEventListener('click', function () {
    setActivePage('responses');
  });
  bindSvgExportButtons('btn-dash-export-svg', 'btn-dash-export-png', '#dash-main-chart svg', 'ahp-chart-' + State.dashChartTab);
  document.getElementById('btn-goto-supermatrix').addEventListener('click', function () {
    setActivePage('supermatrix');
  });
}


export { renderDashboardPage };
