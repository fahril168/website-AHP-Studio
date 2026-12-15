import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const PresetData = require('../public/js/preset-data.js');
const Engine = require('../public/js/ahp-engine.js');

function approx(actual, expected, tol = 1e-5, label = '') {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${label}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

console.log('1. Verifying Strict Data Cleaning on data kuisioner.xlsx Preset...');
const criteriaNames = PresetData.criteria.map((c) => c.name);
const altNames = PresetData.alternatives.map((a) => a.name);
const cleaned = Engine.cleanQuestionnaireData(PresetData.rawRows, criteriaNames, altNames);

assert.equal(cleaned.summary.validRespondents, 55, 'Valid respondents must be 55');
assert.equal(cleaned.summary.emptyRows, 19, 'Empty rows must be 19');
assert.equal(cleaned.summary.excludedNonTarget, 1, 'Excluded non-target must be 1');
assert.equal(cleaned.summary.excludedRatingCells, 70, 'Excluded strict rating cells must be 70');
assert.equal(cleaned.summary.affectedRespondentsByStrictFilter, 8, '8 NIMs affected by strict filter');
console.log('   OK: 55 valid, 19 empty, 1 non-target, 70 excluded rating cells (8 NIMs)');

console.log('2. Verifying Group AHP AIJ Geometric Mean & Consistency...');
const criteriaMatrix = Engine.aggregatePairwiseAIJ(cleaned.validRespondents, criteriaNames.length);
const critAhp = Engine.computeEigenvectorAHP(criteriaMatrix);

approx(critAhp.lambdaMax, 5.085092, 1e-5, 'lambdaMax');
approx(critAhp.ci, 0.021273, 1e-5, 'CI');
approx(critAhp.cr, 0.018994, 1e-5, 'CR');
assert.equal(critAhp.isConsistent, true, 'Group CR must be consistent');

const expectedWeights = [0.286068, 0.263377, 0.119823, 0.106064, 0.224668];
expectedWeights.forEach((exp, idx) => {
  approx(critAhp.weights[idx], exp, 1e-5, `Weight ${criteriaNames[idx]}`);
});
console.log('   OK: lambdaMax=5.085092, CI=0.021273, CR=0.018994');

console.log('3. Verifying Strict Ratings Alternative Priorities & Synthesis...');
const altRes = Engine.computeAlternativePriorities({
  altEvalMode: 'ratings',
  nCriteria: criteriaNames.length,
  nAlternatives: altNames.length,
  ratingsMeans: cleaned.strictMeans,
  maxRatingScale: 5
});

const synth = Engine.synthesize(
  critAhp.weights,
  altRes.localMatrix,
  altNames,
  cleaned.strictMeans,
  5
);

assert.equal(synth.items[0].name, 'Grab');
assert.equal(synth.items[1].name, 'Gojek');
assert.equal(synth.items[2].name, 'Maxim');

approx(synth.items[0].normal, 0.357649, 1e-5, 'Grab Normal');
approx(synth.items[0].ideal, 1.000000, 1e-5, 'Grab Ideal');
approx(synth.items[1].normal, 0.332208, 1e-5, 'Gojek Normal');
approx(synth.items[1].ideal, 0.928867, 1e-5, 'Gojek Ideal');
approx(synth.items[2].normal, 0.310143, 1e-5, 'Maxim Normal');
approx(synth.items[2].ideal, 0.867170, 1e-5, 'Maxim Ideal');
console.log('   OK: Grab=0.357649 (1.0000), Gojek=0.332208 (0.9289), Maxim=0.310143 (0.8672)');

console.log('4. Verifying Supermatrix (Goal column of Limit Supermatrix == Normals)...');
const sup = Engine.buildSupermatrices(
  critAhp.weights,
  altRes.localMatrix,
  PresetData.goalLabel,
  criteriaNames,
  altNames
);
assert.equal(sup.unweighted.length, 9, 'Supermatrix dimension must be 9x9');
for (let a = 0; a < altNames.length; a++) {
  const limitGoalVal = sup.limit[1 + criteriaNames.length + a][0];
  approx(limitGoalVal, synth.normalsByIndex[a], 1e-6, `Limit[Goal -> ${altNames[a]}]`);
}
console.log('   OK: 9x9 Limit Supermatrix matches Synthesis Normals (< 1e-6)');

console.log('5. Verifying Sensitivity Analysis & Rank Reversal Breakpoints...');
const sensResults = criteriaNames.map((_, cIdx) =>
  Engine.computeSensitivity(critAhp.weights, altRes.localMatrix, altNames, cIdx, 200)
);

// Tarif (0), Keamanan (1), Pelayanan (2), Promo (4): no flips
assert.equal(sensResults[0].breakpoints.length, 0, 'Tarif should have 0 flips');
assert.equal(sensResults[1].breakpoints.length, 0, 'Keamanan should have 0 flips');
assert.equal(sensResults[2].breakpoints.length, 0, 'Pelayanan should have 0 flips');
assert.equal(sensResults[4].breakpoints.length, 0, 'Promo should have 0 flips');

// Kecepatan (3): flip ~0.5044
assert.equal(sensResults[3].breakpoints.length, 1);
approx(sensResults[3].breakpoints[0].weight, 0.5044, 0.005, 'Kecepatan breakpoint');
assert.equal(sensResults[3].breakpoints[0].afterOrder.join(','), 'Grab,Maxim,Gojek');

// Verify Grab stays #1 across all sensitivity steps
sensResults.forEach((sr, cIdx) => {
  sr.series.forEach((pt) => {
    assert.ok(pt.scores[1] >= pt.scores[0] && pt.scores[1] >= pt.scores[2],
      `Grab must remain #1 on criterion ${cIdx} at w=${pt.weight}`);
  });
});
console.log('   OK: Kecepatan flip ~0.5044, Grab always #1');

console.log('6. Verifying Pairwise Alternative Mode & Custom Model Resize (3 criteria, 2 alts)...');
const customCritMat = [
  [1, 3, 5],
  [1 / 3, 1, 2],
  [1 / 5, 1 / 2, 1]
];
const customCrit = Engine.computeEigenvectorAHP(customCritMat);
assert.equal(customCrit.isConsistent, true);

const customAltMats = [
  [[1, 3], [1 / 3, 1]],
  [[1, 1 / 2], [2, 1]],
  [[1, 4], [1 / 4, 1]]
];
const customAlt = Engine.computeAlternativePriorities({
  altEvalMode: 'pairwise',
  nCriteria: 3,
  nAlternatives: 2,
  altPairwiseMatrices: customAltMats
});
assert.equal(customAlt.altConsistencies.length, 3);
customAlt.altConsistencies.forEach((ac) => assert.equal(ac.isConsistent, true));

const customSynth = Engine.synthesize(customCrit.weights, customAlt.localMatrix, ['OptA', 'OptB']);
approx(customSynth.items[0].normal + customSynth.items[1].normal, 1.0, 1e-9, 'Custom synthesis sum=1');
const customSup = Engine.buildSupermatrices(customCrit.weights, customAlt.localMatrix, 'Goal', ['C1', 'C2', 'C3'], ['OptA', 'OptB']);
assert.equal(customSup.limit.length, 6, 'Custom supermatrix dimension 1+3+2 = 6');
approx(customSup.limit[4][0], customSynth.normalsByIndex[0], 1e-6, 'Custom Limit vs Synthesis');

// Edge case: baseWeight === 1 in sensitivity
const edgeSens = Engine.computeSensitivity([1, 0, 0], customAlt.localMatrix, ['OptA', 'OptB'], 0, 10);
assert.equal(edgeSens.series.length, 11);
console.log('   OK: Pairwise mode, custom dimension 6x6, and edge-case sensitivity passed!');

console.log('7. Verifying findMostInconsistentPairs & ratingsToPairwiseMatrices...');
const topIncons = Engine.findMostInconsistentPairs(criteriaMatrix, critAhp.weights, criteriaNames, 3);
assert.equal(topIncons.length, 3, 'Should return top 3 pairs');
assert.ok(topIncons[0].logError >= topIncons[1].logError && topIncons[1].logError >= topIncons[2].logError, 'Sorted descending by logError');
topIncons.forEach((p) => {
  assert.ok(p.actual > 0 && p.ideal > 0, 'Actual and ideal values must be positive');
});

const derivedMats = Engine.ratingsToPairwiseMatrices(cleaned.strictMeans);
assert.equal(derivedMats.length, criteriaNames.length, 'Should produce 1 matrix per criterion');
derivedMats.forEach((mat, cIdx) => {
  assert.equal(mat.length, altNames.length, 'Matrix size matches alternatives');
  const ahpCheck = Engine.computeEigenvectorAHP(mat);
  assert.ok(ahpCheck.cr < 1e-6, `Derived ratio matrix for criterion ${cIdx} should be perfectly consistent`);
  altNames.forEach((_, aIdx) => {
    approx(ahpCheck.weights[aIdx], altRes.localMatrix[cIdx][aIdx], 1e-5, `Derived pairwise weight matches Ratings local priority (${cIdx},${aIdx})`);
  });
});
console.log('   OK: Inconsistency helper and Ratings-to-Pairwise converter passed!');

console.log('8. Verifying Dynamic Google-Form Questionnaire Schema & CRUD Rows...');
const customPQs = [
  { id: 'q1', label: 'Nama', type: 'short_text', role: 'identifier' },
  { id: 'q2', label: 'Aktif Kuliah?', type: 'single_choice', options: ['Ya', 'Tidak'], role: 'target_filter', targetExpectedValue: 'Ya' },
  { id: 'q3', label: 'Semester', type: 'single_choice', options: ['3', '5'], role: 'demographic' },
  { id: 'q4', label: 'Hobi', type: 'checkboxes', options: ['Coding', 'Gaming'], role: 'demographic' },
  { id: 'q5', label: 'Laptop Pernah Dipakai', type: 'used_alternatives', role: 'used_alternatives' }
];
const dynCrit = ['Performa', 'Baterai', 'Harga']; // 3 pairs
const dynAlts = ['ThinkPad', 'MacBook']; // 3*2 = 6 rating cells
const dynRows = [
  // Row 0: Valid target, used both ThinkPad & MacBook
  ['2026-12-12 01:00:00', 'Budi', 'Ya', '3', 'Coding, Gaming', 'ThinkPad, MacBook', 3, 5, 4, 5, 4, 3, 5, 4, 3],
  // Row 1: Non-target ("Tidak")
  ['2026-12-12 01:05:00', 'Tamu', 'Tidak', '5', 'Gaming', 'ThinkPad', 5, 5, 5, 5, 5, 5, 5, 5, 5],
  // Row 2: Valid target, only used ThinkPad, but tried rating MacBook too (should be strict-excluded!)
  ['2026-12-12 01:10:00', 'Siti', 'Ya', '5', 'Coding', 'ThinkPad', 4, 3, 5, 4, 5, 4, 2, 5, 1]
];
const dynCleaned = Engine.cleanQuestionnaireData(dynRows, dynCrit, dynAlts, {
  profileQuestions: customPQs,
  strictMode: true
});
assert.equal(dynCleaned.summary.validRespondents, 2, '2 valid target respondents');
assert.equal(dynCleaned.summary.excludedNonTarget, 1, '1 non-target respondent');
assert.equal(dynCleaned.summary.excludedRatingCells, 3, '3 MacBook cells from Siti strict-excluded');
assert.equal(dynCleaned.allParsedRows.length, 3, 'allParsedRows tracks all 3 non-empty rows for Admin CRUD');
approx(dynCleaned.strictMeans[0][0], (5 + 4) / 2, 1e-9, 'ThinkPad Performa mean = 4.5');
approx(dynCleaned.strictMeans[0][1], 4.0, 1e-9, 'MacBook Performa mean = 4.0 (Siti excluded)');

// Empty questionnaire (0 respondents) safety check
const emptyCleaned = Engine.cleanQuestionnaireData([], dynCrit, dynAlts, { profileQuestions: customPQs, strictMode: true });
assert.equal(emptyCleaned.summary.validRespondents, 0);
const emptyAij = Engine.aggregatePairwiseAIJ(emptyCleaned.validRespondents, 3);
const emptyAhp = Engine.computeEigenvectorAHP(emptyAij);
approx(emptyAhp.weights[0], 1 / 3, 1e-9, 'Empty questionnaire produces equal 1/3 weights without NaN');
console.log('   OK: Dynamic Form Builder schema, Strict Cleaning, CRUD row mapping, and 0-respondent safety passed!');

console.log('\nALL AHP ENGINE VERIFICATIONS PASSED SUCCESSFULLY.');
