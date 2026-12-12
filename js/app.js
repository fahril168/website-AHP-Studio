/* AHP Form Studio v2 — Multi-Questionnaire Manager (Google Forms Style CRUD) + Group AHP & Super Decisions Workspace */
(function (root) {
  'use strict';

  const Studio = root.AHPStudio || {};
  const Engine = Studio.Engine;
  const Charts = Studio.Charts;
  const IO = Studio.IO;
  const Preset = Studio.PresetData;
  const SheetsAPI = root.AHPSheetsAPI;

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

  const EDIT_ICON_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>';

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeIdentityMatrix(n) {
    return Array.from({ length: n }, function () {
      return new Array(n).fill(1);
    });
  }

  function cloneMatrix(mat) {
    return (mat || []).map(function (r) { return r.slice(); });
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

  /* ==================== DEFAULT PRESET FORM (KELOMPOK 5) ==================== */
  function buildKelompok5FormObject() {
    const sheetName = SheetsAPI ? SheetsAPI.DEFAULT_SHEET_NAME : 'Kelompok_5_Ojol_UHO_2024';
    const ratingPrompts = [
      'Seberapa terjangkau tarif dasarnya (sebelum promo)?',
      'Seberapa aman perjalanannya?',
      'Seberapa baik pelayanan drivernya?',
      'Seberapa cepat mendapat driver?',
      'Seberapa menarik promo dan diskonnya?'
    ];
    return {
      id: sheetName,
      sheetName: sheetName,
      title: Preset.modelName || 'Pemilihan Aplikasi Ojek Online (Kelompok 5)',
      description: 'Kuesioner penelitian Sistem Pendukung Keputusan metode AHP untuk menentukan aplikasi ojek online terbaik bagi Mahasiswa Teknik Informatika UHO Angkatan 2024.',
      goalLabel: Preset.goalLabel || 'Pemilihan Aplikasi Ojek Online Terbaik',
      status: 'open',
      strictMode: true,
      altEvalMode: 'ratings',
      clusterNames: { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' },
      profileQuestions: [
        {
          id: 'pq_target',
          label: Preset.headers[1] || 'Apakah kamu mahasiswa Teknik Informatika UHO angkatan 2024?',
          type: 'single_choice',
          options: ['Ya', 'Tidak'],
          required: true,
          role: 'target_filter',
          targetExpectedValue: 'Ya'
        },
        {
          id: 'pq_used',
          label: Preset.headers[2] || 'Aplikasi ojek online yang pernah kamu pakai di Kendari',
          type: 'used_alternatives',
          options: [],
          required: true,
          role: 'used_alternatives'
        },
        {
          id: 'pq_id',
          label: Preset.headers[3] || '3 digit terakhir NIM',
          type: 'short_text',
          placeholder: 'Contoh: 042',
          options: [],
          required: true,
          role: 'identifier'
        },
        {
          id: 'pq_freq',
          label: Preset.headers[4] || 'Seberapa sering kamu memakai ojek online dalam sebulan?',
          type: 'single_choice',
          options: ['1-2 kali', '3-5 kali', '6-10 kali', 'Lebih dari 10 kali'],
          required: true,
          role: 'demographic'
        }
      ],
      criteria: Preset.criteria.map(function (c, i) {
        return {
          id: c.id || ('C' + (i + 1)),
          name: c.name,
          description: c.description || '',
          ratingPrompt: ratingPrompts[i] || ('Seberapa baik ' + c.name + '?')
        };
      }),
      alternatives: Preset.alternatives.map(function (a, i) {
        return {
          id: a.id || ('A' + (i + 1)),
          name: a.name,
          description: ''
        };
      }),
      headers: Preset.headers.slice(),
      rawRows: deepClone(Preset.rawRows),
      createdAt: '2026-12-07T09:00:00.000Z',
      updatedAt: '2026-12-12T01:00:00.000Z'
    };
  }

  function buildBlankQuestionnaireObject(title, goalLabel, description) {
    const cleanTitle = String(title || 'Kuesioner Keputusan Baru').trim();
    const baseSlug = SheetsAPI ? SheetsAPI.sanitizeSheetName(cleanTitle) : cleanTitle.replace(/\s+/g, '_');
    const uniqueSheet = ensureUniqueSheetName(baseSlug);
    const nowIso = new Date().toISOString();

    const form = {
      id: uniqueSheet,
      sheetName: uniqueSheet,
      title: cleanTitle,
      description: String(description || 'Silakan isi kuesioner berikut sesuai pengalaman dan penilaian Anda.').trim(),
      goalLabel: String(goalLabel || cleanTitle).trim(),
      status: 'open',
      strictMode: true,
      altEvalMode: 'ratings',
      clusterNames: { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' },
      profileQuestions: [
        {
          id: 'pq_' + Date.now() + '_1',
          label: 'Nama / NIM / Inisial Responden',
          type: 'short_text',
          placeholder: 'Contoh: Andi / 042',
          options: [],
          required: true,
          role: 'identifier'
        },
        {
          id: 'pq_' + Date.now() + '_2',
          label: 'Apakah Anda termasuk responden target penelitian ini?',
          type: 'single_choice',
          options: ['Ya', 'Tidak'],
          required: true,
          role: 'target_filter',
          targetExpectedValue: 'Ya'
        },
        {
          id: 'pq_' + Date.now() + '_3',
          label: 'Alternatif mana saja yang pernah Anda gunakan?',
          type: 'used_alternatives',
          options: [],
          required: true,
          role: 'used_alternatives'
        }
      ],
      criteria: [
        { id: 'C1', name: 'Biaya', description: 'Keterjangkauan harga atau efisiensi biaya.', ratingPrompt: 'Seberapa baik dari segi Biaya?' },
        { id: 'C2', name: 'Kualitas', description: 'Mutu layanan atau produk secara keseluruhan.', ratingPrompt: 'Seberapa baik dari segi Kualitas?' },
        { id: 'C3', name: 'Kemudahan', description: 'Kemudahan akses dan kecepatan penggunaan.', ratingPrompt: 'Seberapa baik dari segi Kemudahan?' }
      ],
      alternatives: [
        { id: 'A1', name: 'Alternatif A', description: '' },
        { id: 'A2', name: 'Alternatif B', description: '' },
        { id: 'A3', name: 'Alternatif C', description: '' }
      ],
      headers: [],
      rawRows: [],
      createdAt: nowIso,
      updatedAt: nowIso
    };
    form.headers = SheetsAPI ? SheetsAPI.buildHeadersFromForm(form) : [];
    return form;
  }

  /* ==================== GLOBAL APPLICATION STATE ==================== */
  const State = {
    // Top-level routing: 'home' | 'workspace' | 'respondent'
    viewMode: 'home',
    forms: [],
    activeFormId: '',

    // Home filters
    homeSearch: '',
    homeStatusFilter: 'all', // 'all' | 'open' | 'closed'

    // Active Questionnaire Workspace mirror (for seamless AHP pages)
    activePage: 'dashboard', // 'form-builder' | 'responses' | 'dashboard' | 'builder' | 'pairwise' | 'sensitivity' | 'supermatrix' | 'export'
    modelName: '',
    description: '',
    goalLabel: '',
    status: 'open',
    strictMode: true,
    profileQuestions: [],
    criteria: [],
    alternatives: [],
    rawRows: [],
    headers: [],
    activeSheetName: '',
    sourceMeta: null,
    cleaning: null,
    criteriaMatrix: [],
    altEvalMode: 'ratings',
    ratingsMeans: [],
    strictCounts: null,
    altPairwiseMatrices: [],

    // Builder inline state
    selectedNode: null,
    editingTarget: null,
    clusterNames: { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' },

    // Pairwise calculator state
    compareTarget: 'goal',
    pairwiseInputTab: 'matrix',
    activePair: [0, 1],

    // Charts & Supermatrix & Sensitivity & Export tabs
    dashChartTab: 'radar',
    supermatrixTab: 'unweighted',
    sensCriterionIdx: 0,
    simWeights: null,
    journalFormat: 'markdown',

    // Responses CRUD page state
    responsesSubTab: 'crud', // 'crud' | 'summary' | 'audit' | 'import'
    respSearch: '',
    respFilter: 'all', // 'all' | 'valid' | 'nontarget'
    auditTab: 'ratings',

    // Cloud Google Sheets & Security
    gsUrl: SheetsAPI ? SheetsAPI.getStoredUrl() : '',
    gsBusy: false,
    respondentLocked: false,
    questionnaireSubmitted: false,
    qForm: null
  };

  function ensureUniqueSheetName(baseSlug, ignoreFormId) {
    let candidate = (SheetsAPI ? SheetsAPI.sanitizeSheetName(baseSlug) : baseSlug) || 'Kuesioner';
    let suffix = 2;
    while (State.forms.some(function (f) { return f.sheetName === candidate && f.id !== ignoreFormId; })) {
      candidate = ((SheetsAPI ? SheetsAPI.sanitizeSheetName(baseSlug) : baseSlug).slice(0, 82)) + '_' + suffix;
      suffix++;
    }
    return candidate;
  }

  /* ==================== STORE <-> WORKSPACE SYNC ==================== */
  function initFormsStore() {
    const stored = SheetsAPI ? SheetsAPI.loadStoredForms() : null;
    if (stored && stored.length > 0) {
      State.forms = stored.map(normalizeFormObject);
    } else {
      State.forms = [buildKelompok5FormObject()];
      saveAllFormsToLocal();
    }
    if (!State.activeFormId || !findFormById(State.activeFormId)) {
      State.activeFormId = State.forms[0].id;
    }
    loadFormIntoWorkspace(State.activeFormId);
  }

  function normalizeFormObject(f) {
    const sheetName = (SheetsAPI ? SheetsAPI.sanitizeSheetName(f.sheetName || f.id || f.title) : (f.sheetName || 'Kuesioner'));
    const pqs = Array.isArray(f.profileQuestions) && f.profileQuestions.length > 0
      ? f.profileQuestions
      : deepClone(Engine.DEFAULT_PROFILE_QUESTIONS);
    const crit = Array.isArray(f.criteria) && f.criteria.length >= 2
      ? f.criteria.map(function (c, i) {
          return {
            id: c.id || ('C' + (i + 1)),
            name: c.name || ('Kriteria ' + (i + 1)),
            description: c.description || '',
            ratingPrompt: c.ratingPrompt || ('Seberapa baik ' + (c.name || ('Kriteria ' + (i + 1))) + '?')
          };
        })
      : [
          { id: 'C1', name: 'Kriteria 1', description: '', ratingPrompt: 'Penilaian Kriteria 1' },
          { id: 'C2', name: 'Kriteria 2', description: '', ratingPrompt: 'Penilaian Kriteria 2' }
        ];
    const alts = Array.isArray(f.alternatives) && f.alternatives.length >= 2
      ? f.alternatives.map(function (a, i) {
          return {
            id: a.id || ('A' + (i + 1)),
            name: a.name || ('Alternatif ' + (i + 1)),
            description: a.description || ''
          };
        })
      : [
          { id: 'A1', name: 'Alternatif 1', description: '' },
          { id: 'A2', name: 'Alternatif 2', description: '' }
        ];

    const out = {
      id: sheetName,
      sheetName: sheetName,
      title: f.title || f.modelName || sheetName,
      description: f.description !== undefined ? f.description : '',
      goalLabel: f.goalLabel || f.title || sheetName,
      status: f.status === 'closed' ? 'closed' : 'open',
      strictMode: f.strictMode !== undefined ? Boolean(f.strictMode) : true,
      altEvalMode: f.altEvalMode === 'pairwise' ? 'pairwise' : 'ratings',
      clusterNames: f.clusterNames || { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' },
      profileQuestions: pqs,
      criteria: crit,
      alternatives: alts,
      headers: Array.isArray(f.headers) && f.headers.length ? f.headers : [],
      rawRows: Array.isArray(f.rawRows) ? f.rawRows : [],
      manualCriteriaMatrix: Array.isArray(f.manualCriteriaMatrix) ? f.manualCriteriaMatrix : null,
      manualRatingsMeans: Array.isArray(f.manualRatingsMeans) ? f.manualRatingsMeans : null,
      manualAltPairwise: Array.isArray(f.manualAltPairwise) ? f.manualAltPairwise : null,
      createdAt: f.createdAt || new Date().toISOString(),
      updatedAt: f.updatedAt || new Date().toISOString()
    };
    if (!out.headers.length && SheetsAPI) {
      out.headers = SheetsAPI.buildHeadersFromForm(out);
    }
    return out;
  }

  function findFormById(id) {
    for (let i = 0; i < State.forms.length; i++) {
      if (State.forms[i].id === id || State.forms[i].sheetName === id) return State.forms[i];
    }
    return null;
  }

  function saveAllFormsToLocal() {
    if (SheetsAPI) {
      SheetsAPI.saveStoredForms(State.forms);
    }
  }

  function persistWorkspaceToActiveForm() {
    const form = findFormById(State.activeFormId);
    if (!form) return;
    form.title = State.modelName;
    form.description = State.description;
    form.goalLabel = State.goalLabel;
    form.status = State.status;
    form.strictMode = State.strictMode;
    form.altEvalMode = State.altEvalMode;
    form.clusterNames = deepClone(State.clusterNames);
    form.profileQuestions = deepClone(State.profileQuestions);
    form.criteria = deepClone(State.criteria);
    form.alternatives = deepClone(State.alternatives);
    form.headers = SheetsAPI ? SheetsAPI.buildHeadersFromForm(form) : State.headers.slice();
    State.headers = form.headers.slice();
    form.rawRows = deepClone(State.rawRows);
    form.manualCriteriaMatrix = cloneMatrix(State.criteriaMatrix);
    form.manualRatingsMeans = cloneMatrix(State.ratingsMeans);
    form.manualAltPairwise = (State.altPairwiseMatrices || []).map(cloneMatrix);
    form.updatedAt = new Date().toISOString();
    saveAllFormsToLocal();
  }

  function loadFormIntoWorkspace(formId) {
    const form = findFormById(formId) || State.forms[0];
    if (!form) return;
    State.activeFormId = form.id;
    State.activeSheetName = form.sheetName;
    State.modelName = form.title;
    State.description = form.description || '';
    State.goalLabel = form.goalLabel;
    State.status = form.status || 'open';
    State.strictMode = form.strictMode !== undefined ? Boolean(form.strictMode) : true;
    State.altEvalMode = form.altEvalMode || 'ratings';
    State.clusterNames = deepClone(form.clusterNames || { goal: 'goal', criteria: 'kriteria', alternatives: 'alternatives' });
    State.profileQuestions = deepClone(form.profileQuestions);
    State.criteria = deepClone(form.criteria);
    State.alternatives = deepClone(form.alternatives);
    State.headers = (SheetsAPI ? SheetsAPI.buildHeadersFromForm(form) : form.headers).slice();
    State.rawRows = deepClone(form.rawRows || []);

    recomputeAhpFromWorkspaceRows(form);

    State.selectedNode = null;
    State.editingTarget = null;
    State.compareTarget = 'goal';
    State.activePair = [0, 1];
    State.sensCriterionIdx = 0;
    State.simWeights = null;
    State.questionnaireSubmitted = false;
    State.qForm = buildDefaultQForm();
  }

  function recomputeAhpFromWorkspaceRows(optionalSavedForm) {
    const critNames = State.criteria.map(function (c) { return c.name; });
    const altNames = State.alternatives.map(function (a) { return a.name; });
    const cleaned = Engine.cleanQuestionnaireData(State.rawRows, critNames, altNames, {
      profileQuestions: State.profileQuestions,
      strictMode: State.strictMode
    });

    State.sourceMeta = {
      fileName: State.gsUrl ? 'Google Sheets + Lokal' : 'Kuesioner Aplikasi',
      sheetName: State.activeSheetName,
      totalRows: State.rawRows.length
    };
    State.cleaning = cleaned;

    if (cleaned.validRespondents.length > 0) {
      State.criteriaMatrix = Engine.aggregatePairwiseAIJ(cleaned.validRespondents, critNames.length);
      State.ratingsMeans = cleaned.strictMeans.map(function (r) { return r.slice(); });
      State.strictCounts = cleaned.strictCounts.map(function (r) { return r.slice(); });
      State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(cleaned.strictMeans);
    } else {
      const f = optionalSavedForm || findFormById(State.activeFormId);
      const nC = critNames.length;
      const nA = altNames.length;
      if (f && Array.isArray(f.manualCriteriaMatrix) && f.manualCriteriaMatrix.length === nC) {
        State.criteriaMatrix = cloneMatrix(f.manualCriteriaMatrix);
      } else {
        State.criteriaMatrix = makeIdentityMatrix(nC);
      }
      if (f && Array.isArray(f.manualRatingsMeans) && f.manualRatingsMeans.length === nC && (f.manualRatingsMeans[0] || []).length === nA) {
        State.ratingsMeans = cloneMatrix(f.manualRatingsMeans);
      } else {
        State.ratingsMeans = Array.from({ length: nC }, function () { return new Array(nA).fill(3.5); });
      }
      State.strictCounts = cleaned.strictCounts.map(function (r) { return r.slice(); });
      if (f && Array.isArray(f.manualAltPairwise) && f.manualAltPairwise.length === nC) {
        State.altPairwiseMatrices = f.manualAltPairwise.map(cloneMatrix);
      } else {
        State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
      }
    }
    State.simWeights = null;
  }

  function computeFormQuickSummary(form) {
    const critNames = form.criteria.map(function (c) { return c.name; });
    const altNames = form.alternatives.map(function (a) { return a.name; });
    const cleaned = Engine.cleanQuestionnaireData(form.rawRows || [], critNames, altNames, {
      profileQuestions: form.profileQuestions,
      strictMode: form.strictMode
    });
    const critMat = cleaned.validRespondents.length > 0
      ? Engine.aggregatePairwiseAIJ(cleaned.validRespondents, critNames.length)
      : (Array.isArray(form.manualCriteriaMatrix) && form.manualCriteriaMatrix.length === critNames.length
          ? form.manualCriteriaMatrix
          : makeIdentityMatrix(critNames.length));
    const rMeans = cleaned.validRespondents.length > 0
      ? cleaned.strictMeans
      : (Array.isArray(form.manualRatingsMeans) && form.manualRatingsMeans.length === critNames.length
          ? form.manualRatingsMeans
          : Array.from({ length: critNames.length }, function () { return new Array(altNames.length).fill(3.5); }));
    const critAhp = Engine.computeEigenvectorAHP(critMat);
    const altRes = Engine.computeAlternativePriorities({
      altEvalMode: form.altEvalMode || 'ratings',
      nCriteria: critNames.length,
      nAlternatives: altNames.length,
      ratingsMeans: rMeans,
      altPairwiseMatrices: form.manualAltPairwise || Engine.ratingsToPairwiseMatrices(rMeans),
      maxRatingScale: 5
    });
    const synth = Engine.synthesize(critAhp.weights, altRes.localMatrix, altNames, rMeans, 5);
    return {
      validRespondents: cleaned.summary.validRespondents,
      totalNonEmpty: cleaned.summary.nonEmptyRows,
      cr: critAhp.cr,
      isConsistent: critAhp.isConsistent,
      winner: synth.items[0] || null
    };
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

  /* ==================== UI SHELL, TOAST & MODAL ==================== */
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

  function openModal(innerHtml, onMount) {
    const overlay = document.getElementById('modal-overlay');
    const card = document.getElementById('modal-card');
    if (!overlay || !card) return;
    card.innerHTML = innerHtml;
    overlay.hidden = false;
    if (typeof onMount === 'function') onMount(card, closeModal);
  }

  function closeModal() {
    const overlay = document.getElementById('modal-overlay');
    if (overlay) overlay.hidden = true;
  }

  function setSidebarOpen(isOpen) {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (sidebar) sidebar.classList.toggle('open', isOpen);
    if (backdrop) backdrop.classList.toggle('open', isOpen);
    document.body.classList.toggle('drawer-open', isOpen);
  }

  function setActivePage(page) {
    State.viewMode = 'workspace';
    State.activePage = page;
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    renderApp();
  }

  function getEntryType() {
    if (typeof document !== 'undefined' && document.body) {
      return document.body.getAttribute('data-entry') || 'home';
    }
    return 'home';
  }

  function buildRelativePageUrl(filename, paramsObj) {
    const cur = window.location.href.split('?')[0].split('#')[0];
    const dir = cur.replace(/[^/\\]+$/, '');
    const params = new URLSearchParams();
    Object.keys(paramsObj || {}).forEach(function (k) {
      if (paramsObj[k] !== undefined && paramsObj[k] !== null && paramsObj[k] !== '') {
        params.set(k, String(paramsObj[k]));
      }
    });
    const qs = params.toString();
    return dir + filename + (qs ? ('?' + qs) : '');
  }

  function goHome() {
    persistWorkspaceToActiveForm();
    if (getEntryType() !== 'home') {
      window.location.href = buildRelativePageUrl('index.html', {});
      return;
    }
    State.viewMode = 'home';
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    renderApp();
  }

  function openFormWorkspace(formId, targetPage) {
    if (SheetsAPI) SheetsAPI.setActiveFormId(formId);
    if (getEntryType() !== 'workspace') {
      window.location.href = buildRelativePageUrl('workspace.html', {
        id: formId,
        page: targetPage || 'dashboard'
      });
      return;
    }
    loadFormIntoWorkspace(formId);
    State.viewMode = 'workspace';
    State.activePage = targetPage || 'dashboard';
    window.scrollTo({ top: 0, behavior: 'auto' });
    renderApp();
  }

  function openRespondentPreview(formId) {
    persistWorkspaceToActiveForm();
    if (SheetsAPI) SheetsAPI.setActiveFormId(formId);
    window.location.href = buildRelativePageUrl('form.html', {
      q: formId,
      admin: '1'
    });
  }

  function updateTopbar(snap) {
    const isHome = State.viewMode === 'home';
    const homeBrand = document.getElementById('home-brand-bar');
    const searchWrap = document.getElementById('topbar-search-wrap');
    const quickSynthBtn = document.getElementById('btn-quick-synthesize');
    const cloudBtn = document.getElementById('btn-open-cloud-modal');

    if (homeBrand) homeBrand.hidden = !isHome;
    if (searchWrap) searchWrap.hidden = isHome;
    if (quickSynthBtn) quickSynthBtn.hidden = isHome;
    if (cloudBtn) {
      const hasPin = SheetsAPI && Boolean(SheetsAPI.getAdminPin());
      cloudBtn.textContent = (State.gsUrl ? 'Cloud: Aktif' : 'Cloud: Lokal') + (hasPin ? ' 🔒' : '');
    }

    const modelInput = document.getElementById('topbar-model-input');
    if (modelInput && document.activeElement !== modelInput) {
      modelInput.value = State.modelName;
    }

    const respBadge = document.getElementById('nav-badge-resp');
    if (respBadge) {
      const cnt = snap && snap.cleaning ? snap.cleaning.summary.validRespondents : 0;
      respBadge.textContent = String(cnt);
    }

    const badgesEl = document.getElementById('topbar-badges');
    if (badgesEl) {
      badgesEl.innerHTML = '';
    }
  }

  function renderApp() {
    const isResp = State.viewMode === 'respondent';
    const isUnlocked = !SheetsAPI || SheetsAPI.isSessionUnlocked();
    const isPinLocked = !isResp && !isUnlocked;

    document.body.classList.toggle('respondent-mode', isResp);
    document.body.classList.toggle('home-mode', !isResp && !isPinLocked && State.viewMode === 'home');
    document.body.classList.toggle('pin-locked', isPinLocked);

    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', State.viewMode === 'workspace' && btn.getAttribute('data-page') === State.activePage);
    });

    const container = document.getElementById('page-content');
    if (!container) return;

    if (isPinLocked) {
      renderPinLockScreen(container);
      return;
    }

    if (isResp) {
      const snapResp = getSnapshot();
      renderPublicRespondentPage(container, snapResp);
      return;
    }

    if (State.viewMode === 'home') {
      updateTopbar(null);
      renderFormsHomePage(container);
      return;
    }

    const snap = getSnapshot();
    updateTopbar(snap);

    switch (State.activePage) {
      case 'form-builder':
        renderFormBuilderPage(container, snap);
        break;
      case 'responses':
        renderResponsesCrudPage(container, snap);
        break;
      case 'dashboard':
        renderDashboardPage(container, snap);
        break;
      case 'builder':
        renderModelBuilderPage(container, snap);
        break;
      case 'pairwise':
        renderPairwisePage(container, snap);
        break;
      case 'sensitivity':
        renderSensitivityPage(container, snap);
        break;
      case 'supermatrix':
        renderSupermatrixPage(container, snap);
        break;
      case 'export':
        renderExportPage(container, snap);
        break;
      default:
        renderDashboardPage(container, snap);
    }
  }

  /* ==================== ADMIN PIN LOCK SCREEN ==================== */
  function renderPinLockScreen(container) {
    container.innerHTML = `
      <div class="card pin-lock-card">
        <div style="width:48px;height:48px;border-radius:12px;background:#111315;color:#ffffff;display:inline-flex;align-items:center;justify-content:center;font-size:20px;margin-bottom:12px;">🔒</div>
        <h1 class="page-title" style="margin-bottom:6px;">Halaman Admin Terkunci</h1>
        <p class="muted-small" style="margin-bottom:16px;">Masukkan PIN Admin untuk mengelola kuesioner dan melihat hasil analisis AHP.</p>
        <form id="form-unlock-pin">
          <input type="password" class="input" id="input-unlock-pin" placeholder="Masukkan PIN Admin..." autofocus style="text-align:center;margin-bottom:12px;" />
          <button type="submit" class="btn btn-primary" style="width:100%;justify-content:center;">Buka Halaman Admin</button>
        </form>
      </div>
    `;
    document.getElementById('form-unlock-pin').addEventListener('submit', function (e) {
      e.preventDefault();
      const val = document.getElementById('input-unlock-pin').value;
      if (SheetsAPI && SheetsAPI.unlockSessionWithPin(val)) {
        showToast('Akses Admin dibuka.');
        renderApp();
      } else {
        showToast('PIN Admin salah.', true);
      }
    });
  }

  /* ==================== LEVEL 1: HOME — DAFTAR & CRUD KUESIONER ==================== */
  function renderFormsHomePage(container) {
    const summaries = State.forms.map(function (f) {
      return { form: f, sum: computeFormQuickSummary(f) };
    });

    const totalValidAll = summaries.reduce(function (acc, x) { return acc + x.sum.validRespondents; }, 0);
    const openCount = State.forms.filter(function (f) { return f.status !== 'closed'; }).length;

    const qLower = State.homeSearch.trim().toLowerCase();
    const filtered = summaries.filter(function (item) {
      if (State.homeStatusFilter === 'open' && item.form.status === 'closed') return false;
      if (State.homeStatusFilter === 'closed' && item.form.status !== 'closed') return false;
      if (qLower) {
        const hay = (item.form.title + ' ' + item.form.goalLabel + ' ' + item.form.description).toLowerCase();
        if (hay.indexOf(qLower) === -1) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Daftar Kuesioner AHP</h1>
          <div class="muted-small" style="margin-top:2px;">Buat, kelola, bagikan link kuesioner, dan lihat hasil analisis AHP masing-masing kuesioner secara otomatis.</div>
        </div>
        <div class="btn-group">
          ${State.gsUrl ? `<button class="btn btn-outline btn-sm" id="btn-home-sync-all" ${State.gsBusy ? 'disabled' : ''}>${State.gsBusy ? 'Sinkronisasi...' : 'Sinkronkan Google Sheets'}</button>` : ''}
          <button class="btn btn-emerald btn-sm" id="btn-home-create-form">+ Buat Kuesioner Baru</button>
        </div>
      </div>

      <div class="kpi-grid-4">
        <div class="kpi-pastel kpi-periwinkle">
          <div class="kpi-label">Total Kuesioner</div>
          <div class="kpi-value">${State.forms.length}</div>
          <div class="kpi-foot"><span class="kpi-pill neutral">${openCount} Dibuka</span><span class="kpi-meta-right">${State.forms.length - openCount} Ditutup</span></div>
        </div>
        <div class="kpi-pastel kpi-mint">
          <div class="kpi-label">Total Responden Valid</div>
          <div class="kpi-value">${totalValidAll}</div>
          <div class="kpi-foot"><span class="kpi-pill up">&#9650; Otomatis</span><span class="kpi-meta-right">Semua Kuesioner</span></div>
        </div>
        <div class="kpi-pastel kpi-aqua">
          <div class="kpi-label">Penyimpanan Data</div>
          <div class="kpi-value" style="font-size:19px;">${State.gsUrl ? 'Google Sheets' : 'Browser Lokal'}</div>
          <div class="kpi-foot"><span class="kpi-pill ${State.gsUrl ? 'up' : 'neutral'}">${State.gsUrl ? 'Multi-Tab Sync' : 'localStorage'}</span><span class="kpi-meta-right" style="cursor:pointer;text-decoration:underline;" id="kpi-open-cloud">Atur Cloud</span></div>
        </div>
        <div class="kpi-pastel kpi-peach">
          <div class="kpi-label">Keamanan Admin</div>
          <div class="kpi-value" style="font-size:19px;">${SheetsAPI && SheetsAPI.getAdminPin() ? 'PIN Aktif' : 'Terbuka'}</div>
          <div class="kpi-foot"><span class="kpi-pill neutral">${SheetsAPI && SheetsAPI.getAdminPin() ? 'Terlindungi' : 'Tanpa PIN'}</span><span class="kpi-meta-right" style="cursor:pointer;text-decoration:underline;" id="kpi-open-pin">Ubah PIN</span></div>
        </div>
      </div>

      <div class="forms-toolbar">
        <div class="tab-bar">
          <button class="tab-btn ${State.homeStatusFilter === 'all' ? 'active' : ''}" data-home-filter="all">Semua (${State.forms.length})</button>
          <button class="tab-btn ${State.homeStatusFilter === 'open' ? 'active' : ''}" data-home-filter="open">Dibuka (${openCount})</button>
          <button class="tab-btn ${State.homeStatusFilter === 'closed' ? 'active' : ''}" data-home-filter="closed">Ditutup (${State.forms.length - openCount})</button>
        </div>
        <div class="forms-search-row">
          <input type="text" class="input input-compact" id="input-home-search" value="${escapeHtml(State.homeSearch)}" placeholder="Cari judul kuesioner..." />
          <button class="btn btn-outline btn-xs" id="btn-restore-k5" title="Pulihkan data bawaan Kelompok 5">Reset Kelompok 5</button>
        </div>
      </div>

      ${filtered.length === 0 ? `
        <div class="card" style="text-align:center;padding:36px 20px;">
          <div style="font-weight:700;font-size:16px;margin-bottom:6px;">Belum ada kuesioner yang cocok</div>
          <div class="muted-small" style="margin-bottom:14px;">Klik tombol <strong>+ Buat Kuesioner Baru</strong> untuk membuat kuesioner AHP seperti Google Form.</div>
          <button class="btn btn-emerald btn-sm" id="btn-empty-create">+ Buat Kuesioner Baru</button>
        </div>
      ` : `
        <div class="forms-grid">
          ${filtered.map(function (item) {
            const f = item.form;
            const s = item.sum;
            const isOpen = f.status !== 'closed';
            return `
              <div class="form-card">
                <div class="form-card-accent ${isOpen ? '' : 'closed'}"></div>
                <div class="form-card-body">
                  <div class="form-card-top">
                    <div class="form-card-title btn-card-open-dash" data-id="${escapeHtml(f.id)}">${escapeHtml(f.title)}</div>
                    <button type="button" class="status-pill ${isOpen ? 'pill-green' : 'pill-amber'} btn-card-toggle-status" data-id="${escapeHtml(f.id)}" style="cursor:pointer;border:none;" title="Klik untuk Buka/Tutup Kuesioner">
                      <span class="status-dot"></span>${isOpen ? 'Dibuka' : 'Ditutup'}
                    </button>
                  </div>
                  <div class="form-card-desc">${escapeHtml(f.description || ('Goal: ' + f.goalLabel))}</div>
                  <div class="muted-small">Tab Sheet: <code>${escapeHtml(f.sheetName)}</code></div>
                  <div class="form-card-metrics">
                    <span class="form-metric-chip">${f.criteria.length} Kriteria &bull; ${f.alternatives.length} Alternatif</span>
                    <span class="form-metric-chip"><strong>${s.validRespondents}</strong> Responden</span>
                    <span class="form-metric-chip">CR ${s.cr.toFixed(4)}</span>
                    ${s.winner ? `<span class="form-metric-chip winner">#1 ${escapeHtml(s.winner.name)} (${(s.winner.normal * 100).toFixed(1)}%)</span>` : ''}
                  </div>
                </div>
                <div class="form-card-footer">
                  <div class="btn-group">
                    <button class="btn btn-primary btn-xs btn-card-open-dash" data-id="${escapeHtml(f.id)}">Hasil AHP</button>
                    <button class="btn btn-outline btn-xs btn-card-open-builder" data-id="${escapeHtml(f.id)}">Edit Form</button>
                    <button class="btn btn-outline btn-xs btn-card-open-resp" data-id="${escapeHtml(f.id)}">Jawaban (${s.totalNonEmpty})</button>
                  </div>
                  <div class="btn-group">
                    <button class="btn btn-outline btn-xs btn-card-preview" data-id="${escapeHtml(f.id)}" title="Isi / Preview Form">Form</button>
                    <button class="btn btn-outline btn-xs btn-card-copy" data-id="${escapeHtml(f.id)}" title="Salin Link Responden">Link</button>
                    <button class="btn btn-outline btn-xs btn-card-dup" data-id="${escapeHtml(f.id)}" title="Duplikat Kuesioner">Duplikat</button>
                    <button class="btn btn-outline btn-xs btn-card-del" data-id="${escapeHtml(f.id)}" style="color:#dc2626;" title="Hapus Kuesioner">&times;</button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    // Events on Home
    const createBtn = document.getElementById('btn-home-create-form');
    if (createBtn) createBtn.addEventListener('click', openCreateFormModal);
    const emptyCreateBtn = document.getElementById('btn-empty-create');
    if (emptyCreateBtn) emptyCreateBtn.addEventListener('click', openCreateFormModal);

    const syncAllBtn = document.getElementById('btn-home-sync-all');
    if (syncAllBtn) syncAllBtn.addEventListener('click', pullAllFormsFromCloud);

    document.getElementById('kpi-open-cloud').addEventListener('click', openCloudAndPinModal);
    document.getElementById('kpi-open-pin').addEventListener('click', openCloudAndPinModal);

    document.querySelectorAll('[data-home-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.homeStatusFilter = btn.getAttribute('data-home-filter');
        renderApp();
      });
    });

    const searchInp = document.getElementById('input-home-search');
    if (searchInp) {
      searchInp.addEventListener('input', function (e) {
        State.homeSearch = e.target.value;
        renderApp();
        const el = document.getElementById('input-home-search');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    }

    document.getElementById('btn-restore-k5').addEventListener('click', function () {
      if (!window.confirm('Pulihkan kuesioner bawaan Kelompok 5 (55 responden valid)?')) return;
      const k5 = buildKelompok5FormObject();
      const idx = State.forms.findIndex(function (f) { return f.id === k5.id; });
      if (idx >= 0) State.forms[idx] = k5;
      else State.forms.unshift(k5);
      saveAllFormsToLocal();
      loadFormIntoWorkspace(k5.id);
      State.viewMode = 'home';
      showToast('Kuesioner Kelompok 5 berhasil dipulihkan.');
      renderApp();
    });

    container.querySelectorAll('.btn-card-open-dash').forEach(function (el) {
      el.addEventListener('click', function () {
        openFormWorkspace(el.getAttribute('data-id'), 'dashboard');
      });
    });
    container.querySelectorAll('.btn-card-open-builder').forEach(function (el) {
      el.addEventListener('click', function () {
        openFormWorkspace(el.getAttribute('data-id'), 'form-builder');
      });
    });
    container.querySelectorAll('.btn-card-open-resp').forEach(function (el) {
      el.addEventListener('click', function () {
        openFormWorkspace(el.getAttribute('data-id'), 'responses');
      });
    });
    container.querySelectorAll('.btn-card-preview').forEach(function (el) {
      el.addEventListener('click', function () {
        openRespondentPreview(el.getAttribute('data-id'));
      });
    });
    container.querySelectorAll('.btn-card-copy').forEach(function (el) {
      el.addEventListener('click', function () {
        const f = findFormById(el.getAttribute('data-id'));
        if (f) copyShareUrlForForm(f.sheetName);
      });
    });
    container.querySelectorAll('.btn-card-toggle-status').forEach(function (el) {
      el.addEventListener('click', async function () {
        const f = findFormById(el.getAttribute('data-id'));
        if (!f) return;
        f.status = f.status === 'closed' ? 'open' : 'closed';
        f.updatedAt = new Date().toISOString();
        if (State.activeFormId === f.id) State.status = f.status;
        saveAllFormsToLocal();
        renderApp();
        if (State.gsUrl && SheetsAPI) {
          try {
            await SheetsAPI.saveForm(State.gsUrl, {
              sheetName: f.sheetName,
              headers: f.headers,
              formConfig: stripRowsFromFormConfig(f),
              replaceRows: false
            });
          } catch (e) {}
        }
        showToast('Status "' + f.title + '" diubah menjadi ' + (f.status === 'open' ? 'Dibuka.' : 'Ditutup.'));
      });
    });
    container.querySelectorAll('.btn-card-dup').forEach(function (el) {
      el.addEventListener('click', async function () {
        const src = findFormById(el.getAttribute('data-id'));
        if (!src) return;
        const copy = deepClone(src);
        copy.title = src.title + ' (Salinan)';
        copy.sheetName = ensureUniqueSheetName(copy.title);
        copy.id = copy.sheetName;
        copy.rawRows = [];
        copy.createdAt = new Date().toISOString();
        copy.updatedAt = copy.createdAt;
        State.forms.unshift(copy);
        saveAllFormsToLocal();
        if (State.gsUrl && SheetsAPI) {
          try {
            await SheetsAPI.saveForm(State.gsUrl, {
              sheetName: copy.sheetName,
              headers: copy.headers,
              rows: [],
              formConfig: stripRowsFromFormConfig(copy),
              replaceRows: true
            });
          } catch (e) {}
        }
        showToast('Kuesioner berhasil diduplikasi sebagai "' + copy.title + '".');
        renderApp();
      });
    });
    container.querySelectorAll('.btn-card-del').forEach(function (el) {
      el.addEventListener('click', async function () {
        const id = el.getAttribute('data-id');
        const f = findFormById(id);
        if (!f) return;
        if (State.forms.length <= 1) {
          showToast('Minimal harus ada 1 kuesioner di dalam aplikasi.', true);
          return;
        }
        if (!window.confirm('Hapus kuesioner "' + f.title + '" beserta seluruh data jawabannya?')) return;
        State.forms = State.forms.filter(function (x) { return x.id !== id; });
        if (State.activeFormId === id) {
          loadFormIntoWorkspace(State.forms[0].id);
          State.viewMode = 'home';
        }
        saveAllFormsToLocal();
        renderApp();
        if (State.gsUrl && SheetsAPI) {
          try {
            await SheetsAPI.deleteForm(State.gsUrl, f.sheetName);
            showToast('Kuesioner & tab "' + f.sheetName + '" di Google Sheets dihapus.');
            return;
          } catch (err) {
            showToast('Dihapus lokal (gagal hapus tab Google Sheets: ' + err.message + ').', true);
            return;
          }
        }
        showToast('Kuesioner "' + f.title + '" dihapus.');
      });
    });
  }

  function stripRowsFromFormConfig(f) {
    return {
      id: f.sheetName,
      sheetName: f.sheetName,
      title: f.title,
      description: f.description,
      goalLabel: f.goalLabel,
      status: f.status,
      strictMode: f.strictMode,
      altEvalMode: f.altEvalMode,
      clusterNames: f.clusterNames,
      profileQuestions: f.profileQuestions,
      criteria: f.criteria,
      alternatives: f.alternatives,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt
    };
  }

  function openCreateFormModal() {
    const html = `
      <div class="card-header" style="margin-bottom:14px;">
        <h2 class="card-title">Buat Kuesioner AHP Baru</h2>
        <button type="button" class="btn btn-outline btn-xs" id="modal-close-btn">&times;</button>
      </div>
      <form id="form-modal-create-q">
        <div style="margin-bottom:12px;">
          <label class="field-label">Judul Kuesioner</label>
          <input type="text" class="input" id="mc-title" placeholder="Contoh: Pemilihan Laptop Terbaik Mahasiswa TI" required autofocus />
        </div>
        <div style="margin-bottom:12px;">
          <label class="field-label">Tujuan Keputusan (Goal AHP)</label>
          <input type="text" class="input" id="mc-goal" placeholder="Contoh: Menentukan Laptop Terbaik untuk Kuliah Pemrograman" required />
        </div>
        <div style="margin-bottom:14px;">
          <label class="field-label">Deskripsi Pengantar untuk Responden</label>
          <textarea class="textarea" rows="2" id="mc-desc" placeholder="Penjelasan singkat tujuan kuesioner ini..."></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;">
          <button type="button" class="btn btn-outline" id="mc-cancel">Batal</button>
          <button type="submit" class="btn btn-emerald">Buat &amp; Desain Pertanyaan &rarr;</button>
        </div>
      </form>
    `;
    openModal(html, function (card, close) {
      card.querySelector('#modal-close-btn').addEventListener('click', close);
      card.querySelector('#mc-cancel').addEventListener('click', close);
      card.querySelector('#form-modal-create-q').addEventListener('submit', async function (e) {
        e.preventDefault();
        const title = card.querySelector('#mc-title').value.trim();
        const goal = card.querySelector('#mc-goal').value.trim() || title;
        const desc = card.querySelector('#mc-desc').value.trim();
        if (!title) return;
        const newForm = buildBlankQuestionnaireObject(title, goal, desc);
        State.forms.unshift(newForm);
        saveAllFormsToLocal();
        close();
        openFormWorkspace(newForm.id, 'form-builder');
        if (State.gsUrl && SheetsAPI) {
          try {
            await SheetsAPI.saveForm(State.gsUrl, {
              sheetName: newForm.sheetName,
              headers: newForm.headers,
              rows: [],
              formConfig: stripRowsFromFormConfig(newForm),
              replaceRows: true
            });
            showToast('Kuesioner & tab baru "' + newForm.sheetName + '" berhasil dibuat di Google Sheets!');
            return;
          } catch (err) {
            showToast('Kuesioner dibuat lokal (gagal buat tab Google Sheets: ' + err.message + ').', true);
            return;
          }
        }
        showToast('Kuesioner baru berhasil dibuat. Silakan sesuaikan pertanyaan, kriteria, dan alternatif.');
      });
    });
  }

  /* ==================== CLOUD GOOGLE SHEETS & PIN MODAL ==================== */
  function openCloudAndPinModal() {
    const curPin = SheetsAPI ? SheetsAPI.getAdminPin() : '';
    const html = `
      <div class="card-header" style="margin-bottom:12px;">
        <h2 class="card-title">Pengaturan Google Sheets (Multi-Tab) &amp; Keamanan Admin</h2>
        <button type="button" class="btn btn-outline btn-xs" id="modal-close-cloud">&times;</button>
      </div>

      <div style="padding:14px;border:1px solid var(--border);border-radius:12px;margin-bottom:14px;background:#f8fafc;">
        <div style="font-weight:700;font-size:14px;margin-bottom:6px;">1. Koneksi Google Sheets (1 Spreadsheet untuk Semua Kuesioner)</div>
        <div class="muted-small" style="margin-bottom:8px;">Setiap kuesioner otomatis disimpan sebagai tab terpisah di dalam 1 file Google Sheets Anda.</div>
        <div class="gs-url-row">
          <input type="url" class="input" id="modal-gs-url" value="${escapeHtml(State.gsUrl)}" placeholder="https://script.google.com/macros/s/.../exec" />
          <button type="button" class="btn btn-primary btn-sm" id="modal-btn-save-gs">Simpan &amp; Tes</button>
        </div>
        <div class="btn-group" style="margin-top:10px;">
          <button type="button" class="btn btn-emerald btn-xs" id="modal-btn-push-all">Kirim Semua Kuesioner Lokal ke Google Sheets</button>
          <button type="button" class="btn btn-outline btn-xs" id="modal-btn-pull-all">Tarik Semua Kuesioner dari Google Sheets</button>
        </div>
        <details style="margin-top:10px;">
          <summary style="font-size:12.5px;font-weight:700;cursor:pointer;color:var(--emerald-dark);">Panduan Pasang Google Apps Script (1 Menit)</summary>
          <ol class="q-setup-steps">
            <li>Buka 1 file <strong>Google Sheets</strong> di Google Drive Anda.</li>
            <li>Klik <strong>Extensions &rarr; Apps Script</strong>, hapus kode lama, lalu tempel isi file <code>ahp-studio/google-apps-script/Code.gs</code>.</li>
            <li>Klik <strong>Deploy &rarr; New deployment &rarr; Web app</strong> (<em>Execute as: Me</em>, <em>Who has access: Anyone</em>).</li>
            <li>Salin Web App URL, tempel di kolom atas, klik <strong>Simpan &amp; Tes</strong>, lalu klik <strong>Kirim Semua Kuesioner Lokal ke Google Sheets</strong> (termasuk 55 responden Kelompok 5).</li>
          </ol>
        </details>
      </div>

      <div style="padding:14px;border:1px solid var(--border);border-radius:12px;">
        <div style="font-weight:700;font-size:14px;margin-bottom:6px;">2. PIN Keamanan Admin (Opsional)</div>
        <div class="muted-small" style="margin-bottom:8px;">Kosongkan jika tidak ingin memakai PIN saat membuka aplikasi di laptop. Jika diisi, halaman Admin akan meminta PIN pada sesi baru.</div>
        <div class="gs-url-row">
          <input type="password" class="input" id="modal-admin-pin" value="${escapeHtml(curPin)}" placeholder="Kosong = Tanpa PIN" />
          <button type="button" class="btn btn-primary btn-sm" id="modal-btn-save-pin">Simpan PIN</button>
          ${curPin ? '<button type="button" class="btn btn-outline btn-sm" id="modal-btn-lock-now">Kunci Sekarang</button>' : ''}
        </div>
      </div>
    `;

    openModal(html, function (card, close) {
      card.querySelector('#modal-close-cloud').addEventListener('click', close);

      card.querySelector('#modal-btn-save-gs').addEventListener('click', async function () {
        const url = card.querySelector('#modal-gs-url').value.trim();
        State.gsUrl = SheetsAPI ? SheetsAPI.setStoredUrl(url) : url;
        renderApp();
        if (!State.gsUrl) {
          showToast('Kembali ke mode penyimpanan lokal.');
          return;
        }
        try {
          const res = await SheetsAPI.ping(State.gsUrl);
          const listRes = await SheetsAPI.listForms(State.gsUrl);
          if (!listRes.sheets || listRes.sheets.length === 0) {
            persistWorkspaceToActiveForm();
            close();
            await pushAllFormsToCloud();
            return;
          }
          showToast('Terhubung ke Google Sheets: ' + (res.spreadsheetName || 'OK'));
        } catch (err) {
          showToast('URL disimpan, tetapi tes koneksi gagal: ' + err.message, true);
        }
      });

      card.querySelector('#modal-btn-push-all').addEventListener('click', async function () {
        const url = card.querySelector('#modal-gs-url').value.trim();
        if (url) State.gsUrl = SheetsAPI ? SheetsAPI.setStoredUrl(url) : url;
        if (!State.gsUrl) {
          showToast('Tempel URL Web App Google Apps Script terlebih dahulu.', true);
          return;
        }
        persistWorkspaceToActiveForm();
        close();
        await pushAllFormsToCloud();
      });

      card.querySelector('#modal-btn-pull-all').addEventListener('click', async function () {
        const url = card.querySelector('#modal-gs-url').value.trim();
        if (url) State.gsUrl = SheetsAPI ? SheetsAPI.setStoredUrl(url) : url;
        if (!State.gsUrl) {
          showToast('Tempel URL Web App Google Apps Script terlebih dahulu.', true);
          return;
        }
        close();
        await pullAllFormsFromCloud();
      });

      card.querySelector('#modal-btn-save-pin').addEventListener('click', function () {
        const pin = card.querySelector('#modal-admin-pin').value.trim();
        if (SheetsAPI) SheetsAPI.setAdminPin(pin);
        showToast(pin ? 'PIN Admin diaktifkan.' : 'PIN Admin dinonaktifkan.');
        close();
        renderApp();
      });

      const lockBtn = card.querySelector('#modal-btn-lock-now');
      if (lockBtn) {
        lockBtn.addEventListener('click', function () {
          if (SheetsAPI) SheetsAPI.lockSession();
          close();
          renderApp();
        });
      }
    });
  }

  async function pushAllFormsToCloud() {
    if (!SheetsAPI || !State.gsUrl) return;
    State.gsBusy = true;
    renderApp();
    try {
      let usedOpaque = false;
      for (let i = 0; i < State.forms.length; i++) {
        const f = State.forms[i];
        f.headers = SheetsAPI.buildHeadersFromForm(f);
        const res = await SheetsAPI.saveForm(State.gsUrl, {
          sheetName: f.sheetName,
          headers: f.headers,
          rows: f.rawRows || [],
          formConfig: stripRowsFromFormConfig(f),
          replaceRows: true
        });
        if (res && res.opaqueFallback) usedOpaque = true;
      }
      if (usedOpaque && State.forms.length > 0) {
        await SheetsAPI.getFormData(State.gsUrl, State.forms[0].sheetName);
      }
      showToast('Berhasil mengirim ' + State.forms.length + ' kuesioner ke Google Sheets!');
    } catch (err) {
      showToast('Data belum masuk ke Google Sheets: ' + err.message, true);
    } finally {
      State.gsBusy = false;
      renderApp();
    }
  }

  async function pullAllFormsFromCloud() {
    if (!SheetsAPI || !State.gsUrl) return;
    State.gsBusy = true;
    renderApp();
    try {
      const res = await SheetsAPI.getAllForms(State.gsUrl);
      if (Array.isArray(res.forms) && res.forms.length > 0) {
        State.forms = res.forms.map(function (item) {
          const cfg = item.config || {};
          cfg.sheetName = item.sheetName;
          cfg.id = item.sheetName;
          cfg.headers = item.headers || [];
          cfg.rawRows = item.rows || [];
          return normalizeFormObject(cfg);
        });
        saveAllFormsToLocal();
        if (!findFormById(State.activeFormId)) {
          State.activeFormId = State.forms[0].id;
        }
        loadFormIntoWorkspace(State.activeFormId);
        showToast('Sinkronisasi berhasil: ' + State.forms.length + ' kuesioner dimuat dari Google Sheets.');
      } else {
        showToast('Belum ada tab kuesioner terdaftar di Google Sheets. Gunakan "Kirim Semua Kuesioner Lokal" dulu.');
      }
    } catch (err) {
      showToast('Gagal menarik data Google Sheets: ' + err.message, true);
    } finally {
      State.gsBusy = false;
      renderApp();
    }
  }

  async function syncActiveFormToCloud(replaceRows, oldSheetName) {
    persistWorkspaceToActiveForm();
    const f = findFormById(State.activeFormId);
    if (!f || !SheetsAPI || !State.gsUrl) return;
    State.gsBusy = true;
    renderApp();
    try {
      const res = await SheetsAPI.saveForm(State.gsUrl, {
        sheetName: f.sheetName,
        oldSheetName: oldSheetName || '',
        headers: f.headers,
        rows: replaceRows ? f.rawRows : undefined,
        formConfig: stripRowsFromFormConfig(f),
        replaceRows: Boolean(replaceRows)
      });
      if (res && res.opaqueFallback) {
        await SheetsAPI.getFormData(State.gsUrl, f.sheetName);
      }
      showToast('Kuesioner "' + f.title + '" tersinkron ke tab "' + f.sheetName + '" di Google Sheets.');
    } catch (err) {
      showToast('Data belum masuk ke Google Sheets: ' + err.message, true);
    } finally {
      State.gsBusy = false;
      renderApp();
    }
  }

  async function pullActiveFormFromCloud(sheetName, silent) {
    if (!SheetsAPI || !State.gsUrl) {
      if (!silent) showToast('Atur URL Google Apps Script di menu Cloud & PIN terlebih dahulu.', true);
      return;
    }
    State.gsBusy = true;
    renderApp();
    try {
      const target = sheetName || State.activeSheetName;
      const data = await SheetsAPI.getFormData(State.gsUrl, target);
      const cfg = data.config || {};
      cfg.sheetName = data.sheetName || target;
      cfg.id = cfg.sheetName;
      cfg.headers = data.headers || [];
      cfg.rawRows = data.rows || [];
      const normalized = normalizeFormObject(cfg);

      const existingIdx = State.forms.findIndex(function (x) { return x.id === normalized.id; });
      if (existingIdx >= 0) State.forms[existingIdx] = normalized;
      else State.forms.push(normalized);
      saveAllFormsToLocal();
      loadFormIntoWorkspace(normalized.id);
      if (!silent) showToast('Berhasil menarik ' + normalized.rawRows.length + ' baris jawaban dari Google Sheets.');
    } catch (err) {
      if (!silent) showToast('Gagal menarik tab "' + (sheetName || State.activeSheetName) + '": ' + err.message, true);
    } finally {
      State.gsBusy = false;
      renderApp();
    }
  }

  function buildShareUrlForSheet(sheetName) {
    const paramsObj = { q: sheetName || State.activeSheetName };
    if (State.gsUrl && (!SheetsAPI || State.gsUrl !== SheetsAPI.DEFAULT_GS_URL)) {
      const gasId = SheetsAPI ? SheetsAPI.extractGasId(State.gsUrl) : '';
      if (gasId) paramsObj.g = gasId;
      else paramsObj.gs = State.gsUrl;
    }
    return buildRelativePageUrl('form.html', paramsObj);
  }

  function copyShareUrlForForm(sheetName) {
    const url = buildShareUrlForSheet(sheetName);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () {
        showToast('Link responden disalin: ' + url);
      }).catch(function () {
        window.prompt('Salin link kuesioner responden:', url);
      });
    } else {
      window.prompt('Salin link kuesioner responden:', url);
    }
  }

  /* ==================== LEVEL 2A: FORM BUILDER (GOOGLE FORM STYLE CRUD) ==================== */
  function renderFormBuilderPage(container) {
    const pairCount = Engine.getCriteriaPairs(State.criteria.length).length;
    const ratingCellCount = State.criteria.length * State.alternatives.length;

    container.innerHTML = `
      <div class="page-header">
        <h1 class="page-title">Desain Pertanyaan Kuesioner</h1>
        <div class="btn-group">
          <button class="btn btn-outline btn-sm" id="fb-btn-preview">Preview Form</button>
          <button class="btn btn-outline btn-sm" id="fb-btn-copy-link">Salin Link</button>
          <button class="btn btn-emerald btn-sm" id="fb-btn-save-cloud" ${State.gsBusy ? 'disabled' : ''}>
            ${State.gsBusy ? 'Menyimpan...' : (State.gsUrl ? 'Simpan & Sinkron Sheet' : 'Simpan Kuesioner')}
          </button>
        </div>
      </div>

      <!-- Card 1: Form Metadata & Settings -->
      <div class="card fb-header-card">
        <div class="card-header">
          <h2 class="card-title">Pengaturan Umum Kuesioner</h2>
          <div class="fb-toggles-wrap">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="fb-toggle-open" ${State.status !== 'closed' ? 'checked' : ''} />
              <span>Menerima Jawaban (Dibuka)</span>
            </label>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="fb-toggle-strict" ${State.strictMode ? 'checked' : ''} />
              <span>Strict Data Cleaning</span>
            </label>
          </div>
        </div>

        <div class="grid-2">
          <div>
            <label class="field-label">Judul Kuesioner</label>
            <input type="text" class="input" id="fb-input-title" value="${escapeHtml(State.modelName)}" />
          </div>
          <div>
            <label class="field-label">Tujuan Keputusan (Goal AHP)</label>
            <input type="text" class="input" id="fb-input-goal" value="${escapeHtml(State.goalLabel)}" />
          </div>
        </div>

        <div class="grid-2" style="margin-top:12px;">
          <div>
            <label class="field-label">Deskripsi Kuesioner (Tampil di bagian atas form responden)</label>
            <textarea class="textarea" rows="2" id="fb-input-desc">${escapeHtml(State.description)}</textarea>
          </div>
          <div>
            <label class="field-label">Nama Tab di Google Sheets (Unik)</label>
            <input type="text" class="input" id="fb-input-sheet" value="${escapeHtml(State.activeSheetName)}" />
          </div>
        </div>
      </div>

      <!-- Card 2: Dynamic Profile Questions (Section 1) -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><span class="q-section-num">1</span>Bagian 1 — Pertanyaan Profil &amp; Filter Responden</h2>
          <div class="btn-group">
            <button type="button" class="btn btn-outline btn-xs" id="fb-add-pq-filter">+ Filter Target (Ya/Tidak)</button>
            <button type="button" class="btn btn-outline btn-xs" id="fb-add-pq-used">+ Pilihan Alternatif Dipakai</button>
            <button type="button" class="btn btn-primary btn-xs" id="fb-add-pq">+ Tambah Pertanyaan</button>
          </div>
        </div>

        ${State.profileQuestions.length === 0 ? `
          <div class="muted-small" style="padding:12px 0;">Belum ada pertanyaan profil. Klik <strong>+ Tambah Pertanyaan</strong> di atas.</div>
        ` : State.profileQuestions.map(function (pq, qIdx) {
          const roleCls = pq.role === 'target_filter' ? 'role-filter' : (pq.role === 'used_alternatives' || pq.type === 'used_alternatives' ? 'role-used' : (pq.role === 'identifier' ? 'role-id' : ''));
          const needsOptions = pq.type === 'single_choice' || pq.type === 'checkboxes';
          return `
            <div class="fb-q-card ${roleCls}">
              <div class="fb-q-grid">
                <div>
                  <label class="field-label">Teks Pertanyaan #${qIdx + 1}</label>
                  <input type="text" class="input fb-pq-label" data-idx="${qIdx}" value="${escapeHtml(pq.label)}" />
                </div>
                <div>
                  <label class="field-label">Tipe Jawaban</label>
                  <select class="select fb-pq-type" data-idx="${qIdx}">
                    <option value="short_text" ${pq.type === 'short_text' ? 'selected' : ''}>Teks Singkat</option>
                    <option value="single_choice" ${pq.type === 'single_choice' ? 'selected' : ''}>Pilihan Ganda / Dropdown</option>
                    <option value="checkboxes" ${pq.type === 'checkboxes' ? 'selected' : ''}>Kotak Centang (Multi)</option>
                    <option value="used_alternatives" ${pq.type === 'used_alternatives' ? 'selected' : ''}>Checklist Alternatif (Otomatis)</option>
                  </select>
                </div>
                <div>
                  <label class="field-label">Fungsi dalam Analisis AHP</label>
                  <select class="select fb-pq-role" data-idx="${qIdx}">
                    <option value="demographic" ${(!pq.role || pq.role === 'demographic') ? 'selected' : ''}>Demografi / Umum</option>
                    <option value="identifier" ${pq.role === 'identifier' ? 'selected' : ''}>Identitas Responden (NIM/Nama)</option>
                    <option value="target_filter" ${pq.role === 'target_filter' ? 'selected' : ''}>Filter Target Responden (Strict)</option>
                    <option value="used_alternatives" ${pq.role === 'used_alternatives' ? 'selected' : ''}>Filter Alternatif Pernah Dipakai</option>
                  </select>
                </div>
              </div>

              ${needsOptions ? `
                <div style="margin-top:10px;">
                  <label class="field-label">Opsi Pilihan (pisahkan dengan koma)</label>
                  <input type="text" class="input input-compact fb-pq-options" data-idx="${qIdx}" value="${escapeHtml((pq.options || []).join(', '))}" placeholder="Contoh: Ya, Tidak" />
                </div>
              ` : ''}

              ${pq.role === 'target_filter' ? `
                <div style="margin-top:10px;max-width:320px;">
                  <label class="field-label">Jawaban yang Dianggap Valid / Target</label>
                  <input type="text" class="input input-compact fb-pq-expected" data-idx="${qIdx}" value="${escapeHtml(pq.targetExpectedValue || 'Ya')}" placeholder="Ya" />
                </div>
              ` : ''}

              ${pq.type === 'used_alternatives' ? `
                <div class="muted-small" style="margin-top:8px;">Otomatis menampilkan kotak centang sesuai daftar Alternatif: <strong>${escapeHtml(State.alternatives.map(function (a) { return a.name; }).join(', '))}</strong></div>
              ` : ''}

              <div class="fb-q-actions">
                <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:600;cursor:pointer;">
                  <input type="checkbox" class="fb-pq-req" data-idx="${qIdx}" ${pq.required !== false ? 'checked' : ''} />
                  <span>Wajib diisi</span>
                </label>
                <div class="btn-group">
                  <button type="button" class="btn btn-outline btn-xs fb-pq-move" data-idx="${qIdx}" data-dir="-1" ${qIdx === 0 ? 'disabled' : ''}>&uarr;</button>
                  <button type="button" class="btn btn-outline btn-xs fb-pq-move" data-idx="${qIdx}" data-dir="1" ${qIdx === State.profileQuestions.length - 1 ? 'disabled' : ''}>&darr;</button>
                  <button type="button" class="btn btn-outline btn-xs fb-pq-del" data-idx="${qIdx}" style="color:#dc2626;">Hapus</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Card 3: AHP Criteria (Section 2 Generator) -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><span class="q-section-num">2</span>Bagian 2 — Kriteria Penilaian AHP (${State.criteria.length} Kriteria &rarr; ${pairCount} Pertanyaan Perbandingan 1–9)</h2>
          <button type="button" class="btn btn-primary btn-xs" id="fb-add-crit">+ Tambah Kriteria</button>
        </div>

        ${State.criteria.map(function (c, i) {
          return `
            <div class="fb-crit-grid">
              <div>
                <label class="field-label">Nama Kriteria #${i + 1}</label>
                <input type="text" class="input input-compact fb-crit-name" data-idx="${i}" value="${escapeHtml(c.name)}" />
              </div>
              <div>
                <label class="field-label">Penjelasan Kriteria (bantuan responden)</label>
                <input type="text" class="input input-compact fb-crit-desc" data-idx="${i}" value="${escapeHtml(c.description || '')}" placeholder="Penjelasan singkat kriteria..." />
              </div>
              <div>
                <label class="field-label">Pertanyaan Rating (Bagian 3)</label>
                <input type="text" class="input input-compact fb-crit-prompt" data-idx="${i}" value="${escapeHtml(c.ratingPrompt || '')}" placeholder="Contoh: Seberapa baik pelayanannya?" />
              </div>
              <div class="btn-group">
                <button type="button" class="btn btn-outline btn-xs fb-crit-del" data-idx="${i}" style="color:#dc2626;" ${State.criteria.length <= 2 ? 'disabled' : ''}>Hapus</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Card 4: AHP Alternatives (Section 3 Generator) -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><span class="q-section-num">3</span>Bagian 3 — Alternatif Keputusan (${State.alternatives.length} Alternatif &rarr; ${ratingCellCount} Skor Penilaian 1–5)</h2>
          <button type="button" class="btn btn-primary btn-xs" id="fb-add-alt">+ Tambah Alternatif</button>
        </div>

        ${State.alternatives.map(function (a, i) {
          return `
            <div class="fb-alt-grid">
              <div>
                <label class="field-label">Nama Alternatif #${i + 1}</label>
                <input type="text" class="input input-compact fb-alt-name" data-idx="${i}" value="${escapeHtml(a.name)}" />
              </div>
              <div>
                <label class="field-label">Keterangan Opsional</label>
                <input type="text" class="input input-compact fb-alt-desc" data-idx="${i}" value="${escapeHtml(a.description || '')}" placeholder="Opsional..." />
              </div>
              <div class="btn-group">
                <button type="button" class="btn btn-outline btn-xs fb-alt-del" data-idx="${i}" style="color:#dc2626;" ${State.alternatives.length <= 2 ? 'disabled' : ''}>Hapus</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <!-- Card 5: Live Auto-Generated AHP Questions Preview -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Pertanyaan AHP yang Terbentuk Otomatis (${pairCount + State.criteria.length} Soal)</h2>
          <span class="status-pill pill-green"><span class="status-dot"></span>Otomatis Sinkron</span>
        </div>

        <div class="grid-2">
          <div>
            <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">Bagian 2 — Perbandingan Kriteria (Skala 1–9)</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${Engine.getCriteriaPairs(State.criteria.length).map(function (pair, pIdx) {
                const cL = State.criteria[pair[0]].name;
                const cR = State.criteria[pair[1]].name;
                return `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:#f8fafc;"><strong>${pIdx + 1}.</strong> Untuk <em>${escapeHtml(State.goalLabel)}</em>, mana lebih penting: <strong>${escapeHtml(cL)}</strong> atau <strong>${escapeHtml(cR)}</strong>?</div>`;
              }).join('')}
            </div>
          </div>
          <div>
            <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">Bagian 3 — Penilaian Alternatif (Skala 1–5)</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${State.criteria.map(function (c, cIdx) {
                const promptText = c.ratingPrompt || ('Seberapa baik aspek ' + c.name + '?');
                const altListStr = State.alternatives.map(function (a) { return a.name; }).join(', ');
                return `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:8px;font-size:13px;background:#f8fafc;"><strong>${cIdx + 1}.</strong> <strong>${escapeHtml(c.name)}:</strong> ${escapeHtml(promptText)} <span class="muted-small">[${escapeHtml(altListStr)}]</span></div>`;
              }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    // Wire Form Builder Events
    document.getElementById('fb-btn-preview').addEventListener('click', function () {
      openRespondentPreview(State.activeFormId || State.activeSheetName);
    });

    document.getElementById('fb-btn-copy-link').addEventListener('click', function () {
      persistWorkspaceToActiveForm();
      copyShareUrlForForm(State.activeSheetName);
    });

    document.getElementById('fb-btn-save-cloud').addEventListener('click', function () {
      if (State.gsUrl) {
        syncActiveFormToCloud(true);
      } else {
        persistWorkspaceToActiveForm();
        showToast('Desain kuesioner berhasil disimpan.');
        renderApp();
      }
    });

    document.getElementById('fb-toggle-open').addEventListener('change', function (e) {
      State.status = e.target.checked ? 'open' : 'closed';
      persistWorkspaceToActiveForm();
      updateTopbar(getSnapshot());
    });

    document.getElementById('fb-toggle-strict').addEventListener('change', function (e) {
      State.strictMode = e.target.checked;
      recomputeAhpFromWorkspaceRows();
      persistWorkspaceToActiveForm();
      renderApp();
    });

    document.getElementById('fb-input-title').addEventListener('input', function (e) {
      State.modelName = e.target.value.trim() || 'Kuesioner AHP';
      persistWorkspaceToActiveForm();
      updateTopbar(getSnapshot());
    });

    document.getElementById('fb-input-goal').addEventListener('change', function (e) {
      State.goalLabel = e.target.value.trim() || State.modelName;
      persistWorkspaceToActiveForm();
      renderApp();
    });

    document.getElementById('fb-input-desc').addEventListener('input', function (e) {
      State.description = e.target.value;
      persistWorkspaceToActiveForm();
    });

    document.getElementById('fb-input-sheet').addEventListener('change', async function (e) {
      const oldSheet = State.activeSheetName;
      const desired = ensureUniqueSheetName(e.target.value.trim() || State.modelName, State.activeFormId);
      const form = findFormById(State.activeFormId);
      if (form && desired !== oldSheet) {
        form.sheetName = desired;
        form.id = desired;
        State.activeFormId = desired;
        State.activeSheetName = desired;
        persistWorkspaceToActiveForm();
        if (State.gsUrl) {
          await syncActiveFormToCloud(false, oldSheet);
        }
        renderApp();
      }
    });

    // Profile Questions CRUD (preserving rawRows column alignment!)
    function insertProfileColumnInRawRows(colPos, defaultVal) {
      State.rawRows.forEach(function (row) {
        if (Array.isArray(row)) row.splice(1 + colPos, 0, defaultVal);
      });
    }
    function removeProfileColumnInRawRows(colPos) {
      State.rawRows.forEach(function (row) {
        if (Array.isArray(row) && row.length > 1 + colPos) row.splice(1 + colPos, 1);
      });
    }
    function swapProfileColumnsInRawRows(idxA, idxB) {
      State.rawRows.forEach(function (row) {
        if (Array.isArray(row)) {
          const tmp = row[1 + idxA];
          row[1 + idxA] = row[1 + idxB];
          row[1 + idxB] = tmp;
        }
      });
    }

    document.getElementById('fb-add-pq').addEventListener('click', function () {
      const pos = State.profileQuestions.length;
      State.profileQuestions.push({
        id: 'pq_' + Date.now(),
        label: 'Pertanyaan Baru ' + (pos + 1),
        type: 'short_text',
        options: [],
        required: false,
        role: 'demographic'
      });
      insertProfileColumnInRawRows(pos, '');
      recomputeAhpFromWorkspaceRows();
      persistWorkspaceToActiveForm();
      renderApp();
    });

    document.getElementById('fb-add-pq-filter').addEventListener('click', function () {
      const pos = State.profileQuestions.length;
      State.profileQuestions.push({
        id: 'pq_filter_' + Date.now(),
        label: 'Apakah Anda memenuhi kriteria responden penelitian ini?',
        type: 'single_choice',
        options: ['Ya', 'Tidak'],
        required: true,
        role: 'target_filter',
        targetExpectedValue: 'Ya'
      });
      insertProfileColumnInRawRows(pos, 'Ya');
      recomputeAhpFromWorkspaceRows();
      persistWorkspaceToActiveForm();
      renderApp();
    });

    document.getElementById('fb-add-pq-used').addEventListener('click', function () {
      const pos = State.profileQuestions.length;
      State.profileQuestions.push({
        id: 'pq_used_' + Date.now(),
        label: 'Alternatif mana saja yang pernah Anda gunakan?',
        type: 'used_alternatives',
        options: [],
        required: true,
        role: 'used_alternatives'
      });
      insertProfileColumnInRawRows(pos, State.alternatives.map(function (a) { return a.name; }).join(', '));
      recomputeAhpFromWorkspaceRows();
      persistWorkspaceToActiveForm();
      renderApp();
    });

    container.querySelectorAll('.fb-pq-label').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        State.profileQuestions[idx].label = inp.value.trim() || ('Pertanyaan ' + (idx + 1));
        persistWorkspaceToActiveForm();
      });
    });

    container.querySelectorAll('.fb-pq-type').forEach(function (sel) {
      sel.addEventListener('change', function () {
        const idx = Number(sel.getAttribute('data-idx'));
        const t = sel.value;
        State.profileQuestions[idx].type = t;
        if (t === 'used_alternatives') {
          State.profileQuestions[idx].role = 'used_alternatives';
        } else if ((t === 'single_choice' || t === 'checkboxes') && (!State.profileQuestions[idx].options || !State.profileQuestions[idx].options.length)) {
          State.profileQuestions[idx].options = ['Opsi 1', 'Opsi 2'];
        }
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        renderApp();
      });
    });

    container.querySelectorAll('.fb-pq-role').forEach(function (sel) {
      sel.addEventListener('change', function () {
        const idx = Number(sel.getAttribute('data-idx'));
        const r = sel.value;
        State.profileQuestions[idx].role = r;
        if (r === 'used_alternatives') {
          State.profileQuestions[idx].type = 'used_alternatives';
        } else if (r === 'target_filter') {
          State.profileQuestions[idx].type = 'single_choice';
          if (!State.profileQuestions[idx].options || !State.profileQuestions[idx].options.length) {
            State.profileQuestions[idx].options = ['Ya', 'Tidak'];
          }
          State.profileQuestions[idx].targetExpectedValue = State.profileQuestions[idx].targetExpectedValue || 'Ya';
        }
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        renderApp();
      });
    });

    container.querySelectorAll('.fb-pq-options').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        State.profileQuestions[idx].options = inp.value
          .split(',')
          .map(function (s) { return s.trim(); })
          .filter(Boolean);
        persistWorkspaceToActiveForm();
      });
    });

    container.querySelectorAll('.fb-pq-expected').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        State.profileQuestions[idx].targetExpectedValue = inp.value.trim() || 'Ya';
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        renderApp();
      });
    });

    container.querySelectorAll('.fb-pq-req').forEach(function (chk) {
      chk.addEventListener('change', function () {
        const idx = Number(chk.getAttribute('data-idx'));
        State.profileQuestions[idx].required = chk.checked;
        persistWorkspaceToActiveForm();
      });
    });

    container.querySelectorAll('.fb-pq-move').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const idx = Number(btn.getAttribute('data-idx'));
        const dir = Number(btn.getAttribute('data-dir'));
        const target = idx + dir;
        if (target < 0 || target >= State.profileQuestions.length) return;
        const tmp = State.profileQuestions[idx];
        State.profileQuestions[idx] = State.profileQuestions[target];
        State.profileQuestions[target] = tmp;
        swapProfileColumnsInRawRows(idx, target);
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        renderApp();
      });
    });

    container.querySelectorAll('.fb-pq-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const idx = Number(btn.getAttribute('data-idx'));
        State.profileQuestions.splice(idx, 1);
        removeProfileColumnInRawRows(idx);
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        renderApp();
      });
    });

    // Criteria CRUD in Form Builder
    document.getElementById('fb-add-crit').addEventListener('click', function () {
      addCriterion('');
    });

    container.querySelectorAll('.fb-crit-name').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        renameCriterionInState(idx, inp.value.trim() || ('Kriteria ' + (idx + 1)));
        renderApp();
      });
    });
    container.querySelectorAll('.fb-crit-desc').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        State.criteria[idx].description = inp.value.trim();
        persistWorkspaceToActiveForm();
      });
    });
    container.querySelectorAll('.fb-crit-prompt').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        State.criteria[idx].ratingPrompt = inp.value.trim();
        persistWorkspaceToActiveForm();
      });
    });
    container.querySelectorAll('.fb-crit-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        removeCriterion(Number(btn.getAttribute('data-idx')));
      });
    });

    // Alternatives CRUD in Form Builder
    document.getElementById('fb-add-alt').addEventListener('click', function () {
      addAlternative('');
    });

    container.querySelectorAll('.fb-alt-name').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        if (renameAlternativeInState(idx, inp.value.trim() || ('Alternatif ' + (idx + 1)))) {
          renderApp();
        }
      });
    });
    container.querySelectorAll('.fb-alt-desc').forEach(function (inp) {
      inp.addEventListener('change', function () {
        const idx = Number(inp.getAttribute('data-idx'));
        State.alternatives[idx].description = inp.value.trim();
        persistWorkspaceToActiveForm();
      });
    });
    container.querySelectorAll('.fb-alt-del').forEach(function (btn) {
      btn.addEventListener('click', function () {
        removeAlternative(Number(btn.getAttribute('data-idx')));
      });
    });
  }

  /* ==================== LEVEL 2B: RESPONSES CRUD, SUMMARY & AUDIT ==================== */
  function renderResponsesCrudPage(container, snap) {
    const cl = snap.cleaning;
    const sum = cl ? cl.summary : { totalSheetDataRows: 0, emptyRows: 0, excludedNonTarget: 0, validRespondents: 0, excludedRatingCells: 0, affectedRespondentsByStrictFilter: 0 };
    const indCR = cl ? Engine.computeIndividualConsistencies(cl.validRespondents, snap.criteriaNames.length) : { total: 0, consistentCount: 0, items: [] };
    const crByRawIdx = {};
    indCR.items.forEach(function (it, idx) {
      const vr = cl.validRespondents[idx];
      if (vr) crByRawIdx[vr.rawIndex] = it;
    });

    const allRows = cl ? cl.allParsedRows : [];
    const qSearch = State.respSearch.trim().toLowerCase();
    const filteredRows = allRows.filter(function (r) {
      if (State.respFilter === 'valid' && !r.isTargetValid) return false;
      if (State.respFilter === 'nontarget' && r.isTargetValid) return false;
      if (qSearch) {
        const hay = (r.nim + ' ' + r.rawApps + ' ' + r.profileAnswers.join(' ')).toLowerCase();
        if (hay.indexOf(qSearch) === -1) return false;
      }
      return true;
    });

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1 class="page-title">Jawaban Responden (CRUD)</h1>
          <div class="muted-small">Kelola seluruh jawaban yang masuk: tambah manual, edit jawaban responden, hapus, atau audit Strict Cleaning.</div>
        </div>
        <div class="btn-group">
          ${State.gsUrl ? `
            <button class="btn btn-outline btn-sm" id="resp-btn-push-gs" ${State.gsBusy ? 'disabled' : ''}>${State.gsBusy ? 'Memproses...' : 'Kirim ke Sheet'}</button>
            <button class="btn btn-outline btn-sm" id="resp-btn-pull-gs" ${State.gsBusy ? 'disabled' : ''}>Tarik dari Sheet</button>
          ` : ''}
          <button class="btn btn-emerald btn-sm" id="resp-btn-add-new">+ Tambah Jawaban</button>
        </div>
      </div>

      <div class="kpi-grid-5">
        <div class="kpi-pastel kpi-mint">
          <div class="kpi-label">Responden Valid</div>
          <div class="kpi-value">${sum.validRespondents}</div>
          <div class="kpi-foot"><span class="kpi-pill up">&#9650; Dihitung AHP</span></div>
        </div>
        <div class="kpi-pastel kpi-periwinkle">
          <div class="kpi-label">Total Jawaban Masuk</div>
          <div class="kpi-value">${sum.nonEmptyRows || 0}</div>
          <div class="kpi-foot"><span class="kpi-pill neutral">${sum.emptyRows} baris kosong</span></div>
        </div>
        <div class="kpi-pastel kpi-peach">
          <div class="kpi-label">Non-Target</div>
          <div class="kpi-value">${sum.excludedNonTarget}</div>
          <div class="kpi-foot"><span class="kpi-pill down">Difilter</span></div>
        </div>
        <div class="kpi-pastel kpi-aqua">
          <div class="kpi-label">Sel Strict Ditolak</div>
          <div class="kpi-value">${sum.excludedRatingCells}</div>
          <div class="kpi-foot"><span class="kpi-pill neutral">${sum.affectedRespondentsByStrictFilter} responden</span></div>
        </div>
        <div class="kpi-pastel kpi-blush">
          <div class="kpi-label">CR Grup Saat Ini</div>
          <div class="kpi-value">${snap.critAhp.cr.toFixed(4)}</div>
          <div class="kpi-foot"><span class="kpi-pill ${snap.critAhp.isConsistent ? 'up' : 'down'}">${snap.critAhp.isConsistent ? 'Konsisten' : '> 0.10'}</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="tab-bar">
            <button class="tab-btn ${State.responsesSubTab === 'crud' ? 'active' : ''}" data-rsub="crud">Daftar Jawaban (${allRows.length})</button>
            <button class="tab-btn ${State.responsesSubTab === 'summary' ? 'active' : ''}" data-rsub="summary">Grafik Demografi</button>
            <button class="tab-btn ${State.responsesSubTab === 'audit' ? 'active' : ''}" data-rsub="audit">Audit &amp; CR Individu</button>
            <button class="tab-btn ${State.responsesSubTab === 'import' ? 'active' : ''}" data-rsub="import">Import Excel</button>
          </div>
        </div>

        ${State.responsesSubTab === 'crud' ? `
          <div class="forms-toolbar" style="margin-bottom:12px;">
            <div class="tab-bar">
              <button class="tab-btn ${State.respFilter === 'all' ? 'active' : ''}" data-rfilter="all">Semua (${allRows.length})</button>
              <button class="tab-btn ${State.respFilter === 'valid' ? 'active' : ''}" data-rfilter="valid">Valid (${sum.validRespondents})</button>
              <button class="tab-btn ${State.respFilter === 'nontarget' ? 'active' : ''}" data-rfilter="nontarget">Non-Target (${sum.excludedNonTarget})</button>
            </div>
            <input type="text" class="input input-compact" id="resp-search-input" value="${escapeHtml(State.respSearch)}" placeholder="Cari NIM / Nama / Jawaban..." style="max-width:280px;" />
          </div>

          ${filteredRows.length === 0 ? `
            <div class="muted-small" style="padding:20px;text-align:center;">Belum ada data jawaban responden. Klik <strong>+ Tambah Jawaban</strong> atau bagikan link kuesioner.</div>
          ` : `
            <div class="table-wrap table-scroll">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Waktu</th>
                    <th>Identitas</th>
                    <th>Alternatif Dipakai</th>
                    <th class="num">CR Individu</th>
                    <th class="center">Status</th>
                    <th class="center">Aksi CRUD</th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredRows.map(function (r, idx) {
                    const crObj = crByRawIdx[r.rawIndex];
                    return `
                      <tr>
                        <td>${idx + 1}</td>
                        <td class="muted-small">${escapeHtml(r.timestamp || '-')}</td>
                        <td><strong>${escapeHtml(r.nim)}</strong></td>
                        <td>${escapeHtml(r.rawApps || '-')}</td>
                        <td class="num">${crObj ? crObj.cr.toFixed(4) : '-'}</td>
                        <td class="center">
                          <span class="status-pill ${r.isTargetValid ? 'pill-green' : 'pill-red'}">
                            <span class="status-dot"></span>${r.isTargetValid ? 'Valid' : 'Non-Target'}
                          </span>
                        </td>
                        <td class="center">
                          <div class="btn-group" style="justify-content:center;">
                            <button type="button" class="btn btn-outline btn-xs btn-edit-resp" data-raw-idx="${r.rawIndex}">Edit</button>
                            <button type="button" class="btn btn-outline btn-xs btn-del-resp" data-raw-idx="${r.rawIndex}" style="color:#dc2626;">Hapus</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        ` : ''}

        ${State.responsesSubTab === 'summary' ? `
          <div class="grid-2">
            <div>
              <h3 style="font-size:14px;font-weight:700;margin-bottom:8px;">Distribusi Jawaban Responden</h3>
              <div class="svg-box" id="chart-demo-freq"></div>
            </div>
            <div>
              <h3 style="font-size:14px;font-weight:700;margin-bottom:8px;">Penilai Valid per Alternatif (Strict)</h3>
              <div class="svg-box" id="chart-demo-apps"></div>
            </div>
          </div>
        ` : ''}

        ${State.responsesSubTab === 'audit' ? `
          <div class="tab-bar" style="margin-bottom:12px;">
            <button class="tab-btn ${State.auditTab === 'ratings' ? 'active' : ''}" data-audit-tab="ratings">Sel Rating Ditolak (${cl.audit.excludedRatingCells.length})</button>
            <button class="tab-btn ${State.auditTab === 'nontarget' ? 'active' : ''}" data-audit-tab="nontarget">Non-Target (${cl.audit.excludedNonTargetRows.length})</button>
            <button class="tab-btn ${State.auditTab === 'ind_cr' ? 'active' : ''}" data-audit-tab="ind_cr">CR Individu (${indCR.consistentCount}/${indCR.total})</button>
          </div>
          ${State.auditTab === 'ind_cr' ? renderIndividualCrHtml(indCR) : renderAuditTableHtml(cl)}
        ` : ''}

        ${State.responsesSubTab === 'import' ? `
          <div style="padding:10px 0;">
            <p class="muted-small" style="margin-bottom:12px;">Unggah file Excel/CSV hasil kuesioner (kolom sesuai urutan pertanyaan kuesioner ini) untuk menggantikan atau memuat data jawaban secara massal.</p>
            <div class="dropzone" id="excel-dropzone" style="padding:24px;text-align:center;">
              <label class="btn btn-primary btn-sm" style="cursor:pointer;">
                Pilih File .xlsx / .csv
                <input type="file" id="input-excel-file" accept=".xlsx,.xls,.csv" hidden />
              </label>
              <div class="muted-small" style="margin-top:8px;">Atau tarik &amp; lepas file Excel ke kotak ini</div>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    // Wire Responses Page Events
    container.querySelectorAll('[data-rsub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.responsesSubTab = btn.getAttribute('data-rsub');
        renderApp();
      });
    });

    container.querySelectorAll('[data-rfilter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.respFilter = btn.getAttribute('data-rfilter');
        renderApp();
      });
    });

    const rSearch = document.getElementById('resp-search-input');
    if (rSearch) {
      rSearch.addEventListener('input', function (e) {
        State.respSearch = e.target.value;
        renderApp();
        const el = document.getElementById('resp-search-input');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    }

    const pushBtn = document.getElementById('resp-btn-push-gs');
    if (pushBtn) {
      pushBtn.addEventListener('click', function () {
        syncActiveFormToCloud(true);
      });
    }

    const pullBtn = document.getElementById('resp-btn-pull-gs');
    if (pullBtn) {
      pullBtn.addEventListener('click', function () {
        pullActiveFormFromCloud(State.activeSheetName, false);
      });
    }

    document.getElementById('resp-btn-add-new').addEventListener('click', function () {
      openRespondentCrudModal(null);
    });

    container.querySelectorAll('.btn-edit-resp').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const rawIdx = Number(btn.getAttribute('data-raw-idx'));
        openRespondentCrudModal(rawIdx);
      });
    });

    container.querySelectorAll('.btn-del-resp').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const rawIdx = Number(btn.getAttribute('data-raw-idx'));
        if (!window.confirm('Hapus data jawaban responden baris #' + (rawIdx + 1) + '? Hasil AHP akan langsung dihitung ulang.')) return;
        State.rawRows.splice(rawIdx, 1);
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        renderApp();
        if (State.gsUrl && SheetsAPI) {
          try {
            await SheetsAPI.deleteResponse(State.gsUrl, {
              sheetName: State.activeSheetName,
              rowIndex: rawIdx
            });
            showToast('Responden dihapus dari aplikasi & Google Sheets.');
            return;
          } catch (err) {
            showToast('Dihapus lokal (gagal hapus di Google Sheets: ' + err.message + ').', true);
            return;
          }
        }
        showToast('Responden dihapus & hasil AHP diperbarui.');
      });
    });

    if (State.responsesSubTab === 'summary' && cl) {
      Charts.renderDemographicsCharts(
        document.getElementById('chart-demo-freq'),
        document.getElementById('chart-demo-apps'),
        cl.demographics
      );
    }

    container.querySelectorAll('[data-audit-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.auditTab = btn.getAttribute('data-audit-tab');
        renderApp();
      });
    });

    const fileInput = document.getElementById('input-excel-file');
    const dropzone = document.getElementById('excel-dropzone');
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
  }

  /* ==================== MODAL ADD / EDIT SINGLE RESPONDENT (CRUD) ==================== */
  function openRespondentCrudModal(rawIndex) {
    const isEdit = typeof rawIndex === 'number' && rawIndex >= 0 && State.rawRows[rawIndex];
    const existingRow = isEdit ? State.rawRows[rawIndex] : null;
    const pCount = State.profileQuestions.length;
    const pairs = Engine.getCriteriaPairs(State.criteria.length);
    const pairStart = 1 + pCount;
    const ratingStart = pairStart + pairs.length;

    const draftProfile = State.profileQuestions.map(function (pq, qIdx) {
      if (existingRow && existingRow[1 + qIdx] !== undefined && existingRow[1 + qIdx] !== null) {
        return String(existingRow[1 + qIdx]);
      }
      if (pq.type === 'single_choice') return (pq.options && pq.options[0]) || 'Ya';
      if (pq.type === 'used_alternatives') return State.alternatives.map(function (a) { return a.name; }).join(', ');
      return '';
    });

    const draftPairs = pairs.map(function (_, pIdx) {
      if (existingRow) {
        const v = Number(existingRow[pairStart + pIdx]);
        if (isFinite(v) && v >= 1 && v <= 9) return Math.round(v);
      }
      return 5;
    });

    const draftRatings = {};
    for (let c = 0; c < State.criteria.length; c++) {
      for (let a = 0; a < State.alternatives.length; a++) {
        const cell = existingRow ? existingRow[ratingStart + c * State.alternatives.length + a] : 4;
        const num = Number(cell);
        draftRatings[c + ':' + a] = (isFinite(num) && num >= 1 && num <= 5) ? String(Math.round(num)) : 'skip';
      }
    }

    const html = `
      <div class="card-header" style="margin-bottom:12px;">
        <h2 class="card-title">${isEdit ? 'Edit Jawaban Responden (Baris #' + (rawIndex + 1) + ')' : 'Tambah Jawaban Responden Baru'}</h2>
        <button type="button" class="btn btn-outline btn-xs" id="rcm-close">&times;</button>
      </div>
      <form id="rcm-form">
        <div style="margin-bottom:14px;">
          <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">1. Jawaban Profil</div>
          <div class="grid-2">
            ${State.profileQuestions.map(function (pq, qIdx) {
              const cur = draftProfile[qIdx];
              if (pq.type === 'single_choice') {
                return `
                  <div>
                    <label class="field-label">${escapeHtml(pq.label)}</label>
                    <select class="select input-compact rcm-pq" data-q="${qIdx}">
                      ${(pq.options || ['Ya', 'Tidak']).map(function (opt) {
                        return `<option value="${escapeHtml(opt)}" ${cur === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`;
                      }).join('')}
                    </select>
                  </div>
                `;
              }
              return `
                <div>
                  <label class="field-label">${escapeHtml(pq.label)} ${pq.type === 'used_alternatives' ? '(pisahkan koma)' : ''}</label>
                  <input type="text" class="input input-compact rcm-pq" data-q="${qIdx}" value="${escapeHtml(cur)}" placeholder="${pq.type === 'used_alternatives' ? escapeHtml(State.alternatives.map(function (a) { return a.name; }).join(', ')) : ''}" />
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">2. Perbandingan Kriteria (1 = Kiri 9x, 5 = Sama, 9 = Kanan 9x)</div>
          <div class="grid-2">
            ${pairs.map(function (pair, pIdx) {
              const cL = State.criteria[pair[0]].name;
              const cR = State.criteria[pair[1]].name;
              return `
                <div class="rcm-pair-item">
                  <span class="rcm-pair-label">${escapeHtml(cL)} vs ${escapeHtml(cR)}</span>
                  <select class="select input-compact rcm-pair" data-p="${pIdx}" style="width:88px;flex-shrink:0;">
                    ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (v) {
                      return `<option value="${v}" ${draftPairs[pIdx] === v ? 'selected' : ''}>${v}</option>`;
                    }).join('')}
                  </select>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div style="margin-bottom:16px;">
          <div style="font-weight:700;font-size:13.5px;margin-bottom:8px;">3. Penilaian Alternatif (Skala 1–5 atau Belum Pernah Pakai)</div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Kriteria</th>
                  ${State.alternatives.map(function (a) { return `<th class="center">${escapeHtml(a.name)}</th>`; }).join('')}
                </tr>
              </thead>
              <tbody>
                ${State.criteria.map(function (c, cIdx) {
                  return `
                    <tr>
                      <td><strong>${escapeHtml(c.name)}</strong></td>
                      ${State.alternatives.map(function (_, aIdx) {
                        const val = draftRatings[cIdx + ':' + aIdx];
                        return `
                          <td class="center">
                            <select class="select input-compact rcm-rate" data-c="${cIdx}" data-a="${aIdx}">
                              <option value="skip" ${val === 'skip' ? 'selected' : ''}>Belum pakai</option>
                              ${['1', '2', '3', '4', '5'].map(function (r) {
                                return `<option value="${r}" ${val === r ? 'selected' : ''}>${r}</option>`;
                              }).join('')}
                            </select>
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

        <div class="modal-footer-actions">
          <button type="button" class="btn btn-outline" id="rcm-cancel">Batal</button>
          <button type="submit" class="btn btn-emerald">${isEdit ? 'Simpan Perubahan' : 'Tambah Responden'}</button>
        </div>
      </form>
    `;

    openModal(html, function (card, close) {
      card.querySelector('#rcm-close').addEventListener('click', close);
      card.querySelector('#rcm-cancel').addEventListener('click', close);
      card.querySelector('#rcm-form').addEventListener('submit', async function (e) {
        e.preventDefault();
        const ts = isEdit && existingRow[0] ? existingRow[0] : (SheetsAPI ? SheetsAPI.formatTimestampNow() : new Date().toISOString());
        const newRow = [ts];

        card.querySelectorAll('.rcm-pq').forEach(function (el) {
          newRow.push(el.value.trim());
        });
        card.querySelectorAll('.rcm-pair').forEach(function (el) {
          newRow.push(Number(el.value));
        });
        for (let c = 0; c < State.criteria.length; c++) {
          for (let a = 0; a < State.alternatives.length; a++) {
            const sel = card.querySelector(`.rcm-rate[data-c="${c}"][data-a="${a}"]`);
            const v = sel ? sel.value : 'skip';
            newRow.push(v === 'skip' ? 'Belum pernah pakai' : Number(v));
          }
        }

        if (isEdit) {
          State.rawRows[rawIndex] = newRow;
        } else {
          State.rawRows.push(newRow);
        }

        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        close();
        renderApp();

        if (State.gsUrl && SheetsAPI) {
          try {
            if (isEdit) {
              await SheetsAPI.updateResponse(State.gsUrl, {
                sheetName: State.activeSheetName,
                rowIndex: rawIndex,
                row: newRow
              });
            } else {
              await SheetsAPI.submitResponse(State.gsUrl, {
                sheetName: State.activeSheetName,
                headers: State.headers,
                row: newRow,
                bypassClosed: true
              });
            }
            showToast(isEdit ? 'Jawaban responden diperbarui di aplikasi & Google Sheets!' : 'Responden baru ditambahkan ke aplikasi & Google Sheets!');
            return;
          } catch (err) {
            showToast('Tersimpan lokal (gagal sinkron ke Google Sheets: ' + err.message + ').', true);
            return;
          }
        }
        showToast(isEdit ? 'Jawaban responden diperbarui & hasil AHP dihitung ulang.' : 'Responden baru ditambahkan & hasil AHP dihitung ulang.');
      });
    });
  }

  /* ==================== LEVEL 3: PUBLIC RESPONDENT FORM (?q=...) ==================== */
  function buildDefaultQForm() {
    const pairs = Engine.getCriteriaPairs(State.criteria.length);
    const profileVals = {};
    State.profileQuestions.forEach(function (pq) {
      if (pq.type === 'single_choice') {
        profileVals[pq.id] = (pq.options && pq.options[0]) || '';
      } else if (pq.type === 'checkboxes' || pq.type === 'used_alternatives') {
        profileVals[pq.id] = {};
      } else {
        profileVals[pq.id] = '';
      }
    });
    return {
      profileVals: profileVals,
      pairs: pairs.map(function () { return 5; }),
      ratings: {}
    };
  }

  function ensureQFormMatchesModel() {
    const pairCount = Engine.getCriteriaPairs(State.criteria.length).length;
    if (!State.qForm || !Array.isArray(State.qForm.pairs) || State.qForm.pairs.length !== pairCount) {
      State.qForm = buildDefaultQForm();
      return;
    }
    State.profileQuestions.forEach(function (pq) {
      if (State.qForm.profileVals[pq.id] === undefined) {
        if (pq.type === 'single_choice') State.qForm.profileVals[pq.id] = (pq.options && pq.options[0]) || '';
        else if (pq.type === 'checkboxes' || pq.type === 'used_alternatives') State.qForm.profileVals[pq.id] = {};
        else State.qForm.profileVals[pq.id] = '';
      }
    });
  }

  function getRespondentUsedAppsMap(f) {
    const usedPq = State.profileQuestions.find(function (q) {
      return q.role === 'used_alternatives' || q.type === 'used_alternatives';
    });
    if (!State.strictMode || !usedPq) {
      const allMap = {};
      State.alternatives.forEach(function (a) { allMap[a.name] = true; });
      return { enforced: false, map: allMap };
    }
    return { enforced: true, map: f.profileVals[usedPq.id] || {} };
  }

  function renderPublicRespondentPage(container) {
    ensureQFormMatchesModel();
    const f = State.qForm;
    const pairs = Engine.getCriteriaPairs(State.criteria.length);

    const previewBanner = !State.respondentLocked ? `
      <div class="resp-preview-banner">
        <span><strong>Mode Preview Responden</strong> — Begini tampilan kuesioner saat dibuka oleh responden melalui link.</span>
        <div class="btn-group">
          <button type="button" class="btn btn-outline btn-xs" id="btn-resp-copy-link" style="color:#ffffff;border-color:rgba(255,255,255,0.3);background:transparent;">Salin Link</button>
          <button type="button" class="btn btn-emerald btn-xs" id="btn-exit-preview">&larr; Kembali ke Admin</button>
        </div>
      </div>
    ` : '';

    if (State.status === 'closed') {
      container.innerHTML = `
        ${previewBanner}
        <div class="card resp-hero-card q-success-card">
          <h1 class="page-title" style="margin-bottom:8px;">${escapeHtml(State.modelName)}</h1>
          <p style="color:var(--text-soft);">Kuesioner ini sedang <strong>ditutup</strong> dan tidak lagi menerima jawaban baru. Terima kasih atas partisipasi Anda.</p>
        </div>
      `;
      bindPreviewBannerEvents();
      return;
    }

    if (State.questionnaireSubmitted) {
      container.innerHTML = `
        ${previewBanner}
        <div class="card resp-hero-card q-success-card">
          <div style="width:52px;height:52px;border-radius:999px;background:#dcfce7;color:#059669;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;margin-bottom:12px;">&#10003;</div>
          <h1 class="page-title" style="margin-bottom:8px;">Terima Kasih!</h1>
          <p style="color:var(--text-soft);margin-bottom:18px;">
            Jawaban Anda untuk kuesioner <strong>${escapeHtml(State.modelName)}</strong> telah berhasil disimpan.
          </p>
          <div class="btn-group" style="justify-content:center;">
            <button class="btn btn-primary" id="btn-q-fill-another">Kirim Jawaban Lain</button>
            ${!State.respondentLocked ? '<button class="btn btn-outline" id="btn-q-view-results">Lihat Hasil Analisis AHP</button>' : ''}
          </div>
        </div>
      `;
      bindPreviewBannerEvents();
      document.getElementById('btn-q-fill-another').addEventListener('click', function () {
        State.questionnaireSubmitted = false;
        renderApp();
      });
      const viewResBtn = document.getElementById('btn-q-view-results');
      if (viewResBtn) {
        viewResBtn.addEventListener('click', function () {
          State.questionnaireSubmitted = false;
          openFormWorkspace(State.activeFormId || State.activeSheetName, 'dashboard');
        });
      }
      return;
    }

    const usedInfo = getRespondentUsedAppsMap(f);
    const scaleBtns = [
      { b: 1, num: '9', sub: 'Kiri' },
      { b: 2, num: '7', sub: '' },
      { b: 3, num: '5', sub: '' },
      { b: 4, num: '3', sub: '' },
      { b: 5, num: '1', sub: 'Sama' },
      { b: 6, num: '3', sub: '' },
      { b: 7, num: '5', sub: '' },
      { b: 8, num: '7', sub: '' },
      { b: 9, num: '9', sub: 'Kanan' }
    ];

    container.innerHTML = `
      ${previewBanner}

      <div class="card resp-hero-card">
        <h1 class="page-title" style="margin-bottom:${State.description ? '8px' : '0'};">${escapeHtml(State.modelName)}</h1>
        ${State.description ? `<p style="color:var(--text-soft);font-size:14px;line-height:1.6;white-space:pre-line;margin:0;">${escapeHtml(State.description)}</p>` : ''}
      </div>

      ${State.profileQuestions.length > 0 ? `
        <div class="card">
          <div class="card-header">
            <h2 class="card-title"><span class="q-section-num">1</span>Informasi Responden</h2>
          </div>
          ${State.profileQuestions.map(function (pq) {
            const reqMark = pq.required !== false ? ' <span style="color:#dc2626;">*</span>' : '';
            if (pq.type === 'single_choice') {
              const cur = f.profileVals[pq.id];
              return `
                <div style="margin-bottom:14px;">
                  <label class="field-label">${escapeHtml(pq.label)}${reqMark}</label>
                  <select class="select pub-pq-select" data-pq="${escapeHtml(pq.id)}">
                    ${(pq.options || ['Ya', 'Tidak']).map(function (opt) {
                      return `<option value="${escapeHtml(opt)}" ${cur === opt ? 'selected' : ''}>${escapeHtml(opt)}</option>`;
                    }).join('')}
                  </select>
                </div>
              `;
            }
            if (pq.type === 'checkboxes' || pq.type === 'used_alternatives') {
              const opts = pq.type === 'used_alternatives'
                ? State.alternatives.map(function (a) { return a.name; })
                : (pq.options || []);
              const map = f.profileVals[pq.id] || {};
              return `
                <div style="margin-bottom:14px;">
                  <label class="field-label">${escapeHtml(pq.label)}${reqMark}</label>
                  <div class="q-check-grid">
                    ${opts.map(function (opt) {
                      const checked = Boolean(map[opt]);
                      return `
                        <button type="button" class="q-check-chip ${checked ? 'checked' : ''} pub-pq-check" data-pq="${escapeHtml(pq.id)}" data-opt="${escapeHtml(opt)}">
                          <span>${checked ? '&#9745;' : '&#9744;'}</span>
                          <span>${escapeHtml(opt)}</span>
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }
            return `
              <div style="margin-bottom:14px;">
                <label class="field-label">${escapeHtml(pq.label)}${reqMark}</label>
                <input type="text" class="input pub-pq-text" data-pq="${escapeHtml(pq.id)}" value="${escapeHtml(f.profileVals[pq.id] || '')}" placeholder="${escapeHtml(pq.placeholder || 'Jawaban Anda...')}" />
              </div>
            `;
          }).join('')}
        </div>
      ` : ''}

      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><span class="q-section-num">2</span>Perbandingan Kepentingan Kriteria (Skala 1–9)</h2>
        </div>
        <div class="q-scale-legend">
          <span><strong>1 (9x)</strong> = Kiri mutlak lebih penting</span>
          <span><strong>5 (1)</strong> = Sama penting</span>
          <span><strong>9 (9x)</strong> = Kanan mutlak lebih penting</span>
        </div>
        ${pairs.map(function (pair, pIdx) {
          const cL = State.criteria[pair[0]];
          const cR = State.criteria[pair[1]];
          const curVal = Number(f.pairs[pIdx] || 5);
          return `
            <div class="pw-row">
              <div class="pw-row-top">
                <span class="pw-left">${escapeHtml(cL.name)}</span>
                <span style="font-size:12px;color:var(--muted);font-weight:700;">vs</span>
                <span class="pw-right">${escapeHtml(cR.name)}</span>
              </div>
              ${(cL.description || cR.description) ? `
                <div class="q-desc-pair">
                  <span>${escapeHtml(cL.description || '')}</span>
                  <span style="text-align:right;">${escapeHtml(cR.description || '')}</span>
                </div>
              ` : ''}
              <div class="pw-radio-strip">
                ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (b) {
                  let cls = 'pw-scale-btn pub-pair-btn';
                  if (curVal === b) cls += b <= 5 ? ' active' : ' active-right';
                  return `
                    <button type="button" class="${cls}" data-p="${pIdx}" data-val="${b}" style="padding:10px 4px;">
                      <span class="pw-scale-num">${b}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title"><span class="q-section-num">3</span>Penilaian Alternatif per Kriteria (Skala 1–5)</h2>
          <span class="muted-small">1 = Sangat Kurang &bull; 5 = Sangat Baik</span>
        </div>
        ${State.criteria.map(function (c, cIdx) {
          return `
            <div class="q-rating-block">
              <div style="font-weight:700;font-size:14px;margin-bottom:2px;">${escapeHtml(c.name)}</div>
              ${c.ratingPrompt ? `<div class="muted-small" style="margin-bottom:6px;">${escapeHtml(c.ratingPrompt)}</div>` : ''}
              ${State.alternatives.map(function (a, aIdx) {
                const isUsed = Boolean(usedInfo.map[a.name]);
                const key = cIdx + ':' + aIdx;
                const curRating = Number(f.ratings[key] || 0);
                return `
                  <div class="q-rating-row">
                    <div style="font-weight:600;font-size:13.5px;">${escapeHtml(a.name)}</div>
                    ${isUsed ? `
                      <div class="q-rating-strip">
                        ${[1, 2, 3, 4, 5].map(function (r) {
                          return `<button type="button" class="q-rating-btn ${curRating === r ? 'active' : ''} pub-rate-btn" data-c="${cIdx}" data-a="${aIdx}" data-r="${r}">${r}</button>`;
                        }).join('')}
                      </div>
                    ` : `
                      <div class="q-rating-disabled">Belum pernah digunakan</div>
                    `}
                  </div>
                `;
              }).join('')}
            </div>
          `;
        }).join('')}

        <div class="q-submit-bar">
          <button type="button" class="btn btn-outline" id="pub-btn-reset">Reset</button>
          <button type="button" class="btn btn-emerald" id="pub-btn-submit" ${State.gsBusy ? 'disabled' : ''}>
            ${State.gsBusy ? 'Mengirim Jawaban...' : 'Kirim Jawaban Kuesioner'}
          </button>
        </div>
      </div>
    `;

    bindPreviewBannerEvents();

    container.querySelectorAll('.pub-pq-text').forEach(function (inp) {
      inp.addEventListener('input', function () {
        State.qForm.profileVals[inp.getAttribute('data-pq')] = inp.value;
      });
    });
    container.querySelectorAll('.pub-pq-select').forEach(function (sel) {
      sel.addEventListener('change', function () {
        State.qForm.profileVals[sel.getAttribute('data-pq')] = sel.value;
      });
    });
    container.querySelectorAll('.pub-pq-check').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const pqId = btn.getAttribute('data-pq');
        const opt = btn.getAttribute('data-opt');
        if (!State.qForm.profileVals[pqId]) State.qForm.profileVals[pqId] = {};
        State.qForm.profileVals[pqId][opt] = !State.qForm.profileVals[pqId][opt];
        renderApp();
      });
    });
    container.querySelectorAll('.pub-pair-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.qForm.pairs[Number(btn.getAttribute('data-p'))] = Number(btn.getAttribute('data-val'));
        renderApp();
      });
    });
    container.querySelectorAll('.pub-rate-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-c') + ':' + btn.getAttribute('data-a');
        State.qForm.ratings[key] = Number(btn.getAttribute('data-r'));
        renderApp();
      });
    });
    document.getElementById('pub-btn-reset').addEventListener('click', function () {
      State.qForm = buildDefaultQForm();
      renderApp();
    });
    document.getElementById('pub-btn-submit').addEventListener('click', submitPublicQuestionnaire);
  }

  function bindPreviewBannerEvents() {
    const exitBtn = document.getElementById('btn-exit-preview');
    if (exitBtn) {
      exitBtn.addEventListener('click', function () {
        if (getEntryType() === 'respondent') {
          openFormWorkspace(State.activeFormId || State.activeSheetName, 'form-builder');
        } else {
          State.viewMode = 'workspace';
          renderApp();
        }
      });
    }
    const copyBtn = document.getElementById('btn-resp-copy-link');
    if (copyBtn) {
      copyBtn.addEventListener('click', function () {
        copyShareUrlForForm(State.activeSheetName);
      });
    }
  }

  async function submitPublicQuestionnaire() {
    ensureQFormMatchesModel();
    const f = State.qForm;

    // Validate required profile questions
    for (let q = 0; q < State.profileQuestions.length; q++) {
      const pq = State.profileQuestions[q];
      if (pq.required === false) continue;
      const val = f.profileVals[pq.id];
      if (pq.type === 'checkboxes' || pq.type === 'used_alternatives') {
        const chosen = Object.keys(val || {}).filter(function (k) { return val[k]; });
        if (chosen.length === 0) {
          showToast('Mohon pilih minimal satu opsi pada: "' + pq.label + '"', true);
          return;
        }
      } else if (!String(val || '').trim()) {
        showToast('Mohon lengkapi pertanyaan: "' + pq.label + '"', true);
        return;
      }
    }

    const ts = SheetsAPI ? SheetsAPI.formatTimestampNow() : new Date().toISOString();
    const row = [ts];

    State.profileQuestions.forEach(function (pq) {
      const val = f.profileVals[pq.id];
      if (pq.type === 'checkboxes' || pq.type === 'used_alternatives') {
        const list = Object.keys(val || {}).filter(function (k) { return val[k]; });
        row.push(list.join(', '));
      } else {
        row.push(String(val || '').trim());
      }
    });

    const pairs = Engine.getCriteriaPairs(State.criteria.length);
    for (let p = 0; p < pairs.length; p++) {
      row.push(Number(f.pairs[p] || 5));
    }

    const usedInfo = getRespondentUsedAppsMap(f);
    for (let c = 0; c < State.criteria.length; c++) {
      for (let a = 0; a < State.alternatives.length; a++) {
        const altName = State.alternatives[a].name;
        if (!usedInfo.map[altName]) {
          row.push('Belum pernah pakai');
        } else {
          const rVal = Number(f.ratings[c + ':' + a] || 0);
          if (rVal < 1 || rVal > 5) {
            showToast('Mohon pilih nilai (1–5) untuk "' + altName + '" pada kriteria "' + State.criteria[c].name + '".', true);
            return;
          }
          row.push(rVal);
        }
      }
    }

    State.rawRows.push(row);
    recomputeAhpFromWorkspaceRows();
    persistWorkspaceToActiveForm();

    if (State.gsUrl && SheetsAPI) {
      State.gsBusy = true;
      renderApp();
      try {
        await SheetsAPI.submitResponse(State.gsUrl, {
          sheetName: State.activeSheetName,
          headers: State.headers,
          row: row
        });
        showToast('Jawaban Anda berhasil dikirim!');
      } catch (err) {
        showToast('Tersimpan di perangkat (gagal kirim ke cloud: ' + err.message + ').', true);
      } finally {
        State.gsBusy = false;
      }
    } else {
      showToast('Jawaban berhasil disimpan & dihitung ke hasil AHP!');
    }

    State.qForm = buildDefaultQForm();
    State.questionnaireSubmitted = true;
    window.scrollTo({ top: 0, behavior: 'smooth' });
    renderApp();
  }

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

  function renameAlternativeInState(idx, newName) {
    if (!State.alternatives[idx]) return false;
    const oldName = State.alternatives[idx].name;
    if (oldName === newName) return false;
    const usedQIdx = State.profileQuestions.findIndex(function (q) {
      return q.role === 'used_alternatives' || q.type === 'used_alternatives';
    });
    if (usedQIdx >= 0) {
      State.rawRows.forEach(function (r) {
        if (r && r[1 + usedQIdx]) {
          const tokens = String(r[1 + usedQIdx]).split(',').map(function (s) {
            return s.trim().toLowerCase() === oldName.toLowerCase() ? newName : s.trim();
          }).filter(Boolean);
          r[1 + usedQIdx] = tokens.join(', ');
        }
      });
    }
    State.alternatives[idx].name = newName;
    recomputeAhpFromWorkspaceRows();
    persistWorkspaceToActiveForm();
    return true;
  }

  function renameCriterionInState(idx, newName) {
    if (!State.criteria[idx]) return false;
    const oldName = State.criteria[idx].name;
    if (oldName === newName) return false;
    const curPrompt = State.criteria[idx].ratingPrompt || '';
    if (!curPrompt || curPrompt === ('Seberapa baik ' + oldName + '?') || curPrompt === ('Seberapa baik aspek ' + oldName + '?')) {
      State.criteria[idx].ratingPrompt = 'Seberapa baik aspek ' + newName + '?';
    }
    State.criteria[idx].name = newName;
    persistWorkspaceToActiveForm();
    return true;
  }

  function addCriterion(customName) {
    if (State.rawRows.length > 0 && !window.confirm('Menambah kriteria akan mereset data jawaban yang sudah ada pada kuesioner ini karena struktur pasangan perbandingan berubah. Lanjutkan?')) {
      return;
    }
    const idx = State.criteria.length + 1;
    const name = customName || ('Kriteria ' + idx);
    State.criteria.push({ id: 'C' + idx, name: name, description: '', ratingPrompt: 'Seberapa baik aspek ' + name + '?' });
    State.rawRows = [];
    State.criteriaMatrix.forEach(function (r) { r.push(1); });
    State.criteriaMatrix.push(new Array(State.criteria.length).fill(1));
    State.ratingsMeans.push(new Array(State.alternatives.length).fill(3.5));
    State.altPairwiseMatrices.push(makeIdentityMatrix(State.alternatives.length));
    recomputeAhpFromWorkspaceRows();
    persistWorkspaceToActiveForm();
    State.selectedNode = { type: 'crit', index: State.criteria.length - 1 };
    showToast(`Kriteria "${name}" ditambahkan.`);
    renderApp();
  }

  function removeCriterion(idx) {
    if (State.criteria.length <= 2) return;
    if (State.rawRows.length > 0 && !window.confirm('Menghapus kriteria akan mereset data jawaban pada kuesioner ini. Lanjutkan?')) {
      return;
    }
    const removed = State.criteria[idx].name;
    State.criteria.splice(idx, 1);
    State.rawRows = [];
    State.criteriaMatrix.splice(idx, 1);
    State.criteriaMatrix.forEach(function (r) { r.splice(idx, 1); });
    State.ratingsMeans.splice(idx, 1);
    State.altPairwiseMatrices.splice(idx, 1);
    if (State.sensCriterionIdx >= State.criteria.length) State.sensCriterionIdx = 0;
    if (State.compareTarget === 'crit:' + idx) State.compareTarget = 'goal';
    State.selectedNode = null;
    recomputeAhpFromWorkspaceRows();
    persistWorkspaceToActiveForm();
    showToast(`Kriteria "${removed}" dihapus.`);
    renderApp();
  }

  function addAlternative(customName) {
    if (State.rawRows.length > 0 && !window.confirm('Menambah alternatif akan mereset data jawaban pada kuesioner ini. Lanjutkan?')) {
      return;
    }
    const idx = State.alternatives.length + 1;
    const name = customName || ('Alternatif ' + idx);
    State.alternatives.push({ id: 'A' + idx, name: name, description: '' });
    State.rawRows = [];
    State.ratingsMeans.forEach(function (r) { r.push(3.5); });
    State.altPairwiseMatrices.forEach(function (mat) {
      mat.forEach(function (r) { r.push(1); });
      mat.push(new Array(State.alternatives.length).fill(1));
    });
    State.selectedNode = { type: 'alt', index: State.alternatives.length - 1 };
    recomputeAhpFromWorkspaceRows();
    persistWorkspaceToActiveForm();
    showToast(`Alternatif "${name}" ditambahkan.`);
    renderApp();
  }

  function removeAlternative(idx) {
    if (State.alternatives.length <= 2) return;
    if (State.rawRows.length > 0 && !window.confirm('Menghapus alternatif akan mereset data jawaban pada kuesioner ini. Lanjutkan?')) {
      return;
    }
    const removed = State.alternatives[idx].name;
    State.alternatives.splice(idx, 1);
    State.rawRows = [];
    State.ratingsMeans.forEach(function (r) { r.splice(idx, 1); });
    State.altPairwiseMatrices.forEach(function (mat) {
      mat.splice(idx, 1);
      mat.forEach(function (r) { r.splice(idx, 1); });
    });
    State.selectedNode = null;
    recomputeAhpFromWorkspaceRows();
    persistWorkspaceToActiveForm();
    showToast(`Alternatif "${removed}" dihapus.`);
    renderApp();
  }

  /* ==================== PAIRWISE & RATINGS CALCULATOR ==================== */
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
    const hasResp = snap.cleaning && snap.cleaning.summary.validRespondents > 0;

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
        ` : (hasResp ? '<button class="btn btn-outline btn-sm" id="btn-reset-aij">Hitung Ulang dari Responden</button>' : '')}
      </div>

      ${showRatings ? renderRatingsCalculatorCard(snap, ctx.critIdx) : renderFourModeCalculator(snap, ctx)}
    `;

    container.querySelectorAll('[data-cmp-target]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        State.compareTarget = btn.getAttribute('data-cmp-target');
        State.activePair = [0, 1];
        renderApp();
      });
    });

    const resetAijBtn = document.getElementById('btn-reset-aij');
    if (resetAijBtn && hasResp) {
      resetAijBtn.addEventListener('click', function () {
        recomputeAhpFromWorkspaceRows();
        persistWorkspaceToActiveForm();
        showToast('Matriks kriteria dikembalikan ke agregasi Geometric Mean (AIJ) responden.');
        renderApp();
      });
    }

    const rBtn = document.getElementById('pw-mode-ratings');
    const pBtn = document.getElementById('pw-mode-pairwise');
    if (rBtn && pBtn) {
      rBtn.addEventListener('click', function () {
        State.altEvalMode = 'ratings';
        persistWorkspaceToActiveForm();
        renderApp();
      });
      pBtn.addEventListener('click', function () {
        if (State.altEvalMode !== 'pairwise') {
          State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
        }
        State.altEvalMode = 'pairwise';
        persistWorkspaceToActiveForm();
        renderApp();
      });
    }

    if (showRatings) wireRatingsEvents(snap);
    else wireFourModeEvents(ctx);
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
              <div class="card-header"><h2 class="card-title">Deviasi Terbesar</h2></div>
              <div class="table-wrap">
                <table class="data-table">
                  <thead><tr><th>Pasangan</th><th class="num">Input</th><th class="num">Ideal</th></tr></thead>
                  <tbody>
                    ${helperPairs.map(function (hp) {
                      const actStr = hp.actual >= 1 ? hp.actual.toFixed(2) : ('1/' + (1 / hp.actual).toFixed(2));
                      const idStr = hp.ideal >= 1 ? hp.ideal.toFixed(2) : ('1/' + (1 / hp.ideal).toFixed(2));
                      return `<tr><td><strong>${escapeHtml(hp.leftName)}</strong> vs ${escapeHtml(hp.rightName)}</td><td class="num">${actStr}</td><td class="num" style="color:var(--emerald-dark);font-weight:700;">${idStr}</td></tr>`;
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
              ${names.slice(1).map(function (colName) { return `<th class="col-head">${escapeHtml(colName)}</th>`; }).join('')}
            </tr>
          </thead>
          <tbody>
            ${names.slice(0, n - 1).map(function (rowName, i) {
              return `
                <tr>
                  <td class="row-head">${escapeHtml(rowName)}</td>
                  ${names.slice(1).map(function (_, colOffset) {
                    const j = colOffset + 1;
                    if (j <= i) return `<td class="sd-cell-empty"></td>`;
                    const val = mat[i][j] || 1;
                    const leftWins = val >= 1;
                    const displayNum = leftWins ? val : (1 / val);
                    const isAct = i === activeI && j === activeJ;
                    return `
                      <td class="sd-cell ${isAct ? 'active-cell' : ''}">
                        <div class="sd-cell-inner">
                          <button type="button" class="sd-dir-btn ${leftWins ? 'dir-left' : 'dir-up'} sd-toggle-dir" data-i="${i}" data-j="${j}">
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
          <div class="pw-row-top has-mid-pill">
            <div class="pw-left">${escapeHtml(names[i])}</div>
            <span class="status-pill pill-slate pw-mid-pill">${val >= 1 ? escapeHtml(names[i]) + ' (' + val.toFixed(2) + 'x)' : escapeHtml(names[j]) + ' (' + (1 / val).toFixed(2) + 'x)'}</span>
            <div class="pw-right">${escapeHtml(names[j])}</div>
          </div>
          <div class="pw-radio-strip">
            ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (b) {
              const sLabel = Engine.formatSaatyValue(Engine.bipolarToSaaty(b));
              const act = nearestBipolar === b;
              const cls = act ? (b > 5 ? 'active-right' : 'active') : '';
              return `<button type="button" class="pw-scale-btn ${cls}" data-i="${i}" data-j="${j}" data-bipolar="${b}"><span class="pw-scale-num">${b}</span><span class="pw-scale-sub">${sLabel}</span></button>`;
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
      const leftPct = Math.max(10, Math.min(90, (val / (1 + val)) * 100));
      const rightPct = 100 - leftPct;
      return `
        <div class="pw-row">
          <div class="pw-row-top has-mid-pill">
            <div class="pw-left">${escapeHtml(names[i])} (${leftPct.toFixed(1)}%)</div>
            <span class="status-pill pill-slate pw-mid-pill">Rasio ${val >= 1 ? val.toFixed(2) + ' : 1' : '1 : ' + (1 / val).toFixed(2)}</span>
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
          <div class="pw-verbal-grid">
            <div class="pw-verbal-pair"><strong>${escapeHtml(names[i])}</strong> vs <strong style="color:var(--teal-deep);">${escapeHtml(names[j])}</strong></div>
            <button type="button" class="btn btn-outline btn-xs pw-verbal-dir" data-i="${i}" data-j="${j}">
              ${leftWins ? escapeHtml(names[i]) + ' lebih penting' : escapeHtml(names[j]) + ' lebih penting'}
            </button>
            <select class="select pw-verbal-select" data-i="${i}" data-j="${j}">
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
      persistWorkspaceToActiveForm();
      renderApp();
    }

    document.querySelectorAll('.sd-toggle-dir').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const i = Number(btn.getAttribute('data-i'));
        const j = Number(btn.getAttribute('data-j'));
        commitPairValue(i, j, 1 / (mat[i][j] || 1));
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
          showToast('Masukkan angka positif atau pecahan valid.', true);
          renderApp();
          return;
        }
        const leftWins = (mat[i][j] || 1) >= 1;
        commitPairValue(i, j, leftWins ? mag : 1 / mag);
      });
    });

    document.querySelectorAll('.pw-scale-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        commitPairValue(
          Number(btn.getAttribute('data-i')),
          Number(btn.getAttribute('data-j')),
          Engine.bipolarToSaaty(Number(btn.getAttribute('data-bipolar')))
        );
      });
    });

    document.querySelectorAll('.pw-graphical-slider').forEach(function (sl) {
      sl.addEventListener('change', function () {
        const p = Number(sl.value) / 100;
        const ratio = Math.max(1 / 9, Math.min(9, p / (1 - p)));
        commitPairValue(Number(sl.getAttribute('data-i')), Number(sl.getAttribute('data-j')), ratio);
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
    const hasResp = snap.cleaning && snap.cleaning.summary.validRespondents > 0;
    return `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">Skor Ratings Alternatif (1–5)</h2>
          <div class="btn-group">
            ${hasResp ? '<button class="btn btn-outline btn-xs" id="btn-reset-ratings">Reset Strict Mean</button>' : ''}
            <button class="btn btn-primary btn-xs" id="btn-convert-pairwise">Konversi ke Pairwise &rarr;</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table ratings-table">
            <thead>
              <tr>
                <th>Kriteria</th>
                <th class="num">Bobot</th>
                ${snap.altNames.map(function (a) { return `<th class="center" colspan="2">${escapeHtml(a)}</th>`; }).join('')}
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
                      const meanVal = (State.ratingsMeans[rIdx] && State.ratingsMeans[rIdx][aIdx]) || 0;
                      const loc = (snap.altLocalMatrix[rIdx] && snap.altLocalMatrix[rIdx][aIdx]) || 0;
                      const nCount = State.strictCounts && State.strictCounts[rIdx] ? State.strictCounts[rIdx][aIdx] : null;
                      return `
                        <td class="center">
                          <input type="number" step="0.01" min="0" max="5" class="input input-compact rating-mean-input" data-c="${rIdx}" data-a="${aIdx}" value="${meanVal.toFixed(4)}" />
                          ${nCount !== null ? `<div class="muted-small">n=${nCount}</div>` : ''}
                        </td>
                        <td class="num"><strong>${(loc * 100).toFixed(2)}%</strong></td>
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
        persistWorkspaceToActiveForm();
        showToast('Skor rata-rata dikembalikan ke hasil kuesioner.');
        renderApp();
      });
    }

    const convBtn = document.getElementById('btn-convert-pairwise');
    if (convBtn) {
      convBtn.addEventListener('click', function () {
        State.altPairwiseMatrices = Engine.ratingsToPairwiseMatrices(State.ratingsMeans);
        State.altEvalMode = 'pairwise';
        persistWorkspaceToActiveForm();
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
        persistWorkspaceToActiveForm();
        renderApp();
      });
    });
  }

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

  /* ==================== AUDIT & IMPORT HELPERS ==================== */
  function renderAuditTableHtml(cl) {
    if (State.auditTab === 'nontarget') {
      const rows = cl.audit.excludedNonTargetRows;
      if (!rows.length) return '<div class="muted-small">Tidak ada baris non-target.</div>';
      return `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Baris</th><th>Timestamp</th><th>Identitas</th><th>Status</th><th>Alasan</th></tr></thead>
            <tbody>
              ${rows.map(function (r) {
                return `<tr><td><strong>Baris ${r.excelRow}</strong></td><td>${escapeHtml(r.timestamp)}</td><td>${escapeHtml(r.nim || '-')}</td><td><span class="status-pill pill-red"><span class="status-dot"></span>${escapeHtml(r.status)}</span></td><td>${escapeHtml(r.reason)}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
    const rows = cl.audit.excludedRatingCells;
    if (!rows.length) return '<div class="muted-small">Tidak ada sel rating yang ditolak oleh Strict Mode.</div>';
    return `
      <div class="table-wrap table-scroll">
        <table class="data-table">
          <thead><tr><th>Baris</th><th>Identitas</th><th>Alternatif Dicentang</th><th>Dinilai (Ditolak)</th><th>Kriteria</th><th class="center">Skor</th></tr></thead>
          <tbody>
            ${rows.map(function (r) {
              return `<tr><td>Baris ${r.excelRow}</td><td><strong>${escapeHtml(r.nim)}</strong></td><td>${escapeHtml(r.declaredApps)}</td><td><span class="status-pill pill-amber"><span class="status-dot"></span>${escapeHtml(r.alternative)}</span></td><td>${escapeHtml(r.criterion)}</td><td class="center">${r.rawValue}</td></tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderIndividualCrHtml(indCR) {
    if (!indCR.items.length) return '<div class="muted-small">Belum ada responden valid untuk dihitung CR individunya.</div>';
    return `
      <div class="table-wrap table-scroll">
        <table class="data-table">
          <thead><tr><th>Baris</th><th>Identitas</th><th>Demografi</th><th class="num">&lambda;max</th><th class="num">CI</th><th class="num">CR</th><th class="center">Status</th></tr></thead>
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
      .then(async function (dataset) {
        State.rawRows = dataset.rawRows || [];
        if (Array.isArray(dataset.headers) && dataset.headers.length) {
          State.headers = dataset.headers;
        }
        recomputeAhpFromWorkspaceRows();
        State.altEvalMode = 'ratings';
        persistWorkspaceToActiveForm();
        State.responsesSubTab = 'crud';
        renderApp();
        if (State.gsUrl) {
          await syncActiveFormToCloud(true);
        } else {
          showToast(`Berhasil mengimpor ${dataset.fileName}: ${State.cleaning.summary.validRespondents} responden valid.`);
        }
      })
      .catch(function (err) {
        showToast(err.message || 'Gagal membaca file Excel.', true);
      });
  }

  /* ==================== EXPORT & JURNAL ==================== */
  function renderExportPage(container, snap) {
    const journalText = State.journalFormat === 'latex'
      ? IO.generateJournalLatex(snap)
      : IO.generateJournalMarkdown(snap);

    container.innerHTML = `
      <div class="page-header"><h1 class="page-title">Export &amp; Laporan</h1></div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Data &amp; Proyek</h2></div>
          <div class="btn-group">
            <button class="btn btn-primary btn-sm" id="btn-exp-xlsx">Laporan Excel (.xlsx)</button>
            <button class="btn btn-outline btn-sm" id="btn-exp-json">Simpan Kuesioner (.json)</button>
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
      const mode = IO.exportExcelWorkbook(snap, 'AHP_Laporan_' + State.activeSheetName);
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

    document.getElementById('btn-fmt-md').addEventListener('click', function () { State.journalFormat = 'markdown'; renderApp(); });
    document.getElementById('btn-fmt-tex').addEventListener('click', function () { State.journalFormat = 'latex'; renderApp(); });
    document.getElementById('btn-copy-journal').addEventListener('click', function () {
      const box = document.getElementById('journal-code-box');
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(box.value).then(function () { showToast('Tabel berhasil disalin ke clipboard.'); });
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

  /* ==================== GLOBAL EVENTS & BOOTSTRAP ==================== */
  function bindGlobalEvents() {
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setActivePage(btn.getAttribute('data-page'));
      });
    });

    const backFormsBtn = document.getElementById('btn-back-to-forms');
    if (backFormsBtn) backFormsBtn.addEventListener('click', goHome);
    const brandHomeBtn = document.getElementById('brand-go-home');
    if (brandHomeBtn) brandHomeBtn.addEventListener('click', goHome);

    const toggleSbBtn = document.getElementById('btn-toggle-sidebar');
    if (toggleSbBtn) toggleSbBtn.addEventListener('click', function () { setSidebarOpen(true); });
    const closeSbBtn = document.getElementById('btn-close-sidebar');
    if (closeSbBtn) closeSbBtn.addEventListener('click', function () { setSidebarOpen(false); });
    const backdropEl = document.getElementById('sidebar-backdrop');
    if (backdropEl) backdropEl.addEventListener('click', function () { setSidebarOpen(false); });

    const modalOverlay = document.getElementById('modal-overlay');
    if (modalOverlay) {
      modalOverlay.addEventListener('click', function (e) {
        if (e.target === modalOverlay) closeModal();
      });
    }

    const topModelInp = document.getElementById('topbar-model-input');
    if (topModelInp) {
      topModelInp.addEventListener('change', function (e) {
        State.modelName = e.target.value.trim() || 'Kuesioner AHP';
        persistWorkspaceToActiveForm();
        updateTopbar(getSnapshot());
        if (State.activePage === 'form-builder') renderApp();
      });
    }

    const cloudModalBtn = document.getElementById('btn-open-cloud-modal');
    if (cloudModalBtn) cloudModalBtn.addEventListener('click', openCloudAndPinModal);
    const quickSynthBtn = document.getElementById('btn-quick-synthesize');
    if (quickSynthBtn) {
      quickSynthBtn.addEventListener('click', function () {
        setActivePage('dashboard');
      });
    }

    const previewFormBtn = document.getElementById('btn-sidebar-preview-form');
    if (previewFormBtn) {
      previewFormBtn.addEventListener('click', function () {
        openRespondentPreview(State.activeFormId || State.activeSheetName);
      });
    }

    const copyLinkBtn = document.getElementById('btn-sidebar-copy-link');
    if (copyLinkBtn) {
      copyLinkBtn.addEventListener('click', function () {
        persistWorkspaceToActiveForm();
        copyShareUrlForForm(State.activeSheetName);
      });
    }

    const saveJsonBtn = document.getElementById('btn-save-json');
    if (saveJsonBtn) {
      saveJsonBtn.addEventListener('click', function () {
        persistWorkspaceToActiveForm();
        const form = findFormById(State.activeFormId);
        const payload = {
          version: '3.0',
          form: form,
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
        IO.exportProjectJson(payload, State.activeSheetName + '.json');
        showToast('File kuesioner .json berhasil disimpan.');
      });
    }

    const loadJsonInp = document.getElementById('input-load-json');
    if (loadJsonInp) {
      loadJsonInp.addEventListener('change', function (e) {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const parsed = JSON.parse(reader.result);
            const rawForm = parsed.form || parsed;
            rawForm.sheetName = ensureUniqueSheetName(rawForm.sheetName || rawForm.modelName || file.name.replace(/\.json$/i, ''));
            rawForm.id = rawForm.sheetName;
            const norm = normalizeFormObject(rawForm);
            State.forms.unshift(norm);
            saveAllFormsToLocal();
            openFormWorkspace(norm.id, 'dashboard');
            showToast(`Kuesioner "${norm.title}" berhasil dimuat.`);
          } catch (err) {
            showToast('File JSON tidak valid.', true);
          }
        };
        reader.readAsText(file);
        e.target.value = '';
      });
    }

    window.addEventListener('resize', function () {
      if (State.viewMode === 'workspace' && State.activePage === 'builder') {
        requestAnimationFrame(drawClusterConnectors);
      }
    });

    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        const modalEl = document.getElementById('modal-overlay');
        if (modalEl && !modalEl.hidden) {
          closeModal();
          return;
        }
        const sidebarEl = document.getElementById('sidebar');
        if (sidebarEl && sidebarEl.classList.contains('open')) {
          setSidebarOpen(false);
          return;
        }
        if (State.viewMode === 'workspace' && State.activePage === 'builder' && State.selectedNode !== null) {
          State.selectedNode = null;
          renderApp();
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initFormsStore();
    bindGlobalEvents();

    const entry = getEntryType();
    const params = new URLSearchParams(window.location.search);
    const gsParam = params.get('g') || params.get('gs');
    const qParam = params.get('q') || params.get('kuesioner');
    const idParam = params.get('id');
    const pageParam = params.get('page');

    if (gsParam && SheetsAPI) {
      State.gsUrl = SheetsAPI.setStoredUrl(SheetsAPI.expandGasParam(gsParam));
    }

    if (entry === 'respondent' || qParam) {
      const targetSheet = SheetsAPI
        ? SheetsAPI.sanitizeSheetName(qParam || SheetsAPI.getActiveFormId() || State.forms[0].sheetName)
        : (qParam || State.forms[0].sheetName);
      const localMatch = findFormById(targetSheet);
      if (localMatch) {
        loadFormIntoWorkspace(localMatch.id);
      } else {
        State.activeSheetName = targetSheet;
      }
      State.respondentLocked = params.get('admin') !== '1';
      State.viewMode = 'respondent';
      renderApp();
      if (State.gsUrl) {
        pullActiveFormFromCloud(targetSheet, true);
      }
      return;
    }

    if (entry === 'workspace') {
      const targetId = idParam || (SheetsAPI && SheetsAPI.getActiveFormId()) || (State.forms[0] && State.forms[0].id);
      if (targetId) {
        loadFormIntoWorkspace(targetId);
        if (SheetsAPI) SheetsAPI.setActiveFormId(targetId);
      }
      State.viewMode = 'workspace';
      State.activePage = pageParam || 'dashboard';
      renderApp();
      return;
    }

    State.viewMode = 'home';
    renderApp();
  });
})(typeof window !== 'undefined' ? window : globalThis);
