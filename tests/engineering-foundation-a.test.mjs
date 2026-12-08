import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canonicalCatalogRows } from '../src/db/runtimeCatalog.js';
import { resolveCatalogPipe } from '../src/engine/props/catalogBridge.js';
import { resolveRackPipeProps } from '../pipetools/js/sectionDesigner/dbAdapter.js';
import { compareWithinTolerance, runBenchmarkSuite } from '../src/validation/benchmarkRunner.js';
import { verifyEquilibrium, verifyLiftOffKkt } from '../src/validation/postVerify.js';

const index = JSON.parse(fs.readFileSync(new URL('../pipetools/data/db-index.json', import.meta.url)));
const raw = family => index.families.find(f => f.family === family).repositoryPaths.flatMap(p =>
  JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url))).rows);
test('runtime catalog counts and duplicate precedence reconcile all packs', () => {
  let count = 0;
  for (const f of index.families) {
    const input = raw(f.family), rows = canonicalCatalogRows(input);
    assert.equal(rows.length, f.rowCount);
    const expected = new Map(input.map(row => [row.id, row]));
    for (const row of rows) assert.equal(row, expected.get(row.id));
    count += rows.length;
  }
  assert.equal(count, 8749);
});
test('NPS16 schedule identity matches actual DB in engine and UI', () => {
  const assets = { pipeRows: canonicalCatalogRows(raw('PIPE')) };
  for (const [sch, wall] of [['STD',9.53],['40',12.70],['XS',12.70],['80',21.44],['40S',9.53],['80S',12.70]]) {
    const p = resolveCatalogPipe(16, sch, assets);
    assert.equal(p.wallMm, wall);
    assert.equal(p.sourceId, 'PIPE|NPS16|SCH' + sch);
    assert.equal(resolveRackPipeProps(16, sch, assets).I, p.I);
  }
  assert.equal(resolveCatalogPipe(16, 'UNAVAILABLE', assets).missing, true);
});
test('missing numeric evidence and empty benchmark cannot pass', () => {
  for (const value of [null, undefined, '', false, NaN, Infinity]) assert.equal(compareWithinTolerance({actual:value,expected:0}).passed,false);
  assert.equal(compareWithinTolerance({actual:0,expected:0}).passed,true);
  assert.equal(runBenchmarkSuite([]).status,'FAILED');
  assert.equal(runBenchmarkSuite([{id:'empty',run:()=>({})}]).status,'FAILED');
});
test('equilibrium and support residuals require finite evidence', () => {
  assert.equal(verifyEquilibrium({globalEquilibrium:[0,0,0,0,0,0],freeResidualMax:0}).passed,true);
  assert.equal(verifyEquilibrium({globalEquilibrium:[NaN,0,0,0,0,0],freeResidualMax:0}).passed,false);
  assert.equal(verifyEquilibrium({globalEquilibrium:[0,0,0,0,0,0],freeResidualMax:NaN}).passed,false);
  assert.equal(verifyEquilibrium({}).passed,false);
  assert.equal(verifyLiftOffKkt({reactionsBySiteId:{S1:NaN}}).passed,false);
});
