/* AHP Studio — Home Page (Daftar & CRUD Kuesioner) */
import {
  State,
  SheetsAPI,
  escapeHtml,
  deepClone,
  initFormsStore,
  findFormById,
  saveAllFormsToLocal,
  loadFormIntoWorkspace,
  computeFormQuickSummary,
  scheduleDbFormSync,
  pullFormsFromDatabase,
  buildBlankQuestionnaireObject,
  ensureUniqueSheetName,
  stripRowsFromFormConfig,
  showToast,
  openModal,
  closeModal,
  openFormWorkspace,
  openRespondentPreview,
  copyShareUrlForForm,
  updateTopbar,
  setRenderApp,
  renderApp
} from '../core/store.js';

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
        <button class="btn btn-emerald btn-sm" id="btn-home-create-form">+ Buat Kuesioner Baru</button>
      </div>
    </div>

    <div class="kpi-grid-4">
      <div class="kpi-pastel kpi-periwinkle" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Total Kuesioner</div>
        <div class="kpi-value" style="margin:6px 0 0;">${State.forms.length}</div>
      </div>
      <div class="kpi-pastel kpi-mint" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Kuesioner Dibuka</div>
        <div class="kpi-value" style="margin:6px 0 0;">${openCount}</div>
      </div>
      <div class="kpi-pastel kpi-peach" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Kuesioner Ditutup</div>
        <div class="kpi-value" style="margin:6px 0 0;">${State.forms.length - openCount}</div>
      </div>
      <div class="kpi-pastel kpi-aqua" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Total Responden Valid</div>
        <div class="kpi-value" style="margin:6px 0 0;">${totalValidAll}</div>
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
                  <div class="form-card-top-actions">
                    <button type="button" class="status-pill ${isOpen ? 'pill-green' : 'pill-amber'} btn-card-toggle-status" data-id="${escapeHtml(f.id)}" style="cursor:pointer;border:none;" title="Klik untuk Buka/Tutup Kuesioner">
                      <span class="status-dot"></span>${isOpen ? 'Dibuka' : 'Ditutup'}
                    </button>
                    <div class="card-more-wrap">
                      <button type="button" class="card-more-btn" aria-label="Menu Lainnya" title="Menu Lainnya">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <circle cx="12" cy="5" r="2"></circle>
                          <circle cx="12" cy="12" r="2"></circle>
                          <circle cx="12" cy="19" r="2"></circle>
                        </svg>
                      </button>
                      <div class="card-more-menu" role="menu">
                        <button type="button" class="card-more-item btn-card-open-builder" data-id="${escapeHtml(f.id)}">Edit Form</button>
                        <button type="button" class="card-more-item btn-card-preview" data-id="${escapeHtml(f.id)}">Preview Form</button>
                        <button type="button" class="card-more-item btn-card-dup" data-id="${escapeHtml(f.id)}">Duplikat Kuesioner</button>
                        <button type="button" class="card-more-item danger btn-card-del" data-id="${escapeHtml(f.id)}">Hapus Kuesioner</button>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="form-card-desc">${escapeHtml(f.description || ('Goal: ' + f.goalLabel))}</div>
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
                  <button class="btn btn-outline btn-xs btn-card-open-resp" data-id="${escapeHtml(f.id)}">Jawaban (${s.totalNonEmpty})</button>
                  <button class="btn btn-outline btn-xs btn-card-copy" data-id="${escapeHtml(f.id)}" title="Salin Link Responden">Salin Link</button>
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

  // 3-dot card menu toggle
  container.querySelectorAll('.card-more-btn').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      const menu = btn.nextElementSibling;
      const isOpenMenu = menu && menu.classList.contains('open');
      container.querySelectorAll('.card-more-menu.open').forEach(function (m) {
        m.classList.remove('open');
      });
      if (menu && !isOpenMenu) menu.classList.add('open');
    });
  });
  document.addEventListener('click', function () {
    document.querySelectorAll('.card-more-menu.open').forEach(function (m) {
      m.classList.remove('open');
    });
  }, { once: true });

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
      scheduleDbFormSync(f);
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
      scheduleDbFormSync(copy);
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
      if (window.AHPAuthAPI && window.AHPAuthAPI.getToken()) {
        window.AHPAuthAPI.deleteForm(id).catch(function () {});
      }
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
      if (window.AHPAuthAPI && window.AHPAuthAPI.getToken()) {
        try {
          await window.AHPAuthAPI.saveForm(newForm);
        } catch (err) {}
      }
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


export function initHomePage() {
  initFormsStore();

  setRenderApp(function () {
    const container = document.getElementById('page-content');
    if (!container) return;
    document.body.classList.remove('pin-locked');
    State.viewMode = 'home';
    updateTopbar(null);
    renderFormsHomePage(container);
  });

  const modalOverlay = document.getElementById('modal-overlay');
  if (modalOverlay) {
    modalOverlay.addEventListener('click', function (e) {
      if (e.target === modalOverlay) closeModal();
    });
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      const modalEl = document.getElementById('modal-overlay');
      if (modalEl && !modalEl.hidden) closeModal();
    }
  });

  renderApp();
  pullFormsFromDatabase();
}
