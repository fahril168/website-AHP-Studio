/* Workspace Module — Perbandingan Berpasangan 4-Mode & Ratings Mode */
import {
  Engine,
  State,
  SAATY_VERBAL,
  escapeHtml,
  parseMatrixInput,
  persistWorkspaceToActiveForm,
  recomputeAhpFromWorkspaceRows,
  showToast,
  renderApp
} from '../core/store.js';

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
                <tr style="${isFocus ? 'background:#ecfeff;' : ''}">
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


export { renderPairwisePage };
