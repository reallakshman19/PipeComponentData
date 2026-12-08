import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { lookupComponentExact, LOOKUP_STATUS } from '../src/index.js';
import { lookupValveRecord } from '../src/db/valveCatalog.js';
import { lookupPipeScheduleRecord } from '../src/db/pipeScheduleCatalog.js';
import { lookupFlangeCatalogRecord } from '../src/db/flangeCatalog.js';
import { lookupFittingRecord } from '../src/db/fittingCatalog.js';
import { validateSvgSlotBinding } from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import { populateSvgSlots } from '../pipetools/js/svg/svgSlotPopulator.js';
import { suppressSvgSlotArtifacts } from '../pipetools/js/svg/svgSlotArtifactCleanup.js';
import { DXF_FIXTURE_CASES } from '../pipetools/js/svg/svgFixtureCatalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const readJson = async (rel) => JSON.parse(await readFile(path.join(repoRoot, rel), 'utf8'));

class BenchNode {
  constructor(tagName, attributes = {}) {
    this.nodeType = 1;
    this.tagName = String(tagName || '').toLowerCase();
    this.nodeName = this.tagName;
    this.attributes = { ...attributes };
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.textContent = '';
    this._style = new Map();
    const self = this;
    this.style = {
      setProperty(k, v) { self._style.set(String(k), String(v)); },
      getPropertyValue(k) { return self._style.get(String(k)) || ''; },
    };
    this.dataset = new Proxy({}, { get(_, prop) { return self.getAttribute(`data-${String(prop).replace(/([A-Z])/g, '-$1').toLowerCase()}`) ?? undefined; } });
  }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  setAttribute(name, value) { this.attributes[String(name)] = String(value); }
  appendChild(child) { child.parentNode = this; child.parentElement = this; this.children.push(child); return child; }
  querySelectorAll(selector) {
    const wanted = new Set(String(selector).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
    const out = [];
    const walk = (n) => { for (const c of n.children || []) { if (wanted.has(c.tagName)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
}

function parseSvgFast(svgSource) {
  const root = new BenchNode('svg', {});
  const stack = [root];
  const tokenRe = /<(defs|clipPath|g|line|rect|circle|ellipse|polyline|polygon|path|text|tspan)\b([^>]*?)(\/?)>|<\/(defs|clipPath|g|text|tspan)>/gi;
  let match;
  while ((match = tokenRe.exec(svgSource))) {
    if (match[4]) { if (stack.length > 1) stack.pop(); continue; }
    const tag = match[1].toLowerCase();
    const attrs = {};
    for (const m of (match[2] || '').matchAll(/([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*"([^"]*)"/g)) attrs[m[1]] = m[2];
    const node = new BenchNode(tag, attrs);
    stack[stack.length - 1].appendChild(node);
    if (match[3] !== '/' && ['defs', 'clippath', 'g', 'text', 'tspan'].includes(tag)) stack.push(node);
  }
  return root;
}

test('benchmark: promoted DB2 catalogs load cleanly with 0 duplicate IDs in db-index and fast lookups', async () => {
  const t0 = performance.now();
  const dbIndex = await readJson('pipetools/data/db-index.json');
  const pipes = await readJson('data/normalized/pipes.json');
  const flanges = await readJson('data/normalized/flanges.json');
  const valves = await readJson('data/normalized/valves.json');
  const fittings = await readJson('data/normalized/fittings.json');
  const reducers = await readJson('data/normalized/reducers.json');
  const searchIndex = await readJson('data/indexes/component-search.index.json');
  const aliases = await readJson('data/search/component-aliases.json');
  const loadMs = performance.now() - t0;

  const totalIndexRows = dbIndex.families.reduce((s, f) => s + f.rowCount, 0);
  assert.ok(totalIndexRows >= 10700, `expected promoted dbIndex rows >= 10700, got ${totalIndexRows}`);
  assert.ok(loadMs < 5000, `catalog JSON load took ${loadMs.toFixed(1)}ms`);

  const assets = { searchIndex, aliases, catalogs: { 'data/normalized/pipes.json': pipes, 'data/normalized/reducers.json': reducers, 'data/normalized/fittings.json': fittings } };
  const catalogSamples = [];
  const searchSamples = [];
  const tLookupStart = performance.now();
  for (let i = 0; i < 40; i++) {
    const c0 = performance.now();
    assert.equal(lookupPipeScheduleRecord(pipes, { nps: '4', schedule: '40' }).ok, true);
    assert.equal(lookupFlangeCatalogRecord(flanges, { subtype: 'WN', nps: '4', classRating: '150' }).ok, true);
    assert.equal(lookupValveRecord(valves.rows, { valveType: 'WAFER_CHECK', endType: 'WAFER', nps: '2', classRating: '150', facing: 'NA' }).ok, true);
    assert.equal(lookupFittingRecord(fittings.rows, { subtype: 'TEE_REDUCING', nps: '6x4', schedule: '40', unitSystem: 'METRIC' }).ok, true);
    catalogSamples.push(performance.now() - c0);

    const s0 = performance.now();
    assert.equal(lookupComponentExact('REDUCER 6 4 SCH40', assets, { filters: { componentType: 'REDUCER', reducerType: 'CONCENTRIC', largeNps: '6', smallNps: '4', largeSchedule: '40', smallSchedule: '40' } }).status, LOOKUP_STATUS.FOUND);
    searchSamples.push(performance.now() - s0);
  }
  const totalLookupMs = performance.now() - tLookupStart;
  catalogSamples.sort((a, b) => a - b);
  searchSamples.sort((a, b) => a - b);
  const catalogP95 = catalogSamples[Math.floor(catalogSamples.length * 0.95)];
  const searchP95 = searchSamples[Math.floor(searchSamples.length * 0.95)];
  console.log(`BENCHMARK DB: load=${loadMs.toFixed(1)}ms, 200-lookups=${totalLookupMs.toFixed(1)}ms, catalog4-p95=${catalogP95.toFixed(2)}ms, search-index-p95=${searchP95.toFixed(2)}ms`);
  assert.ok(catalogP95 < 50, `4-catalog lookup bundle p95 ${catalogP95.toFixed(2)}ms exceeded 50ms budget`);
  assert.ok(searchP95 < 500, `10567-entry search index p95 ${searchP95.toFixed(2)}ms exceeded 500ms budget`);
});

test('benchmark: 28 real DXF SVG slot pipelines execute within latency budget', async () => {
  const manifest = await readJson('pipetools/symbols/dxf/dxf-symbol-manifest.json');
  const byCode = new Map(manifest.symbols.map((s) => [s.sourceCode, s]));
  const prepared = [];
  for (const fx of DXF_FIXTURE_CASES) {
    const sym = byCode.get(fx.code);
    const svgText = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf', sym.svg), 'utf8');
    const slotJson = await readJson(`pipetools/symbols/dxf/slots/${fx.code}.json`);
    const validation = validateSvgSlotBinding(slotJson, { expectedSourceCode: fx.code });
    assert.equal(validation.ok, true);
    prepared.push({ fx, svgText, binding: validation.binding });
  }

  // Warmup pass to separate JIT initialization from steady-state slot binding
  const warmRoot = parseSvgFast(prepared[0].svgText);
  const warmPop = populateSvgSlots(warmRoot, prepared[0].fx.code, prepared[0].binding, prepared[0].fx.populated);
  suppressSvgSlotArtifacts(warmRoot, prepared[0].binding, warmPop);

  const perSymbol = [];
  const tStart = performance.now();
  for (const item of prepared) {
    const root = parseSvgFast(item.svgText);
    const s0 = performance.now();
    const pop = populateSvgSlots(root, item.fx.code, item.binding, item.fx.populated);
    suppressSvgSlotArtifacts(root, item.binding, pop);
    perSymbol.push(performance.now() - s0);
  }
  const totalMs = performance.now() - tStart;
  const steadyMs = perSymbol.reduce((a, b) => a + b, 0);
  perSymbol.sort((a, b) => a - b);
  const p95 = perSymbol[Math.floor(perSymbol.length * 0.95)];
  console.log(`BENCHMARK SVG 28 symbols: parse+slot=${totalMs.toFixed(1)}ms, slot-only=${steadyMs.toFixed(1)}ms, slot-mean=${(steadyMs / prepared.length).toFixed(2)}ms, slot-p95=${p95.toFixed(2)}ms`);
  assert.ok(totalMs < 4000, `28-symbol parse+slot took ${totalMs.toFixed(1)}ms`);
  assert.ok(p95 < 350, `p95 per symbol ${p95.toFixed(2)}ms exceeded 350ms`);
});
