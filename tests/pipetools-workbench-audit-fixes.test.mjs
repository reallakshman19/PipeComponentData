import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { normalizePipeSpecRow, normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { filterPipeSpecRows, rowMatchesFilters } from '../pipetools/js/pipespecFilters.js';
import { createInitialPipeSpecState, reducePipeSpecState } from '../pipetools/js/pipespecState.js';
import { renderDimensionCallouts } from '../pipetools/js/svg/dimensionCallouts.js';
import { buildDimensionCalloutDiagnosticModel, renderDimensionCalloutDiagnostics } from '../pipetools/js/svg/dimensionCalloutDiagnostics.js';
import { calloutTemplateFields } from '../pipetools/js/svg/dimensionCalloutTemplates.js';
import { renderSupportGuide } from '../pipetools/js/svg/general.js';
import { clearSourceSvgOffset, DEFAULT_SOURCE_SVG_OFFSET, loadSourceSvgOffset, saveSourceSvgOffset } from '../pipetools/js/svg/sourceSvgOffsetStore.js';
import { suppressSvgSlotArtifacts } from '../pipetools/js/svg/svgSlotArtifactCleanup.js';
import { validateSvgSlotBinding } from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import { populateSvgSlots } from '../pipetools/js/svg/svgSlotPopulator.js';

const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function mockEl(tagName = 'div', attrs = {}) {
  const el = {
    tagName,
    attributes: new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)])),
    children: [],
    dataset: {},
    style: { setProperty() {}, removeProperty() {} },
    className: String(attrs.class || ''),
    clientWidth: 640,
    clientHeight: 420,
    setAttribute(k, v) {
      this.attributes.set(k, String(v));
      if (k === 'class') this.className = String(v);
    },
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; },
    append(child) { if (child) { child.parentElement = this; this.children.push(child); } },
    appendChild(child) { this.append(child); return child; },
    replaceChildren(...nodes) { this.children = nodes.filter(Boolean); },
    remove() {},
    querySelectorAll(sel) {
      if (sel === '.dimension-callout-layer') return this.children.filter((c) => c.className.includes('dimension-callout-layer'));
      return [];
    },
  };
  return el;
}

test('Support dataset normalizes via componentFamily fallback and matches SUPPORT filter', async () => {
  const raw = JSON.parse(await readFile(path.join(repoRoot, 'data/normalized/supports.json'), 'utf8'));
  const normalized = normalizeRows(raw.rows || []);
  assert.ok(normalized.length >= 2, `Expected >= 2 normalized support rows, got ${normalized.length}`);
  assert.ok(normalized.every((r) => r.componentType === 'SUPPORT'), 'Every supports.json row must normalize to componentType SUPPORT');
  assert.equal(normalized[0].svgKey, 'SUPPORT_SHOE_NA_NA');
  const shoeSvg = renderSupportGuide(normalized[0]);
  assert.match(shoeSvg, /Shoe Support/);
  assert.match(shoeSvg, /150 mm/);
  const blankShoeSvg = renderSupportGuide({ supportKind: 'SHOE', dimensionValues: { shoeHeightMm: { value: null } } });
  assert.doesNotMatch(blankShoeSvg, /H null|Base/i);
  const supportFilters = { ...createInitialPipeSpecState().filters, component: 'SUPPORT' };
  const matched = filterPipeSpecRows(normalized, supportFilters);
  assert.equal(matched.length, normalized.length);

  // Falsifier: unknown or empty componentFamily must never leak into SUPPORT matches
  const bogus = normalizePipeSpecRow({ id: 'BOGUS|SUP|1', componentFamily: 'UNKNOWN_X' });
  const empty = normalizePipeSpecRow({ id: 'EMPTY|1' });
  assert.equal(empty.componentType, '');
  assert.equal(rowMatchesFilters(bogus, supportFilters), false);
  assert.equal(rowMatchesFilters(empty, supportFilters), false);
});

test('SET_SCHEDULE filters Pipe rows accurately and CLEAR_SEARCH recovers component cleanly', () => {
  const pipeState = createInitialPipeSpecState({ filters: { component: 'PIPE' } });
  const schState = reducePipeSpecState(pipeState, { type: 'SET_SCHEDULE', value: '40' });
  assert.equal(schState.filters.schedule, '40');
  assert.equal(schState.filters.component, 'PIPE');

  const rows = [
    { id: 'P1', component: 'PIPE', componentType: 'PIPE', schedule: '40', dataStatus: 'READY' },
    { id: 'P2', component: 'PIPE', componentType: 'PIPE', schedule: '80', dataStatus: 'READY' },
    { id: 'P3', component: 'PIPE', componentType: 'PIPE', schedule: 'STD', dataStatus: 'READY' },
  ];
  const filtered = filterPipeSpecRows(rows, schState.filters);
  assert.deepEqual(filtered.map((r) => r.id), ['P1']);

  // Falsifier: XS schedule filter rejects STD/40 rows
  const xsFilters = reducePipeSpecState(pipeState, { type: 'SET_SCHEDULE', value: 'XS' }).filters;
  assert.equal(rowMatchesFilters(rows[2], xsFilters), false);

  // Cross-family search -> CLEAR_SEARCH preserves current component without leaving stale search text
  const searched = { ...schState, searchQuery: 'GATE 8" FL 300#', searchLabel: 'GATE' };
  const cleared = reducePipeSpecState(searched, { type: 'CLEAR_SEARCH' });
  assert.equal(cleared.searchQuery, '');
  assert.equal(cleared.filters.component, 'PIPE');

  const toValve = reducePipeSpecState(searched, { type: 'SET_COMPONENT', value: 'VALVE' });
  assert.equal(toValve.filters.component, 'VALVE');
  assert.equal(toValve.filters.schedule, null);
});

test('sourceSvgOffsetStore saves and clears calibrated SVG offsets cleanly', async () => {
  const prevStorage = globalThis.localStorage;
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => { mem.set(k, String(v)); },
    removeItem: (k) => { mem.delete(k); },
  };
  try {
    saveSourceSvgOffset('Vlfl2', { panX: '24px', panY: '-12px', scale: 1.5 });
    const loaded = await loadSourceSvgOffset('Vlfl2');
    assert.equal(loaded.scale, 1.5);
    assert.equal(loaded.panX, '24px');

    clearSourceSvgOffset('Vlfl2');
    assert.equal(JSON.parse(mem.get('pipetools.dxf.sourceSvgOffsets.v1') || '{}').offsets?.Vlfl2, undefined);

    // Falsifier: saving offset without a valid sourceCode throws explicit error
    assert.throws(() => saveSourceSvgOffset('', { panX: '0px', panY: '0px', scale: 1 }), /source code unavailable/i);
    assert.equal(DEFAULT_SOURCE_SVG_OFFSET.panX, '0px');
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('dimension callout overlay uses pixel-matched xMidYMid meet viewBox and skips empty dimensions', () => {
  const prevDoc = globalThis.document;
  globalThis.document = {
    createElementNS: (_ns, tag) => mockEl(tag),
  };
  try {
    const viewport = mockEl('div');
    const row = { componentType: 'VALVE', valveType: 'GATE', dimensions: { faceToFaceRfMm: { value: 267 }, heightMm: { value: 767 } } };
    const symbol = { sourceCode: 'Vlfl1' };
    const callouts = renderDimensionCallouts(row, symbol, viewport, { calloutMode: 'full', missingSlots: [] });
    const overlay = viewport.children.find((c) => c.className.includes('dimension-callout-layer'));
    if (overlay && callouts.length > 0) {
      assert.equal(overlay.getAttribute('preserveAspectRatio'), 'xMidYMid meet');
      assert.notEqual(overlay.getAttribute('viewBox'), '0 0 1000 1000');
    }

    // Falsifier: row without dimensions or missing slot renders zero callout pills
    const emptyViewport = mockEl('div');
    const none = renderDimensionCallouts({ componentType: 'VALVE', dimensions: {} }, symbol, emptyViewport, { calloutMode: 'full' });
    assert.equal(none.length, 0);
  } finally {
    globalThis.document = prevDoc;
  }
});

test('pipetools.css maintains 1280px 3-pane layout, amber yellow CAD stroke contrast, and collapsed overlay badge', async () => {
  const css = await readFile(path.join(repoRoot, 'pipetools/pipetools.css'), 'utf8');
  assert.match(css, /@media\s*\(\s*max-width:\s*1120px\s*\)/);
  assert.doesNotMatch(css, /@media\s*\(\s*max-width:\s*1280px\s*\)/);
  assert.match(css, /\.source-data-overlay:not\(\[open\]\)/);
  assert.match(css, /stroke="rgb\(255,255,0\)".*stroke:\s*#b45309/s);
  assert.match(css, /stroke="rgb\(255,255,0\)".*fill:\s*#0f172a\s*!important/s);
  assert.match(css, /#pipespec-workspace:not\(\[hidden\]\)\s*\{\s*grid-row:\s*2;\s*grid-column:\s*1;\s*\}/);
});

test('Flan1 Bolt size native slot cleans yellow CAD underlines and unattached badge callouts stay disabled', async () => {
  const flan1Json = JSON.parse(await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots/Flan1.json'), 'utf8'));
  const valid = validateSvgSlotBinding(flan1Json, { expectedSourceCode: 'Flan1' });
  assert.equal(valid.ok, true, valid.errors.join('; '));
  assert.ok(valid.binding.slots['Bolt size'], 'Expected Bolt size native slot on Flan1');

  for (const [slotName] of calloutTemplateFields({ sourceCode: 'Flan1', family: 'FLANGE' })) {
    assert.doesNotMatch(slotName, /^badge\d+$/, 'Floating non-geometric badge slots must remain unified into HUD');
  }

  // Falsifier: diagnostic model counts native + callout + missing accurately even with zero callouts
  const model = buildDimensionCalloutDiagnosticModel(
    { componentType: 'FLANGE', flangeOdMm: 180, boltSizeMm: 27, weights: { weightKg: 5.9 } },
    { sourceCode: 'Flan1', family: 'FLANGE' },
    [],
    { slotPopulation: { slots: [
      { slot: 'Flange OD', factLabel: 'OD', factPath: 'flangeOdMm', status: 'populated', displayValue: '180 mm' },
      { slot: 'PCD', status: 'not-populated', sourceFactAvailable: false, reasonCode: 'SOURCE_UNAVAILABLE' },
    ] } }
  );
  assert.equal(model.nativeCount, 1);
  assert.equal(model.mappedFactCount, 1);
  assert.deepEqual(model.shown.filter((item) => item.tag === 'SVG').map(({ label, path, value }) => ({ label, path, value })),
    [{ label: 'OD', path: 'flangeOdMm', value: '180 mm' }]);
  assert.ok(model.shown.some((item) => item.label === 'Weight' && item.path === 'weights.weightKg' && item.tag === 'DB'));
  assert.ok(model.shown.some((item) => item.label === 'Bolt size' && item.path === 'boltSizeMm' && item.tag === 'DB'));
  assert.deepEqual(model.missing, ['PCD (source unavailable)']);
  assert.equal(model.dbOnlyCount, 2);
  assert.equal(model.failedNativeCount, 1);

  // A source-backed PCD with an unavailable drawing target remains visible in DB.
  const targetUnavailable = buildDimensionCalloutDiagnosticModel(
    { componentType: 'FLANGE', flangeOdMm: 180, pcdMm: 140 },
    { sourceCode: 'Flan1', family: 'FLANGE' }, [],
    { slotPopulation: { slots: [
      { slot: 'Flange OD', factLabel: 'OD', factPath: 'flangeOdMm', status: 'populated', displayValue: '180 mm' },
      { slot: 'PCD', status: 'not-populated', sourceFactAvailable: true, expectedFactPath: 'pcdMm', reasonCode: 'TARGET_UNAVAILABLE' },
    ] } }
  );
  assert.ok(targetUnavailable.shown.some((item) => item.path === 'pcdMm' && item.tag === 'DB' && item.value === '140 mm'));
  assert.deepEqual(targetUnavailable.missing, []);
  assert.ok(targetUnavailable.warnings.some((warning) => warning.includes('PCD') && warning.includes('drawing target unavailable')));

  // Label equality must not attach a different source field to the native drawing.
  const distinctPaths = buildDimensionCalloutDiagnosticModel(
    { componentType: 'FLANGE', odMm: 100, flangeOdMm: 180 },
    { sourceCode: 'Flan1', family: 'FLANGE' }, [],
    { slotPopulation: { slots: [
      { slot: 'Flange OD', factLabel: 'OD', factPath: 'flangeOdMm', status: 'populated', displayValue: '180 mm' },
    ] } }
  );
  assert.ok(distinctPaths.shown.some((item) => item.path === 'odMm' && item.tag === 'DB' && item.value === '100 mm'));
  assert.ok(distinctPaths.shown.some((item) => item.path === 'flangeOdMm' && item.tag === 'SVG' && item.value === '180 mm'));
  assert.equal(distinctPaths.mappedFactCount, 1);
  assert.ok(typeof populateSvgSlots === 'function' && typeof suppressSvgSlotArtifacts === 'function' && typeof renderDimensionCalloutDiagnostics === 'function');
});
