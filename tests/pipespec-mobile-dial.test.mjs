import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { filterPipeSpecRows, getRowSubtype, isFacingApplicable, reconcileCatalogSelection, rowMatchesFilters } from '../pipetools/js/pipespecFilters.js';
import { mountCurvedDial } from '../pipetools/js/mobileDialControl.js';
import {
  buildHorizontalDialModel,
  buildLeftDialModel,
  buildPrimaryReadout,
  buildQuickFilterChips,
  buildRightDialModel,
  parseDialNpsNumber,
} from '../pipetools/js/mobileDialModel.js';
import { loadMobileDialStageTab, saveMobileDialStageTab } from '../pipetools/js/storage/hudStateStore.js';
import { isCanvasZoomedOrPanned, isSwipeIgnoredTarget, stepMobileStage } from '../pipetools/js/mobileStageSwipe.js';
import { orderModulesForViewport } from '../pipetools/js/mobileViewBridge.js';
import { MODULES } from '../pipetools/js/data.js';

const readJson = (p) => JSON.parse(readFileSync(new URL('../' + p, import.meta.url), 'utf8'));
const dbIndex = readJson('pipetools/data/db-index.json');

function makeFakeHost() {
  const listeners = new Map();
  return {
    dataset: {},
    tabIndex: 0,
    attrs: {},
    innerHTML: '',
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    querySelector() { return null; },
    addEventListener(type, fn) { listeners.set(type, fn); },
    dispatchKey(key) { listeners.get('keydown')?.({ key, preventDefault() {} }); },
    setPointerCapture() {},
  };
}

function loadFamily(familyEntry) {
  const dedup = new Map();
  for (const p of familyEntry.repositoryPaths) {
    for (const r of readJson(p).rows) dedup.set(r.id, r);
  }
  return normalizeRows([...dedup.values()]);
}

const ENABLED = dbIndex.families.filter((f) => f.family !== 'SUPPORT');
const SUBTYPE_CASES = [];
for (const entry of ENABLED) {
  const rows = loadFamily(entry);
  const discovered = new Set(entry.subtypes ?? []);
  for (const r of rows) {
    const st = getRowSubtype(r);
    if (st) discovered.add(st);
  }
  if (!discovered.size) discovered.add(entry.family);
  for (const subtype of [...discovered].sort()) SUBTYPE_CASES.push({ family: entry.family, subtype, rows });
}

test('Mobile Dial: module line counts remain <= 200 and index.html includes 2-row chrome + dial deck', () => {
  for (const rel of ['pipetools/js/mobileDialModel.js', 'pipetools/js/mobileDialControl.js', 'pipetools/js/mobileDialWorkbench.js', 'pipetools/js/mobileStageSwipe.js']) {
    const lines = readFileSync(new URL('../' + rel, import.meta.url), 'utf8').trimEnd().split(/\r?\n/).length;
    assert.ok(lines <= 200, `${rel} has ${lines} lines (>200 limit)`);
  }
  const html = readFileSync(new URL('../pipetools/index.html', import.meta.url), 'utf8');
  for (const id of ['mobile-module-trigger', 'mobile-stage-bar', 'mobile-readout-bar', 'mobile-dial-console', 'mobile-dial-center', 'mobile-horiz-dial', 'mobile-left-dial', 'mobile-right-dial']) {
    assert.ok(html.includes(id), `Missing ${id} in pipetools/index.html`);
  }
  assert.ok(/mobile-dial-center[\s\S]*mobile-dial-hub[\s\S]*mobile-horiz-dial/.test(html), 'Horizontal dial must nest inside mobile-dial-center below hub');
});

test('Mobile Dial: stage swipe stepping + negative zoom/pan guard', () => {
  assert.equal(stepMobileStage('drawing', -1), 'rows');
  assert.equal(stepMobileStage('rows', -1), 'rows');
  assert.equal(stepMobileStage('drawing', 1), 'specs');
  assert.equal(stepMobileStage('specs', 1), 'inspector');
  assert.equal(stepMobileStage('inspector', 1), 'inspector');
  const fakeCanvas = (vars) => ({ style: { getPropertyValue: (k) => vars[k] ?? '' } });
  assert.equal(isCanvasZoomedOrPanned(fakeCanvas({ '--svg-zoom': '1', '--svg-pan-x': '0px' })), false);
  assert.equal(isCanvasZoomedOrPanned(fakeCanvas({ '--svg-zoom': '1.25', '--svg-pan-x': '0px' })), true);
  assert.equal(isCanvasZoomedOrPanned(fakeCanvas({ '--svg-zoom': '1', '--svg-pan-x': '18px' })), true);
  assert.equal(isSwipeIgnoredTarget({ closest: (s) => s.includes('#source-svg-panel') }), true);
  assert.equal(isSwipeIgnoredTarget({ closest: (s) => s.includes('[data-pipespec-source-svg-host]') }), true);
  assert.equal(isSwipeIgnoredTarget({ closest: () => null }), false);
  assert.deepEqual(orderModulesForViewport(MODULES, true).slice(0, 5), ['PipeSpec DB', '3D Iso Draw', 'Pipe Span', 'Section Designer', '2D Bundle Calc']);
  assert.deepEqual(orderModulesForViewport(MODULES, false), MODULES);
});

test('Mobile Dial: all 53 catalog subtypes pass 5 positive tests + 5 falsifiers each', () => {
  assert.ok(SUBTYPE_CASES.length >= 52, `Expected >=52 subtypes, got ${SUBTYPE_CASES.length}`);
  let positiveAssertions = 0;
  let falsifierAssertions = 0;

  for (const { family, subtype, rows } of SUBTYPE_CASES) {
    const baseFilters = family === 'PIPE' ? { component: family } : { component: family, subtype };
    const subRows = filterPipeSpecRows(rows, baseFilters);
    assert.ok(subRows.length > 0, `${family}/${subtype} has rows`);

    // T1: Left Dial reachability (morphs to schedule for PIPE)
    const left = buildLeftDialModel(rows, { component: family });
    if (family === 'PIPE') {
      assert.equal(left.morphed, true);
      assert.equal(left.filterKey, 'schedule');
      assert.ok(left.items.length > 5);
    } else {
      assert.equal(left.morphed, false);
      assert.ok(left.items.some((i) => i.value === subtype && i.count > 0), `${family}/${subtype} in left dial`);
    }
    positiveAssertions += 1;

    // T2: Right Size Dial ordering & split behavior
    const right = buildRightDialModel(rows, baseFilters);
    assert.ok(right.items.length >= 2, `${family}/${subtype} right dial has ALL + sizes`);
    const numericTicks = right.items.slice(1).map((x) => parseDialNpsNumber(x.value));
    for (let i = 1; i < numericTicks.length; i++) {
      if (Number.isFinite(numericTicks[i - 1]) && Number.isFinite(numericTicks[i])) {
        assert.ok(numericTicks[i - 1] <= numericTicks[i], `${family}/${subtype} numeric order`);
      }
    }
    const firstSize = (right.items.find((x) => x.value && x.available) ?? right.items[1]).value;
    const withSizeFilters = { ...baseFilters, [right.filterKey]: firstSize };
    const sizedRows = filterPipeSpecRows(rows, withSizeFilters);
    assert.ok(sizedRows.length > 0, `${family}/${subtype} size ${firstSize} matches rows`);
    positiveAssertions += 1;

    // T3: Horizontal Dial & quick chips
    const horiz = buildHorizontalDialModel(rows, withSizeFilters, right, false);
    assert.ok(horiz.items.length >= 1, `${family}/${subtype} horizontal dial populated`);
    const chips = buildQuickFilterChips(rows, withSizeFilters);
    if (!isFacingApplicable(withSizeFilters)) assert.ok(!chips.some((c) => c.key === 'facing'));
    positiveAssertions += 1;

    // T4: Curved Dial Control keyboard stepping & onSelect
    const host = makeFakeHost();
    let picked = null;
    mountCurvedDial(host, {
      axis: 'vertical', side: 'left', label: left.label, items: left.items,
      activeValue: family === 'PIPE' ? left.items[1].value : subtype,
      onSelect: (v) => { picked = v; },
    });
    const beforeIdx = Number(host.dataset.activeIndex);
    host.dispatchKey('ArrowDown');
    if (left.items.length > 1 && beforeIdx < left.items.length - 1) {
      assert.equal(Number(host.dataset.activeIndex), beforeIdx + 1);
      assert.equal(picked, left.items[beforeIdx + 1].value);
    }
    positiveAssertions += 1;

    // T5: Primary Readout matches authentic source row without fabrication
    const sample = sizedRows[0];
    const readout = buildPrimaryReadout(sample);
    assert.ok(readout.some((p) => p.label === 'Status' && p.value === (sample.dataStatus ?? sample.status ?? '—')));
    positiveAssertions += 1;

    // F1 (Falsifier): Absent size / rating returns 0 rows (no nearest-size fallback)
    assert.equal(filterPipeSpecRows(rows, { ...baseFilters, [right.filterKey]: '999' }).length, 0);
    assert.equal(filterPipeSpecRows(rows, { ...baseFilters, classRating: 'CL9999' }).length, 0);
    falsifierAssertions += 1;

    // F2 (Falsifier): Incompatible secondary filters reconcile to latest intent
    const poison = { ...baseFilters, endType: 'INVALID_END_XYZ', facing: 'RTJ_BAD', classRating: '9999', schedule: 'SCH999' };
    const reconciled = family === 'PIPE'
      ? reconcileCatalogSelection(rows, poison, 'schedule', left.items[1].value)
      : reconcileCatalogSelection(rows, poison, 'subtype', subtype);
    assert.ok(filterPipeSpecRows(rows, reconciled).length > 0, `${family}/${subtype} reconciled`);
    falsifierAssertions += 1;

    // F3 (Falsifier): Cross-subtype isolation
    if (family !== 'PIPE') {
      assert.ok(subRows.every((r) => String(getRowSubtype(r)).toUpperCase() === subtype), `${family}/${subtype} isolated`);
    } else {
      assert.ok(subRows.every((r) => r.componentType === 'PIPE'));
    }
    falsifierAssertions += 1;

    // F4 (Falsifier): Null/unavailable dimensions stay Unavailable, never 0
    const nulled = {
      ...sample,
      odMm: null, flangeOdMm: null, outerDiaMm: null, wallMm: null, thicknessMm: null,
      weightKg: null, weightKgPerM: null, dataStatus: 'PARTIAL',
      dimensions: { odMm: { value: null, basis: 'UNAVAILABLE' }, faceToFaceRfMm: { value: null, basis: 'UNAVAILABLE' } },
      weights: { weightKg: { value: null, basis: 'UNAVAILABLE' }, rfRtjKg: { value: null, basis: 'UNAVAILABLE' } },
    };
    const badReadout = buildPrimaryReadout(nulled);
    assert.equal(badReadout.find((p) => p.label === 'Wt')?.value, 'Unavailable');
    assert.ok(!badReadout.some((p) => /^0(?:\s|$)/.test(String(p.value))));
    falsifierAssertions += 1;

    // F5 (Falsifier): Out-of-bounds clamp & corrupt stage tab recovery
    host.dispatchKey('Home');
    host.dispatchKey('ArrowUp');
    assert.equal(host.dataset.activeIndex, '0');
    host.dispatchKey('End');
    host.dispatchKey('ArrowDown');
    assert.equal(host.dataset.activeIndex, String(left.items.length - 1));
    const prevStorage = globalThis.localStorage;
    try {
      globalThis.localStorage = { getItem: () => 'invalid-stage', setItem() {} };
      assert.equal(loadMobileDialStageTab(), 'drawing');
      assert.equal(saveMobileDialStageTab('hacked-stage'), 'drawing');
    } finally {
      globalThis.localStorage = prevStorage;
    }
    assert.equal(rowMatchesFilters(sample, { component: 'SUPPORT' }), false);
    falsifierAssertions += 1;
  }

  // Negative check: paired VALVE rows must not pollute default ALL Pipe Size ticks with '6x10'
  const valveRows = SUBTYPE_CASES.find((c) => c.family === 'VALVE')?.rows ?? [];
  const allValveDial = buildRightDialModel(valveRows, { component: 'VALVE' });
  assert.equal(allValveDial.items.some((i) => /[x×]/.test(String(i.value))), false, 'VALVE ALL Pipe Size dial should group paired sizes cleanly');

  assert.equal(positiveAssertions, SUBTYPE_CASES.length * 5);
  assert.equal(falsifierAssertions, SUBTYPE_CASES.length * 5);
});
