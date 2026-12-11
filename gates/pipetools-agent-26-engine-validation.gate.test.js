import {forbiddenDependencies} from './utils/sourceFiles.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createDefaultEngine } from 'pipe-component-data/engine';
import { wrapSolverResult } from '../src/engine/contract.js';
import { checkEffectiveWall, classifyGeometryApplicability, verifyStrainEnergy } from 'pipe-component-data/validation';
import { RACK_PRESETS } from '../pipetools/js/sectionDesigner/defaults.js';
import { solveSectionStructural3d } from '../pipetools/js/sectionDesigner/structuralFrameView.js';
import { buildLoopSyncFromSectionLine } from '../pipetools/js/bundle/bundleEngineBridge.js';
import { mapSectionLineToSpanPatch } from '../pipetools/js/pipeSpan/continuousView.js';
import { SAMPLE_BRANCH_TEE, SAMPLE_ORTHO_3D } from '../pipetools/js/network3d/samples.js';
import { runBuiltInEngineBenchmarks } from '../pipetools/js/reports/ui.js';

const negative = JSON.parse(fs.readFileSync('fixtures/negative/pipetools-engine-validation-invalid.json', 'utf8'));
const dbIndex = JSON.parse(fs.readFileSync('pipetools/data/db-index.json', 'utf8'));
const loadFam = (fam) => {
  const seen = new Map();
  for (const p of dbIndex.families.find((f) => f.family === fam).repositoryPaths) {
    for (const r of JSON.parse(fs.readFileSync(p, 'utf8')).rows) if (!seen.has(r.id)) seen.set(r.id, r);
  }
  return [...seen.values()];
};
const dbOptions = { pipeRows: loadFam('PIPE'), flangeRows: loadFam('FLANGE') };
const walk = (d) => (!fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
}));

test('Agent 26: core engine/validation files stay < 200 lines and zero DOM/framework coupling', () => {
  for (const file of [...walk('src/engine'), ...walk('src/validation')]) {
    const src = fs.readFileSync(file, 'utf8');
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines < 200, `${file} has ${lines} lines (strict limit < 200)`);
    assert.deepEqual(forbiddenDependencies(src), [], `${file} leaks UI/DOM global or framework dependency`);
  }
  for (const file of walk('pipetools/js')) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    assert.ok(lines <= 300, `${file} has ${lines} lines (PipeTools limit <= 300)`);
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /<iframe|from ['"]three|zustand/i, `${file} has forbidden runtime`);
  }
});

test('Agent 26: SolverRegistry supports custom modular solver registration and built-in benchmarks pass', () => {
  const engine = createDefaultEngine();
  assert.ok(engine.registry.listSolvers().length >= 10);
  engine.registry.registerSolver({
    id: 'custom-wind-check',
    domain: 'WIND',
    preRules: ['REQUIRE_UNITS_MM'],
    solve: (ctx) => ({ methodId: 'WIND_SCREEN', status: 'PASSED', results: { upliftN: ctx.windN || 250 } }),
  });
  const custom = engine.runSolver('custom-wind-check', { geometry: { unit: 'mm' }, windN: 420 });
  assert.equal(custom.status, 'PASSED');
  assert.equal(custom.results.upliftN, 420);

  const bench = runBuiltInEngineBenchmarks();
  assert.equal(bench.status, 'PASSED');
  assert.equal(bench.passed, bench.total);
});

test('Agent 26: Sparse vs dense 3D FEA parity, branch routing, multi-bay rack, and zero-dup UI bridges match', () => {
  const engine = createDefaultEngine();
  const dense = engine.runSolver('spatial-frame-3d', { geometry: SAMPLE_ORTHO_3D, settings: { linearSolver: 'dense', densityKgM3:7850 } });
  const sparse = engine.runSolver('spatial-frame-3d', { geometry: SAMPLE_ORTHO_3D, settings: { linearSolver: 'sparse', densityKgM3:7850 } });
  assert.equal(dense.status, 'CALCULATED');
  assert.equal(sparse.status, 'CALCULATED');
  assert.ok(Math.abs(dense.results.nodeResults.A1.reaction[2] - sparse.results.nodeResults.A1.reaction[2]) < 1e-5);

  assert.ok(Number.isFinite(sparse.strainEnergyNmm));
  assert.ok(Number.isFinite(sparse.loadScale));
  const seCheck = verifyStrainEnergy({ workDone: sparse.strainEnergyNmm, loadScale: sparse.loadScale });
  assert.equal(seCheck.passed, true);

  const appBranch = classifyGeometryApplicability(SAMPLE_BRANCH_TEE);
  assert.equal(appBranch.hasBranches, true);
  assert.equal(appBranch.eligibleSolvers.includes('gc3d-cantilever'), false);
  const brRes = engine.runSolver('branch-screening', SAMPLE_BRANCH_TEE);
  assert.ok(brRes.results.junctionNodeIds.includes('TEE1'));

  // Preserve the original explicit comparison basis; density is a benchmark input, not a solver fallback.
  const benchmarkLines=RACK_PRESETS.sixLine.lines.map(line=>({...line,densityKgM3:7850}));
  const multiBay = engine.runSolver('rack-project-loads', {
    lines: benchmarkLines,
    globalSettings: { ...RACK_PRESETS.sixLine.globalSettings, bays: [{ id: 'B1', spanFt: 120 }, { id: 'B2', spanFt: 160 }] },
    structuralSettings: RACK_PRESETS.sixLine.structuralSettings,
  }, { assets: dbOptions });
  assert.equal(multiBay.status, 'CALCULATED');
  assert.equal(multiBay.results.bayResults.length, 2);
  assert.ok(Object.keys(multiBay.results.supportGroups).length >= 2);
  assert.ok(multiBay.results.clearancePairs.length >= 10);

  const sdState = { lines: benchmarkLines, globalSettings: RACK_PRESETS.sixLine.globalSettings, structuralSettings: RACK_PRESETS.sixLine.structuralSettings, selectedLineId: 'L1' };
  const s3d = solveSectionStructural3d(sdState, dbOptions);
  assert.equal(s3d.status, 'CALCULATED');
  assert.equal(buildLoopSyncFromSectionLine(sdState.lines[0], sdState, true).linkedLineId, 'L1');
  assert.equal(mapSectionLineToSpanPatch(sdState.lines[0], sdState.globalSettings).linkedSectionLineId, 'L1');
  assert.equal(fs.readFileSync('pipetools/js/data.js', 'utf8').includes('Pipe Spacing'), false);
  assert.equal(fs.readFileSync('pipetools/js/sectionDesigner/ui.js', 'utf8').includes('Equipment / MIST'), false);
});

import { solveContinuousSpanKernel, solveGc3dKernel, solvePipeRackKernel, solveRackLayoutKernel } from '../src/engine/index.js';

test('Agent 26: negative fixtures fail closed across validation and solver pipelines', () => {
  const engine = createDefaultEngine();
  const mech = engine.runSolver('spatial-frame-3d', negative.unrestrainedMechanism);
  assert.equal(mech.status, 'NOT_QUALIFIED');
  assert.ok(mech.diagnostics.some((d) => d.code === negative.unrestrainedMechanism.expectedCode));

  const wallDiags = checkEffectiveWall(negative.nonPositiveEffectiveWall);
  assert.ok(wallDiags.some((d) => d.code === negative.nonPositiveEffectiveWall.expectedCode));

  const nonPlanar = engine.runSolver('simplified-2d', { geometry: negative.nonPlanarFor2D });
  assert.equal(nonPlanar.status, negative.nonPlanarFor2D.expectedStatus);

  const missEq = engine.runSolver('equipment-loads', negative.missingGasketBasis);
  const rec = missEq.results.connections.EQ1.records.C1;
  assert.equal(rec.status, 'PARTIAL');
  assert.equal(rec.flangeBasis.ratingSource, 'UNAVAILABLE');
  assert.equal(rec.flangeBasis.gasketSource, 'UNAVAILABLE');
});

test('Agent 26: Benchmark calculations match closed-form hand calculations', () => {
  const sixRack = solvePipeRackKernel(RACK_PRESETS.sixLine.lines, RACK_PRESETS.sixLine.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  const sixLay = solveRackLayoutKernel(RACK_PRESETS.sixLine.lines, RACK_PRESETS.sixLine.globalSettings, RACK_PRESETS.sixLine.structuralSettings, dbOptions);
  assert.ok(Math.abs(sixRack.lines[0].deltaIn - 0.61) < 1e-9);
  assert.ok(Math.abs(sixLay.spacingBreakdowns[0].spacing - 861.63374) < 1e-3);
  const governingWidth = 2 * 502.35 + (650 + 445) / 2 + 2 * 100;
  assert.ok(Math.abs(sixLay.width_mm - governingWidth) < 1e-2);

  const bm03Lay = solveRackLayoutKernel(RACK_PRESETS.bm03.lines, RACK_PRESETS.bm03.globalSettings, RACK_PRESETS.bm03.structuralSettings, dbOptions);
  const handBm03Pair = 280 + 200 + 100 + 0.15 * 2.034 * 25.4;
  assert.ok(Math.abs(bm03Lay.spacingBreakdowns[0].spacing - handBm03Pair) < 1e-6);
  assert.ok(Math.abs(bm03Lay.width_mm - (280 + handBm03Pair + 200 + 200)) < 1e-6);

  const gcL = solveGc3dKernel({
    method: 'LEGACY_GUIDED_CANTILEVER', unit: 'ft', includeSIF: false,
    nodes: { A: { pos: [0, 0, 0] }, B: { pos: [20, 0, 0] }, C: { pos: [20, 40, 0] } },
    segments: [{ id: '1', startNode: 'A', endNode: 'B' }, { id: '2', startNode: 'B', endNode: 'C' }],
    params: { tOperate: 300, od_in: 8.625, wt_in: 0.322 },
  });
  const od = 8.625, wt = 0.322, I = (Math.PI / 64) * (od ** 4 - (od - 2 * wt) ** 4), Z = (2 * I) / od;
  const handGcSb = ((6 * 28.3e6 * I * (40 * 1.82 / 100)) / (240 ** 2)) / Z;
  assert.ok(Math.abs(gcL.results.legResults[0].Sb_psi - handGcSb) < 1e-3);

  const clap = solveContinuousSpanKernel({
    supports: [{ siteId: 'S1', chainageMm: 0, twoWay: true }, { siteId: 'S2', chainageMm: 12000 }, { siteId: 'S3', chainageMm: 14000 }],
    loads: [{ startMm: 0, endMm: 22000, forceN: 22000 }],
  });
  assert.ok(Math.abs(clap.reactionsBySiteId.S1 - (22000 * 3000) / 14000) < 1e-4);
  assert.equal(clap.reactionsBySiteId.S2, 0);
  assert.ok(Math.abs(clap.reactionsBySiteId.S3 - (22000 * 11000) / 14000) < 1e-4);
});

test('2D beam calculation separates a computed stress from qualification and allowable assessment', () => {
  const { runSolver } = createDefaultEngine();
  const inputs = { P: -100, L: 10, E: 29e6, I: 4, Z: 2 };
  const calculate = (allowablePsi, calculationType = 'CANTILEVER_END_LOAD', beam = inputs) =>
    runSolver('math-2d', { calculationType, inputs: beam, allowablePsi });
  assert.equal(calculate(400).results.outputs.stress, -500);
  assert.equal(calculate(400).status, 'FAILED');
  assert.equal(calculate(500).status, 'PASSED');
  assert.equal(calculate(null).status, 'SCREENING_ONLY');
  assert.equal(calculate(null).meta.ratio, null);
  assert.equal(calculate(0).meta.allowablePsi, null);
  assert.equal(calculate(500, 'constructor').diagnostics[0].code, 'UNKNOWN_2D_CALCULATION');
  assert.equal(calculate(500, 'constructor').isQualified, false);
  assert.match(calculate(500, undefined, { ...inputs, L: 0 }).diagnostics[0].message, /positive L/);

  const udl = calculate(1799, 'SIMPLE_SPAN_DISTRIBUTED', { w: 5, L: 120, E: 29e6, I: 25, Z: 5 });
  assert.equal(udl.results.outputs.moment, 9_000);
  assert.equal(udl.results.outputs.stress, 1_800);
  assert.equal(udl.status, 'FAILED');
});

test('2D physical and screening lengths share one unit and classify the connected route turns', () => {
  const { runSolver } = createDefaultEngine();
  const nodes = { A: { pos: [0, 0, 0] }, B: { pos: [1200, 0, 0] }, C: { pos: [1200, 2400, 0] } };
  const segments = [{ id: 'BC', startNode: 'C', endNode: 'B' }, { id: 'AB', startNode: 'A', endNode: 'B' }];
  const params = { tOperate: 220, tInstall: 70, E_psi: 29e6, expansionInPer100ft: 1.5, od_in: 4.5, wt_in: .237, Sa_psi: 20_000, restraintPolicy: 'ASSUME_ENDPOINT_ANCHORS' };
  const calculate = (geometry, supplied = params) => runSolver('simplified-2d', { geometry, params: supplied });
  const model = { nodes, segments };
  const explicit = calculate({ ...model, unit: 'mm' });
  const implicit = calculate(model);
  assert.equal(explicit.results.geometryType, 'L_SHAPE');
  assert.equal(explicit.results.physical.geometry.nodes.find(({id})=>id==='C').y, 2400);
  assert.ok(explicit.results.stats.Scalc > 0);
  assert.deepEqual(implicit.results.stats, explicit.results.stats);
  assert.equal(implicit.results.physical.geometry.nodes.find(({id})=>id==='C').y, 2400);
  assert.equal(explicit.meta.valueUnits.Lreq, 'ft');
  assert.equal(explicit.meta.valueUnits.dx, 'in');
  assert.equal(calculate({ ...model, unit: 'km' }).diagnostics[0].code, '2D_UNSUPPORTED_LENGTH_UNIT');

  const unassessed = calculate(model, { ...params, Sa_psi: null, allowableStressPsi: 20_000 });
  assert.equal(unassessed.results.stats.Sa, null);
  assert.equal(unassessed.results.stats.ratio, null);
  assert.equal(unassessed.results.stats.Lreq, null);
  assert.ok(unassessed.results.stats.Scalc > 0);
  const legacy = calculate({ ...model, method: 'LEGACY_GUIDED_CANTILEVER' }, { ...params, Sa_psi: null });
  assert.equal(legacy.status, 'SCREENING_ONLY');
  assert.ok(legacy.results.stats.Scalc > 0);
  assert.equal(legacy.results.stats.ratio, null);
  const straight = calculate({ ...model, nodes: { ...nodes, C: { pos: [3600, 0, 0] } } });
  assert.equal(straight.results.geometryType, 'STRAIGHT_RUN');
  assert.equal(straight.results.stats.absLeg, 0);
});

test('a missing-data block preserves its status and diagnostic in the engine result', () => {
  const diagnostic = { code: 'PIPE_WALL_MISSING', severity: 'ERROR', message: 'Pipe wall thickness is required.' };
  const result = wrapSolverResult({ status: 'MISSING_DATA', validation: { pre: { blocked: true, diagnostics: [diagnostic] } } });
  assert.equal(result.status, 'MISSING_DATA');
  assert.equal(result.isQualified, false);
  assert.deepEqual(result.diagnostics, [diagnostic]);
});
