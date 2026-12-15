/* Workspace Module — Jawaban Responden (CRUD), Tabel Mentah (1-9), Audit & Excel Import */
import {
  Engine,
  Charts,
  IO,
  State,
  SheetsAPI,
  escapeHtml,
  deepClone,
  persistWorkspaceToActiveForm,
  recomputeAhpFromWorkspaceRows,
  syncActiveFormToCloud,
  pullActiveFormFromCloud,
  showToast,
  openModal,
  closeModal,
  renderApp
} from '../core/store.js';

/* ==================== LEVEL 2B: RESPONSES CRUD, SUMMARY & AUDIT ==================== */
function renderRawTableHtml(filteredRows) {
  if (!filteredRows.length) {
    return '<div class="muted-small" style="padding:24px;text-align:center;">Belum ada data jawaban responden.</div>';
  }
  return `
    <table class="data-table raw-table-sticky">
      <thead>
        <tr>
          <th>#</th>
          ${State.headers.map(function (h) {
            return `<th>${escapeHtml(h)}</th>`;
          }).join('')}
        </tr>
      </thead>
      <tbody>
        ${filteredRows.map(function (r, idx) {
          const rawRow = State.rawRows[r.rawIndex] || [];
          return `
            <tr>
              <td class="tabular">${idx + 1}</td>
              ${State.headers.map(function (_, cIdx) {
                const cell = rawRow[cIdx];
                const text = cell === undefined || cell === null || cell === '' ? '-' : String(cell);
                const isNumeric = typeof cell === 'number' || /^-?\d+(\.\d+)?$/.test(text);
                return `<td class="${isNumeric ? 'num tabular' : ''}">${escapeHtml(text)}</td>`;
              }).join('')}
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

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
        <h1 class="page-title">Jawaban Responden</h1>
        <div class="muted-small">Kelola seluruh jawaban yang masuk: tambah manual, edit jawaban responden, hapus, atau audit Strict Cleaning.</div>
      </div>
      <div class="btn-group">
        <button class="btn btn-emerald btn-sm" id="resp-btn-add-new">+ Tambah Jawaban</button>
      </div>
    </div>

    <div class="kpi-grid-5">
      <div class="kpi-pastel kpi-mint" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Responden Valid</div>
        <div class="kpi-value" style="margin:6px 0 0;">${sum.validRespondents}</div>
      </div>
      <div class="kpi-pastel kpi-periwinkle" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Total Jawaban Masuk</div>
        <div class="kpi-value" style="margin:6px 0 0;">${sum.nonEmptyRows || 0}</div>
      </div>
      <div class="kpi-pastel kpi-peach" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Non-Target</div>
        <div class="kpi-value" style="margin:6px 0 0;">${sum.excludedNonTarget}</div>
      </div>
      <div class="kpi-pastel kpi-aqua" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">Sel Strict Ditolak</div>
        <div class="kpi-value" style="margin:6px 0 0;">${sum.excludedRatingCells}</div>
      </div>
      <div class="kpi-pastel kpi-blush" style="min-height:auto;justify-content:center;">
        <div class="kpi-label">CR Grup Saat Ini</div>
        <div class="kpi-value" style="margin:6px 0 0;">${snap.critAhp.cr.toFixed(4)}</div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="tab-bar">
          <button class="tab-btn ${State.responsesSubTab === 'crud' ? 'active' : ''}" data-rsub="crud">Daftar Jawaban (${allRows.length})</button>
          <button class="tab-btn ${State.responsesSubTab === 'raw' ? 'active' : ''}" data-rsub="raw">Tabel Mentah (1–9)</button>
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
                  <th class="center">Aksi</th>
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

      ${State.responsesSubTab === 'raw' ? `
        <div class="forms-toolbar" style="margin-bottom:12px;">
          <div class="muted-small">Menampilkan jawaban mentah responden (skala perbandingan berpasangan <strong>1–9</strong> dan rating <strong>1–5</strong>) sesuai urutan kolom kuesioner.</div>
          <div class="btn-group" style="flex-wrap:nowrap;">
            <input type="text" class="input input-compact" id="resp-search-input" value="${escapeHtml(State.respSearch)}" placeholder="Cari NIM / Nama / Jawaban..." style="max-width:260px;" />
            <button type="button" class="btn btn-primary btn-xs" id="btn-raw-fullscreen">Layar Penuh</button>
          </div>
        </div>

        ${filteredRows.length === 0 ? `
          <div class="muted-small" style="padding:20px;text-align:center;">Belum ada data jawaban responden.</div>
        ` : `
          <div class="table-wrap table-scroll">
            ${renderRawTableHtml(filteredRows)}
          </div>
        `}

        ${State.rawFullscreen ? `
          <div class="raw-fullscreen-overlay" role="dialog" aria-label="Tabel Mentah Layar Penuh">
            <div class="raw-fullscreen-topbar">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                <strong style="font-size:15.5px;color:var(--text);">Tabel Mentah (1–9) — ${escapeHtml(State.modelName)}</strong>
                <span class="kpi-pill up">${filteredRows.length} baris</span>
              </div>
              <div class="btn-group">
                <input type="text" class="input input-compact" id="resp-search-raw-fs" value="${escapeHtml(State.respSearch)}" placeholder="Cari NIM / Nama / Jawaban..." style="width:240px;" />
                <button type="button" class="btn btn-outline btn-sm" id="btn-raw-exit-fs">Keluar Layar Penuh (Esc)</button>
              </div>
            </div>
            <div class="raw-fullscreen-table-wrap">
              ${renderRawTableHtml(filteredRows)}
            </div>
          </div>
        ` : ''}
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

  const rSearchFs = document.getElementById('resp-search-raw-fs');
  if (rSearchFs) {
    rSearchFs.addEventListener('input', function (e) {
      State.respSearch = e.target.value;
      renderApp();
      const el = document.getElementById('resp-search-raw-fs');
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  }

  const rawFsBtn = document.getElementById('btn-raw-fullscreen');
  if (rawFsBtn) {
    rawFsBtn.addEventListener('click', function () {
      State.rawFullscreen = true;
      renderApp();
    });
  }

  const rawExitFsBtn = document.getElementById('btn-raw-exit-fs');
  if (rawExitFsBtn) {
    rawExitFsBtn.addEventListener('click', function () {
      State.rawFullscreen = false;
      renderApp();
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


export { renderResponsesCrudPage, renderRawTableHtml, openRespondentCrudModal, handleExcelFile };
