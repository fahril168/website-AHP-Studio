/* Workspace Module — Desain Pertanyaan (Form Builder) */
import {
  Engine,
  State,
  SheetsAPI,
  escapeHtml,
  ensureUniqueSheetName,
  findFormById,
  persistWorkspaceToActiveForm,
  recomputeAhpFromWorkspaceRows,
  syncActiveFormToCloud,
  showToast,
  openRespondentPreview,
  buildShareUrlForSheet,
  copyShareUrlForForm,
  updateTopbar,
  getSnapshot,
  addCriterion,
  removeCriterion,
  renameCriterionInState,
  addAlternative,
  removeAlternative,
  renameAlternativeInState,
  renderApp
} from '../core/store.js';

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


export { renderFormBuilderPage };
