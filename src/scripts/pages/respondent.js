/* AHP Studio — Public Respondent Questionnaire Page */
import {
  Engine,
  State,
  SheetsAPI,
  escapeHtml,
  initFormsStore,
  findFormById,
  loadFormIntoWorkspace,
  recomputeAhpFromWorkspaceRows,
  persistWorkspaceToActiveForm,
  loadPublicFormFromDatabase,
  pullActiveFormFromCloud,
  showToast,
  getEntryType,
  openFormWorkspace,
  copyShareUrlForForm,
  buildDefaultQForm,
  ensureQFormMatchesModel,
  getRespondentUsedAppsMap,
  setRenderApp,
  renderApp
} from '../core/store.js';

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
        <div style="width:52px;height:52px;border-radius:999px;background:#cffafe;color:#155e75;display:inline-flex;align-items:center;justify-content:center;font-size:24px;font-weight:800;margin-bottom:12px;">&#10003;</div>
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

  let savedToDb = false;
  if (window.AHPAuthAPI) {
    try {
      await window.AHPAuthAPI.submitResponse(State.activeFormId, {
        row: row,
        respondentName: String(row[1] || 'Responden'),
        headers: State.headers
      });
      savedToDb = true;
    } catch (dbErr) {
      // Fallback silently if form is preset/local-only or XAMPP API is offline
    }
  }

  if (State.gsUrl && SheetsAPI) {
    State.gsBusy = true;
    renderApp();
    try {
      await SheetsAPI.submitResponse(State.gsUrl, {
        sheetName: State.activeSheetName,
        headers: State.headers,
        row: row
      });
      showToast(savedToDb ? 'Jawaban berhasil disimpan ke Database & Sheet!' : 'Jawaban Anda berhasil dikirim!');
    } catch (err) {
      showToast(savedToDb ? 'Jawaban tersimpan di Database MySQL!' : ('Tersimpan di perangkat (gagal kirim ke cloud: ' + err.message + ').'), !savedToDb);
    } finally {
      State.gsBusy = false;
    }
  } else {
    showToast(savedToDb ? 'Jawaban Anda berhasil disimpan ke Database MySQL!' : 'Jawaban berhasil disimpan & dihitung ke hasil AHP!');
  }

  State.qForm = buildDefaultQForm();
  State.questionnaireSubmitted = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderApp();
}


export function initRespondentPage() {
  initFormsStore();

  setRenderApp(function () {
    const container = document.getElementById('page-content');
    if (!container) return;
    State.viewMode = 'respondent';
    renderPublicRespondentPage(container);
  });

  const params = new URLSearchParams(window.location.search);
  const gsParam = params.get('g') || params.get('gs');
  const qParam = params.get('q') || params.get('kuesioner');

  if (gsParam && SheetsAPI) {
    State.gsUrl = SheetsAPI.setStoredUrl(SheetsAPI.expandGasParam(gsParam));
  }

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

  if (!localMatch && window.AHPAuthAPI) {
    loadPublicFormFromDatabase(targetSheet);
  }
  if (State.gsUrl) {
    pullActiveFormFromCloud(targetSheet, true);
  }
}
