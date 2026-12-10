/* Interactive Super Decisions Modeler & Group AHP Calculator (app.js) */
(function (root) {
  'use strict';

  const Studio = root.AHPStudio || {};
  const Engine = Studio.Engine;
  const Charts = Studio.Charts;
  const IO = Studio.IO;
  const Preset = Studio.PresetData;

  const SAATY_VERBAL = [
    { val: 1, label: '1 — Sama penting (Equal)' },
    { val: 2, label: '2 — Antara sama & sedikit lebih penting' },
    { val: 3, label: '3 — Sedikit lebih penting (Moderate)' },
    { val: 4, label: '4 — Antara sedikit & lebih penting' },
    { val: 5, label: '5 — Lebih penting (Strong)' },
    { val: 6, label: '6 — Antara lebih & sangat lebih penting' },
    { val: 7, label: '7 — Sangat lebih penting (Very Strong)' },
    { val: 8, label: '8 — Antara sangat & mutlak lebih penting' },
    { val: 9, label: '9 — Mutlak lebih penting (Extreme)' }
  ];

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function makeIdentityMatrix(n) {
    return Array.from({ length: n }, function () {
      return new Array(n).fill(1);
    });
  }

  function cloneMatrix(mat) {
    return mat.map(function (r) { return r.slice(); });
  }

  function parseMatrixInput(rawStr) {
    const s = String(rawStr || '').trim().replace(',', '.');
    if (!s) return null;
    if (s.indexOf('/') !== -1) {
      const parts = s.split('/');
      if (parts.length === 2) {
        const num = Number(parts[0].trim());
        const den = Number(parts[1].trim());
        if (isFinite(num) && isFinite(den) && den !== 0 && num / den > 0) {
          return num / den;
        }
      }
      return null;
    }
    const v = Number(s);
    if (isFinite(v) && v > 0) return v;
    return null;
  }

  const State = {
    activePage: 'builder', // 'builder' | 'pairwise' | 'dashboard' | 'sensitivity' | 'supermatrix' | 'data' | 'export'
    modelName: '',
    goalLabel: '',
    criteria: [],
    alternatives: [],
    sourceMeta: null,
    cleaning: null,
    criteriaMatrix: [],
    altEvalMode: 'ratings', // 'ratings' | 'pairwise'
    ratingsMeans: [],
    strictCounts: null,
    altPairwiseMatrices: [],

    // Builder selection & inline rename
    selectedNode: null,
    editingTarget: null,
    clusterNames: {
      goal: 'goal',
      criteria: 'kriteria',
      alternatives: 'alternatives'
    },

    // Pairwise calculator state
    compareTarget: 'goal', // 'goal' | 'crit:<idx>'
    pairwiseInputTab: 'matrix', // 'matrix' | 'questionnaire' | 'graphical' | 'verbal'
    activePair: [0, 1],

    // Dashboard chart tab
    dashChartTab: 'radar', // 'radar' | 'stacked' | 'grouped' | 'criteria'

    // Supermatrix tab
    supermatrixTab: 'unweighted',

    // Sensitivity state
    sensCriterionIdx: 0,
    simWeights: null,

    // Data audit tabs
    auditTab: 'ratings',
    dataSubTab: 'audit', // 'audit' | 'respondents' | 'individual_cr'

    // Export journal format
    journalFormat: 'markdown'
  };

  function loadPresetModel() {
    State.modelName = Preset.modelName;
    State.goalLabel = Preset.goalLabel;
    State.criteria = Preset.criteria.map(function (c) {
      return { id: c.id, name: c.name, description: c.description || '' };
    });
    State.alternatives = Preset.alternatives.map(function (a) {
      return { id: a.id, name: a.name };
    });
    applyRawQuestionnaireData({
      fileName: Preset.fileName,
      sheetName: Preset.sheetName,
      headers: Preset.headers,
      rawRows: Preset.rawRows
    });
    State.altEvalMode = 'ratings';
    State.selectedNode = null;
    State.editingTarget = null;
    State.clusterNames = { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' };
    State.compareTarget = 'goal';
    State.activePair = [0, 1];
    State.sensCriterionIdx = 0;
    State.simWeights = null;
  }

  function createEmptyCustomModel() {
    State.modelName = 'Model Keputusan Baru (Custom AHP)';
    State.goalLabel = 'Pemilihan Alternatif Terbaik';
    State.criteria = [
      { id: 'C1', name: 'Biaya', description: 'Kriteria efisiensi biaya' },
      { id: 'C2', name: 'Kualitas', description: 'Kriteria kualitas layanan atau produk' },
      { id: 'C3', name: 'Kecepatan', description: 'Kriteria kecepatan layanan' }
    ];
    State.alternatives = [
      { id: 'A1', name: 'Alternatif A' },
      { id: 'A2', name: 'Alternatif B' },
      { id: 'A3', name: 'Alternatif C' }
    ];
    State.sourceMeta = null;
    State.cleaning = null;
    State.criteriaMatrix = makeIdentityMatrix(3);
    State.ratingsMeans = [
      [4.0, 3.5, 3.0],
      [3.5, 4.2, 3.8],
      [3.0, 3.8, 4.4]
    ];
    State.strictCounts = null;
    State.altPairwiseMatrices = State.criteria.map(function () {
      return makeIdentityMatrix(3);
    });
    State.altEvalMode = 'pairwise';
    State.selectedNode = null;
    State.editingTarget = null;
    State.clusterNames = { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' };
    State.compareTarget = 'goal';
    State.activePair = [0, 1];
    State.sensCriterionIdx = 0;
    State.simWeights = null;
  }

  function applyRawQuestionnaireData(dataset) {
    const critNames = State.criteria.map(function (c) { return c.name; });
    const altNames = State.alternatives.map(function (a) { return a.name; });
    const cleaned = Engine.cleanQuestionnaireData(dataset.rawRows, critNames, altNames);

    State.sourceMeta = {
      fileName: dataset.fileName,
      sheetName: dataset.sheetName,
      totalRows: dataset.rawRows.length
    };
    State.cleaning = cleaned;
    State.criteriaMatrix = Engine.aggregatePairwiseAIJ(cleaned.validRespondents, critNames.length);
    State.ratingsMeans = cleaned.strictMeans.map(function (r) { return r.slice(); });
    State.strictCounts = cleaned.strictCounts.map(function (r) { return r.slice(); });
    State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(cleaned.strictMeans);
    State.simWeights = null;
  }

  function getSnapshot() {
    const criteriaNames = State.criteria.map(function (c) { return c.name; });
    const altNames = State.alternatives.map(function (a) { return a.name; });
    const critAhp = Engine.computeEigenvectorAHP(State.criteriaMatrix);
    const altRes = Engine.computeAlternativePriorities({
      altEvalMode: State.altEvalMode,
      nCriteria: criteriaNames.length,
      nAlternatives: altNames.length,
      ratingsMeans: State.ratingsMeans,
      altPairwiseMatrices: State.altPairwiseMatrices,
      maxRatingScale: 5
    });
    const supermatrices = Engine.buildSupermatrices(
      critAhp.weights,
      altRes.localMatrix,
      State.goalLabel,
      criteriaNames,
      altNames
    );
    const synth = Engine.synthesize(
      critAhp.weights,
      altRes.localMatrix,
      altNames,
      State.altEvalMode === 'ratings' ? State.ratingsMeans : null,
      5
    );
    const allSensitivities = criteriaNames.map(function (_, cIdx) {
      return Engine.computeSensitivity(critAhp.weights, altRes.localMatrix, altNames, cIdx, 200);
    });

    return {
      modelName: State.modelName,
      goalLabel: State.goalLabel,
      criteriaNames: criteriaNames,
      altNames: altNames,
      altEvalMode: State.altEvalMode,
      cleaning: State.cleaning,
      criteriaMatrix: State.criteriaMatrix,
      ratingsMeans: State.ratingsMeans,
      strictCounts: State.strictCounts,
      critAhp: critAhp,
      altRes: altRes,
      altLocalMatrix: altRes.localMatrix,
      supermatrices: supermatrices,
      synth: synth,
      allSensitivities: allSensitivities
    };
  }

  function showToast(msg, isError) {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    el.textContent = msg;
    el.className = isError ? 'toast-banner error' : 'toast-banner';
    el.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () {
      el.hidden = true;
    }, 4500);
  }

  function updateTopbar(snap) {
    const modelInput = document.getElementById('topbar-model-input');
    if (modelInput && document.activeElement !== modelInput) {
      modelInput.value = snap.modelName;
    }

    const respBadge = document.getElementById('nav-badge-resp');
    if (respBadge) {
      if (snap.cleaning) {
        respBadge.textContent = String(snap.cleaning.summary.validRespondents);
        respBadge.style.display = 'inline-block';
      } else {
        respBadge.textContent = 'Manual';
      }
    }

    const badgesEl = document.getElementById('topbar-badges');
    if (badgesEl) {
      const winner = snap.synth.items[0];
      const crPill = snap.critAhp.isConsistent
        ? `<span class="status-pill pill-green"><span class="status-dot"></span>CR = ${snap.critAhp.cr.toFixed(4)}</span>`
        : `<span class="status-pill pill-red"><span class="status-dot"></span>CR = ${snap.critAhp.cr.toFixed(4)} (&gt;0.10)</span>`;
      const winPill = winner
        ? `<span class="status-pill pill-slate"><span class="status-dot" style="background:var(--emerald);"></span>#1 ${escapeHtml(winner.name)} (${(winner.normal * 100).toFixed(2)}%)</span>`
        : '';
      badgesEl.innerHTML = crPill + winPill;
    }
  }

  function setActivePage(page) {
    State.activePage = page;
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-page') === page);
    });
    const sidebar = document.getElementById('sidebar');
    if (sidebar) sidebar.classList.remove('open');
    renderApp();
  }

  function renderApp() {
    const snap = getSnapshot();
    updateTopbar(snap);

    const container = document.getElementById('page-content');
    if (!container) return;

    switch (State.activePage) {
      case 'builder':
        renderModelBuilderPage(container, snap);
        break;
      case 'pairwise':
        renderPairwisePage(container, snap);
        break;
      case 'dashboard':
        renderDashboardPage(container, snap);
        break;
      case 'sensitivity':
        renderSensitivityPage(container, snap);
        break;
      case 'supermatrix':
        renderSupermatrixPage(container, snap);
        break;
      case 'data':
        renderDataCleaningPage(container, snap);
        break;
      case 'export':
        renderExportPage(container, snap);
        break;
      default:
        renderModelBuilderPage(container, snap);
    }
  }

  /* ==================== PAGE 1: MODEL BUILDER (SUPER DECISIONS CLUSTERS) ==================== */
  const EDIT_ICON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';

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
        <button class="btn btn-primary btn-sm" id="btn-builder-compare">Perbandingan &rarr;</button>
      </div>

      <div class="grid-builder">
        <div class="sd-canvas" id="sd-canvas">
          <svg class="sd-connector-layer" id="sd-connector-layer"></svg>

          <!-- Cluster 1: goal -->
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

          <!-- Cluster 2: kriteria -->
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

          <!-- Cluster 3: alternatives -->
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

        <!-- Right Minimal Inspector Panel -->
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

    // Wire active inline rename input if present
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
              State.criteria[targetSnapshot.index].name = val;
            } else if (targetSnapshot.type === 'alt' && State.alternatives[targetSnapshot.index]) {
              State.alternatives[targetSnapshot.index].name = val;
            }
          }
        }
        State.editingTarget = null;
        renderApp();
      }

      inlineInp.addEventListener('click', function (e) { e.stopPropagation(); });
      inlineInp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          finishEdit(true);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          finishEdit(false);
        }
      });
      inlineInp.addEventListener('blur', function () {
        finishEdit(true);
      });
    }

    // Pencil buttons & double-click for editing node names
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

    // Pencil buttons & double-click for editing cluster titles
    container.querySelectorAll('.sd-cluster-edit-btn, .sd-editable-cluster').forEach(function (el) {
      const evt = el.classList.contains('sd-editable-cluster') ? 'dblclick' : 'click';
      el.addEventListener(evt, function (e) {
        e.stopPropagation();
        const key = el.getAttribute('data-cluster-key');
        State.editingTarget = { kind: 'cluster', key: key };
        renderApp();
      });
    });

    // Toggle select / deselect when clicking a node; double-click to rename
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

    // Clicking empty canvas / cluster background deselects active node
    const canvasEl = document.getElementById('sd-canvas');
    if (canvasEl) {
      canvasEl.addEventListener('click', function (e) {
        if (
          State.selectedNode &&
          !e.target.closest('.sd-node') &&
          !e.target.closest('form') &&
          !e.target.closest('button') &&
          !e.target.closest('input') &&
          !e.target.closest('.tab-bar')
        ) {
          State.selectedNode = null;
          renderApp();
        }
      });
    }

    const deselectBtn = document.getElementById('btn-deselect-node');
    if (deselectBtn) {
      deselectBtn.addEventListener('click', function () {
        State.selectedNode = null;
        renderApp();
      });
    }

    container.querySelectorAll('.btn-del-crit').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeCriterion(Number(btn.getAttribute('data-idx')));
      });
    });
    container.querySelectorAll('.btn-del-alt').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        removeAlternative(Number(btn.getAttribute('data-idx')));
      });
    });

    document.getElementById('form-add-crit').addEventListener('submit', function (e) {
      e.preventDefault();
      const inp = document.getElementById('input-new-crit');
      addCriterion(inp.value.trim());
    });
    document.getElementById('form-add-alt').addEventListener('submit', function (e) {
      e.preventDefault();
      const inp = document.getElementById('input-new-alt');
      addAlternative(inp.value.trim());
    });

    document.getElementById('btn-builder-compare').addEventListener('click', function () {
      State.compareTarget = 'goal';
      setActivePage('pairwise');
    });

    document.getElementById('btn-set-ratings').addEventListener('click', function () {
      State.altEvalMode = 'ratings';
      renderApp();
    });
    document.getElementById('btn-set-pairwise').addEventListener('click', function () {
      if (State.altEvalMode !== 'pairwise' && State.cleaning) {
        State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
      }
      State.altEvalMode = 'pairwise';
      renderApp();
    });

    const inspGoal = document.getElementById('insp-goal-input');
    if (inspGoal) {
      inspGoal.addEventListener('change', function (e) {
        State.goalLabel = e.target.value.trim() || 'Goal';
        renderApp();
      });
    }
    const inspCritName = document.getElementById('insp-crit-name');
    const inspCritDesc = document.getElementById('insp-crit-desc');
    if (inspCritName) {
      inspCritName.addEventListener('change', function (e) {
        State.criteria[sel.index].name = e.target.value.trim() || ('Kriteria ' + (sel.index + 1));
        renderApp();
      });
    }
    if (inspCritDesc) {
      inspCritDesc.addEventListener('change', function (e) {
        State.criteria[sel.index].description = e.target.value.trim();
        renderApp();
      });
    }
    const inspAltName = document.getElementById('insp-alt-name');
    if (inspAltName) {
      inspAltName.addEventListener('change', function (e) {
        State.alternatives[sel.index].name = e.target.value.trim() || ('Alternatif ' + (sel.index + 1));
        renderApp();
      });
    }
    const inspGoCompare = document.getElementById('btn-insp-compare');
    if (inspGoCompare) {
      inspGoCompare.addEventListener('click', function () {
        if (sel && sel.type === 'crit') {
          State.compareTarget = 'crit:' + sel.index;
        } else {
          State.compareTarget = 'goal';
        }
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
          <label class="form-label">Keterangan (Opsional)</label>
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
        <div style="display:flex;justify-content:space-between;padding:8px 10px;background:#f0fdf4;border-radius:8px;margin-bottom:12px;font-size:12.5px;color:#065f46;">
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
          <polygon points="0 0, 8 4, 0 8" fill="#111315"/>
        </marker>
      </defs>
      <line x1="${x}" y1="${y1}" x2="${x}" y2="${y2Top - 2}" stroke="#111315" stroke-width="1.8" marker-end="url(#sd-arrow)"/>
      <line x1="${x}" y1="${y2Bot}" x2="${x}" y2="${y3Top - 2}" stroke="#111315" stroke-width="1.8" marker-end="url(#sd-arrow)"/>
    `;
  }

  function addCriterion(customName) {
    const idx = State.criteria.length + 1;
    const name = customName || ('Kriteria ' + idx);
    State.criteria.push({ id: 'C' + idx, name: name, description: '' });
    State.criteriaMatrix.forEach(function (r) { r.push(1); });
    State.criteriaMatrix.push(new Array(State.criteria.length).fill(1));
    State.ratingsMeans.push(new Array(State.alternatives.length).fill(3.5));
    State.altPairwiseMatrices.push(makeIdentityMatrix(State.alternatives.length));
    State.cleaning = null;
    State.simWeights = null;
    State.selectedNode = { type: 'crit', index: State.criteria.length - 1 };
    showToast(`Kriteria "${name}" ditambahkan.`);
    renderApp();
  }

  function removeCriterion(idx) {
    if (State.criteria.length <= 2) return;
    const removed = State.criteria[idx].name;
    State.criteria.splice(idx, 1);
    State.criteriaMatrix.splice(idx, 1);
    State.criteriaMatrix.forEach(function (r) { r.splice(idx, 1); });
    State.ratingsMeans.splice(idx, 1);
    State.altPairwiseMatrices.splice(idx, 1);
    State.cleaning = null;
    State.simWeights = null;
    if (State.sensCriterionIdx >= State.criteria.length) State.sensCriterionIdx = 0;
    if (State.compareTarget === 'crit:' + idx) State.compareTarget = 'goal';
    State.selectedNode = null;
    showToast(`Kriteria "${removed}" dihapus.`);
    renderApp();
  }

  function addAlternative(customName) {
    const idx = State.alternatives.length + 1;
    const name = customName || ('Alternatif ' + idx);
    State.alternatives.push({ id: 'A' + idx, name: name });
    State.ratingsMeans.forEach(function (r) { r.push(3.5); });
    State.altPairwiseMatrices.forEach(function (mat) {
      mat.forEach(function (r) { r.push(1); });
      mat.push(new Array(State.alternatives.length).fill(1));
    });
    State.cleaning = null;
    State.selectedNode = { type: 'alt', index: State.alternatives.length - 1 };
    showToast(`Alternatif "${name}" ditambahkan.`);
    renderApp();
  }

  function removeAlternative(idx) {
    if (State.alternatives.length <= 2) return;
    const removed = State.alternatives[idx].name;
    State.alternatives.splice(idx, 1);
    State.ratingsMeans.forEach(function (r) { r.splice(idx, 1); });
    State.altPairwiseMatrices.forEach(function (mat) {
      mat.splice(idx, 1);
      mat.forEach(function (r) { r.splice(idx, 1); });
    });
    State.cleaning = null;
    State.selectedNode = null;
    showToast(`Alternatif "${removed}" dihapus.`);
    renderApp();
  }

  /* ==================== PAGE 2: PAIRWISE & RATINGS (4-MODE CALCULATOR) ==================== */
  function getActiveComparisonContext(snap) {
    if (State.compareTarget === 'goal') {
      return {
        isCriteria: true,
        critIdx: -1,
        title: State.goalLabel,
        names: snap.criteriaNames,
        matrix: State.criteriaMatrix,
        ahpResult: snap.critAhp
      };
    }
    const cIdx = Math.min(Number(State.compareTarget.split(':')[1] || 0), snap.criteriaNames.length - 1);
    return {
      isCriteria: false,
      critIdx: cIdx,
      title: snap.criteriaNames[cIdx],
      names: snap.altNames,
      matrix: State.altPairwiseMatrices[cIdx],
      ahpResult: snap.altRes.altConsistencies[cIdx] || Engine.computeEigenvectorAHP(State.altPairwiseMatrices[cIdx])
    };
  }

  function renderPairwisePage(container, snap) {
    const ctx = getActiveComparisonContext(snap);
    const showRatings = !ctx.isCriteria && State.altEvalMode === 'ratings';

    container.innerHTML = `
      <div class="page-header">
        <div class="tab-bar">
          <button class="tab-btn ${State.compareTarget === 'goal' ? 'active' : ''}" data-cmp-target="goal">Kriteria (Goal)</button>
          ${snap.criteriaNames.map(function (c, i) {
            return `<button class="tab-btn ${State.compareTarget === 'crit:' + i ? 'active' : ''}" data-cmp-target="crit:${i}">${escapeHtml(c)}</button>`;
          }).join('')}
        </div>
        ${!ctx.isCriteria ? `
          <div class="tab-bar">
            <button class="tab-btn ${State.altEvalMode === 'ratings' ? 'active' : ''}" id="pw-mode-ratings">Ratings 1–5</button>
            <button class="tab-btn ${State.altEvalMode === 'pairwise' ? 'active' : ''}" id="pw-mode-pairwise">Pairwise 1–9</button>
          </div>
        ` : (snap.cleaning ? '<button class="btn btn-outline btn-sm" id="btn-reset-aij">Reset AIJ</button>' : '')}
      </div>

      ${showRatings ? renderRatingsCalculatorCard(snap, ctx.critIdx) : renderFourModeCalculator(snap, ctx)}
    `;

    // Wire compare target pills
    container.querySelectorAll('[data-cmp-target]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.compareTarget = btn.getAttribute('data-cmp-target');
        State.activePair = [0, 1];
        renderApp();
      });
    });

    const resetAijBtn = document.getElementById('btn-reset-aij');
    if (resetAijBtn && snap.cleaning) {
      resetAijBtn.addEventListener('click', function () {
        State.criteriaMatrix = Engine.aggregatePairwiseAIJ(snap.cleaning.validRespondents, snap.criteriaNames.length);
        State.simWeights = null;
        showToast('Matriks kriteria dikembalikan ke agregasi AIJ Excel.');
        renderApp();
      });
    }

    const rBtn = document.getElementById('pw-mode-ratings');
    const pBtn = document.getElementById('pw-mode-pairwise');
    if (rBtn && pBtn) {
      rBtn.addEventListener('click', function () {
        State.altEvalMode = 'ratings';
        renderApp();
      });
      pBtn.addEventListener('click', function () {
        if (State.altEvalMode !== 'pairwise' && State.cleaning) {
          State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
        }
        State.altEvalMode = 'pairwise';
        renderApp();
      });
    }

    if (showRatings) {
      wireRatingsEvents(snap);
    } else {
      wireFourModeEvents(ctx);
    }
  }

  function renderFourModeCalculator(snap, ctx) {
    const names = ctx.names;
    const mat = ctx.matrix;
    const ahp = ctx.ahpResult;
    const pairs = Engine.getCriteriaPairs(names.length);

    let ai = State.activePair[0] || 0;
    let aj = State.activePair[1] || 1;
    if (ai >= names.length || aj >= names.length || ai >= aj) {
      ai = 0;
      aj = Math.min(1, names.length - 1);
    }
    const activeVal = mat[ai] && mat[ai][aj] ? mat[ai][aj] : 1;
    const activeSentence = activeVal >= 1
      ? `<span class="sd-word-left">${escapeHtml(names[ai])}</span> <span>is <strong>${activeVal.toFixed(3)}</strong> times more important than</span> <span class="sd-word-right">${escapeHtml(names[aj])}</span>`
      : `<span class="sd-word-right">${escapeHtml(names[aj])}</span> <span>is <strong>${(1 / activeVal).toFixed(3)}</strong> times more important than</span> <span class="sd-word-left">${escapeHtml(names[ai])}</span>`;

    const helperPairs = Engine.findMostInconsistentPairs(mat, ahp.weights, names, 3);

    return `
      <div class="grid-calc">
        <div class="card">
          <div class="card-header">
            <h2 class="card-title">${escapeHtml(ctx.title)}</h2>
            <div class="tab-bar">
              <button class="tab-btn ${State.pairwiseInputTab === 'matrix' ? 'active' : ''}" data-pw-tab="matrix">Matrix</button>
              <button class="tab-btn ${State.pairwiseInputTab === 'questionnaire' ? 'active' : ''}" data-pw-tab="questionnaire">Questionnaire</button>
              <button class="tab-btn ${State.pairwiseInputTab === 'graphical' ? 'active' : ''}" data-pw-tab="graphical">Graphical</button>
              <button class="tab-btn ${State.pairwiseInputTab === 'verbal' ? 'active' : ''}" data-pw-tab="verbal">Verbal</button>
            </div>
          </div>

          <div class="sd-active-sentence">${activeSentence}</div>

          ${State.pairwiseInputTab === 'matrix' ? renderSdMatrixHtml(names, mat, ai, aj) : ''}
          ${State.pairwiseInputTab === 'questionnaire' ? renderQuestionnaireHtml(names, mat, pairs) : ''}
          ${State.pairwiseInputTab === 'graphical' ? renderGraphicalHtml(names, mat, pairs) : ''}
          ${State.pairwiseInputTab === 'verbal' ? renderVerbalHtml(names, mat, pairs) : ''}
        </div>

        <!-- Live Results Panel -->
        <div>
          <div class="card">
            <div class="card-header">
              <h2 class="card-title">Prioritas &amp; CR</h2>
              <span class="status-pill ${ahp.isConsistent ? 'pill-green' : 'pill-red'}">
                <span class="status-dot"></span>${ahp.isConsistent ? 'Konsisten' : 'CR &gt; 0.10'}
              </span>
            </div>

            <div class="grid-2" style="gap:10px;margin-bottom:14px;">
              <div class="kpi-pastel kpi-mint" style="min-height:76px;padding:11px 14px;">
                <div class="kpi-label">CR</div>
                <div class="kpi-value" style="font-size:21px;margin:4px 0 0;">${ahp.cr.toFixed(4)}</div>
              </div>
              <div class="kpi-pastel kpi-aqua" style="min-height:76px;padding:11px 14px;">
                <div class="kpi-label">&lambda;max / CI</div>
                <div class="kpi-value" style="font-size:19px;margin:4px 0 0;">${ahp.lambdaMax.toFixed(3)} <span class="muted-small">/ ${ahp.ci.toFixed(3)}</span></div>
              </div>
            </div>

            ${names.map(function (name, idx) {
              const w = ahp.weights[idx] || 0;
              return `
                <div style="margin-bottom:10px;">
                  <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
                    <strong>${escapeHtml(name)}</strong>
                    <span class="tabular"><strong>${(w * 100).toFixed(2)}%</strong></span>
                  </div>
                  <div style="height:7px;background:#f3f4f6;border-radius:999px;overflow:hidden;">
                    <div style="width:${(w * 100).toFixed(1)}%;height:100%;background:var(--emerald);border-radius:999px;"></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          ${helperPairs.length ? `
            <div class="card">
              <div class="card-header">
                <h2 class="card-title">Deviasi Terbesar</h2>
              </div>
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Pasangan</th><th class="num">Input</th><th class="num">Ideal</th></tr></thead>
                  <tbody>
                    ${helperPairs.map(function (hp) {
                      const actStr = hp.actual >= 1 ? hp.actual.toFixed(2) : ('1/' + (1 / hp.actual).toFixed(2));
                      const idStr = hp.ideal >= 1 ? hp.ideal.toFixed(2) : ('1/' + (1 / hp.ideal).toFixed(2));
                      return `
                        <tr>
                          <td><strong>${escapeHtml(hp.leftName)}</strong> vs ${escapeHtml(hp.rightName)}</td>
                          <td class="num">${actStr}</td>
                          <td class="num" style="color:var(--emerald-dark);font-weight:700;">${idStr}</td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  function renderSdMatrixHtml(names, mat, activeI, activeJ) {
    const n = names.length;
    return `
      <div class="sd-matrix-wrap">
        <table class="sd-matrix">
          <thead>
            <tr>
              <th>Kriteria / Node</th>
              ${names.slice(1).map(function (colName) {
                return `<th class="col-head">${escapeHtml(colName)}</th>`;
              }).join('')}
            </tr>
          </thead>
          <tbody>
            ${names.slice(0, n - 1).map(function (rowName, i) {
              return `
                <tr>
                  <td class="row-head">${escapeHtml(rowName)}</td>
                  ${names.slice(1).map(function (_, colOffset) {
                    const j = colOffset + 1;
                    if (j <= i) {
                      return `<td class="sd-cell-empty"></td>`;
                    }
                    const val = mat[i][j] || 1;
                    const leftWins = val >= 1;
                    const displayNum = leftWins ? val : (1 / val);
                    const isAct = i === activeI && j === activeJ;
                    return `
                      <td class="sd-cell ${isAct ? 'active-cell' : ''}">
                        <div class="sd-cell-inner">
                          <button type="button" class="sd-dir-btn ${leftWins ? 'dir-left' : 'dir-up'} sd-toggle-dir" data-i="${i}" data-j="${j}" title="${leftWins ? 'Baris kiri lebih penting (klik untuk balik)' : 'Kolom atas lebih penting (klik untuk balik)'}">
                            ${leftWins ? '&larr;' : '&uarr;'}
                          </button>
                          <input type="text" class="sd-val-input ${leftWins ? 'val-left' : 'val-up'} sd-num-input" data-i="${i}" data-j="${j}" value="${Number(displayNum.toFixed(3))}" />
                        </div>
                      </td>
                    `;
                  }).join('')}
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderQuestionnaireHtml(names, mat, pairs) {
    return pairs.map(function (pair) {
      const i = pair[0];
      const j = pair[1];
      const val = mat[i][j] || 1;
      const nearestBipolar = Engine.saatyToBipolar(val);
      return `
        <div class="pw-row">
          <div class="pw-row-top">
            <div class="pw-left">${escapeHtml(names[i])}</div>
            <span class="status-pill pill-slate">${val >= 1 ? escapeHtml(names[i]) + ' (' + val.toFixed(2) + 'x)' : escapeHtml(names[j]) + ' (' + (1 / val).toFixed(2) + 'x)'}</span>
            <div class="pw-right">${escapeHtml(names[j])}</div>
          </div>
          <div class="pw-radio-strip">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (b) {
              const sLabel = Engine.formatSaatyValue(Engine.bipolarToSaaty(b));
              const act = nearestBipolar === b;
              const cls = act ? (b > 5 ? 'active-right' : 'active') : '';
              return `<button type="button" class="pw-scale-btn ${cls}" data-i="${i}" data-j="${j}" data-bipolar="${b}">${b} <span style="opacity:0.75;font-weight:500;">(${sLabel})</span></button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderGraphicalHtml(names, mat, pairs) {
    return pairs.map(function (pair) {
      const i = pair[0];
      const j = pair[1];
      const val = mat[i][j] || 1;
      // p = val / (1 + val) -> ratio p/(1-p) = val
      const leftPct = Math.max(10, Math.min(90, (val / (1 + val)) * 100));
      const rightPct = 100 - leftPct;
      return `
        <div class="pw-row">
          <div class="pw-row-top">
            <div class="pw-left">${escapeHtml(names[i])} (${leftPct.toFixed(1)}%)</div>
            <span class="status-pill pill-slate">Rasio ${val >= 1 ? val.toFixed(2) + ' : 1' : '1 : ' + (1 / val).toFixed(2)}</span>
            <div class="pw-right">${escapeHtml(names[j])} (${rightPct.toFixed(1)}%)</div>
          </div>
          <div class="graphical-bar">
            <div class="graphical-bar-left" style="width:${leftPct.toFixed(1)}%;"></div>
            <div class="graphical-bar-right" style="width:${rightPct.toFixed(1)}%;"></div>
          </div>
          <input type="range" min="10" max="90" step="0.5" value="${leftPct.toFixed(1)}" class="pw-graphical-slider" data-i="${i}" data-j="${j}" />
        </div>
      `;
    }).join('');
  }

  function renderVerbalHtml(names, mat, pairs) {
    return pairs.map(function (pair) {
      const i = pair[0];
      const j = pair[1];
      const val = mat[i][j] || 1;
      const leftWins = val >= 1;
      const mag = Math.max(1, Math.min(9, Math.round(leftWins ? val : 1 / val)));
      return `
        <div class="pw-row">
          <div style="display:grid;grid-template-columns:1fr auto 1.2fr;gap:10px;align-items:center;">
            <div>
              <strong>${escapeHtml(names[i])}</strong> vs <strong style="color:var(--teal-deep);">${escapeHtml(names[j])}</strong>
            </div>
            <button type="button" class="btn btn-outline btn-xs pw-verbal-dir" data-i="${i}" data-j="${j}">
              ${leftWins ? escapeHtml(names[i]) + ' lebih penting' : escapeHtml(names[j]) + ' lebih penting'}
            </button>
            <select class="select pw-verbal-select" data-i="${i}" data-j="${j}" data-dir="${leftWins ? 'left' : 'right'}">
              ${SAATY_VERBAL.map(function (opt) {
                return `<option value="${opt.val}" ${opt.val === mag ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`;
              }).join('')}
            </select>
          </div>
        </div>
      `;
    }).join('');
  }

  function wireFourModeEvents(ctx) {
    const mat = ctx.matrix;

    document.querySelectorAll('[data-pw-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.pairwiseInputTab = btn.getAttribute('data-pw-tab');
        renderApp();
      });
    });

    function commitPairValue(i, j, newVal) {
      mat[i][j] = newVal;
      mat[j][i] = 1 / newVal;
      State.activePair = [i, j];
      State.simWeights = null;
      renderApp();
    }

    document.querySelectorAll('.sd-toggle-dir').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const i = Number(btn.getAttribute('data-i'));
        const j = Number(btn.getAttribute('data-j'));
        const cur = mat[i][j] || 1;
        commitPairValue(i, j, 1 / cur);
      });
    });

    document.querySelectorAll('.sd-num-input').forEach(function (inp) {
      inp.addEventListener('focus', function () {
        State.activePair = [Number(inp.getAttribute('data-i')), Number(inp.getAttribute('data-j'))];
      });
      inp.addEventListener('change', function () {
        const i = Number(inp.getAttribute('data-i'));
        const j = Number(inp.getAttribute('data-j'));
        const mag = parseMatrixInput(inp.value);
        if (mag === null) {
          showToast('Masukkan angka positif atau pecahan valid (mis. 2.5 atau 3).', true);
          renderApp();
          return;
        }
        const leftWins = (mat[i][j] || 1) >= 1;
        const val = leftWins ? mag : 1 / mag;
        commitPairValue(i, j, val);
      });
    });

    document.querySelectorAll('.pw-scale-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const i = Number(btn.getAttribute('data-i'));
        const j = Number(btn.getAttribute('data-j'));
        const saaty = Engine.bipolarToSaaty(Number(btn.getAttribute('data-bipolar')));
        commitPairValue(i, j, saaty);
      });
    });

    document.querySelectorAll('.pw-graphical-slider').forEach(function (sl) {
      sl.addEventListener('change', function () {
        const i = Number(sl.getAttribute('data-i'));
        const j = Number(sl.getAttribute('data-j'));
        const p = Number(sl.value) / 100;
        const ratio = Math.max(1 / 9, Math.min(9, p / (1 - p)));
        commitPairValue(i, j, ratio);
      });
    });

    document.querySelectorAll('.pw-verbal-dir').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const i = Number(btn.getAttribute('data-i'));
        const j = Number(btn.getAttribute('data-j'));
        commitPairValue(i, j, 1 / (mat[i][j] || 1));
      });
    });

    document.querySelectorAll('.pw-verbal-select').forEach(function (sel) {
      sel.addEventListener('change', function () {
        const i = Number(sel.getAttribute('data-i'));
        const j = Number(sel.getAttribute('data-j'));
        const mag = Number(sel.value);
        const leftWins = (mat[i][j] || 1) >= 1;
        commitPairValue(i, j, leftWins ? mag : 1 / mag);
      });
    });
  }

  function renderRatingsCalculatorCard(snap, focusCritIdx) {
    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Skor Ratings Alternatif (1–5)</h2>
          <div class="btn-group">
            ${snap.cleaning ? '<button class="btn btn-outline btn-xs" id="btn-reset-ratings">Reset Strict Mean</button>' : ''}
            <button class="btn btn-primary btn-xs" id="btn-convert-pairwise">Konversi ke Pairwise &rarr;</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Kriteria</th>
                <th class="num">Bobot</th>
                ${snap.altNames.map(function (a) {
                  return `<th class="center" colspan="2">${escapeHtml(a)}</th>`;
                }).join('')}
              </tr>
            </thead>
            <tbody>
              ${snap.criteriaNames.map(function (c, rIdx) {
                const isFocus = rIdx === focusCritIdx;
                return `
                  <tr style="${isFocus ? 'background:#f0fdf4;' : ''}">
                    <td><strong>${escapeHtml(c)}</strong></td>
                    <td class="num">${(snap.critAhp.weights[rIdx] * 100).toFixed(2)}%</td>
                    ${snap.altNames.map(function (_, aIdx) {
                      const meanVal = State.ratingsMeans[rIdx][aIdx] || 0;
                      const loc = snap.altLocalMatrix[rIdx][aIdx] || 0;
                      const nCount = State.strictCounts && State.strictCounts[rIdx] ? State.strictCounts[rIdx][aIdx] : null;
                      return `
                        <td class="center">
                          <input type="number" step="0.01" min="0" max="5" class="input input-compact rating-mean-input" data-c="${rIdx}" data-a="${aIdx}" value="${meanVal.toFixed(4)}" />
                          ${nCount !== null ? `<div class="muted-small">n=${nCount}</div>` : ''}
                        </td>
                        <td class="num">
                          <strong>${(loc * 100).toFixed(2)}%</strong>
                        </td>
                      `;
                    }).join('')}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function wireRatingsEvents(snap) {
    const resetBtn = document.getElementById('btn-reset-ratings');
    if (resetBtn && snap.cleaning) {
      resetBtn.addEventListener('click', function () {
        State.ratingsMeans = snap.cleaning.strictMeans.map(function (r) { return r.slice(); });
        showToast('Skor rata-rata dikembalikan ke Strict Mode Excel.');
        renderApp();
      });
    }

    const convBtn = document.getElementById('btn-convert-pairwise');
    if (convBtn) {
      convBtn.addEventListener('click', function () {
        State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
        State.altEvalMode = 'pairwise';
        showToast('Matriks Pairwise Alternatif diturunkan dari skor Ratings.');
        renderApp();
      });
    }

    document.querySelectorAll('.rating-mean-input').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const c = Number(inp.getAttribute('data-c'));
        const a = Number(inp.getAttribute('data-a'));
        const val = Number(inp.value);
        if (!isFinite(val) || val < 0 || val > 5) {
          showToast('Nilai skor harus antara 0 dan 5.', true);
          renderApp();
          return;
        }
        State.ratingsMeans[c][a] = val;
        renderApp();
      });
    });
  }

  /* ==================== PAGE 3: DASHBOARD & SYNTHESIS (GAMBAR 2 STYLE) ==================== */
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
        <h1 class="page-title">Hasil &amp; Synthesis</h1>
        <div class="btn-group">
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
          <div class="kpi-label">Data</div>
          <div class="kpi-value">${snap.cleaning ? snap.cleaning.summary.validRespondents : 'Manual'}</div>
          <div class="kpi-foot">
            <span class="kpi-pill up">${snap.cleaning ? 'n=' + snap.cleaning.summary.validRespondents : 'Custom'}</span>
            <span class="kpi-meta-right">${snap.cleaning ? 'Strict Mode' : 'Input langsung'}</span>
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
          <div class="card-header">
            <h2 class="card-title">Prioritas Kriteria</h2>
          </div>
          ${sortedCrit.map(function (c, i) {
            return `
              <div style="margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
                  <span><strong>${i + 1}.</strong> ${escapeHtml(c.name)}</span>
                  <strong class="tabular">${(c.w * 100).toFixed(2)}%</strong>
                </div>
                <div style="height:7px;background:#f3f4f6;border-radius:999px;overflow:hidden;">
                  <div style="width:${(c.w * 100).toFixed(1)}%;height:100%;background:${i === 0 ? 'var(--emerald)' : '#111315'};border-radius:999px;"></div>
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
      Charts.renderGroupedCriteriaScoreChart(
        chartBox,
        snap.criteriaNames,
        snap.altNames,
        isRat ? snap.ratingsMeans : snap.altLocalMatrix,
        isRat
      );
    } else {
      Charts.renderCriteriaBarChart(chartBox, snap.criteriaNames, snap.critAhp.weights);
    }

    container.querySelectorAll('[data-dash-chart]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.dashChartTab = btn.getAttribute('data-dash-chart');
        renderApp();
      });
    });

    bindSvgExportButtons('btn-dash-export-svg', 'btn-dash-export-png', '#dash-main-chart svg', 'ahp-chart-' + State.dashChartTab);
    document.getElementById('btn-goto-supermatrix').addEventListener('click', function () {
      setActivePage('supermatrix');
    });
  }

  /* ==================== PAGE 4: SENSITIVITY LAB ==================== */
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
          <div class="card-header">
            <h2 class="card-title">Kurva Gradien</h2>
          </div>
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
        <div class="card-header">
          <h2 class="card-title">Titik Balik (Rank Reversal)</h2>
        </div>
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
      snap.criteriaNames[sensIdx]
    );
    bindSvgExportButtons('btn-export-grad-svg', 'btn-export-grad-png', '#chart-grad-sens svg', 'sensitivity-' + snap.criteriaNames[sensIdx].toLowerCase().replace(/\s+/g, '-'));

    document.querySelectorAll('.dyn-slider').forEach(function (sl) {
      sl.addEventListener('input', function () {
        const c = Number(sl.getAttribute('data-c'));
        const wc = Number(sl.value) / 100;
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

  /* ==================== PAGE 5: SUPERMATRIX ==================== */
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
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Node</th>
                ${sup.nodes.map(function (n) {
                  return `<th class="center">${escapeHtml(n.label)}<div class="muted-small">${escapeHtml(n.cluster)}</div></th>`;
                }).join('')}
              </tr>
            </thead>
            <tbody>
              ${sup.nodes.map(function (rowNode, r) {
                return `
                  <tr>
                    <td><strong>${escapeHtml(rowNode.label)}</strong></td>
                    ${sup.nodes.map(function (_, c) {
                      const val = mat[r][c];
                      const alpha = Math.min(0.24, val * 0.42);
                      const bg = val > 0 ? `rgba(16, 185, 129, ${alpha.toFixed(3)})` : 'transparent';
                      return `<td class="num" style="background:${bg};font-weight:${val > 0 ? '700' : '400'};color:${val > 0 ? '#111827' : '#9ca3af'};">${val.toFixed(4)}</td>`;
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

  /* ==================== PAGE 6: IMPORT EXCEL & STRICT DATA CLEANING ==================== */
  function renderDataCleaningPage(container, snap) {
    const cl = snap.cleaning;
    const sum = cl ? cl.summary : null;
    const indCR = cl ? Engine.computeIndividualConsistencies(cl.validRespondents, snap.criteriaNames.length) : null;

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Data Excel</h1>
        <div class="btn-group">
          <label class="btn btn-primary btn-sm">
            Unggah .xlsx / .csv
            <input type="file" id="input-excel-file" accept=".xlsx,.xls,.csv" hidden />
          </label>
          <button class="btn btn-outline btn-sm" id="btn-reload-preset-data">Reset Preset</button>
        </div>
      </div>

      <div class="dropzone" id="excel-dropzone" style="padding:12px 16px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;text-align:left;">
        <span class="muted-small">Sumber: <strong style="color:var(--text);">${escapeHtml(State.sourceMeta ? State.sourceMeta.fileName : 'Input Manual')}</strong></span>
        <span class="muted-small">Tarik &amp; lepas file di sini</span>
      </div>

      ${cl ? `
        <div class="kpi-grid-5">
          <div class="kpi-pastel kpi-periwinkle">
            <div class="kpi-label">Total Baris Sheet</div>
            <div class="kpi-value">${sum.totalSheetDataRows}</div>
            <div class="kpi-foot"><span class="kpi-pill neutral">Raw Rows</span></div>
          </div>
          <div class="kpi-pastel kpi-blush">
            <div class="kpi-label">Baris Kosong</div>
            <div class="kpi-value">${sum.emptyRows}</div>
            <div class="kpi-foot"><span class="kpi-pill down">Dihapus</span></div>
          </div>
          <div class="kpi-pastel kpi-peach">
            <div class="kpi-label">Non-Target ("Tidak")</div>
            <div class="kpi-value">${sum.excludedNonTarget}</div>
            <div class="kpi-foot"><span class="kpi-pill down">Baris 56</span></div>
          </div>
          <div class="kpi-pastel kpi-mint">
            <div class="kpi-label">Responden Valid</div>
            <div class="kpi-value">${sum.validRespondents}</div>
            <div class="kpi-foot"><span class="kpi-pill up">&#9650; Group AIJ</span></div>
          </div>
          <div class="kpi-pastel kpi-aqua">
            <div class="kpi-label">Sel Strict Ditolak</div>
            <div class="kpi-value">${sum.excludedRatingCells}</div>
            <div class="kpi-foot"><span class="kpi-pill neutral">${sum.affectedRespondentsByStrictFilter} NIM</span></div>
          </div>
        </div>

        <div class="grid-2">
          <div class="card">
            <div class="card-header"><h2 class="card-title">Frekuensi Pemakaian / Bulan</h2></div>
            <div class="svg-box" id="chart-demo-freq"></div>
          </div>
          <div class="card">
            <div class="card-header"><h2 class="card-title">Penilai Valid per Aplikasi (Strict)</h2></div>
            <div class="svg-box" id="chart-demo-apps"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h2 class="card-title">Detail Audit &amp; Data Responden</h2>
            <div class="tab-bar">
              <button class="tab-btn ${State.dataSubTab === 'audit' ? 'active' : ''}" data-data-sub="audit">Audit Strict Cleaning</button>
              <button class="tab-btn ${State.dataSubTab === 'respondents' ? 'active' : ''}" data-data-sub="respondents">${sum.validRespondents} Responden Valid</button>
              <button class="tab-btn ${State.dataSubTab === 'individual_cr' ? 'active' : ''}" data-data-sub="individual_cr">CR Individu (${indCR.consistentCount}/${indCR.total})</button>
            </div>
          </div>
          ${State.dataSubTab === 'audit' ? renderAuditSectionHtml(cl) : ''}
          ${State.dataSubTab === 'respondents' ? renderValidRespondentsHtml(cl) : ''}
          ${State.dataSubTab === 'individual_cr' ? renderIndividualCrHtml(indCR, snap) : ''}
        </div>
      ` : `
        <div class="callout callout-amber">
          Model saat ini menggunakan input manual. Unggah file Excel kuesioner atau klik <strong>Kelompok 5</strong> untuk melihat audit Strict Cleaning.
        </div>
      `}
    `;

    const dropzone = document.getElementById('excel-dropzone');
    const fileInput = document.getElementById('input-excel-file');
    if (fileInput) {
      fileInput.addEventListener('change', function (e) {
        if (e.target.files && e.target.files[0]) handleExcelFile(e.target.files[0]);
      });
    }
    if (dropzone) {
      dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.classList.add('drag-over'); });
      dropzone.addEventListener('dragleave', function () { dropzone.classList.remove('drag-over'); });
      dropzone.addEventListener('drop', function (e) {
        e.preventDefault();
        dropzone.classList.remove('drag-over');
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) handleExcelFile(e.dataTransfer.files[0]);
      });
    }

    document.getElementById('btn-reload-preset-data').addEventListener('click', function () {
      loadPresetModel();
      showToast('Data Kelompok 5 dimuat ulang.');
      renderApp();
    });

    if (cl) {
      Charts.renderDemographicsCharts(
        document.getElementById('chart-demo-freq'),
        document.getElementById('chart-demo-apps'),
        cl.demographics
      );
      document.querySelectorAll('[data-data-sub]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          State.dataSubTab = btn.getAttribute('data-data-sub');
          renderApp();
        });
      });
      document.querySelectorAll('[data-audit-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          State.auditTab = btn.getAttribute('data-audit-tab');
          renderApp();
        });
      });
    }
  }

  function renderAuditSectionHtml(cl) {
    return `
      <div class="tab-bar" style="margin-bottom:12px;">
        <button class="tab-btn ${State.auditTab === 'ratings' ? 'active' : ''}" data-audit-tab="ratings">Sel Rating Ditolak (${cl.audit.excludedRatingCells.length})</button>
        <button class="tab-btn ${State.auditTab === 'nontarget' ? 'active' : ''}" data-audit-tab="nontarget">Non-Target (${cl.audit.excludedNonTargetRows.length})</button>
        <button class="tab-btn ${State.auditTab === 'unrated' ? 'active' : ''}" data-audit-tab="unrated">Dicentang Tapi Kosong (${cl.audit.declaredButUnrated.length})</button>
      </div>
      ${renderAuditTableHtml(cl)}
    `;
  }

  function renderAuditTableHtml(cl) {
    if (State.auditTab === 'nontarget') {
      const rows = cl.audit.excludedNonTargetRows;
      if (!rows.length) return '<div class="muted-small">Tidak ada baris non-target.</div>';
      return `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Baris Excel</th><th>Timestamp</th><th>Status</th><th>Alasan</th></tr></thead>
            <tbody>
              ${rows.map(function (r) {
                return `<tr><td><strong>Baris ${r.excelRow}</strong></td><td>${escapeHtml(r.timestamp)}</td><td><span class="status-pill pill-red"><span class="status-dot"></span>${escapeHtml(r.status)}</span></td><td>${escapeHtml(r.reason)}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    if (State.auditTab === 'unrated') {
      const rows = cl.audit.declaredButUnrated;
      if (!rows.length) return '<div class="muted-small">Tidak ada sel kosong pada aplikasi yang dicentang.</div>';
      return `
        <div class="table-wrap table-scroll">
          <table class="data-table">
            <thead><tr><th>Baris</th><th>NIM</th><th>Dicentang</th><th>Kriteria</th><th>Aplikasi</th><th>Isi</th></tr></thead>
            <tbody>
              ${rows.map(function (r) {
                return `<tr><td>Baris ${r.excelRow}</td><td><strong>${escapeHtml(r.nim)}</strong></td><td>${escapeHtml(r.declaredApps)}</td><td>${escapeHtml(r.criterion)}</td><td>${escapeHtml(r.alternative)}</td><td>${escapeHtml(r.rawValue)}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    const rows = cl.audit.excludedRatingCells;
    return `
      <div class="table-wrap table-scroll">
        <table class="data-table">
          <thead><tr><th>Baris</th><th>NIM</th><th>Aplikasi Dicentang</th><th>Dinilai (Ditolak)</th><th>Kriteria</th><th class="center">Skor</th></tr></thead>
          <tbody>
            ${rows.map(function (r) {
              return `<tr><td>Baris ${r.excelRow}</td><td><strong>${escapeHtml(r.nim)}</strong></td><td>${escapeHtml(r.declaredApps)}</td><td><span class="status-pill pill-amber"><span class="status-dot"></span>${escapeHtml(r.alternative)}</span></td><td>${escapeHtml(r.criterion)}</td><td class="center">${r.rawValue}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderValidRespondentsHtml(cl) {
    return `
      <div class="table-wrap table-scroll">
        <table class="data-table">
          <thead><tr><th>#</th><th>Baris</th><th>NIM</th><th>Frekuensi</th><th>Aplikasi Dipakai</th><th>Pairwise</th></tr></thead>
          <tbody>
            ${cl.validRespondents.map(function (r, idx) {
              return `<tr><td>${idx + 1}</td><td>Baris ${r.excelRow}</td><td><strong>${escapeHtml(r.nim)}</strong></td><td>${escapeHtml(r.freq)}</td><td>${escapeHtml(r.rawApps)}</td><td class="muted-small">[${r.pairwiseBipolar.join(', ')}]</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderIndividualCrHtml(indCR) {
    return `
      <div class="table-wrap table-scroll">
        <table class="data-table">
          <thead><tr><th>Baris</th><th>NIM</th><th>Frekuensi</th><th class="num">&lambda;max</th><th class="num">CI</th><th class="num">CR</th><th class="center">Status</th></tr></thead>
          <tbody>
            ${indCR.items.map(function (it) {
              return `<tr><td>Baris ${it.excelRow}</td><td><strong>${escapeHtml(it.nim)}</strong></td><td>${escapeHtml(it.freq)}</td><td class="num">${it.lambdaMax.toFixed(4)}</td><td class="num">${it.ci.toFixed(4)}</td><td class="num">${it.cr.toFixed(4)}</td><td class="center"><span class="status-pill ${it.isConsistent ? 'pill-green' : 'pill-amber'}"><span class="status-dot"></span>${it.isConsistent ? 'Konsisten' : 'CR > 0.10'}</span></td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function handleExcelFile(file) {
    IO.parseUploadedFile(file)
      .then(function (dataset) {
        if (State.criteria.length !== 5 || State.alternatives.length !== 3) {
          State.criteria = Preset.criteria.map(function (c) {
            return { id: c.id, name: c.name, description: c.description || '' };
          });
          State.alternatives = Preset.alternatives.map(function (a) {
            return { id: a.id, name: a.name };
          });
        }
        State.modelName = file.name.replace(/\.(xlsx|xls|csv)$/i, '');
        applyRawQuestionnaireData(dataset);
        State.altEvalMode = 'ratings';
        showToast(`Berhasil memuat ${dataset.fileName}: ${State.cleaning.summary.validRespondents} responden valid.`);
        renderApp();
      })
      .catch(function (err) {
        showToast(err.message || 'Gagal membaca file.', true);
      });
  }

  /* ==================== PAGE 7: EXPORT & JURNAL ==================== */
  function renderExportPage(container, snap) {
    const journalText = State.journalFormat === 'latex'
      ? IO.generateJournalLatex(snap)
      : IO.generateJournalMarkdown(snap);

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Export</h1>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Data &amp; Proyek</h2></div>
          <div class="btn-group">
            <button class="btn btn-primary btn-sm" id="btn-exp-xlsx">Laporan Excel (.xlsx)</button>
            <button class="btn btn-outline btn-sm" id="btn-exp-json">Simpan Proyek (.json)</button>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Grafik PNG (3x DPI)</h2></div>
          <div class="btn-group">
            <button class="btn btn-outline btn-sm" id="btn-exp-hier-png">Hierarki</button>
            <button class="btn btn-outline btn-sm" id="btn-exp-radar-png">Radar</button>
            <button class="btn btn-outline btn-sm" id="btn-exp-crit-png">Bobot</button>
            <button class="btn btn-outline btn-sm" id="btn-exp-synth-png">Kontribusi</button>
          </div>
          <div id="hidden-export-stage" style="position:absolute;left:-9999px;top:-9999px;visibility:hidden;"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Tabel Jurnal</h2>
          <div class="btn-group">
            <div class="tab-bar">
              <button class="tab-btn ${State.journalFormat === 'markdown' ? 'active' : ''}" id="btn-fmt-md">Markdown</button>
              <button class="tab-btn ${State.journalFormat === 'latex' ? 'active' : ''}" id="btn-fmt-tex">LaTeX</button>
            </div>
            <button class="btn btn-primary btn-sm" id="btn-copy-journal">Salin</button>
          </div>
        </div>
        <textarea class="code-preview" readonly id="journal-code-box">${escapeHtml(journalText)}</textarea>
      </div>
    `;

    document.getElementById('btn-exp-xlsx').addEventListener('click', function () {
      const mode = IO.exportExcelWorkbook(snap, 'AHP_Studio_Laporan_Lengkap');
      showToast(mode === 'xlsx' ? 'Laporan .xlsx (7 sheet) berhasil diunduh.' : 'Laporan SpreadsheetML .xls berhasil diunduh.');
    });
    document.getElementById('btn-exp-json').addEventListener('click', function () {
      document.getElementById('btn-save-json').click();
    });

    const stage = document.getElementById('hidden-export-stage');
    document.getElementById('btn-exp-hier-png').addEventListener('click', function () {
      Charts.renderHierarchyCanvas(stage, {
        goalLabel: State.goalLabel,
        criteriaNames: snap.criteriaNames,
        criteriaWeights: snap.critAhp.weights,
        altNames: snap.altNames,
        altNormals: snap.synth.normalsByIndex
      });
      IO.exportSvgAsPng(stage.querySelector('svg'), 'ahp-hierarki.png', 3);
    });
    document.getElementById('btn-exp-radar-png').addEventListener('click', function () {
      Charts.renderRadarProfileChart(stage, snap.criteriaNames, snap.altNames, snap.altLocalMatrix);
      IO.exportSvgAsPng(stage.querySelector('svg'), 'ahp-radar-profil.png', 3);
    });
    document.getElementById('btn-exp-crit-png').addEventListener('click', function () {
      Charts.renderCriteriaBarChart(stage, snap.criteriaNames, snap.critAhp.weights);
      IO.exportSvgAsPng(stage.querySelector('svg'), 'ahp-bobot-kriteria.png', 3);
    });
    document.getElementById('btn-exp-synth-png').addEventListener('click', function () {
      Charts.renderStackedContributionChart(stage, snap.synth, snap.criteriaNames);
      IO.exportSvgAsPng(stage.querySelector('svg'), 'ahp-synthesis-kontribusi.png', 3);
    });

    document.getElementById('btn-fmt-md').addEventListener('click', function () {
      State.journalFormat = 'markdown';
      renderApp();
    });
    document.getElementById('btn-fmt-tex').addEventListener('click', function () {
      State.journalFormat = 'latex';
      renderApp();
    });
    document.getElementById('btn-copy-journal').addEventListener('click', function () {
      const box = document.getElementById('journal-code-box');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(box.value).then(function () {
          showToast('Tabel berhasil disalin ke clipboard.');
        });
      } else {
        box.select();
        document.execCommand('copy');
        showToast('Tabel berhasil disalin ke clipboard.');
      }
    });
  }

  function bindSvgExportButtons(svgBtnId, pngBtnId, svgSelector, stem) {
    const svgBtn = document.getElementById(svgBtnId);
    const pngBtn = document.getElementById(pngBtnId);
    if (svgBtn) {
      svgBtn.addEventListener('click', function () {
        const svg = document.querySelector(svgSelector);
        if (svg) IO.exportSvgElement(svg, stem + '.svg');
      });
    }
    if (pngBtn) {
      pngBtn.addEventListener('click', function () {
        const svg = document.querySelector(svgSelector);
        if (svg) {
          IO.exportSvgAsPng(svg, stem + '.png', 3).catch(function (err) {
            showToast(err.message || 'Gagal mengunduh PNG.', true);
          });
        }
      });
    }
  }

  function bindGlobalEvents() {
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActivePage(btn.getAttribute('data-page'));
      });
    });

    document.getElementById('btn-toggle-sidebar').addEventListener('click', function () {
      document.getElementById('sidebar').classList.add('open');
    });
    document.getElementById('btn-close-sidebar').addEventListener('click', function () {
      document.getElementById('sidebar').classList.remove('open');
    });

    document.getElementById('topbar-model-input').addEventListener('change', function (e) {
      State.modelName = e.target.value.trim() || 'Model AHP';
      updateTopbar(getSnapshot());
    });

    document.getElementById('btn-quick-synthesize').addEventListener('click', function () {
      setActivePage('dashboard');
    });

    document.getElementById('btn-load-preset').addEventListener('click', function () {
      loadPresetModel();
      showToast('Data Kelompok 5 berhasil dimuat.');
      renderApp();
    });

    document.getElementById('btn-new-model').addEventListener('click', function () {
      createEmptyCustomModel();
      showToast('Model kosong siap disusun.');
      setActivePage('builder');
    });

    document.getElementById('btn-save-json').addEventListener('click', function () {
      const payload = {
        version: '2.1',
        modelName: State.modelName,
        goalLabel: State.goalLabel,
        clusterNames: State.clusterNames,
        criteria: State.criteria,
        alternatives: State.alternatives,
        altEvalMode: State.altEvalMode,
        criteriaMatrix: State.criteriaMatrix,
        ratingsMeans: State.ratingsMeans,
        altPairwiseMatrices: State.altPairwiseMatrices
      };
      IO.exportProjectJson(payload, 'ahp-studio-project.json');
      showToast('Proyek .json berhasil disimpan.');
    });

    document.getElementById('input-load-json').addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      IO.parseProjectJson(file)
        .then(function (parsed) {
          State.modelName = parsed.modelName || 'Proyek Dimuat';
          State.goalLabel = parsed.goalLabel || 'Goal';
          State.clusterNames = parsed.clusterNames || { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' };
          State.criteria = parsed.criteria;
          State.alternatives = parsed.alternatives;
          State.altEvalMode = parsed.altEvalMode || 'ratings';
          State.criteriaMatrix = cloneMatrix(parsed.criteriaMatrix);
          State.ratingsMeans = cloneMatrix(parsed.ratingsMeans);
          State.altPairwiseMatrices = (parsed.altPairwiseMatrices || []).map(cloneMatrix);
          State.sourceMeta = { fileName: file.name, sheetName: 'JSON', totalRows: 0 };
          State.cleaning = null;
          State.simWeights = null;
          showToast(`Proyek "${State.modelName}" berhasil dimuat.`);
          renderApp();
        })
        .catch(function (err) {
          showToast(err.message || 'Gagal memuat proyek.', true);
        });
      e.target.value = '';
    });

    window.addEventListener('resize', function () {
      if (State.activePage === 'builder') {
        requestAnimationFrame(drawClusterConnectors);
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && State.activePage === 'builder' && State.selectedNode !== null) {
        const tag = (document.activeElement && document.activeElement.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea') {
          document.activeElement.blur();
        }
        State.selectedNode = null;
        renderApp();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    loadPresetModel();
    bindGlobalEvents();
    renderApp();
  });
})(typeof window !== 'undefined' ? window : globalThis);
