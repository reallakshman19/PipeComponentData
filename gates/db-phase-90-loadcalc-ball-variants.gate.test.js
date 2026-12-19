import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { lookupValveRecord } from '../src/db/valveCatalog.js';
import { BALL_VARIANTS, LOADCALC_BALL_SOURCE, buildLoadcalcBallPack, parseLoadcalcBallSource } from '../src/db/sourceExpansionLoadcalcBall.js';
import { selectDxfSymbol } from '../pipetools/js/svg/dxfManifestLookup.js';
import { parseEngineeringSearch } from '../pipetools/js/search/parser.js';

const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const json = (p) => JSON.parse(read(p));
const pack = json('data/normalized/valves-ball-variants-expanded.json');
const generic = json('data/normalized/valves-ball-expanded.json').rows;
const weight = (valveType, nps, classRating, facing = 'RF') =>
  lookupValveRecord(pack.rows, { valveType, endType: 'FLANGED', nps, classRating, facing }).row?.weights.rfRtjKg.value;

test('DB Phase 90: the pack is the committed LOADCALC source, row for row', () => {
  assert.deepEqual(buildLoadcalcBallPack(read), pack);
  assert.equal(pack.metadata.sourceTableRows, 279);
  assert.equal(new Set(pack.rows.map((r) => r.id)).size, pack.rows.length);
  assert.deepEqual([...new Set(pack.rows.map((r) => r.valveType))].sort(), Object.values(BALL_VARIANTS).sort());
  assert.ok(pack.rows.every((r) => r.source === LOADCALC_BALL_SOURCE && r.provenance.upstream.repository === 'reallakshman19/LOADCALC'));
});

test('DB Phase 90: exact weights by bore and pattern', () => {
  assert.equal(weight('BALL_FULL_BORE', '6', '300'), 227);
  assert.equal(weight('BALL_REDUCED_BORE', '6', '300'), 143);
  assert.equal(weight('BALL_SHORT_PATTERN', '6', '300'), 82);
  assert.equal(weight('BALL_FULL_BORE', '6', '300', 'RTJ'), 227);
  // No length in the source: the weight stays, the length is unavailable.
  const small = pack.rows.find((r) => r.id === 'VALVE|BALL_FULL_BORE|FLANGED|NPS1|CL1500|RF');
  assert.deepEqual([small.weights.rfRtjKg.value, small.dimensions.faceToFaceRfMm.value, small.dataStatus], [55, null, 'PARTIAL']);
  assert.equal(weight('BALL_SHORT_PATTERN', '6', '2500'), undefined);
  assert.equal(weight('BALL_FULL_BORE', '5', '150'), undefined);
});

test('DB Phase 90: the BALL rows are unchanged and stay separate', () => {
  assert.ok(generic.every((r) => r.valveType === 'BALL'));
  const ids = new Set(generic.map((r) => r.id));
  assert.ok(pack.rows.every((r) => !ids.has(r.id)));
  // Same valve lengths in both sources, within 1 mm of rounding.
  let compared = 0;
  for (const r of pack.rows.filter((x) => x.valveType !== 'BALL_SHORT_PATTERN' && x.facing === 'RF')) {
    const other = generic.find((g) => g.endType === 'FLANGED' && g.facing === 'RF' && g.nps === r.nps && g.classRating === r.classRating);
    const [a, b] = [r, other].map((x) => x?.dimensions.faceToFaceRfMm.value);
    if (a == null || b == null) continue;
    assert.ok(Math.abs(a - b) <= 1, `${r.id}: ${a} and ${b} mm`); compared += 1;
  }
  assert.ok(compared > 150, String(compared));
});

test('DB Phase 90: no valve weighs less than its own two weld-neck flanges; full bore is never the lighter', () => {
  const flanges = new Map(['flanges', 'flanges-expanded', 'flanges-cl400-expanded', 'flanges-cl600-wave2', 'flanges-cl600-wave3', 'flanges-cl900-expanded', 'flanges-cl1500-expanded', 'flanges-cl2500-expanded']
    .flatMap((f) => json(`data/normalized/${f}.json`).rows)
    .filter((r) => r.subtype === 'WN' && r.facing === 'RF' && r.unitSystem === 'METRIC' && r.weightKg > 0).map((r) => [`${r.nps}|${r.classRating}`, r.weightKg]));
  let compared = 0;
  for (const r of pack.rows.filter((x) => x.facing === 'RF')) {
    const flange = flanges.get(`${r.nps}|${r.classRating}`);
    if (!flange) continue;
    assert.ok(r.weights.rfRtjKg.value >= 2 * flange, `${r.id}: ${r.weights.rfRtjKg.value} kg, two flanges ${2 * flange} kg`); compared += 1;
  }
  assert.ok(compared > 180, String(compared));
  for (const r of pack.rows.filter((x) => x.valveType === 'BALL_REDUCED_BORE')) {
    const full = weight('BALL_FULL_BORE', r.nps, r.classRating, r.facing);
    if (full) assert.ok(full >= r.weights.rfRtjKg.value, r.id);
  }
});

test('DB Phase 90: drawings, index and search know the three types', () => {
  const manifest = json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
  assert.ok(pack.rows.every((r) => selectDxfSymbol(manifest, r)?.sourceCode === 'Vlfl3'));
  const family = json('pipetools/data/db-index.json').families.find((f) => f.family === 'VALVE');
  for (const type of Object.values(BALL_VARIANTS)) assert.ok(family.subtypes.includes(type), type);
  const type = (q) => parseEngineeringSearch(q).filters.valveType;
  assert.equal(type('6" 300# full bore ball valve'), 'BALL_FULL_BORE');
  assert.equal(type('ball valve reduced bore 6" 300#'), 'BALL_REDUCED_BORE');
  assert.equal(type('6" 300# ball valve'), 'BALL');
  assert.equal(type('swing check short pattern 6" 300#'), 'SWING_CHECK');
});

test('DB Phase 90: bad source rows are refused', () => {
  const header = 'Type,TypeDesc,NPS,DN,Class,RF-F/F,RTJ F/F,RF/RTJ KG';
  const row = 'VLV3,Flanged Ball Valve-Reduced Bore,6,150,300,403,419,143';
  const bad = (text, reason) => assert.throws(() => parseLoadcalcBallSource(text), reason);
  bad(fs.readFileSync('fixtures/negative/loadcalc-ball-missing-weight.csv', 'utf8'), /Missing weight on line 2/);
  bad(`${header}\n${row}\n${row}`, /Duplicate ball valve/);
  bad(`${header}\n${row.replace('VLV3,', 'VLV9,')}`, /Unknown ball valve type VLV9/);
  bad(`${header}\n${row.replace(',300,403', ',301,403')}`, /Invalid class 301/);
  bad(`${header.replace('RF/RTJ KG', 'RF/RTJ LB')}\n${row}`, /Unexpected LOADCALC ball source columns/);
});
