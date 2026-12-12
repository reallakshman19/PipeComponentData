import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applySmartTierFixToLines } from '../src/engine/index.js';
import { planSmartTierFix, rackPlacementOrder, smartTierWeights } from '../src/engine/rack/smartTier.js';
import { buildRackProjectGeometry } from '../src/engine/rack/rackProject.js';
import { createInitialSectionDesignerState, reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';

const rows = name => JSON.parse(readFileSync(new URL(`../data/normalized/${name}.json`, import.meta.url))).rows;
const assets = { pipeRows: rows('pipes'), flangeRows: rows('flanges') };
const invalid = JSON.parse(readFileSync(new URL('../fixtures/negative/pipetools-rack-component-inputs.json', import.meta.url))).smartTier;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `Expected ${expected}, got ${actual}`);
const apply = state => reduceSectionDesignerState(state, { type: 'APPLY_SMART_TIER_FIX' });

test('Service selects the tier while the fixed formula ranks sections for automatic placement', () => {
  const lines = [
    { id: 'L1', service: 'Process-Liquid', tier: 3, sizeNps: 8, tOperate: 212 },
    { id: 'L2', service: ' process gas ', tier: 1, sizeNps: '1 1/2', tOperate: 212 },
    { id: 'L3', service: 'Utilities', tier: 1, sizeNps: 10, tOperate: 0 },
    { id: 'L4', service: 'FLARE', tier: 1, sizeNps: 4, tOperate: 500 },
  ];
  const { lines: proposed, numTiers, tierElevations_mm: levels } = applySmartTierFixToLines(lines, { numTiers: 1, tierDiff_mm: 2500, tierElevations_mm: { 1: 0 } });
  assert.deepEqual(proposed.map(l => l.tier), [1, 2, 2, 3]);
  assert.equal(numTiers, 3);
  assert.deepEqual(levels, { 1: 0, 2: 2500, 3: 5000 });
  [1 / 3, 0.0625, 0, 13 / 30].forEach((score, i) => near(proposed[i].loop_order, score));
  assert.deepEqual(lines.map(l => l.tier), [3, 1, 1, 1]);
  assert.equal(smartTierWeights({ sizeNps: 6, tOperate: null }, { tOperate: 32 }).score, 0);
});

test('Supported rack and BM-03 retain authored tiers, fixed zero positions and future space', () => {
  for (const key of ['mixed3TierSupported', 'bm03']) {
    const source = createInitialSectionDesignerState(key);
    assert.equal(apply(source), source);
    assert.equal(planSmartTierFix(source.lines, source.structuralSettings).changed, false);
  }
  const source = createInitialSectionDesignerState('mixed3TierSupported');
  const result = buildRackProjectGeometry(apply(source), assets);
  assert.deepEqual(result.layout.layout.filter(l => !l.isFutureSlot).map(l => [l.id, l.tier, l.x_mm]), [['L1', 1, -450], ['L2', 1, 450], ['L3', 3, 0]]);
  assert.equal(result.layout.layout.find(l => l.emptyTierReservation).gapWidth_mm, 2200);
  assert.equal(result.layout.width_mm, 2400);
  assert.equal(result.loopBay.status, 'FITS');
});

test('Reserved, missing and unsupported placements stay as entered with their reason', () => {
  const source = createInitialSectionDesignerState('default');
  const template = source.lines[0];
  const lines = [
    { ...template, id: 'RESERVE', service: 'Process-Gas' },
    { ...template, id: 'MISSING', service: 'Flare', tOperate: invalid.operatingF },
    { ...template, id: 'UNKNOWN', service: invalid.service },
    { ...template, id: 'ROUTE', service: 'Flare', physicalRoute: { geometry: invalid.incompleteRoute } },
  ];
  const state = { ...source, lines, structuralSettings: { ...source.structuralSettings, emptyTierReserveMm: { 2: 2200 } } };
  const plan = planSmartTierFix(lines, state.structuralSettings, state.globalSettings);
  assert.deepEqual(plan.rows.map(l => l.kept), ['Tier 2 is reserved for future space', 'Enter a valid NPS and operating temperature', 'Service has no tier rule', 'Authored route']);
  assert.equal(plan.rows.find(l => l.id === 'MISSING').weights.score, null);
  assert.equal(apply(state), state);
});

test('Manual tier moves pin the assignment and an applied score follows subsequent input edits', () => {
  const edit = (state, key, value) => reduceSectionDesignerState(state, { type: 'UPDATE_LINE', id: 'L1', key, value });
  const source = edit(createInitialSectionDesignerState('default'), 'service', 'Flare');
  const pinned = reduceSectionDesignerState(source, { type: 'MOVE_PIPE_TIER', id: 'L1', direction: 1 });
  assert.equal(pinned.lines[0].tier, 2);
  assert.equal(apply(pinned), pinned);
  const applied = apply(edit(pinned, 'tierLocked', false));
  assert.equal(applied.lines[0].tier, 3);
  const warmed = edit(applied, 'tOperate', 212);
  const expected = 16 / 10 * (100 / 240);
  assert.notEqual(warmed.lines[0].loop_order, expected);
  near(rackPlacementOrder(warmed.lines[0], warmed.globalSettings), expected);
  near(buildRackProjectGeometry(warmed, assets).layout.layout.find(line => line.id === 'L1').loopOrder, expected);
  assert.equal(rackPlacementOrder(edit(warmed, 'tOperate', null).lines[0], warmed.globalSettings), null);
});
