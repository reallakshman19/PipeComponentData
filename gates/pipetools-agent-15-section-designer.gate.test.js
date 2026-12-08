import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { RACK_PRESETS } from '../pipetools/js/sectionDesigner/defaults.js';
import { resolveRackFlangeProps, resolveRackPipeProps } from '../pipetools/js/sectionDesigner/dbAdapter.js';
import { calculateRackPipeSpacing, solveRackLayout } from '../pipetools/js/sectionDesigner/layoutSolver.js';
import { solvePipeRack, solveRackLoopOrder } from '../pipetools/js/sectionDesigner/loopOrder.js';
import { buildLoopPlanScene, renderLoopPlanSvg } from '../pipetools/js/sectionDesigner/loopPlanSvg.js';
import { renderPlanMiniMapSvg } from '../pipetools/js/sectionDesigner/planMiniMapSvg.js';
import { renderSectionSvg } from '../pipetools/js/sectionDesigner/sectionSvg.js';
import { createInitialSectionDesignerState, reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { isUnsafeSvg } from '../pipetools/js/svg/safe.js';

const MAX_LINES = 300;
const negativeFixtures = JSON.parse(fs.readFileSync('fixtures/negative/pipetools-section-designer-invalid.json', 'utf8'));
const dbIndex = JSON.parse(fs.readFileSync('pipetools/data/db-index.json', 'utf8'));
const loadFam = (fam) => {
  const seen = new Map();
  for (const p of dbIndex.families.find((f) => f.family === fam).repositoryPaths) {
    for (const r of JSON.parse(fs.readFileSync(p, 'utf8')).rows) {
      if (!seen.has(r.id)) seen.set(r.id, r);
    }
  }
  return [...seen.values()];
};
const dbOptions = { pipeRows: loadFam('PIPE'), flangeRows: loadFam('FLANGE') };
const closeTo = (a, b, tol = 0.05, lbl = 'val') => assert.ok(Math.abs(a - b) <= tol, `${lbl}: ${a} vs ${b}`);

test('Agent 15: Section Designer modules stay <= 300 lines and contain zero iframes or Three.js', () => {
  const dir = 'pipetools/js/sectionDesigner';
  const files = fs.readdirSync(dir).map((f) => path.join(dir, f)).concat([
    'pipetools/js/app.js', 'pipetools/js/render.js', 'pipetools/js/data.js',
  ]);
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    const count = src.split(/\r?\n/).length;
    assert.ok(count <= MAX_LINES, `${file} has ${count} lines`);
    assert.doesNotMatch(src, /<iframe|three|zustand|@react-three/i, `${file} has forbidden runtime import/tag`);
  }
  assert.equal(fs.readFileSync('pipetools/js/data.js', 'utf8').includes("'Section Designer'"), true);
});

test('Agent 15: PipeSpec DB PIPE and FLANGE normalized lookups match source without fabrication', () => {
  const p16 = resolveRackPipeProps(16, '40', dbOptions);
  assert.equal(p16.missing, false);
  assert.equal(p16.dataSource, 'pipedata-db');
  closeTo(p16.odMm, 406.4, 0.1, '16 OD mm');
  closeTo(p16.I, 731.94, 0.5, '16 Sch40 I in4');

  const f16 = resolveRackFlangeProps({ sizeNps: 16, flange: '300#', hasFlange: true }, dbOptions);
  assert.equal(f16.missing, false);
  assert.equal(f16.flangeOdMm, 650);

  const missingPipe = resolveRackPipeProps(99, '40', dbOptions);
  assert.equal(missingPipe.missing, true);
  assert.equal(missingPipe.OD, null);

  const missingFlg = resolveRackFlangeProps({ sizeNps: 16, flange: '2500#', hasFlange: true }, dbOptions);
  assert.equal(missingFlg.missing, true);
  assert.equal(missingFlg.flangeOdMm, null);
});

test('Agent 15: Loop nesting, B31.3 expansion, and Smart Tier Fix match Simplified_Analysis benchmarks', () => {
  const ssLine = [{ id: 'SS8', sizeNps: 8, schedule: '40', material: 'Austenitic Stainless Steel 18 Cr 8 Ni', tOperate: 300 }];
  const resHalf = solvePipeRack(ssLine, { anchorDistanceFt: 200, allowableStressPsi: 20000, defaultSpacingFt: 2.5 }, 'GUIDED_CANTILEVER', {}, dbOptions);
  closeTo(resHalf.lines[0].deltaIn, 2.61, 1e-4, 'SS 300F delta (L/2)');
  closeTo(resHalf.lines[0].dimensions.L_req_ft, 25.16, 0.05, 'SS 300F L_req');

  const resTwoThirds = solvePipeRack(ssLine, { anchorDistanceFt: 200, allowableStressPsi: 20000, defaultSpacingFt: 2.5, expansionLengthFactor: 2 / 3 }, 'GUIDED_CANTILEVER', {}, dbOptions);
  closeTo(resTwoThirds.lines[0].deltaIn, 3.48, 1e-4, 'SS 300F delta (2L/3)');

  const six = solveRackLoopOrder(RACK_PRESETS.sixLine.lines, RACK_PRESETS.sixLine.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  assert.deepEqual(six.sortedLineIds, ['L1', 'L2', 'L3', 'L4', 'L5', 'L6']);
  closeTo(six.lines[0].deltaIn, 0.61, 1e-4, 'L1 CS 150F delta');
  closeTo(six.lines[4].deltaIn, 5.01, 1e-4, 'L5 SS 500F delta');

  let sd = createInitialSectionDesignerState('sixLine');
  sd = reduceSectionDesignerState(sd, { type: 'APPLY_SMART_TIER_FIX' });
  const l5 = sd.lines.find((l) => l.id === 'L5');
  assert.equal(l5.tier, 3);
  closeTo(l5.loop_order, (4 / 10) * (((500 - 32) * 5 / 9) / 240), 1e-6, 'Smart Tier Fix weight');
});

test('Agent 15: S_pipe spacing, envelope mode, manual drag snap, and SVG output are safe and accurate', () => {
  const sp = calculateRackPipeSpacing(
    { OD_in: 16, insulationThk: 50, flgRad_in: 12.8, stagger: true, delta_in: 0.61, guide_mm: 50 },
    { OD_in: 10.75, insulationThk: 40, flgRad_in: 8.85, stagger: true, delta_in: 1.82, guide_mm: 50 },
    75, 0.15,
  );
  assert.ok(sp.spacing > 700 && sp.flangeAllowance === 12.8 * 25.4);

  const sd = createInitialSectionDesignerState('sixLine');
  const layout = solveRackLayout(sd.lines, sd.globalSettings, sd.structuralSettings, dbOptions);
  assert.equal(layout.status, 'SCREENING_ONLY');
  assert.ok(layout.width_mm >= 1600, `Expected rack width >= 1600mm, got ${layout.width_mm}`);

  const bm03 = solveRackLayout(RACK_PRESETS.bm03.lines, RACK_PRESETS.bm03.globalSettings, RACK_PRESETS.bm03.structuralSettings, dbOptions);
  assert.equal(bm03.schemaVersion, 'piperack-layout-v1' === 'x' ? '' : 'piperack-envelope-v1');
  assert.equal(bm03.status, 'CALCULATED');

  const dragged = reduceSectionDesignerState(sd, { type: 'SET_PIPE_MANUAL_POSITION', id: 'L1', x_mm: 123, log: '[DRAG] test' });
  assert.equal(dragged.lines.find((l) => l.id === 'L1').spacing_override, 100);

  const secSvg = renderSectionSvg(layout, sd.structuralSettings, { selectedLineId: 'L1' });
  assert.match(secSvg, /<svg id="sd-section-svg"/);
  assert.equal(isUnsafeSvg(secSvg), false);

  const xssLayout = { ...layout, layout: [{ ...layout.layout[0], id: '<script>bad</script>' }] };
  const safeSec = renderSectionSvg(xssLayout, sd.structuralSettings);
  assert.doesNotMatch(safeSec, /<script>/i);
  assert.match(safeSec, /&lt;script&gt;bad&lt;\/script&gt;/);

  const mini = renderPlanMiniMapSvg(layout.layout.filter((l) => l.tier === 1), layout.width_mm, sd.lines);
  assert.match(mini, /<svg class="sd-minimap-svg"/);
  assert.equal(isUnsafeSvg(mini), false);
});

test('Agent 15: negative fixtures fail closed without substituting invalid engineering values', () => {
  const nm = negativeFixtures.negativeMargin;
  assert.throws(() => solveRackLayout(nm.lines, nm.globalSettings, nm.structuralSettings, dbOptions), RangeError);

  const nf = negativeFixtures.nonFiniteManualX;
  const nfRes = solveRackLayout(nf.lines, nf.globalSettings, nf.structuralSettings, dbOptions);
  assert.equal(nfRes.status, 'NOT_QUALIFIED');
  assert.ok(nfRes.diagnostics.some((d) => d.code === nf.expectedCode));

  const cf = negativeFixtures.conflictingFixedPositions;
  const cfRes = solveRackLayout(cf.lines, cf.globalSettings, cf.structuralSettings, dbOptions);
  assert.equal(cfRes.status, 'NOT_QUALIFIED');
  assert.ok(cfRes.diagnostics.some((d) => d.code === cf.expectedCode));

  const mp = negativeFixtures.missingPipeSchedule;
  const mpRes = solveRackLayout(mp.lines, mp.globalSettings, mp.structuralSettings, dbOptions);
  assert.equal(mpRes.status, 'NOT_QUALIFIED');
  assert.ok(mpRes.diagnostics.some((d) => d.code === mp.expectedCode));

  const lw = negativeFixtures.loopTooWide;
  const lwRes = solvePipeRack(lw.lines, lw.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  assert.equal(lwRes.status, 'NOT_QUALIFIED');
  assert.ok(lwRes.diagnostics.some((d) => d.code === lw.expectedCode));

  const io = negativeFixtures.invalidLoopOverride;
  const ioRes = solvePipeRack(io.lines, io.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  assert.equal(ioRes.status, 'NOT_QUALIFIED');
  assert.ok(ioRes.diagnostics.some((d) => d.code === io.expectedCode));

  const ur = negativeFixtures.underRequiredLoopOverride;
  const urRes = solvePipeRack(ur.lines, ur.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  assert.equal(urRes.status, 'NOT_QUALIFIED');
  assert.equal(urRes.lines[0].dimensions.isUnderRequired, true);
  assert.ok(urRes.diagnostics.some((d) => d.code === ur.expectedCode));
});

test('Agent 15: Loop (Plan View) links Section X coordinates, supports W/H overrides, and escapes XSS', () => {
  let sd = createInitialSectionDesignerState('sixLine');
  sd = reduceSectionDesignerState(sd, { type: 'UPDATE_UI', patch: { centerTab: 'loopPlan', linkSectionToLoop: true } });
  const loops = solvePipeRack(sd.lines, sd.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  const leftSd = reduceSectionDesignerState(sd, { type: 'SET_PIPE_MANUAL_POSITION', id: 'L1', x_mm: -1200 });
  const rightSd = reduceSectionDesignerState(sd, { type: 'SET_PIPE_MANUAL_POSITION', id: 'L1', x_mm: 1200 });
  const leftLayout = solveRackLayout(leftSd.lines, leftSd.globalSettings, leftSd.structuralSettings, dbOptions);
  const rightLayout = solveRackLayout(rightSd.lines, rightSd.globalSettings, rightSd.structuralSettings, dbOptions);

  const sceneLeft = buildLoopPlanScene(loops, leftLayout, leftSd);
  const sceneRight = buildLoopPlanScene(loops, rightLayout, rightSd);
  const trackLeft = sceneLeft.tracks.find((t) => t.id === 'L1');
  const trackRight = sceneRight.tracks.find((t) => t.id === 'L1');
  assert.equal(trackLeft.xMm, -1200);
  assert.equal(trackRight.xMm, 1200);
  assert.ok(trackRight.baseY > trackLeft.baseY, `Expected right-shifted pipe baseY (${trackRight.baseY}) > left (${trackLeft.baseY})`);

  const tier1Scene = buildLoopPlanScene(loops, rightLayout, { ...rightSd, ui: { ...rightSd.ui, loopPlanTierFilter: '1' } });
  assert.ok(tier1Scene.tracks.every((t) => t.tier === 1) && tier1Scene.tracks.length < loops.lines.length);

  let ovSd = reduceSectionDesignerState(sd, { type: 'UPDATE_LOOP_OVERRIDE', id: 'L5', dim: 'W_ft', value: 12 });
  const ovLoops = solvePipeRack(ovSd.lines, ovSd.globalSettings, 'GUIDED_CANTILEVER', {}, dbOptions);
  assert.equal(ovLoops.lines.find((l) => l.id === 'L5').dimensions.W_ft, 12);
  ovSd = reduceSectionDesignerState(ovSd, { type: 'CLEAR_LOOP_OVERRIDES', id: 'L5' });
  assert.equal(ovSd.lines.find((l) => l.id === 'L5').loopOverrides, undefined);

  const planSvg = renderLoopPlanSvg(ovLoops, rightLayout, rightSd);
  assert.match(planSvg, /<svg id="sd-loop-plan-svg"/);
  assert.equal(isUnsafeSvg(planSvg), false);
  const xssLoops = { ...ovLoops, lines: [{ ...ovLoops.lines[0], id: '<script>xss</script>' }] };
  const safePlan = renderLoopPlanSvg(xssLoops, rightLayout, rightSd);
  assert.doesNotMatch(safePlan, /<script>/i);
  assert.match(safePlan, /&lt;script&gt;xss&lt;\/script&gt;/);
});
