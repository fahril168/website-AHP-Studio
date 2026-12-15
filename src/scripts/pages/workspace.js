/* AHP Studio — Workspace Page Orchestrator */
import {
  IO,
  State,
  SheetsAPI,
  initFormsStore,
  normalizeFormObject,
  saveAllFormsToLocal,
  loadFormIntoWorkspace,
  persistWorkspaceToActiveForm,
  pullResponsesFromDatabase,
  getSnapshot,
  showToast,
  closeModal,
  setSidebarOpen,
  setActivePage,
  goHome,
  openRespondentPreview,
  copyShareUrlForForm,
  updateTopbar,
  setRenderApp,
  renderApp
} from '../core/store.js';

import { renderFormBuilderPage } from '../workspace/form-builder.js';
import { renderResponsesCrudPage } from '../workspace/responses.js';
import { renderModelBuilderPage, drawClusterConnectors } from '../workspace/model-builder.js';
import { renderPairwisePage } from '../workspace/pairwise.js';
import { renderDashboardPage } from '../workspace/dashboard.js';
import { renderSensitivityPage } from '../workspace/sensitivity.js';
import { renderSupermatrixPage } from '../workspace/supermatrix.js';
import { renderExportPage } from '../workspace/export-page.js';

function renderWorkspaceApp() {
  const container = document.getElementById('page-content');
  if (!container) return;

  document.body.classList.remove('pin-locked');

  const navBtns = document.querySelectorAll('.nav-item[data-page]');
  navBtns.forEach(function (btn) {
    btn.classList.toggle('active', btn.getAttribute('data-page') === State.activePage);
  });

  const respBadge = document.getElementById('nav-badge-resp');
  if (respBadge) {
    const snap = getSnapshot();
    respBadge.textContent = String(snap.cleaning ? snap.cleaning.summary.nonEmptyRows : State.rawRows.length);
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

function bindWorkspaceGlobalEvents() {
  document.querySelectorAll('.nav-item[data-page]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      setActivePage(btn.getAttribute('data-page'));
    });
  });

  const backToFormsBtn = document.getElementById('btn-back-to-forms');
  if (backToFormsBtn) backToFormsBtn.addEventListener('click', goHome);
  const brandGoHome = document.getElementById('brand-go-home');
  if (brandGoHome) brandGoHome.addEventListener('click', goHome);

  const toggleBtn = document.getElementById('btn-toggle-sidebar');
  const closeBtn = document.getElementById('btn-close-sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  if (toggleBtn) toggleBtn.addEventListener('click', function () { setSidebarOpen(true); });
  if (closeBtn) closeBtn.addEventListener('click', function () { setSidebarOpen(false); });
  if (backdrop) backdrop.addEventListener('click', function () { setSidebarOpen(false); });

  const modelInput = document.getElementById('topbar-model-input');
  if (modelInput) {
    modelInput.addEventListener('input', function (e) {
      State.modelName = e.target.value;
      persistWorkspaceToActiveForm();
      updateTopbar(getSnapshot());
      if (State.activePage === 'form-builder') renderApp();
    });
  }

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
      copyShareUrlForForm(State.activeSheetName);
    });
  }

  const modalOverlay = document.getElementById('modal-overlay');
  if (modalOverlay) {
    modalOverlay.addEventListener('click', function (e) {
      if (e.target === modalOverlay) closeModal();
    });
  }

  const saveJsonBtn = document.getElementById('btn-save-json');
  if (saveJsonBtn) {
    saveJsonBtn.addEventListener('click', function () {
      persistWorkspaceToActiveForm();
      const active = State.forms.find(function (f) { return f.id === State.activeFormId; });
      if (IO && active) {
        IO.exportProjectJson(active);
        showToast('Proyek kuesioner diekspor ke .json.');
      }
    });
  }

  const loadJsonInput = document.getElementById('input-load-json');
  if (loadJsonInput) {
    loadJsonInput.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        try {
          const obj = JSON.parse(String(ev.target.result || '{}'));
          const normalized = normalizeFormObject(obj);
          const idx = State.forms.findIndex(function (f) { return f.id === normalized.id; });
          if (idx >= 0) State.forms[idx] = normalized;
          else State.forms.unshift(normalized);
          saveAllFormsToLocal();
          loadFormIntoWorkspace(normalized.id);
          showToast('Proyek "' + normalized.title + '" berhasil dimuat.');
          renderApp();
        } catch (err) {
          showToast('Gagal memuat file .json: ' + err.message, true);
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
      if (State.rawFullscreen) {
        State.rawFullscreen = false;
        renderApp();
        return;
      }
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

export function initWorkspacePage() {
  initFormsStore();
  setRenderApp(renderWorkspaceApp);
  bindWorkspaceGlobalEvents();

  const params = new URLSearchParams(window.location.search);
  const idParam = params.get('id');
  const pageParam = params.get('page');
  const targetId = idParam || (SheetsAPI && SheetsAPI.getActiveFormId()) || (State.forms[0] && State.forms[0].id);
  if (targetId) {
    loadFormIntoWorkspace(targetId);
    if (SheetsAPI) SheetsAPI.setActiveFormId(targetId);
  }
  State.viewMode = 'workspace';
  State.activePage = pageParam || 'dashboard';
  renderApp();
  if (targetId) {
    pullResponsesFromDatabase(targetId);
  }
}
