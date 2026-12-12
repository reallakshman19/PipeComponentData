import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createInitialSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { renderSectionSvg } from '../pipetools/js/sectionDesigner/sectionSvg.js';
import { buildRackProjectGeometry } from '../src/engine/rack/rackProject.js';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url)));
const assets = { pipeRows: read('data/normalized/pipes.json').rows, flangeRows: read('data/normalized/flanges.json').rows };
const fixture = read('fixtures/negative/pipetools-rack-spacing.json');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, `Expected ${expected}, received ${actual}`);

const pipeRadii = (273 + 219.1) / 2;
const flangeRadii = (406.4 + 342.9) / 2;
const thermal = 0.91 * 25.4 * 0.15;
const standard = pipeRadii + 406.4 / 2 + 75 + 25 + thermal;
const envelope = flangeRadii + 75 + thermal;

function sample(spacingMethod, linePatch = {}, rackPatch = {}) {
  const rack = createInitialSectionDesignerState('mixed3TierSupported', 'auto');
  const lines = rack.lines.map(line => line.id === 'L1' ? { ...line, ...linePatch } : line);
  const structuralSettings = { ...rack.structuralSettings, spacingMethod, ...rackPatch };
  const { layout, geometries } = buildRackProjectGeometry({ ...rack, lines, structuralSettings }, assets);
  return { layout, geometries, pair: layout.spacingBreakdowns.find(p => [p.leftId, p.rightId].sort().join(' ') === 'L1 L2') };
}

test('rack spacing tracks flange stagger, insulation, guide clearance and thermal allowance by mode', () => {
  const base = sample('standard').pair;
  near(base.distanceMm, 900);
  near(base.physicalGap, pipeRadii);
  near(base.flangeAllowance, 406.4 / 2);
  near(base.bowing, thermal);
  near(base.bracketAllowanceMm, 25);
  near(base.spacing, standard);
  near(sample('standard', { stagger: false }).pair.spacing, standard + 342.9 / 2);
  near(sample('standard', { hasFlange: false }).pair.spacing, standard - (406.4 - 342.9) / 2);
  near(sample('envelope').pair.spacing, envelope);
  near(sample('envelope', { stagger: false }).pair.spacing, envelope);
  near(sample('standard', { insulationThk: 25 }).pair.spacing, standard + 25);
  near(sample('envelope', { insulationThk: 25 }).pair.spacing, envelope);
  near(sample('envelope', { insulationThk: 100 }).pair.spacing, envelope + (273 - 406.4) / 2 + 100);
  for (const mode of ['standard', 'envelope']) {
    const baseline = sample(mode).pair.spacing;
    near(sample(mode, { guide_mm: 200 }).pair.spacing, baseline + 50);
    const blank = sample(mode, { guide_mm: null }, { rackSpacingMargin: 0 }).pair;
    const zero = sample(mode, { guide_mm: 0 }, { rackSpacingMargin: 0 }).pair;
    near(blank.guideWidth, 50);
    near(zero.guideWidth, 25);
    near(blank.spacing - zero.spacing, 25);
    near(sample(mode, {}, { bowingMultiplier: null }).pair.spacing, baseline);
    near(sample(mode, {}, { bowingMultiplier: 0 }).pair.spacing, baseline - thermal);
  }
});

test('invalid allowances stay flagged and blank dimensions remain distinguishable from zero', () => {
  for (const mode of ['standard', 'envelope']) {
    const baseline = sample(mode);
    const { negative, incomplete } = fixture;
    const invalid = sample(mode, negative.line, negative.rack);
    assert.equal(invalid.layout.status, 'NOT_QUALIFIED');
    assert.deepEqual(invalid.layout.diagnostics.filter(d => d.severity === 'ERROR').map(d => d.code).sort(), negative.errors.toSorted());
    near(invalid.pair.spacing, baseline.pair.spacing);
    const missing = sample(mode, incomplete.line);
    assert.equal(missing.layout.status, 'NOT_QUALIFIED');
    for (const code of incomplete.diagnostics) assert.ok(missing.layout.diagnostics.some(d => d.code === code && d.lineId === 'L1'));
    assert.equal(missing.geometries.L1.segments[0].meta.insulationMm, null);
    assert.equal(baseline.geometries.L1.segments[0].meta.insulationMm, 0);
  }
});

test('only actual insulation draws a ring and bare pipe touches the beam even while selected', () => {
  const draw = insulationThk => {
    const { layout } = sample('standard', { insulationThk });
    return renderSectionSvg({ ...layout, layout: layout.layout.filter(line => line.id === 'L1') }, {}, { selectedLineId: 'L1' });
  };
  const bare = draw(0);
  assert.match(bare, /data-pipe-shoe-height-mm="0" data-pipe-insulation-mm="0" data-pipe-bottom-mm="4600"/);
  assert.match(bare, /data-section-flange-od-mm="406.4"/);
  assert.doesNotMatch(bare, /<circle[^>]*(?:stroke-dasharray|data-section-insulation)/);
  const insulated = draw(25);
  assert.match(insulated, /data-pipe-shoe-height-mm="100" data-pipe-insulation-mm="25" data-pipe-bottom-mm="4700"/);
  assert.match(insulated, /<circle[^>]* r="161.5"[^>]*data-section-insulation/);
});
