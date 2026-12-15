/* Workspace Module — Unweighted, Weighted & Limit Supermatrix */
import {
  State,
  escapeHtml,
  renderApp
} from '../core/store.js';

/* ==================== SUPERMATRIX ==================== */
function renderSupermatrixPage(container, snap) {
  const sup = snap.supermatrices;
  const mat = sup[State.supermatrixTab] || sup.unweighted;
  const dim = sup.nodes.length;

  container.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">Supermatrix</h1>
      <div class="tab-bar">
        <button class="tab-btn ${State.supermatrixTab === 'unweighted' ? 'active' : ''}" data-sup-tab="unweighted">Unweighted</button>
        <button class="tab-btn ${State.supermatrixTab === 'weighted' ? 'active' : ''}" data-sup-tab="weighted">Weighted</button>
        <button class="tab-btn ${State.supermatrixTab === 'limit' ? 'active' : ''}" data-sup-tab="limit">Limit</button>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h2 class="card-title">${State.supermatrixTab === 'unweighted' ? 'Unweighted' : (State.supermatrixTab === 'weighted' ? 'Weighted' : 'Limit')}</h2>
        <span class="status-pill pill-slate">${dim} &times; ${dim}</span>
      </div>
      <div class="table-wrap supermatrix-table-wrap">
        <table class="data-table supermatrix-table">
          <thead>
            <tr>
              <th>Node</th>
              ${sup.nodes.map(function (n) { return `<th class="center">${escapeHtml(n.label)}<div class="muted-small">${escapeHtml(n.cluster)}</div></th>`; }).join('')}
            </tr>
          </thead>
          <tbody>
            ${sup.nodes.map(function (rowNode, r) {
              return `
                <tr>
                  <td><strong>${escapeHtml(rowNode.label)}</strong></td>
                  ${sup.nodes.map(function (_, c) {
                    const val = mat[r][c];
                    const alpha = Math.min(0.26, val * 0.45);
                    const bg = val > 0 ? `rgba(6, 182, 212, ${alpha.toFixed(3)})` : 'transparent';
                    return `<td class="num" style="background:${bg};font-weight:${val > 0 ? '700' : '400'};color:${val > 0 ? '#0f172a' : '#94a3b8'};">${val.toFixed(4)}</td>`;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.querySelectorAll('[data-sup-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      State.supermatrixTab = btn.getAttribute('data-sup-tab');
      renderApp();
    });
  });
}


export { renderSupermatrixPage };
