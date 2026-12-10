import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { componentSearch, SEARCH_MODE } from '../src/db/componentSearch.js';

const readJson = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const manifest = readJson('data/exports/db-export-manifest.json');
const searchIndex = readJson('data/indexes/component-search.index.json');
const aliases = readJson('data/search/component-aliases.json').rows;
const catalogs = Object.fromEntries(
  manifest.artifacts
    .filter((artifact) => artifact.kind === 'NORMALIZED_DATA')
    .map((artifact) => [artifact.path, readJson(artifact.path)]),
);

test('DB Phase 15: every search-index entry resolves to its normalized catalog row', () => {
  const missing = [];
  for (const entry of searchIndex.entries) {
    const rows = catalogs[entry.source]?.rows ?? [];
    if (!rows.some((row) => row.id === entry.id)) missing.push(entry.id);
  }
  assert.deepEqual(missing, []);
  assert.ok(searchIndex.entries.length >= 531);
});

test('DB Phase 15: wave 5 index keeps exact IDs aligned by family', () => {
  const ids = new Set(searchIndex.entries.map((entry) => entry.id));
  for (const expected of [
    'PIPE|NPS8|SCH80',
    'PIPE|NPS12|SCH80',
    'PIPE|NPS18|SCH80',
    'FLANGE|WN|NPS4|CL600|METRIC',
    'FLANGE|BLIND|NPS6|CL600|METRIC',
    'FLANGE|WN|NPS10|CL600|METRIC',
    'VALVE|GATE|FLANGED|NPS4|CL1500|RF',
    'FITTING|ELBOW_90|NPS4|SCH80|METRIC',
    'GASKET|RTJ|UNKNOWN|UNKNOWN|RTJ',
    'SUPPORT|SHOE',
  ]) assert.equal(ids.has(expected), true, `${expected} missing`);
});

test('DB Phase 15: gasket inventory search does not imply unavailable size or class coverage', () => {
  const concrete = componentSearch('rtj gasket 4 300', searchIndex, {
    aliases,
    mode: SEARCH_MODE.EXACT_ALIAS_ONLY,
    filters: { componentType: 'GASKET', subtype: 'RTJ', facing: 'RTJ', nps: '4', classRating: '300' },
  });
  assert.equal(concrete.ok, false);
  assert.equal(concrete.diagnostics[0].code, 'SEARCH_NO_EXACT_MATCH');

  const inventory = componentSearch('rtj gasket', searchIndex, {
    aliases,
    mode: SEARCH_MODE.EXACT_ALIAS_ONLY,
    filters: { componentType: 'GASKET', subtype: 'RTJ', facing: 'RTJ' },
  });
  assert.equal(inventory.ok, true);
  assert.equal(inventory.results[0].id, 'GASKET|RTJ|UNKNOWN|UNKNOWN|RTJ');
  assert.equal(inventory.results[0].entry.dataStatus, 'MISSING_DIMENSION');
});

test('DB Phase 15: gate stays under accepted 300-line limit', () => {
  const lines = fs.readFileSync('gates/db-phase-15-index-catalog-alignment.gate.test.js', 'utf8').trimEnd().split('\n').length;
  assert.ok(lines <= 300, `DB Phase 15 gate has ${lines} lines`);
});

test('DB Phase 15: the loader fallback lists the same tables as the DB index', async () => {
  const { COMPONENT_CATALOG } = await import('../pipetools/js/loaders/catalogLoader.js');
  const dbIndex = readJson('pipetools/data/db-index.json');
  for (const entry of COMPONENT_CATALOG) {
    const family = dbIndex.families.find((item) => item.family === entry.key);
    assert.ok(family, `${entry.key} missing from db-index`);
    assert.deepEqual([...entry.urls].sort(), [...family.repositoryPaths].sort(), `${entry.key} fallback differs from db-index`);
    for (const url of entry.urls) assert.ok(fs.existsSync(url), `${url} missing`);
  }
  const gasket = COMPONENT_CATALOG.find((entry) => entry.key === 'GASKET');
  assert.deepEqual(gasket.urls, ['data/normalized/gaskets-expanded.json']);
});
