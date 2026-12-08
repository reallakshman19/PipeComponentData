import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { lookupGasketRecord } from '../src/db/gasketCatalog.js';

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

test('DB Phase 89: expanded Gaskets, Butterfly Lug, B16.47 Flanges, Forged Fittings & Line Blanks promoted', () => {
  const legacyGaskets = readJson('data/normalized/gaskets.json');
  assert.equal(legacyGaskets.rows.length, 3, 'Legacy 3-row gasket gate compatibility preserved');

  const gaskets = readJson('data/normalized/gaskets-expanded.json');
  assert.ok(gaskets.rows.length >= 600);
  const subs = new Set(gaskets.rows.map((r) => r.subtype));
  assert.deepEqual([...subs].sort(), ['FLAT_RING', 'RTJ', 'SPIRAL_WOUND']);

  const lugValves = readJson('data/normalized/valves-specialty-expanded.json');
  assert.ok(lugValves.rows.some((r) => r.valveType === 'BUTTERFLY_LUG' && r.endType === 'LUG'));

  const largeFlanges = readJson('data/normalized/flanges-large-expanded.json');
  assert.ok(largeFlanges.rows.some((r) => r.standard === 'ASME B16.47 Series B'));
  assert.ok(largeFlanges.rows.some((r) => r.standard === 'ASME B16.47 Series A'));

  const rtjFlanges = readJson('data/normalized/flanges-rtj-expanded.json');
  assert.ok(rtjFlanges.rows.every((r) => r.facing === 'RTJ'));

  const forgedFittings = readJson('data/normalized/fittings-forged-expanded.json');
  assert.ok(forgedFittings.rows.some((r) => r.subtype === 'CROSS' && r.endType === 'THREADED'));
  assert.ok(forgedFittings.rows.some((r) => r.subtype === 'CROSS' && r.endType === 'SOCKET_WELD'));

  const lineBlanks = readJson('data/normalized/lineblanks-expanded.json');
  assert.ok(lineBlanks.rows.length >= 150);
  assert.ok(lineBlanks.rows.every((r) => r.componentType === 'LINE_BLANK' && r.subtype === 'FIGURE_8_BLANK'));

  const dbIndex = readJson('pipetools/data/db-index.json');
  assert.ok(dbIndex.families.some((f) => f.family === 'LINE_BLANK'));
  const gasketFamily = dbIndex.families.find((f) => f.family === 'GASKET');
  assert.equal(gasketFamily.repositoryPaths.includes('data/normalized/gaskets.json'), false);
  assert.equal(gasketFamily.repositoryPaths.includes('data/normalized/gaskets-expanded.json'), true);
});

test('DB Phase 89: positive & negative lookups on promoted gasket index', () => {
  const gaskets = readJson('data/normalized/gaskets-expanded.json');
  const index = Object.fromEntries(gaskets.rows.map((r) => [
    `GASKET|${r.subtype}|${r.nps}|${r.classRating}|${r.facing}`,
    r.id,
  ]));
  const hit = lookupGasketRecord({ rows: gaskets.rows, index }, {
    subtype: 'SPIRAL_WOUND', nps: '4', classRating: '300', facing: 'RF',
  });
  assert.equal(hit.ok, true);
  assert.ok(hit.row.dimensions.outerDiaMm.value > 150);

  const miss = lookupGasketRecord({ rows: gaskets.rows, index }, {
    subtype: 'SPIRAL_WOUND', nps: '4', classRating: '9999', facing: 'RF',
  });
  assert.equal(miss.ok, false);
});
