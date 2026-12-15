/* Workspace Module — Model Hierarki Visual (Super Decisions Cluster Canvas) */
import {
  Engine,
  State,
  EDIT_ICON_SVG,
  escapeHtml,
  persistWorkspaceToActiveForm,
  showToast,
  setActivePage,
  addCriterion,
  removeCriterion,
  renameCriterionInState,
  addAlternative,
  removeAlternative,
  renameAlternativeInState,
  renderApp
} from '../core/store.js';

/* ==================== AHP WORKSPACE PAGES (MODEL, PAIRWISE, DASHBOARD, SENSITIVITY, SUPERMATRIX, EXPORT) ==================== */
function isEditingNode(type, index) {
  return State.editingTarget &&
    State.editingTarget.kind === 'node' &&
    State.editingTarget.type === type &&
    State.editingTarget.index === index;
}

function isEditingCluster(key) {
  return State.editingTarget &&
    State.editingTarget.kind === 'cluster' &&
    State.editingTarget.key === key;
}

function renderClusterTitleHtml(key) {
  const label = State.clusterNames[key] || key;
  if (isEditingCluster(key)) {
    return `<input type="text" class="sd-inline-edit-input sd-cluster-edit-input" id="sd-active-inline-input" value="${escapeHtml(label)}" />`;
  }
  return `
    <span class="sd-cluster-name sd-editable-cluster" data-cluster-key="${key}" title="Klik 2x untuk ubah nama cluster">${escapeHtml(label)}</span>
    <button type="button" class="sd-cluster-edit-btn" data-cluster-key="${key}" title="Ubah nama cluster">${EDIT_ICON_SVG}</button>
  `;
}

function renderModelBuilderPage(container, snap) {
  const sel = State.selectedNode;

  container.innerHTML = `
    <div class="page-header">
      <h1 class="page-title">Model Hierarki</h1>
      <div class="btn-group">
        <button class="btn btn-outline btn-sm" id="btn-builder-to-fb">Desain Form</button>
        <button class="btn btn-primary btn-sm" id="btn-builder-compare">Perbandingan &rarr;</button>
      </div>
    </div>

    <div class="grid-builder">
      <div class="sd-canvas" id="sd-canvas">
        <svg class="sd-connector-layer" id="sd-connector-layer"></svg>

        <div class="sd-cluster" id="cluster-goal">
          <div class="sd-cluster-header">
            <div class="sd-cluster-title-wrap">
              <div class="sd-cluster-dots"><span></span><span></span><span></span></div>
              ${renderClusterTitleHtml('goal')}
              <span class="sd-cluster-count">1</span>
            </div>
          </div>
          <div class="sd-cluster-body">
            <div class="sd-nodes-wrap">
              <div class="sd-node sd-node-goal ${sel && sel.type === 'goal' ? 'selected' : ''}" data-node-type="goal" data-node-idx="0">
                <div class="sd-node-main">
                  ${isEditingNode('goal', 0)
                    ? `<input type="text" class="sd-inline-edit-input" id="sd-active-inline-input" value="${escapeHtml(State.goalLabel)}" />`
                    : `<div class="sd-node-title" title="Klik 2x untuk ubah nama">${escapeHtml(State.goalLabel)}</div>`
                  }
                </div>
                <div class="sd-node-actions">
                  <button type="button" class="sd-node-edit btn-edit-node" data-node-type="goal" data-node-idx="0" title="Ubah nama goal">${EDIT_ICON_SVG}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="sd-cluster" id="cluster-kriteria">
          <div class="sd-cluster-header">
            <div class="sd-cluster-title-wrap">
              <div class="sd-cluster-dots"><span></span><span></span><span></span></div>
              ${renderClusterTitleHtml('criteria')}
              <span class="sd-cluster-count">${State.criteria.length}</span>
            </div>
          </div>
          <div class="sd-cluster-body">
            <div class="sd-nodes-vertical">
              ${State.criteria.map(function (c, i) {
                const isSel = sel && sel.type === 'crit' && sel.index === i;
                const wPct = ((snap.critAhp.weights[i] || 0) * 100).toFixed(2);
                return `
                  <div class="sd-node ${isSel ? 'selected' : ''}" data-node-type="crit" data-node-idx="${i}">
                    <div class="sd-node-main">
                      ${isEditingNode('crit', i)
                        ? `<input type="text" class="sd-inline-edit-input" id="sd-active-inline-input" value="${escapeHtml(c.name)}" />`
                        : `<div class="sd-node-title" title="Klik 2x untuk ubah nama">${escapeHtml(c.name)}</div>`
                      }
                      <div class="sd-node-meta">${wPct}%</div>
                    </div>
                    <div class="sd-node-actions">
                      <button type="button" class="sd-node-edit btn-edit-node" data-node-type="crit" data-node-idx="${i}" title="Ubah nama kriteria">${EDIT_ICON_SVG}</button>
                      <button type="button" class="sd-node-del btn-del-crit" data-idx="${i}" title="Hapus" ${State.criteria.length <= 2 ? 'disabled' : ''}>&times;</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <form class="sd-inline-add" id="form-add-crit">
              <input class="input input-compact" id="input-new-crit" placeholder="Tambah kriteria..." />
              <button type="submit" class="btn btn-primary btn-sm">+ Tambah</button>
            </form>
          </div>
        </div>

        <div class="sd-cluster" id="cluster-alternatives">
          <div class="sd-cluster-header">
            <div class="sd-cluster-title-wrap">
              <div class="sd-cluster-dots"><span></span><span></span><span></span></div>
              ${renderClusterTitleHtml('alternatives')}
              <span class="sd-cluster-count">${State.alternatives.length}</span>
            </div>
            <div class="tab-bar">
              <button type="button" class="tab-btn ${State.altEvalMode === 'ratings' ? 'active' : ''}" id="btn-set-ratings" style="padding:4px 10px;font-size:12.5px;">Ratings 1–5</button>
              <button type="button" class="tab-btn ${State.altEvalMode === 'pairwise' ? 'active' : ''}" id="btn-set-pairwise" style="padding:4px 10px;font-size:12.5px;">Pairwise 1–9</button>
            </div>
          </div>
          <div class="sd-cluster-body">
            <div class="sd-nodes-wrap">
              ${State.alternatives.map(function (a, i) {
                const isSel = sel && sel.type === 'alt' && sel.index === i;
                const synthItem = snap.synth.items.find(function (x) { return x.index === i; });
                const rank = synthItem ? synthItem.rank : i + 1;
                const pct = synthItem ? (synthItem.normal * 100).toFixed(2) : '0.00';
                return `
                  <div class="sd-node ${isSel ? 'selected' : ''}" data-node-type="alt" data-node-idx="${i}">
                    <div class="sd-node-main">
                      ${isEditingNode('alt', i)
                        ? `<input type="text" class="sd-inline-edit-input" id="sd-active-inline-input" value="${escapeHtml(a.name)}" />`
                        : `<div class="sd-node-title" title="Klik 2x untuk ubah nama">${escapeHtml(a.name)}</div>`
                      }
                      <div class="sd-node-meta">
                        <span class="${rank === 1 ? 'sd-word-left' : ''}">#${rank} · ${pct}%</span>
                      </div>
                    </div>
                    <div class="sd-node-actions">
                      <button type="button" class="sd-node-edit btn-edit-node" data-node-type="alt" data-node-idx="${i}" title="Ubah nama alternatif">${EDIT_ICON_SVG}</button>
                      <button type="button" class="sd-node-del btn-del-alt" data-idx="${i}" title="Hapus" ${State.alternatives.length <= 2 ? 'disabled' : ''}>&times;</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <form class="sd-inline-add" id="form-add-alt">
              <input class="input input-compact" id="input-new-alt" placeholder="Tambah alternatif..." />
              <button type="submit" class="btn btn-primary btn-sm">+ Tambah</button>
            </form>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${sel ? 'Detail Node' : 'Ringkasan Model'}</h2>
          ${sel ? `
            <div class="btn-group">
              <span class="status-pill pill-slate">${sel.type === 'goal' ? escapeHtml(State.clusterNames.goal) : (sel.type === 'crit' ? escapeHtml(State.clusterNames.criteria) : escapeHtml(State.clusterNames.alternatives))}</span>
              <button type="button" class="btn btn-outline btn-xs" id="btn-deselect-node" title="Lepas pilihan (Esc)">&times;</button>
            </div>
          ` : `<span class="status-pill pill-slate">${State.criteria.length}C · ${State.alternatives.length}A</span>`}
        </div>
        ${renderInspectorHtml(snap, sel)}
      </div>
    </div>
  `;

  requestAnimationFrame(drawClusterConnectors);

  const inlineInp = document.getElementById('sd-active-inline-input');
  if (inlineInp && State.editingTarget) {
    inlineInp.focus();
    inlineInp.select();
    let finished = false;
    const targetSnapshot = Object.assign({}, State.editingTarget);

    function finishEdit(save) {
      if (finished) return;
      finished = true;
      if (save) {
        const val = inlineInp.value.trim();
        if (val) {
          if (targetSnapshot.kind === 'cluster') {
            State.clusterNames[targetSnapshot.key] = val;
          } else if (targetSnapshot.type === 'goal') {
            State.goalLabel = val;
          } else if (targetSnapshot.type === 'crit' && State.criteria[targetSnapshot.index]) {
            renameCriterionInState(targetSnapshot.index, val);
          } else if (targetSnapshot.type === 'alt' && State.alternatives[targetSnapshot.index]) {
            renameAlternativeInState(targetSnapshot.index, val);
          }
          persistWorkspaceToActiveForm();
        }
      }
      State.editingTarget = null;
      renderApp();
    }

    inlineInp.addEventListener('click', function (e) { e.stopPropagation(); });
    inlineInp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); finishEdit(true); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishEdit(false); }
    });
    inlineInp.addEventListener('blur', function () { finishEdit(true); });
  }

  container.querySelectorAll('.btn-edit-node').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      const type = btn.getAttribute('data-node-type');
      const idx = Number(btn.getAttribute('data-node-idx'));
      State.selectedNode = { type: type, index: idx };
      State.editingTarget = { kind: 'node', type: type, index: idx };
      renderApp();
    });
  });

  container.querySelectorAll('.sd-cluster-edit-btn, .sd-editable-cluster').forEach(function (el) {
    const evt = el.classList.contains('sd-editable-cluster') ? 'dblclick' : 'click';
    el.addEventListener(evt, function (e) {
      e.stopPropagation();
      State.editingTarget = { kind: 'cluster', key: el.getAttribute('data-cluster-key') };
      renderApp();
    });
  });

  container.querySelectorAll('.sd-node').forEach(function (el) {
    el.addEventListener('click', function (e) {
      if (e.target.closest('.sd-node-del') || e.target.closest('.sd-node-edit') || e.target.closest('input')) return;
      e.stopPropagation();
      const type = el.getAttribute('data-node-type');
      const idx = Number(el.getAttribute('data-node-idx'));
      if (State.selectedNode && State.selectedNode.type === type && State.selectedNode.index === idx) {
        State.selectedNode = null;
      } else {
        State.selectedNode = { type: type, index: idx };
      }
      renderApp();
    });
    el.addEventListener('dblclick', function (e) {
      if (e.target.closest('.sd-node-del') || e.target.closest('input')) return;
      e.stopPropagation();
      const type = el.getAttribute('data-node-type');
      const idx = Number(el.getAttribute('data-node-idx'));
      State.selectedNode = { type: type, index: idx };
      State.editingTarget = { kind: 'node', type: type, index: idx };
      renderApp();
    });
  });

  const canvasEl = document.getElementById('sd-canvas');
  if (canvasEl) {
    canvasEl.addEventListener('click', function (e) {
      if (State.selectedNode && !e.target.closest('.sd-node') && !e.target.closest('form') && !e.target.closest('button') && !e.target.closest('input') && !e.target.closest('.tab-bar')) {
        State.selectedNode = null;
        renderApp();
      }
    });
  }

  const deselectBtn = document.getElementById('btn-deselect-node');
  if (deselectBtn) deselectBtn.addEventListener('click', function () { State.selectedNode = null; renderApp(); });

  container.querySelectorAll('.btn-del-crit').forEach(function (btn) {
    btn.addEventListener('click', function (e) { e.stopPropagation(); removeCriterion(Number(btn.getAttribute('data-idx'))); });
  });
  container.querySelectorAll('.btn-del-alt').forEach(function (btn) {
    btn.addEventListener('click', function (e) { e.stopPropagation(); removeAlternative(Number(btn.getAttribute('data-idx'))); });
  });

  document.getElementById('form-add-crit').addEventListener('submit', function (e) {
    e.preventDefault();
    addCriterion(document.getElementById('input-new-crit').value.trim());
  });
  document.getElementById('form-add-alt').addEventListener('submit', function (e) {
    e.preventDefault();
    addAlternative(document.getElementById('input-new-alt').value.trim());
  });

  document.getElementById('btn-builder-to-fb').addEventListener('click', function () { setActivePage('form-builder'); });
  document.getElementById('btn-builder-compare').addEventListener('click', function () { State.compareTarget = 'goal'; setActivePage('pairwise'); });

  document.getElementById('btn-set-ratings').addEventListener('click', function () {
    State.altEvalMode = 'ratings';
    persistWorkspaceToActiveForm();
    renderApp();
  });
  document.getElementById('btn-set-pairwise').addEventListener('click', function () {
    if (State.altEvalMode !== 'pairwise') {
      State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
    }
    State.altEvalMode = 'pairwise';
    persistWorkspaceToActiveForm();
    renderApp();
  });

  const inspGoal = document.getElementById('insp-goal-input');
  if (inspGoal) {
    inspGoal.addEventListener('change', function (e) {
      State.goalLabel = e.target.value.trim() || 'Goal';
      persistWorkspaceToActiveForm();
      renderApp();
    });
  }
  const inspCritName = document.getElementById('insp-crit-name');
  const inspCritDesc = document.getElementById('insp-crit-desc');
  if (inspCritName && sel) {
    inspCritName.addEventListener('change', function (e) {
      renameCriterionInState(sel.index, e.target.value.trim() || ('Kriteria ' + (sel.index + 1)));
      renderApp();
    });
  }
  if (inspCritDesc && sel) {
    inspCritDesc.addEventListener('change', function (e) {
      State.criteria[sel.index].description = e.target.value.trim();
      persistWorkspaceToActiveForm();
      renderApp();
    });
  }
  const inspAltName = document.getElementById('insp-alt-name');
  if (inspAltName && sel) {
    inspAltName.addEventListener('change', function (e) {
      renameAlternativeInState(sel.index, e.target.value.trim() || ('Alternatif ' + (sel.index + 1)));
      renderApp();
    });
  }
  const inspGoCompare = document.getElementById('btn-insp-compare');
  if (inspGoCompare) {
    inspGoCompare.addEventListener('click', function () {
      State.compareTarget = (sel && sel.type === 'crit') ? ('crit:' + sel.index) : 'goal';
      setActivePage('pairwise');
    });
  }
}

function renderInspectorHtml(snap, sel) {
  if (!sel) {
    return `
      <div class="muted-small" style="margin-bottom:12px;">Klik salah satu node untuk mengedit nama atau mengevaluasi.</div>
      <div style="margin-bottom:14px;">
        ${snap.synth.items.map(function (it) {
          return `
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:13.5px;">
              <span><strong>#${it.rank}</strong> ${escapeHtml(it.name)}</span>
              <strong class="tabular">${(it.normal * 100).toFixed(2)}%</strong>
            </div>
          `;
        }).join('')}
      </div>
      <button class="btn btn-primary btn-sm" id="btn-insp-compare" style="width:100%;">Buka Perbandingan &rarr;</button>
    `;
  }
  if (sel.type === 'goal') {
    return `
      <div style="margin-bottom:14px;">
        <label class="form-label">Tujuan (Goal)</label>
        <input class="input" id="insp-goal-input" value="${escapeHtml(State.goalLabel)}" />
      </div>
      <button class="btn btn-primary btn-sm" id="btn-insp-compare" style="width:100%;">Bandingkan Kriteria &rarr;</button>
    `;
  }
  if (sel.type === 'crit') {
    const c = State.criteria[sel.index];
    if (!c) return '';
    const w = snap.critAhp.weights[sel.index] || 0;
    return `
      <div style="margin-bottom:10px;">
        <label class="form-label">Nama Kriteria</label>
        <input class="input" id="insp-crit-name" value="${escapeHtml(c.name)}" />
      </div>
      <div style="margin-bottom:12px;">
        <label class="form-label">Keterangan</label>
        <textarea class="textarea" rows="2" id="insp-crit-desc">${escapeHtml(c.description || '')}</textarea>
      </div>
      <div style="margin-bottom:14px;">
        <div class="muted-small" style="margin-bottom:6px;">Bobot <strong>${(w * 100).toFixed(2)}%</strong> · Skor Lokal:</div>
        ${snap.altNames.map(function (a, ai) {
          const p = (snap.altLocalMatrix[sel.index] && snap.altLocalMatrix[sel.index][ai]) || 0;
          return `<div style="display:flex;justify-content:space-between;font-size:12.5px;padding:3px 0;"><span>${escapeHtml(a)}</span><strong>${(p * 100).toFixed(2)}%</strong></div>`;
        }).join('')}
      </div>
      <button class="btn btn-primary btn-sm" id="btn-insp-compare" style="width:100%;">Evaluasi pada "${escapeHtml(c.name)}" &rarr;</button>
    `;
  }
  const a = State.alternatives[sel.index];
  if (!a) return '';
  const synthItem = snap.synth.items.find(function (x) { return x.index === sel.index; });
  return `
    <div style="margin-bottom:12px;">
      <label class="form-label">Nama Alternatif</label>
      <input class="input" id="insp-alt-name" value="${escapeHtml(a.name)}" />
    </div>
    ${synthItem ? `
      <div style="display:flex;justify-content:space-between;padding:8px 12px;background:#fff7ed;border:1px solid #fed7aa;border-radius:12px;margin-bottom:12px;font-size:12.5px;color:#9a3412;">
        <strong>Rank #${synthItem.rank}</strong>
        <span><strong>${(synthItem.normal * 100).toFixed(2)}%</strong> · Ideal ${synthItem.ideal.toFixed(3)}</span>
      </div>
    ` : ''}
    ${snap.criteriaNames.map(function (cname, ci) {
      const val = synthItem ? synthItem.contributions[ci] : 0;
      return `<div style="display:flex;justify-content:space-between;font-size:12px;padding:3px 0;"><span>${escapeHtml(cname)}</span><strong>+${(val * 100).toFixed(2)}%</strong></div>`;
    }).join('')}
  `;
}

function drawClusterConnectors() {
  const canvas = document.getElementById('sd-canvas');
  const svg = document.getElementById('sd-connector-layer');
  const cGoal = document.getElementById('cluster-goal');
  const cCrit = document.getElementById('cluster-kriteria');
  const cAlt = document.getElementById('cluster-alternatives');
  if (!canvas || !svg || !cGoal || !cCrit || !cAlt) return;

  const cr = canvas.getBoundingClientRect();
  const r1 = cGoal.getBoundingClientRect();
  const r2 = cCrit.getBoundingClientRect();
  const r3 = cAlt.getBoundingClientRect();

  const x = cr.width / 2;
  const y1 = r1.bottom - cr.top;
  const y2Top = r2.top - cr.top;
  const y2Bot = r2.bottom - cr.top;
  const y3Top = r3.top - cr.top;

  svg.setAttribute('viewBox', `0 0 ${cr.width} ${cr.height}`);
  svg.innerHTML = `
    <defs>
      <marker id="sd-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
        <polygon points="0 0, 8 4, 0 8" fill="#0369a1"/>
      </marker>
    </defs>
    <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2Top - 2}" stroke="#0369a1" stroke-width="1.8" marker-end="url(#sd-arrow)"/>
    <line x1="${x}" y1="${y2Bot}" x2="${x}" y2="${y3Top - 2}" stroke="#0369a1" stroke-width="1.8" marker-end="url(#sd-arrow)"/>
  `;
}


export { renderModelBuilderPage, drawClusterConnectors };
