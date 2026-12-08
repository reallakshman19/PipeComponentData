import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { calculatePipeSpan } from '../pipetools/js/pipeSpan/calculate.js';
import { pipeSpanSvg } from '../pipetools/js/svg/pipeSpan.js';
import { isUnsafeSvg } from '../pipetools/js/svg/safe.js';
import {
  extractSpanDrawingModel,
  getPipeSpanMethodSpec,
  resolveControllingCriterion,
} from '../pipetools/js/svg/pipeSpanDraftingSpecs.js';

const MAX_NATIVE_MODULE_LINES = 300;
const nativeModules = [
  'pipetools/js/svg/pipeSpan.js',
  'pipetools/js/svg/pipeSpanDraftingSpecs.js',
  'pipetools/js/svg/pipeSpanViews.js',
];

test('Agent 26: Pipe Span drawing modules stay at or below 300 lines', () => {
  for (const file of nativeModules) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    assert.ok(lines <= MAX_NATIVE_MODULE_LINES, `${file} exceeds 300 lines (${lines})`);
  }
});

test('Agent 26: beam methods render distinct engineering support assemblies and codes', () => {
  const methods = ['SIMPLY', 'FIXED', 'CONTINUOUS', 'AVERAGE'];
  const svgs = Object.fromEntries(methods.map((beamMethod) => {
    const res = calculatePipeSpan({ nps: 8, schedule: 'Sch 40', service: 'VAPOUR', insulation: 'BARE', material: 'CS', beamMethod });
    return [beamMethod, pipeSpanSvg(res, { theme: 'dark' })];
  }));

  assert.match(svgs.SIMPLY, /data-span-method="SIMPLY"/);
  assert.match(svgs.SIMPLY, /data-span-code="BC-S1"/);
  assert.match(svgs.SIMPLY, /S1 \(PIN\)/);
  assert.match(svgs.SIMPLY, /S2 \(ROLLER\)/);
  assert.match(svgs.SIMPLY, /Kδ=76\.8/);
  assert.doesNotMatch(svgs.SIMPLY, /S3/);

  assert.match(svgs.FIXED, /data-span-method="FIXED"/);
  assert.match(svgs.FIXED, /data-span-code="BC-F2"/);
  assert.match(svgs.FIXED, /S1 \(FIXED\)/);
  assert.match(svgs.FIXED, /S2 \(FIXED\)/);
  assert.match(svgs.FIXED, /M_end=wL²\/12/);
  assert.doesNotMatch(svgs.FIXED, /S3/);

  assert.match(svgs.CONTINUOUS, /data-span-method="CONTINUOUS"/);
  assert.match(svgs.CONTINUOUS, /data-span-code="BC-C3"/);
  assert.match(svgs.CONTINUOUS, /S2 \(INT\)/);
  assert.match(svgs.CONTINUOUS, /S3/);
  assert.match(svgs.CONTINUOUS, /Multi-Bay/);

  assert.match(svgs.AVERAGE, /data-span-method="AVERAGE"/);
  assert.match(svgs.AVERAGE, /data-span-code="BC-A2"/);
  assert.match(svgs.AVERAGE, /S1 \(SEMI\)/);
  assert.match(svgs.AVERAGE, /Kδ=128/);

  assert.equal(new Set(Object.values(svgs)).size, 4, 'Each beam method must emit distinct SVG drawing markup');
});

test('Agent 26: orthographic CAD sheet reflects INSULATED cladding, WATER fluid, SECTION A-A, and controlling criterion', () => {
  const bareVapour = pipeSpanSvg(calculatePipeSpan({ nps: 8, schedule: 'Sch 40', service: 'VAPOUR', insulation: 'BARE', beamMethod: 'CONTINUOUS' }), { theme: 'dark' });
  const waterInsulated = pipeSpanSvg(calculatePipeSpan({ nps: 8, schedule: 'Sch 40', service: 'WATER', insulation: 'INSULATED', beamMethod: 'SIMPLY' }), { theme: 'light' });

  assert.match(bareVapour, /SECTION A-A/);
  assert.match(bareVapour, /PS-ELV-01/);
  assert.match(bareVapour, /Insulation: BARE/);
  assert.doesNotMatch(bareVapour, /url\(#psInsulHatch\)/);

  assert.match(waterInsulated, /url\(#psInsulHatch\)/);
  assert.match(waterInsulated, /rgba\(14, 165, 233, 0\.22\)/);
  assert.match(waterInsulated, /Insulation: 120 mm/);
  assert.match(waterInsulated, /BENDING STRESS|DEFLECTION/);

  const crit = resolveControllingCriterion(
    { continuousDeflectionM: 12, continuousStressM: 9.5, indentationSpanM: 6.1 },
    getPipeSpanMethodSpec('CONTINUOUS'),
  );
  assert.equal(crit.kind, 'INDENTATION');
});

test('Agent 26: negative fixtures fail closed without XSS leaks or non-finite coordinate corruption', () => {
  const fixture = JSON.parse(fs.readFileSync('fixtures/negative/pipetools-invalid-span-sketch.json', 'utf8'));
  for (const tc of fixture.cases) {
    const model = extractSpanDrawingModel(tc.payload);
    assert.equal(model.spec.method, tc.expectedFallbackMethod, `${tc.name} method fallback`);
    assert.equal(model.criterion.kind, tc.expectedCriteria, `${tc.name} controlling criterion`);
    const svg = pipeSpanSvg(tc.payload, { theme: 'dark' });
    assert.equal(isUnsafeSvg(svg), false, `${tc.name} must produce safe SVG`);
    assert.match(svg, /Pipe Span Engineering Sketch/);
    assert.doesNotMatch(svg, /\bNaN\b|\bundefined\b/i, `${tc.name} must not leak NaN or undefined into SVG`);
  }
});
