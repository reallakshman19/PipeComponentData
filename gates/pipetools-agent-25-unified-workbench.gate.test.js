import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { solveLoop, solveRack, solveSimplified } from '../pipetools/js/bundle/bundleMath.js';
import { createInitialBundleState, hydrateBundleFromHandoff, toggleBundleUnits } from '../pipetools/js/bundle/bundleState.js';
import { toBundleHandoff, toPipeSpanHandoff } from '../pipetools/js/handoff/pipeHandoff.js';
import { calculatePipeSpan } from '../pipetools/js/pipeSpan/calculate.js';
import {
  DEFAULT_SETTINGS, applyTheme, loadSettings, parseSettingsJson, resetSettings, saveSettings, sanitizeSettings,
} from '../pipetools/js/settings/settingsStore.js';

const PREFERRED_MODULE_LINES = 300;
const MAX_MODULE_LINES = 600;
const invalidHandoffFixtures = JSON.parse(fs.readFileSync('fixtures/negative/pipetools-invalid-handoff.json', 'utf8'));
const corruptSettingsFixtures = JSON.parse(fs.readFileSync('fixtures/negative/pipetools-corrupt-settings.json', 'utf8'));

test('Agent 25: zero iframes remain in PipeTools HTML, renderers, or bundle views', () => {
  const targets = [
    'pipetools/index.html',
    'pipetools/js/render.js',
    'pipetools/js/bundle/bundleConfig.js',
    'pipetools/js/bundle/bundleView.js',
    'pipetools/js/bundle/bundleSubViews.js',
  ];
  for (const file of targets) {
    const src = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(src, /<iframe|bundle-frame/i, `${file} must not contain iframe references`);
  }
});

test('Agent 25: production module size follows owner coding policy', (t) => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : full.endsWith('.js') ? [full] : [];
  });
  const files = ['pipetools/js', 'src/engine', 'src/validation'].flatMap(walk);
  const oversized = [];
  for (const file of files) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).length;
    if (lines > MAX_MODULE_LINES) oversized.push(`${file}: ${lines} lines`);
    else if (lines > PREFERRED_MODULE_LINES) t.diagnostic(`${file}: ${lines} lines; prefer modularization below ${PREFERRED_MODULE_LINES}`);
  }
  assert.deepEqual(oversized, [], `Production modules exceed ${MAX_MODULE_LINES} lines: ${oversized.join('; ')}`);
});

test('Agent 25: settings store persists valid values and recovers from corrupt negative fixtures', () => {
  const map = new Map();
  const fakeStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };

  resetSettings(fakeStorage);
  const saved = saveSettings({ theme: 'light', bundleUnits: 'Imperial', pipeSpecLayout: 'focus-table' }, fakeStorage);
  assert.equal(saved.theme, 'light');
  assert.equal(loadSettings(fakeStorage).bundleUnits, 'Imperial');

  const doc = { documentElement: { dataset: {}, style: {} } };
  applyTheme('light', doc);
  assert.equal(doc.documentElement.dataset.theme, 'light');

  // Negative fixtures: malformed JSON & invalid fields fall back safely without throwing
  assert.deepEqual(parseSettingsJson(corruptSettingsFixtures.malformedJsonText), DEFAULT_SETTINGS);
  const sanitized = sanitizeSettings(corruptSettingsFixtures.invalidObjectPayload);
  assert.equal(sanitized.theme, 'dark');
  assert.equal(sanitized.pipeSpecLayout, 'split');
  assert.equal(sanitized.bundleUnits, 'SI');
  assert.equal(sanitized.pipeSpanDefaults.youngsModulusNmm2, DEFAULT_SETTINGS.pipeSpanDefaults.youngsModulusNmm2);
  assert.equal(sanitized.bundleDefaults.frictionFactor, DEFAULT_SETTINGS.bundleDefaults.frictionFactor);
});

test('Agent 25: PIPE cross-module handoff hydrates valid rows and rejects negative fixtures', () => {
  const validPipe = {
    id: 'PIPE|NPS8|SCH40', componentType: 'PIPE', nps: '8', dn: 200,
    schedule: '40', odMm: 219.1, wallMm: 8.18, materialFamily: 'CS', dataStatus: 'READY',
  };
  const spanHandoff = toPipeSpanHandoff(validPipe);
  assert.equal(spanHandoff.ok, true);
  assert.equal(spanHandoff.spanPatch.nps, 8);
  assert.equal(spanHandoff.spanPatch.schedule, 'Sch 40');
  assert.ok(calculatePipeSpan(spanHandoff.spanPatch).governingSpanM > 5);

  const customPipe = {
    id: 'PIPE|NPS0+1/2|SCH10', componentType: 'PIPE', nps: '0+1/2', dn: 15,
    schedule: '10', odMm: 21.3, wallMm: 2.11, materialFamily: 'CS', dataStatus: 'READY',
  };
  const customHandoff = toPipeSpanHandoff(customPipe);
  assert.equal(customHandoff.ok, true);
  assert.equal(customHandoff.exactCatalogMatch, false);
  assert.equal(calculatePipeSpan(customHandoff.spanPatch).row.odMm, 21.3);

  const bundleHandoff = toBundleHandoff(customPipe);
  assert.equal(bundleHandoff.ok, true);
  const hydrated = hydrateBundleFromHandoff(createInitialBundleState({ bundleUnits: 'SI' }), bundleHandoff);
  assert.equal(hydrated.loop.nps, '½');
  assert.equal(hydrated.loop.sch, '10.0');

  for (const neg of invalidHandoffFixtures.cases) {
    const resSpan = toPipeSpanHandoff(neg.row);
    const resBundle = toBundleHandoff(neg.row);
    assert.equal(resSpan.ok, false, `Expected Pipe Span rejection for ${neg.name}`);
    assert.equal(resBundle.ok, false, `Expected Bundle rejection for ${neg.name}`);
    assert.match(resSpan.reason, new RegExp(neg.expectedReasonPattern, 'i'));
  }
});

test('Agent 25: inline 2D Bundle math solvers compute valid SI/Imperial parity and guard zero inputs', () => {
  const siState = createInitialBundleState({ bundleUnits: 'SI' });
  const siLoop = solveLoop(siState);
  assert.equal(siLoop.valid, true);
  assert.equal(siLoop.status, 'PASS');

  const impState = toggleBundleUnits(siState, 'Imperial');
  const impLoop = solveLoop(impState);
  assert.equal(impLoop.valid, true);
  assert.equal(impLoop.status, 'PASS');
  assert.ok(Math.abs(siLoop.fxDisplay - impLoop.fxDisplay * 4.44822) < 15);

  assert.equal(solveRack(siState).valid, true);
  assert.equal(solveSimplified(siState).valid, true);

  // Negative zero-dimension fixture must fail cleanly without NaN propagation
  const badLoop = solveLoop({ ...siState, loop: { ...siState.loop, s: 0, h: -5 } });
  assert.equal(badLoop.valid, false);
  const badSimp = solveSimplified({ ...siState, simpSegments: [{ id: 1, axis: 'X', len: 0 }] });
  assert.equal(badSimp.valid, false);
});
