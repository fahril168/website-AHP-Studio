/* AHP Engine: Pure JS Group AHP, Strict Data Cleaning, Supermatrix, Synthesis & Sensitivity */
(function (root) {
  'use strict';

  const SAATY_RI = {
    1: 0.0,
    2: 0.0,
    3: 0.58,
    4: 0.9,
    5: 1.12,
    6: 1.24,
    7: 1.32,
    8: 1.41,
    9: 1.45,
    10: 1.49,
    11: 1.51,
    12: 1.48,
    13: 1.56,
    14: 1.57,
    15: 1.59
  };

  const BIPOLAR_TO_SAATY = {
    1: 9,
    2: 7,
    3: 5,
    4: 3,
    5: 1,
    6: 1 / 3,
    7: 1 / 5,
    8: 1 / 7,
    9: 1 / 9
  };

  function bipolarToSaaty(val) {
    const num = Math.round(Number(val));
    if (BIPOLAR_TO_SAATY[num] !== undefined) {
      return BIPOLAR_TO_SAATY[num];
    }
    return 1;
  }

  function saatyToBipolar(saatyVal) {
    const entries = Object.entries(BIPOLAR_TO_SAATY);
    let bestKey = 5;
    let bestDist = Infinity;
    for (let i = 0; i < entries.length; i++) {
      const key = Number(entries[i][0]);
      const val = entries[i][1];
      const dist = Math.abs(Math.log(saatyVal) - Math.log(val));
      if (dist < bestDist) {
        bestDist = dist;
        bestKey = key;
      }
    }
    return bestKey;
  }

  function formatSaatyValue(val) {
    if (!isFinite(val) || val <= 0) return '1';
    if (Math.abs(val - 1) < 1e-4) return '1';
    if (val >= 1) {
      return Number.isInteger(val) || Math.abs(val - Math.round(val)) < 1e-3
        ? String(Math.round(val))
        : val.toFixed(3);
    }
    const inv = 1 / val;
    if (Math.abs(inv - Math.round(inv)) < 1e-3) {
      return '1/' + Math.round(inv);
    }
    return val.toFixed(4);
  }

  function getCriteriaPairs(n) {
    const pairs = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        pairs.push([i, j]);
      }
    }
    return pairs;
  }

  function isEmptyRow(row) {
    if (!Array.isArray(row) || row.length === 0) return true;
    for (let i = 0; i < row.length; i++) {
      const cell = row[i];
      if (cell !== null && cell !== undefined && String(cell).trim() !== '') {
        return false;
      }
    }
    return true;
  }

  function parseNumeric(val) {
    if (typeof val === 'number' && isFinite(val)) return val;
    if (typeof val === 'string') {
      const trimmed = val.trim().replace(',', '.');
      if (trimmed !== '' && !isNaN(Number(trimmed))) {
        return Number(trimmed);
      }
    }
    return null;
  }

  /**
   * Strict Data Cleaning & Parsing for Google Form Excel Questionnaire
   * Rules:
   * 1. Ignore completely empty trailing/blank rows.
   * 2. Keep only rows where column 1 ("Apakah mahasiswa TI UHO 2024?") == "Ya".
   * 3. Part B (Strict Mode): include numeric ratings (1..5) ONLY if the alternative
   *    name appears in column 2 ("Aplikasi ojek online yang pernah kamu pakai").
   */
  const DEFAULT_PROFILE_QUESTIONS = [
    {
      id: 'pq_target',
      label: 'Apakah kamu mahasiswa Teknik Informatika UHO angkatan 2024?',
      type: 'single_choice',
      options: ['Ya', 'Tidak'],
      required: true,
      role: 'target_filter',
      targetExpectedValue: 'Ya',
      excludeReason: 'Bukan mahasiswa Teknik Informatika UHO angkatan 2024'
    },
    {
      id: 'pq_used',
      label: 'Aplikasi ojek online yang pernah kamu pakai di Kendari',
      type: 'used_alternatives',
      options: [],
      required: true,
      role: 'used_alternatives'
    },
    {
      id: 'pq_id',
      label: '3 digit terakhir NIM',
      type: 'short_text',
      options: [],
      required: true,
      role: 'identifier'
    },
    {
      id: 'pq_freq',
      label: 'Seberapa sering kamu memakai ojek online dalam sebulan?',
      type: 'single_choice',
      options: ['1-2 kali', '3-5 kali', '6-10 kali', 'Lebih dari 10 kali'],
      required: true,
      role: 'demographic'
    }
  ];

  function cleanQuestionnaireData(rawRows, criteriaNames, alternativeNames, schemaOpts) {
    const opts = schemaOpts || {};
    const strictMode = opts.strictMode !== undefined ? Boolean(opts.strictMode) : true;
    const profileQuestions = Array.isArray(opts.profileQuestions)
      ? opts.profileQuestions
      : DEFAULT_PROFILE_QUESTIONS;

    const pCount = profileQuestions.length;
    const nC = criteriaNames.length;
    const nA = alternativeNames.length;
    const pairs = getCriteriaPairs(nC);
    const pairCount = pairs.length;
    const pairStartCol = 1 + pCount;
    const ratingStartCol = pairStartCol + pairCount;

    let targetQIdx = -1;
    let usedQIdx = -1;
    let idQIdx = -1;
    let freqQIdx = -1;

    for (let q = 0; q < pCount; q++) {
      const pq = profileQuestions[q] || {};
      if (targetQIdx === -1 && pq.role === 'target_filter') targetQIdx = q;
      if (usedQIdx === -1 && (pq.role === 'used_alternatives' || pq.type === 'used_alternatives')) usedQIdx = q;
      if (idQIdx === -1 && pq.role === 'identifier') idQIdx = q;
      if (freqQIdx === -1 && pq.role === 'demographic') freqQIdx = q;
    }
    if (idQIdx === -1) {
      for (let q = 0; q < pCount; q++) {
        if ((profileQuestions[q] || {}).type === 'short_text') { idQIdx = q; break; }
      }
    }
    if (freqQIdx === -1) {
      for (let q = 0; q < pCount; q++) {
        const pq = profileQuestions[q] || {};
        if (q !== targetQIdx && (pq.type === 'single_choice' || pq.type === 'checkboxes')) {
          freqQIdx = q;
          break;
        }
      }
    }

    const altLookup = alternativeNames.map(function (name) {
      return String(name).trim().toLowerCase();
    });

    const totalRows = rawRows.length;
    let emptyRows = 0;
    let nonEmptyRows = 0;
    const excludedNonTargetRows = [];
    const excludedRatingCells = [];
    const declaredButUnrated = [];
    const validRespondents = [];
    const allParsedRows = [];

    const freqDist = {};
    const appComboDist = {};
    const appUsageStrict = {};
    alternativeNames.forEach(function (a) {
      appUsageStrict[a] = 0;
    });

    const questionDistributions = profileQuestions.map(function (pq) {
      return {
        id: pq.id,
        label: pq.label,
        type: pq.type,
        role: pq.role || '',
        counts: {}
      };
    });

    const ratingsSums = Array.from({ length: nC }, function () {
      return new Array(nA).fill(0);
    });
    const ratingsCounts = Array.from({ length: nC }, function () {
      return new Array(nA).fill(0);
    });

    for (let idx = 0; idx < rawRows.length; idx++) {
      const row = rawRows[idx];
      const excelRow = idx + 2;

      if (isEmptyRow(row)) {
        emptyRows++;
        continue;
      }
      nonEmptyRows++;

      const profileAnswers = [];
      for (let q = 0; q < pCount; q++) {
        const cell = row[1 + q];
        profileAnswers.push(cell !== null && cell !== undefined ? String(cell).trim() : '');
      }

      const nim = idQIdx >= 0 ? (profileAnswers[idQIdx] || '-') : ('R-' + (idx + 1));
      const freq = freqQIdx >= 0 ? (profileAnswers[freqQIdx] || '-') : '-';
      const rawApps = usedQIdx >= 0 ? (profileAnswers[usedQIdx] || '') : alternativeNames.join(', ');
      const usedTokens = rawApps
        .split(',')
        .map(function (s) { return s.trim(); })
        .filter(Boolean);

      const pairwiseBipolar = [];
      const pairwiseSaaty = [];
      for (let p = 0; p < pairCount; p++) {
        const num = parseNumeric(row[pairStartCol + p]);
        const bipolar = num !== null && num >= 1 && num <= 9 ? Math.round(num) : 5;
        pairwiseBipolar.push(bipolar);
        pairwiseSaaty.push(bipolarToSaaty(bipolar));
      }

      const rawRatings = Array.from({ length: nC }, function (_, c) {
        return Array.from({ length: nA }, function (__, a) {
          const colIdx = ratingStartCol + c * nA + a;
          const numVal = parseNumeric(row[colIdx]);
          return numVal;
        });
      });

      let isTargetValid = true;
      let statusVal = 'Ya';
      if (strictMode && targetQIdx >= 0) {
        const tq = profileQuestions[targetQIdx];
        const expected = String(tq.targetExpectedValue || 'Ya').trim().toLowerCase();
        statusVal = profileAnswers[targetQIdx] || '';
        if (statusVal.toLowerCase() !== expected) {
          isTargetValid = false;
          excludedNonTargetRows.push({
            rawIndex: idx,
            excelRow: excelRow,
            timestamp: row[0] || '',
            nim: nim,
            status: statusVal || '(Kosong)',
            reason: tq.excludeReason || ('Jawaban "' + (statusVal || 'Kosong') + '" tidak sesuai target ("' + (tq.targetExpectedValue || 'Ya') + '")')
          });
        }
      }

      allParsedRows.push({
        rawIndex: idx,
        excelRow: excelRow,
        timestamp: row[0] || '',
        nim: nim,
        freq: freq,
        rawApps: rawApps,
        usedApps: usedTokens,
        isTargetValid: isTargetValid,
        profileAnswers: profileAnswers,
        pairwiseBipolar: pairwiseBipolar,
        rawRatings: rawRatings
      });

      if (!isTargetValid) {
        continue;
      }

      // Record distributions for valid target respondents
      for (let q = 0; q < pCount; q++) {
        const pq = profileQuestions[q] || {};
        const ans = profileAnswers[q] || '(Kosong)';
        if (pq.type === 'checkboxes' || pq.type === 'used_alternatives') {
          ans.split(',').map(function (s) { return s.trim(); }).filter(Boolean).forEach(function (tok) {
            questionDistributions[q].counts[tok] = (questionDistributions[q].counts[tok] || 0) + 1;
          });
        } else {
          questionDistributions[q].counts[ans] = (questionDistributions[q].counts[ans] || 0) + 1;
        }
      }

      const usedSetLower = new Set(
        usedTokens.map(function (s) { return s.toLowerCase(); })
      );

      if (freqQIdx >= 0) {
        freqDist[freq] = (freqDist[freq] || 0) + 1;
      }
      const comboKey = rawApps || '(Kosong)';
      appComboDist[comboKey] = (appComboDist[comboKey] || 0) + 1;

      const strictRatings = Array.from({ length: nC }, function () {
        return new Array(nA).fill(null);
      });
      const appRatedAtLeastOnce = new Array(nA).fill(false);
      const enforceUsedCheck = strictMode && usedQIdx >= 0;

      for (let c = 0; c < nC; c++) {
        for (let a = 0; a < nA; a++) {
          const colIdx = ratingStartCol + c * nA + a;
          const rawCell = row[colIdx];
          const numVal = rawRatings[c][a];
          const isDeclaredUsed = enforceUsedCheck ? usedSetLower.has(altLookup[a]) : true;

          if (numVal !== null) {
            if (isDeclaredUsed) {
              strictRatings[c][a] = numVal;
              ratingsSums[c][a] += numVal;
              ratingsCounts[c][a] += 1;
              appRatedAtLeastOnce[a] = true;
            } else {
              excludedRatingCells.push({
                rawIndex: idx,
                excelRow: excelRow,
                nim: nim,
                declaredApps: rawApps || '(Kosong)',
                criterion: criteriaNames[c],
                alternative: alternativeNames[a],
                rawValue: numVal,
                reason: 'Memberi nilai pada alternatif yang tidak dicentang di daftar pemakaian'
              });
            }
          } else if (isDeclaredUsed) {
            declaredButUnrated.push({
              rawIndex: idx,
              excelRow: excelRow,
              nim: nim,
              declaredApps: rawApps,
              criterion: criteriaNames[c],
              alternative: alternativeNames[a],
              rawValue: rawCell === null || rawCell === undefined ? '(Kosong)' : String(rawCell)
            });
          }
        }
      }

      for (let a = 0; a < nA; a++) {
        if (appRatedAtLeastOnce[a]) {
          appUsageStrict[alternativeNames[a]]++;
        }
      }

      validRespondents.push({
        rawIndex: idx,
        excelRow: excelRow,
        timestamp: row[0] || '',
        nim: nim,
        freq: freq,
        rawApps: rawApps,
        usedApps: usedTokens,
        profileAnswers: profileAnswers,
        pairwiseBipolar: pairwiseBipolar,
        pairwiseSaaty: pairwiseSaaty,
        strictRatings: strictRatings,
        rawRatings: rawRatings
      });
    }

    const strictMeans = Array.from({ length: nC }, function (_, c) {
      return Array.from({ length: nA }, function (_, a) {
        const cnt = ratingsCounts[c][a];
        return cnt > 0 ? ratingsSums[c][a] / cnt : 0;
      });
    });

    const affectedNimsSet = new Set(
      excludedRatingCells.map(function (item) {
        return item.nim + '@' + item.excelRow;
      })
    );

    return {
      summary: {
        totalSheetDataRows: totalRows,
        nonEmptyRows: nonEmptyRows,
        emptyRows: emptyRows,
        validRespondents: validRespondents.length,
        excludedNonTarget: excludedNonTargetRows.length,
        excludedRatingCells: excludedRatingCells.length,
        affectedRespondentsByStrictFilter: affectedNimsSet.size,
        declaredButUnratedCells: declaredButUnrated.length
      },
      audit: {
        excludedNonTargetRows: excludedNonTargetRows,
        excludedRatingCells: excludedRatingCells,
        declaredButUnrated: declaredButUnrated
      },
      demographics: {
        freqDist: freqDist,
        appComboDist: appComboDist,
        appUsageStrict: appUsageStrict,
        questionDistributions: questionDistributions
      },
      strictMeans: strictMeans,
      strictCounts: ratingsCounts,
      validRespondents: validRespondents,
      allParsedRows: allParsedRows
    };
  }

  function aggregatePairwiseAIJ(validRespondents, nCriteria) {
    const matrix = Array.from({ length: nCriteria }, function () {
      return new Array(nCriteria).fill(1);
    });
    const pairs = getCriteriaPairs(nCriteria);
    const m = validRespondents.length;
    if (m === 0) return matrix;

    for (let p = 0; p < pairs.length; p++) {
      const i = pairs[p][0];
      const j = pairs[p][1];
      let logSum = 0;
      let count = 0;
      for (let r = 0; r < m; r++) {
        const val = validRespondents[r].pairwiseSaaty[p];
        if (val > 0) {
          logSum += Math.log(val);
          count++;
        }
      }
      const gm = count > 0 ? Math.exp(logSum / count) : 1;
      matrix[i][j] = gm;
      matrix[j][i] = 1 / gm;
    }
    return matrix;
  }

  function buildMatrixFromBipolarVector(bipolarVector, nCriteria) {
    const matrix = Array.from({ length: nCriteria }, function () {
      return new Array(nCriteria).fill(1);
    });
    const pairs = getCriteriaPairs(nCriteria);
    for (let p = 0; p < pairs.length; p++) {
      const i = pairs[p][0];
      const j = pairs[p][1];
      const val = bipolarToSaaty(bipolarVector[p]);
      matrix[i][j] = val;
      matrix[j][i] = 1 / val;
    }
    return matrix;
  }

  function computeEigenvectorAHP(matrix) {
    const n = matrix.length;
    if (n === 0) {
      return {
        weights: [],
        weightedSum: [],
        lambdaMax: 0,
        ci: 0,
        ri: 0,
        cr: 0,
        isConsistent: true
      };
    }
    if (n === 1) {
      return {
        weights: [1],
        weightedSum: [1],
        lambdaMax: 1,
        ci: 0,
        ri: 0,
        cr: 0,
        isConsistent: true
      };
    }

    let weights = new Array(n).fill(1 / n);
    for (let iter = 0; iter < 500; iter++) {
      const next = new Array(n).fill(0);
      let sum = 0;
      for (let i = 0; i < n; i++) {
        let rowSum = 0;
        for (let j = 0; j < n; j++) {
          rowSum += matrix[i][j] * weights[j];
        }
        next[i] = rowSum;
        sum += rowSum;
      }
      if (sum <= 0) break;
      let maxDiff = 0;
      for (let i = 0; i < n; i++) {
        next[i] /= sum;
        const diff = Math.abs(next[i] - weights[i]);
        if (diff > maxDiff) maxDiff = diff;
      }
      weights = next;
      if (maxDiff < 1e-12) break;
    }

    const weightedSum = new Array(n).fill(0);
    let lambdaSum = 0;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let j = 0; j < n; j++) {
        s += matrix[i][j] * weights[j];
      }
      weightedSum[i] = s;
      lambdaSum += weights[i] > 0 ? s / weights[i] : 0;
    }

    const lambdaMax = lambdaSum / n;
    const ci = n > 1 ? (lambdaMax - n) / (n - 1) : 0;
    const ri = SAATY_RI[n] !== undefined ? SAATY_RI[n] : 1.59;
    const cr = ri > 0 ? ci / ri : 0;

    return {
      weights: weights,
      weightedSum: weightedSum,
      lambdaMax: lambdaMax,
      ci: ci,
      ri: ri,
      cr: cr,
      isConsistent: cr <= 0.1
    };
  }

  function computeIndividualConsistencies(validRespondents, nCriteria) {
    const items = [];
    let consistentCount = 0;
    for (let idx = 0; idx < validRespondents.length; idx++) {
      const resp = validRespondents[idx];
      const mat = buildMatrixFromBipolarVector(resp.pairwiseBipolar, nCriteria);
      const res = computeEigenvectorAHP(mat);
      if (res.isConsistent) consistentCount++;
      items.push({
        excelRow: resp.excelRow,
        nim: resp.nim,
        freq: resp.freq,
        lambdaMax: res.lambdaMax,
        ci: res.ci,
        cr: res.cr,
        isConsistent: res.isConsistent
      });
    }
    return {
      total: items.length,
      consistentCount: consistentCount,
      inconsistentCount: items.length - consistentCount,
      items: items
    };
  }

  function computeAlternativePriorities(config) {
    const mode = config.altEvalMode || 'ratings';
    const nC = config.nCriteria;
    const nA = config.nAlternatives;
    const maxScale = config.maxRatingScale || 5;

    if (mode === 'pairwise' && Array.isArray(config.altPairwiseMatrices)) {
      const localMatrix = [];
      const altConsistencies = [];
      for (let c = 0; c < nC; c++) {
        const mat = config.altPairwiseMatrices[c];
        const res = computeEigenvectorAHP(mat);
        localMatrix.push(res.weights);
        altConsistencies.push(res);
      }
      return {
        mode: 'pairwise',
        localMatrix: localMatrix,
        idealizedMatrix: localMatrix,
        rawMeans: null,
        altConsistencies: altConsistencies
      };
    }

    const rawMeans = config.ratingsMeans;
    const localMatrix = [];
    const idealizedMatrix = [];

    for (let c = 0; c < nC; c++) {
      const row = rawMeans[c] || new Array(nA).fill(0);
      const sum = row.reduce(function (acc, v) { return acc + (Number(v) || 0); }, 0);
      const localRow = row.map(function (v) {
        return sum > 0 ? (Number(v) || 0) / sum : 1 / nA;
      });
      const idealRow = row.map(function (v) {
        return (Number(v) || 0) / maxScale;
      });
      localMatrix.push(localRow);
      idealizedMatrix.push(idealRow);
    }

    return {
      mode: 'ratings',
      localMatrix: localMatrix,
      idealizedMatrix: idealizedMatrix,
      rawMeans: rawMeans,
      altConsistencies: []
    };
  }

  function multiplyMatrices(A, B) {
    const n = A.length;
    const C = Array.from({ length: n }, function () {
      return new Array(n).fill(0);
    });
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < n; k++) {
        const aik = A[i][k];
        if (aik === 0) continue;
        for (let j = 0; j < n; j++) {
          C[i][j] += aik * B[k][j];
        }
      }
    }
    return C;
  }

  function buildSupermatrices(criteriaWeights, altLocalMatrix, goalLabel, criteriaNames, altNames) {
    const nC = criteriaNames.length;
    const nA = altNames.length;
    const dim = 1 + nC + nA;

    const nodes = [{ label: goalLabel, cluster: 'Goal', index: 0 }];
    for (let c = 0; c < nC; c++) {
      nodes.push({ label: criteriaNames[c], cluster: 'Criteria', index: 1 + c });
    }
    for (let a = 0; a < nA; a++) {
      nodes.push({ label: altNames[a], cluster: 'Alternatives', index: 1 + nC + a });
    }

    const unweighted = Array.from({ length: dim }, function () {
      return new Array(dim).fill(0);
    });

    // Goal column (col 0) -> Criteria rows
    for (let c = 0; c < nC; c++) {
      unweighted[1 + c][0] = criteriaWeights[c] || 0;
    }

    // Criteria columns -> Alternative rows
    for (let c = 0; c < nC; c++) {
      for (let a = 0; a < nA; a++) {
        unweighted[1 + nC + a][1 + c] = (altLocalMatrix[c] && altLocalMatrix[c][a]) || 0;
      }
    }

    // Weighted supermatrix: in a strict 3-level hierarchy without feedback,
    // each active cluster has only one source/target cluster weight = 1.0
    const weighted = unweighted.map(function (row) {
      return row.slice();
    });

    // Limit supermatrix via absorbing alternative states (Super Decisions hierarchy limit)
    let limit = weighted.map(function (row) {
      return row.slice();
    });
    for (let a = 0; a < nA; a++) {
      const idx = 1 + nC + a;
      limit[idx][idx] = 1;
    }

    for (let iter = 0; iter < 100; iter++) {
      const next = multiplyMatrices(limit, limit);
      let maxDiff = 0;
      for (let i = 0; i < dim; i++) {
        for (let j = 0; j < dim; j++) {
          const d = Math.abs(next[i][j] - limit[i][j]);
          if (d > maxDiff) maxDiff = d;
        }
      }
      limit = next;
      if (maxDiff < 1e-12) break;
    }

    return {
      nodes: nodes,
      unweighted: unweighted,
      weighted: weighted,
      limit: limit
    };
  }

  function synthesize(criteriaWeights, altLocalMatrix, altNames, ratingsRawMeans, maxRatingScale) {
    const nC = criteriaWeights.length;
    const nA = altNames.length;
    const scale = maxRatingScale || 5;

    const normalsRaw = new Array(nA).fill(0);
    const ratingsRaw = new Array(nA).fill(0);
    const contributions = Array.from({ length: nA }, function () {
      return new Array(nC).fill(0);
    });

    for (let a = 0; a < nA; a++) {
      let normSum = 0;
      let rateSum = 0;
      for (let c = 0; c < nC; c++) {
        const w = criteriaWeights[c] || 0;
        const p = (altLocalMatrix[c] && altLocalMatrix[c][a]) || 0;
        const contrib = w * p;
        contributions[a][c] = contrib;
        normSum += contrib;
        if (ratingsRawMeans && ratingsRawMeans[c]) {
          rateSum += w * ((ratingsRawMeans[c][a] || 0) / scale);
        } else {
          rateSum += contrib;
        }
      }
      normalsRaw[a] = normSum;
      ratingsRaw[a] = rateSum;
    }

    const totalNorm = normalsRaw.reduce(function (acc, v) { return acc + v; }, 0);
    const normals = normalsRaw.map(function (v) {
      return totalNorm > 0 ? v / totalNorm : 1 / nA;
    });

    const maxNorm = Math.max.apply(null, normals);
    const ideals = normals.map(function (v) {
      return maxNorm > 0 ? v / maxNorm : 0;
    });

    const items = altNames.map(function (name, idx) {
      return {
        index: idx,
        name: name,
        raw: ratingsRaw[idx],
        normal: normals[idx],
        ideal: ideals[idx],
        contributions: contributions[idx]
      };
    });

    items.sort(function (a, b) {
      return b.normal - a.normal;
    });
    items.forEach(function (item, idx) {
      item.rank = idx + 1;
    });

    return {
      items: items,
      normalsByIndex: normals,
      idealsByIndex: ideals,
      rawByIndex: ratingsRaw,
      contributionsByIndex: contributions
    };
  }

  function getWeightsAtCriterionValue(baseWeights, criterionIndex, wc) {
    const nC = baseWeights.length;
    if (nC === 1) return [1];
    const w0 = baseWeights[criterionIndex];
    const rem = Math.max(0, 1 - wc);
    const out = new Array(nC);

    if (Math.abs(1 - w0) < 1e-12) {
      const each = rem / (nC - 1);
      for (let k = 0; k < nC; k++) {
        out[k] = k === criterionIndex ? wc : each;
      }
      return out;
    }

    const scale = rem / (1 - w0);
    for (let k = 0; k < nC; k++) {
      out[k] = k === criterionIndex ? wc : baseWeights[k] * scale;
    }
    return out;
  }

  function getScoresAtWeights(weights, altLocalMatrix, nA) {
    const scores = new Array(nA).fill(0);
    for (let a = 0; a < nA; a++) {
      let s = 0;
      for (let c = 0; c < weights.length; c++) {
        s += weights[c] * ((altLocalMatrix[c] && altLocalMatrix[c][a]) || 0);
      }
      scores[a] = s;
    }
    return scores;
  }

  function orderFromScores(scores, altNames) {
    return scores
      .map(function (s, idx) { return { s: s, idx: idx, name: altNames[idx] }; })
      .sort(function (a, b) { return b.s - a.s; })
      .map(function (x) { return x.name; });
  }

  function computeSensitivity(criteriaWeights, altLocalMatrix, altNames, criterionIndex, steps) {
    const totalSteps = steps || 200;
    const nA = altNames.length;
    const series = [];

    for (let i = 0; i <= totalSteps; i++) {
      const wc = i / totalSteps;
      const w = getWeightsAtCriterionValue(criteriaWeights, criterionIndex, wc);
      const scores = getScoresAtWeights(w, altLocalMatrix, nA);
      series.push({
        weight: wc,
        scores: scores
      });
    }

    // Exact linear breakpoints where any two alternatives cross in [0, 1]
    const wAt0 = getWeightsAtCriterionValue(criteriaWeights, criterionIndex, 0);
    const wAt1 = getWeightsAtCriterionValue(criteriaWeights, criterionIndex, 1);
    const sAt0 = getScoresAtWeights(wAt0, altLocalMatrix, nA);
    const sAt1 = getScoresAtWeights(wAt1, altLocalMatrix, nA);

    const candidatePoints = [];
    for (let a = 0; a < nA; a++) {
      for (let b = a + 1; b < nA; b++) {
        const d0 = sAt0[a] - sAt0[b];
        const d1 = sAt1[a] - sAt1[b];
        const slopeDiff = d1 - d0;
        if (Math.abs(slopeDiff) > 1e-12) {
          const wcCross = -d0 / slopeDiff;
          if (wcCross > 1e-6 && wcCross < 1 - 1e-6) {
            candidatePoints.push(wcCross);
          }
        }
      }
    }

    candidatePoints.sort(function (x, y) { return x - y; });
    const dedupedPoints = [];
    for (let i = 0; i < candidatePoints.length; i++) {
      if (dedupedPoints.length === 0 || Math.abs(candidatePoints[i] - dedupedPoints[dedupedPoints.length - 1]) > 1e-5) {
        dedupedPoints.push(candidatePoints[i]);
      }
    }

    const breakpoints = [];
    for (let i = 0; i < dedupedPoints.length; i++) {
      const wc = dedupedPoints[i];
      const eps = 1e-4;
      const wBefore = getWeightsAtCriterionValue(criteriaWeights, criterionIndex, Math.max(0, wc - eps));
      const wAfter = getWeightsAtCriterionValue(criteriaWeights, criterionIndex, Math.min(1, wc + eps));
      const orderBefore = orderFromScores(getScoresAtWeights(wBefore, altLocalMatrix, nA), altNames);
      const orderAfter = orderFromScores(getScoresAtWeights(wAfter, altLocalMatrix, nA), altNames);
      if (orderBefore.join('|') !== orderAfter.join('|')) {
        const isTopChange = orderBefore[0] !== orderAfter[0];
        breakpoints.push({
          weight: wc,
          beforeOrder: orderBefore,
          afterOrder: orderAfter,
          isTopRankChange: isTopChange
        });
      }
    }

    return {
      criterionIndex: criterionIndex,
      baseWeight: criteriaWeights[criterionIndex] || 0,
      series: series,
      breakpoints: breakpoints
    };
  }

  function findMostInconsistentPairs(matrix, weights, names, topK) {
    const n = matrix.length;
    const limit = topK || 3;
    if (n < 3 || !weights || weights.length !== n) return [];

    const deviations = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const actual = matrix[i][j] > 0 ? matrix[i][j] : 1;
        const wi = weights[i] > 1e-12 ? weights[i] : 1e-12;
        const wj = weights[j] > 1e-12 ? weights[j] : 1e-12;
        const ideal = wi / wj;
        const logError = Math.abs(Math.log(actual) - Math.log(ideal));
        deviations.push({
          i: i,
          j: j,
          leftName: names[i] || ('Node ' + (i + 1)),
          rightName: names[j] || ('Node ' + (j + 1)),
          actual: actual,
          ideal: ideal,
          logError: logError
        });
      }
    }

    deviations.sort(function (a, b) {
      return b.logError - a.logError;
    });

    return deviations.slice(0, limit);
  }

  function ratingsToPairwiseMatrices(ratingsMeans) {
    if (!Array.isArray(ratingsMeans)) return [];
    return ratingsMeans.map(function (row) {
      const nA = row.length;
      const mat = Array.from({ length: nA }, function () {
        return new Array(nA).fill(1);
      });
      for (let i = 0; i < nA; i++) {
        for (let j = i + 1; j < nA; j++) {
          const ri = Number(row[i]) > 0 ? Number(row[i]) : 1;
          const rj = Number(row[j]) > 0 ? Number(row[j]) : 1;
          let ratio = ri / rj;
          if (ratio > 9) ratio = 9;
          if (ratio < 1 / 9) ratio = 1 / 9;
          mat[i][j] = ratio;
          mat[j][i] = 1 / ratio;
        }
      }
      return mat;
    });
  }

  const Engine = {
    SAATY_RI: SAATY_RI,
    BIPOLAR_TO_SAATY: BIPOLAR_TO_SAATY,
    DEFAULT_PROFILE_QUESTIONS: DEFAULT_PROFILE_QUESTIONS,
    bipolarToSaaty: bipolarToSaaty,
    saatyToBipolar: saatyToBipolar,
    formatSaatyValue: formatSaatyValue,
    getCriteriaPairs: getCriteriaPairs,
    cleanQuestionnaireData: cleanQuestionnaireData,
    aggregatePairwiseAIJ: aggregatePairwiseAIJ,
    buildMatrixFromBipolarVector: buildMatrixFromBipolarVector,
    computeEigenvectorAHP: computeEigenvectorAHP,
    computeIndividualConsistencies: computeIndividualConsistencies,
    computeAlternativePriorities: computeAlternativePriorities,
    buildSupermatrices: buildSupermatrices,
    synthesize: synthesize,
    getWeightsAtCriterionValue: getWeightsAtCriterionValue,
    computeSensitivity: computeSensitivity,
    findMostInconsistentPairs: findMostInconsistentPairs,
    ratingsToPairwiseMatrices: ratingsToPairwiseMatrices
  };

  root.AHPStudio = root.AHPStudio || {};
  root.AHPStudio.Engine = Engine;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Engine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
