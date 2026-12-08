import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { applySearchToRows, parseEngineeringSearch } from '../pipetools/js/search/search.js';
import { mergeSearchQuery, removeFacetFromQuery } from '../pipetools/js/search/searchController.js';
import { expandSearchIndexEntries } from '../pipetools/js/search/searchIndexLoader.js';
import { formatNpsDisplay, queryTokenForFacet } from '../pipetools/js/search/searchFacets.js';
import {
  clearSessionState, loadMobileFiltersOpen, loadMobilePane, loadSessionState,
  loadSpecDockOpen, loadSpecsHudOpen, saveMobileFiltersOpen, saveMobilePane,
  saveSessionState, saveSpecDockOpen, saveSpecsHudOpen,
} from '../pipetools/js/storage/hudStateStore.js';
import { clearLastSvgView, loadLastSvgView, saveLastSvgView } from '../pipetools/js/svg/sourceSvgOffsetStore.js';
import { computePinchScale } from '../pipetools/js/svg/touchZoomHelper.js';
import { copyIconButtonHtml, extractRawNumericValue } from '../pipetools/js/utils/copyHelper.js';
import { renderSpecDockHtml } from '../pipetools/js/valveCanvasPolicy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function makeMemStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
}

test('runtime search-index.json supports all multi-facet combinations and strict negative falsifiers', async () => {
  const payload = JSON.parse(await readFile(path.join(repoRoot, 'pipetools/data/search-index.json'), 'utf8'));
  const rows = expandSearchIndexEntries(payload.entries ?? []);
  assert.ok(rows.length >= 10741, `Expected >= 10741 unique deduplicated runtime search rows, got ${rows.length}`);

  // 1) "8\" valve" -> shows dynamic Types (Ball, Gate, Control, Globe, etc.)
  const valve8 = applySearchToRows('8" valve', rows, { disableFallback: true });
  assert.ok(valve8.rows.length > 0);
  const subtypeValues = new Set(valve8.facets.subtypes.map((s) => s.value));
  assert.equal(subtypeValues.has('BALL'), true);
  assert.equal(subtypeValues.has('GATE'), true);
  assert.equal(subtypeValues.has('CONTROL'), true);

  // 2) "ball 300#" -> shows dynamic Sizes facet including 8" and 1/2"
  const ball300 = applySearchToRows('ball 300#', rows, { disableFallback: true });
  assert.ok(ball300.rows.length > 0);
  const sizeDisplays = new Set(ball300.facets.sizes.map((s) => formatNpsDisplay(s.value)));
  assert.equal(sizeDisplays.has('8"'), true);
  assert.equal(sizeDisplays.has('1/2"'), true);

  // 3) Cross-family "8\"" -> shows Components across Pipe, Valve, Flange, Fitting, Reducer, Olet
  const cross8 = applySearchToRows('8"', rows, { disableFallback: true });
  const comps = new Set(cross8.facets.components.map((c) => c.value));
  for (const expected of ['PIPE', 'VALVE', 'FLANGE', 'FITTING', 'REDUCER', 'OLET']) {
    assert.equal(comps.has(expected), true, `Expected component ${expected} in 8" cross-family facets`);
  }

  // 4) Ambiguous standalone "fl" -> surfaces Valve + Flange components
  const flOnly = applySearchToRows('fl', rows, { disableFallback: true });
  const flComps = new Set(flOnly.facets.components.map((c) => c.value));
  assert.equal(flComps.has('VALVE') && flComps.has('FLANGE'), true);

  // 5) Compound & fractional & Olet & Support combinations
  assert.ok(applySearchToRows('6x4', rows, { disableFallback: true }).rows.some((r) => r.componentType === 'REDUCER'));
  assert.ok(applySearchToRows('3000#', rows, { disableFallback: true }).rows.every((r) => r.componentType === 'OLET'));
  assert.ok(applySearchToRows('1 1/2" wn 300#', rows, { disableFallback: true }).rows.some((r) => r.componentType === 'FLANGE'));
  assert.ok(applySearchToRows('shoe', rows, { disableFallback: true }).rows.some((r) => r.componentType === 'SUPPORT'));
  assert.ok(applySearchToRows('rtj', rows, { disableFallback: true }).rows.some((r) => r.componentType === 'GASKET' || r.facing === 'RTJ'));

  // 6) Negative falsifiers: impossible ratings/schedules return 0 fabricated rows
  assert.equal(applySearchToRows('ball 9999#', rows, { disableFallback: true }).rows.length, 0);
  assert.equal(applySearchToRows('pipe sch 999', rows, { disableFallback: true }).rows.length, 0);

  // 7) Query merge & facet removal helpers preserve round-trip
  const merged = mergeSearchQuery('8" valve', 'subtype', queryTokenForFacet('subtype', 'BALL'));
  assert.equal(parseEngineeringSearch(merged).filters.valveType, 'BALL');
  const removed = removeFacetFromQuery('8" valve ball 300#', 'valveType');
  assert.equal(parseEngineeringSearch(removed).filters.classRating, '300');
  assert.equal(parseEngineeringSearch(removed).filters.valveType, undefined);
});

test('hudStateStore and sourceSvgOffsetStore persist states and recover cleanly from corrupt negative fixtures', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = makeMemStorage();
  try {
    // Defaults: HUD collapsed (smoke gate), Spec Dock open, mobile pane list
    assert.equal(loadSpecsHudOpen(), false);
    assert.equal(loadSpecDockOpen(), true);
    assert.equal(loadMobilePane(), 'list');
    assert.equal(loadMobileFiltersOpen(), false);

    saveSpecsHudOpen(true);
    saveSpecDockOpen(false);
    saveMobilePane('drawing');
    saveMobileFiltersOpen(true);
    assert.equal(loadSpecsHudOpen(), true);
    assert.equal(loadSpecDockOpen(), false);
    assert.equal(loadMobilePane(), 'drawing');
    assert.equal(loadMobileFiltersOpen(), true);

    // Negative falsifiers: invalid mobile pane & corrupt session JSON
    assert.equal(saveMobilePane('hacked-pane'), 'list');
    globalThis.localStorage.setItem('pipetools.session.v1', '{broken-json');
    assert.equal(loadSessionState(), null);
    assert.equal(globalThis.localStorage.getItem('pipetools.session.v1'), null);

    saveSessionState({ activeModule: 'PipeSpec DB', component: 'FLANGE', searchQuery: 'wn 300#', selectedRowId: 'ROW-1' });
    assert.equal(loadSessionState().component, 'FLANGE');
    clearSessionState();
    assert.equal(loadSessionState(), null);

    // SVG last view save / load / clear + negative scale rejection
    assert.equal(saveLastSvgView('Vlfl1', { scale: -2, panX: '10px', panY: '20px' }), null);
    assert.equal(saveLastSvgView('', { scale: 1.5, panX: '0px', panY: '0px' }), null);
    saveLastSvgView('Vlfl1', { scale: 1.44, panX: '24px', panY: '-18px' });
    saveLastSvgView('Pipe1', { scale: 1.25, panX: '12px', panY: '8px' });
    assert.equal(loadLastSvgView('Vlfl1').scale, 1.44);
    assert.equal(loadLastSvgView('Pipe1').panX, '12px');
    clearLastSvgView('Vlfl1');
    assert.equal(loadLastSvgView('Vlfl1'), null);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('copyHelper, Spec Dock all-family rendering, and touch pinch scale math handle valid and negative cases', () => {
  assert.equal(extractRawNumericValue('5 kg'), '5');
  assert.equal(extractRawNumericValue('Ø 180 mm'), '180');
  assert.equal(copyIconButtonHtml({ value: '—', label: 'Weight' }), '');
  const btnHtml = copyIconButtonHtml({ value: '5 kg', rawValue: '5', label: 'RF Weight' });
  assert.match(btnHtml, /data-copy-value="5 kg"/);
  assert.match(btnHtml, /data-copy-raw="5"/);

  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = makeMemStorage();
  try {
    const flangeDock = renderSpecDockHtml({
      componentType: 'FLANGE',
      flangeOdMm: 180,
      boltCount: 4,
      weights: { weightKg: 5.9 },
    });
    assert.match(flangeDock, /FLANGE DB Values/);
    assert.match(flangeDock, /data-copy-value="5\.9 kg"/);
    assert.match(flangeDock, /data-copy-raw="5\.9"/);

    // Non-valve negative/empty fallback shows clean empty message without fabricated values
    const emptyDock = renderSpecDockHtml({ componentType: 'SUPPORT' });
    assert.match(emptyDock, /SUPPORT DB Values/);
    assert.match(emptyDock, /No source-backed specs/);
  } finally {
    globalThis.localStorage = prevStorage;
  }

  assert.equal(computePinchScale({ initialDistance: 100, currentDistance: 200, initialScale: 1 }), 2);
  // Negative falsifier: zero initial finger spacing must never yield NaN or Infinity
  assert.equal(computePinchScale({ initialDistance: 0, currentDistance: 120, initialScale: 1.2 }), 1.2);
});
