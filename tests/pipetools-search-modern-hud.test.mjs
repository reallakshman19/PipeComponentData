import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { applySearchToRows, parseEngineeringSearch } from '../pipetools/js/search/search.js';
import { mergeSearchQuery, removeFacetFromQuery } from '../pipetools/js/search/searchController.js';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { filterPipeSpecRows, rowSizeValue } from '../pipetools/js/pipespecFilters.js';
import { createInitialPipeSpecState, reducePipeSpecState } from '../pipetools/js/pipespecState.js';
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


test('PSDB-R01: real runtime catalog engineering queries and shared dashboard parity', async () => {
  const payload = JSON.parse(await readFile(path.join(repoRoot, 'pipetools/data/search-index.json'), 'utf8'));
  const rows = expandSearchIndexEntries(payload.entries);
  // Independently load the real normalized packs in the same documented precedence as the catalog.
  const db = JSON.parse(await readFile(path.join(repoRoot,'pipetools/data/db-index.json'),'utf8'));
  const catalog = [];
  for (const family of db.families) {
    const unique = new Map();
    for (const rel of family.repositoryPaths) {
      const pack=JSON.parse(await readFile(path.join(repoRoot,rel),'utf8'));
      for(const row of pack.rows) if(!unique.has(row.id))unique.set(row.id,row);
    }
    catalog.push(...normalizeRows([...unique.values()]));
    assert.equal(unique.size,family.rowCount,family.family+' source-pack count');
  }
  assert.equal(catalog.length,rows.length);
  const c = (family, extra = () => true) => r => r.componentType === family && extra(r);
  const size = (nps) => r => r.nps === nps;
  const sub = (type) => r => r.subtype === type;
  const cls = (v) => r => String(r.classRating) === v;
  const sch = (v) => r => String(r.schedule).replace(/^SCH\s*/i,'') === v;
  const both = (...fns) => r => fns.every(fn => fn(r));
  const pair = (a,b) => r => r.largeNps === a && r.smallNps === b;
  const end = (v) => r => r.endType === v;
  const facing = (v) => r => r.facing === v;
  const none = () => false;
  const queries = [
    ['PIPE DN 15',c('PIPE',r=>r.dn===15)], ['PIPE DN15',c('PIPE',r=>r.dn===15)],
    ['PIPE DN 150',c('PIPE',r=>r.dn===150)], ['PIPE DN150',c('PIPE',r=>r.dn===150)],
    ['PIPE DN 200',c('PIPE',r=>r.dn===200)], ['PIPE DN200',c('PIPE',r=>r.dn===200)],
    ['PIPE DN 15 SCH 40',c('PIPE',both(r=>r.dn===15,sch('40')))],
    ['PIPE DN200 SCH40',c('PIPE',both(r=>r.dn===200,sch('40')))],
    ['PIPE NPS 1/2',c('PIPE',size('0+1/2'))], ['PIPE 0.5',c('PIPE',size('0+1/2'))],
    ['PIPE 6"',c('PIPE',size('6'))], ['PIPE NPS 6',c('PIPE',size('6'))],
    ['PIPE DN 150 6"',c('PIPE',both(r=>r.dn===150,size('6')))],
    ['PIPE DN 150 8"',none], ['PIPE DN 15 DN20',none], ['PIPE SCH 999',none],
    ['GATE 8" FL 300#',c('VALVE',both(sub('GATE'),size('8'),end('FLANGED'),cls('300')))],
    ['BALL 300#',c('VALVE',both(sub('BALL'),cls('300')))],
    ['VALVE RF',c('VALVE',both(end('FLANGED'),facing('RF')))],
    ['VALVE WAFER CHECK',c('VALVE',sub('WAFER_CHECK'))],
    ['BUTTERFLY',c('VALVE',r=>['BUTTERFLY_LUG','BUTTERFLY_WAFER'].includes(r.subtype))],
    ['CHECK',c('VALVE',r=>['SWING_CHECK','WAFER_CHECK'].includes(r.subtype))],
    ['BALL 9999#',none], ['GATE CL150 CL300',none],
    ['FLANGE WN RF',c('FLANGE',both(sub('WN'),facing('RF')))],
    ['FLANGE WN 8 300',c('FLANGE',both(sub('WN'),size('8'),cls('300')))],
    ['FLANGE 150#',c('FLANGE',cls('150'))],
    ['1 1/2" WN 300#',c('FLANGE',both(sub('WN'),size('1+1/2'),cls('300')))],
    ['FLANGE RF',c('FLANGE',facing('RF'))],
    ['HALF COUPLING',c('FITTING',sub('HALF_COUPLING'))],
    ['FULL COUPLING',c('FITTING',sub('COUPLING'))],
    ['HALF COUPLING THREADED 3000#',c('FITTING',both(sub('HALF_COUPLING'),end('THREADED'),sch('3000')))],
    ['FITTING STREET ELBOW',c('FITTING',sub('STREET_ELBOW_90'))],
    ['FITTING SW CROSS',c('FITTING',both(sub('CROSS'),end('SOCKET_WELD')))],
    ['FITTING THREADED CROSS',c('FITTING',both(sub('CROSS'),end('THREADED')))],
    ['GASKET FLAT RING',c('GASKET',sub('FLAT_RING'))],
    ['GASKET SPIRAL WOUND',c('GASKET',sub('SPIRAL_WOUND'))],
    ['GASKET RTJ',c('GASKET',facing('RTJ'))],
    ['LINE BLANK',c('LINE_BLANK')], ['SPECTACLE BLIND',c('LINE_BLANK',sub('FIGURE_8_BLANK'))],
    ['FIGURE 8 BLANK',c('LINE_BLANK',sub('FIGURE_8_BLANK'))],
    ['PIPE SHOE',c('SUPPORT',sub('SHOE'))], ['SHOE',c('SUPPORT',sub('SHOE'))],
    ['GUIDE',c('SUPPORT',sub('GUIDE'))],
    ['REDUCER 3/4x1/2',c('REDUCER',pair('0+3/4','0+1/2'))],
    ['REDUCER 6x4',c('REDUCER',pair('6','4'))],
    ['REDUCER 3/4x1/2 SCH10',c('REDUCER',both(pair('0+3/4','0+1/2'),sch('10')))],
    ['REDUCER 1/2x3/4',c('REDUCER',pair('0+1/2','0+3/4'))],
    ['OLET WELDOLET STD',c('OLET',both(sub('WELDOLET'),sch('STD')))],
    ['OLET SOCKOLET 3000#',c('OLET',both(sub('SOCKOLET'),sch('3000')))],
    ['3000#',c('OLET',sch('3000'))],
    ['QZXUNKNOWN',none], ['QZXUNKNOWN ZZZ',none],
    ['FL 300',r=>cls('300')(r)&&(r.componentType==='FLANGE'||c('VALVE',end('FLANGED'))(r))],
    ['FL',r=>r.componentType==='FLANGE'||c('VALVE',end('FLANGED'))(r)],
  ];
  const ids = values => values.map(r=>r.id).sort();
  assert.deepEqual(ids(catalog),ids(rows),'catalog and search index IDs');
  for (const [query, oracle] of queries) {
    const result = applySearchToRows(query,rows,{disableFallback:true});
    assert.deepEqual(ids(result.rows),ids(rows.filter(oracle)),query);
    assert.deepEqual(ids(applySearchToRows(query,catalog,{disableFallback:true}).rows),ids(result.rows),query+' normalized source/index parity');
    if (Object.keys(result.parsed.filters).length && !result.parsed.conflicting && !result.parsed.ambiguousComponents)
      assert.deepEqual(ids(result.rows),ids(filterPipeSpecRows(rows,result.parsed.filters)),query+' dashboard parity');
  }
  assert.equal(queries.length,55);
  assert.equal(parseEngineeringSearch(mergeSearchQuery('LINE BLANK','classRating','150#')).filters.component,'LINE_BLANK');
  const partial=applySearchToRows('PIPE 8" QZXUNKNOWN',rows);
  assert.ok(partial.parsed.warnings.length&&partial.results.every(x=>x.matchType==='partial-query'));
  const next=reducePipeSpecState(createInitialPipeSpecState({filters:{component:'FLANGE'}}),{type:'SET_FACING',value:'RF'});
  assert.equal(next.filters.facing,'RF');
  assert.deepEqual(ids(filterPipeSpecRows(rows,next.filters)),ids(rows.filter(c('FLANGE',facing('RF')))));
  const reducer=rows.find(r=>r.componentType==='REDUCER'&&pair('0+3/4','0+1/2')(r));
  assert.equal(rowSizeValue(reducer),'0+3/4x0+1/2');
  assert.equal(formatNpsDisplay(rowSizeValue(reducer)),'3/4"×1/2"');
  assert.equal(parseEngineeringSearch(mergeSearchQuery('8" valve ball 300#','subtype','GATE')).filters.valveType,'GATE');
  assert.equal(parseEngineeringSearch(mergeSearchQuery('8" valve ball 300#','classRating','150#')).filters.classRating,'150');
  assert.equal(parseEngineeringSearch(mergeSearchQuery('FL 300','nps','8"')).ambiguousComponents.length,2);
  assert.equal(parseEngineeringSearch(mergeSearchQuery('FL 300','component','VALVE')).filters.endType,'FLANGED');
});
