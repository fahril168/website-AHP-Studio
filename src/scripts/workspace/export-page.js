/* Workspace Module — Export & Jurnal (Excel, PNG/SVG, Markdown, LaTeX, JSON) */
import {
  Charts,
  IO,
  State,
  escapeHtml,
  showToast,
  renderApp
} from '../core/store.js';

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


export { renderExportPage };
