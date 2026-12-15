/* AHP Studio — Core State, Store, AHP Snapshot & Shared UI Helpers */
const root = typeof window !== 'undefined' ? window : globalThis;
const Studio = root.AHPStudio || {};
export const Engine = Studio.Engine;
export const Charts = Studio.Charts;
export const IO = Studio.IO;
export const Preset = Studio.PresetData;
export const SheetsAPI = root.AHPSheetsAPI;

let _renderAppImpl = function () {};
export function setRenderApp(fn) {
  _renderAppImpl = typeof fn === 'function' ? fn : function () {};
}
export function renderApp() {
  return _renderAppImpl();
}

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
  const AuthAPI = window.AHPAuthAPI;
  const currentUser = AuthAPI && AuthAPI.getToken() ? AuthAPI.getCurrentUser() : null;
  const ownerId = currentUser && currentUser.id ? String(currentUser.id) : '';

  if (ownerId) {
    try {
      const prevOwner = localStorage.getItem('ahp_studio_forms_owner_v1') || '';
      if (prevOwner !== ownerId) {
        localStorage.removeItem('ahp_studio_forms_store_v2');
        localStorage.removeItem('ahp_studio_active_form_id_v1');
        localStorage.setItem('ahp_studio_forms_owner_v1', ownerId);
      }
    } catch (e) {}
  }

  const stored = SheetsAPI ? SheetsAPI.loadStoredForms() : null;
  if (stored && stored.length > 0) {
    State.forms = stored.map(normalizeFormObject);
  } else if (ownerId) {
    State.forms = [];
  } else {
    State.forms = [buildKelompok5FormObject()];
    saveAllFormsToLocal();
  }

  if (State.forms.length > 0) {
    if (!State.activeFormId || !findFormById(State.activeFormId)) {
      State.activeFormId = State.forms[0].id;
    }
    loadFormIntoWorkspace(State.activeFormId);
  } else {
    State.activeFormId = '';
  }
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
  scheduleDbFormSync(form);
}

let dbSyncTimer = null;
function scheduleDbFormSync(form) {
  const AuthAPI = window.AHPAuthAPI;
  if (!AuthAPI || !AuthAPI.getToken() || !form || !form.id) return;
  if (dbSyncTimer) clearTimeout(dbSyncTimer);
  const snapshot = deepClone(form);
  dbSyncTimer = setTimeout(function () {
    AuthAPI.saveForm(snapshot).catch(function () {});
  }, 450);
}

async function pullFormsFromDatabase() {
  const AuthAPI = window.AHPAuthAPI;
  if (!AuthAPI || !AuthAPI.getToken()) return;
  const currentUser = AuthAPI.getCurrentUser();
  try {
    const remoteItems = await AuthAPI.listForms();
    if (!Array.isArray(remoteItems)) return;

    const dbForms = [];
    remoteItems.forEach(function (item) {
      if (!item || !item.form || !item.form.id) return;
      dbForms.push(normalizeFormObject(item.form));
    });

    // Seed Kelompok 5 preset ONLY for owner/admin account when they have no forms yet
    const isOwnerAccount =
      currentUser &&
      (currentUser.role === 'admin' ||
        String(currentUser.email || '').toLowerCase() === 'fahrilmuhhammad@gmail.com');
    const seedFlagKey = currentUser ? 'ahp_studio_k5_seeded_' + currentUser.id : '';

    if (isOwnerAccount && dbForms.length === 0 && seedFlagKey && !localStorage.getItem(seedFlagKey)) {
      const k5 = buildKelompok5FormObject();
      try {
        await AuthAPI.saveForm(k5);
        localStorage.setItem(seedFlagKey, '1');
        dbForms.push(k5);
      } catch (e) {}
    }

    State.forms = dbForms;
    if (State.forms.length > 0) {
      if (!State.activeFormId || !findFormById(State.activeFormId)) {
        State.activeFormId = State.forms[0].id;
      }
      loadFormIntoWorkspace(State.activeFormId);
    } else {
      State.activeFormId = '';
    }
    saveAllFormsToLocal();
    renderApp();
  } catch (e) {
    // Ignore if offline or unauthorized
  }
}

async function pullResponsesFromDatabase(formId) {
  const AuthAPI = window.AHPAuthAPI;
  if (!AuthAPI || !AuthAPI.getToken() || !formId) return;
  try {
    const dbRows = await AuthAPI.getResponses(formId);
    if (!Array.isArray(dbRows) || dbRows.length === 0) return;
    const existingSigs = new Set(
      State.rawRows.map(function (r) {
        return JSON.stringify(r);
      })
    );
    let added = 0;
    dbRows.slice().reverse().forEach(function (item) {
      const row = item && item.data && Array.isArray(item.data.row) ? item.data.row : null;
      if (!row) return;
      const sig = JSON.stringify(row);
      if (!existingSigs.has(sig)) {
        existingSigs.add(sig);
        State.rawRows.push(row);
        added++;
      }
    });
    if (added > 0) {
      recomputeAhpFromWorkspaceRows();
      persistWorkspaceToActiveForm();
      renderApp();
    }
  } catch (e) {
    // Ignore if offline or form not yet in DB
  }
}

async function loadPublicFormFromDatabase(formId) {
  const AuthAPI = window.AHPAuthAPI;
  if (!AuthAPI || !formId) return;
  try {
    const res = await AuthAPI.getForm(formId, true);
    if (res && res.form && res.form.id) {
      const rf = normalizeFormObject(res.form);
      const idx = State.forms.findIndex(function (x) { return x.id === rf.id; });
      if (idx >= 0) State.forms[idx] = rf;
      else State.forms.push(rf);
      saveAllFormsToLocal();
      loadFormIntoWorkspace(rf.id);
      renderApp();
    }
  } catch (e) {
    // Keep local fallback
  }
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
    window.location.href = buildRelativePageUrl('forms.html', {});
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

  if (homeBrand) homeBrand.hidden = !isHome;
  if (searchWrap) searchWrap.hidden = isHome;
  if (quickSynthBtn) quickSynthBtn.hidden = isHome;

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


export {
  SAATY_VERBAL,
  EDIT_ICON_SVG,
  State,
  escapeHtml,
  deepClone,
  makeIdentityMatrix,
  cloneMatrix,
  parseMatrixInput,
  buildKelompok5FormObject,
  buildBlankQuestionnaireObject,
  ensureUniqueSheetName,
  initFormsStore,
  normalizeFormObject,
  findFormById,
  saveAllFormsToLocal,
  persistWorkspaceToActiveForm,
  scheduleDbFormSync,
  pullFormsFromDatabase,
  pullResponsesFromDatabase,
  loadPublicFormFromDatabase,
  loadFormIntoWorkspace,
  recomputeAhpFromWorkspaceRows,
  computeFormQuickSummary,
  getSnapshot,
  showToast,
  openModal,
  closeModal,
  setSidebarOpen,
  setActivePage,
  getEntryType,
  buildRelativePageUrl,
  goHome,
  openFormWorkspace,
  openRespondentPreview,
  updateTopbar,
  stripRowsFromFormConfig,
  syncActiveFormToCloud,
  pullActiveFormFromCloud,
  buildShareUrlForSheet,
  copyShareUrlForForm,
  buildDefaultQForm,
  ensureQFormMatchesModel,
  getRespondentUsedAppsMap,
  renameAlternativeInState,
  renameCriterionInState,
  addCriterion,
  removeCriterion,
  addAlternative,
  removeAlternative
};
