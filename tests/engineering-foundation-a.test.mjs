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

import { resolveMaterialThermalProps } from '../src/engine/props/materialProps.js';
test('material family substitution and temperature range are explicit', () => {
  assert.equal(resolveMaterialThermalProps('Duplex 2205', 300, 70), null);
  const low = resolveMaterialThermalProps('316', -100, 70);
  assert.equal(low.expansionInPer100ft, -0.98);
  assert.ok(low.warnings.some(w => w.includes('outside')));
  assert.equal(resolveMaterialThermalProps('316', -100, 70, {rangePolicy:'unavailable'}), null);
  assert.ok(resolveMaterialThermalProps('316', 1000, 70).warnings.some(w=>w.includes('outside')));
  const custom = resolveMaterialThermalProps('Duplex 2205', 300, 70, {modulusPsi:28000000, expansionInPer100ft:2});
  assert.equal(custom.basis, 'USER_OVERRIDE');
  assert.equal(custom.thermalStrain, 2/1200);
  assert.equal(custom.requestedMaterial, 'Duplex 2205');
  assert.equal(resolveMaterialThermalProps('Carbon Steel',300,70).referenceE_psi,29500000);
});
test('user material curves interpolate on an explicit source basis', () => {
  const materialCurves = {source:'user-supplied test basis',expansion:[[0,0],[200,2]],modulusPsi:[[0,30000000],[200,28000000]]};
  const r = resolveMaterialThermalProps('Custom',100,0,{materialCurves,rangePolicy:'unavailable'});
  assert.equal(r.basis,'USER_CURVES');
  assert.equal(r.expansionInPer100ft,1);
  assert.equal(r.E_psi,29000000);
});

import { resolveFlangePressureBasis } from '../src/engine/props/catalogBridge.js';
test('flange rating requires source-backed group or explicitly selected screening data', () => {
  assert.equal(resolveFlangePressureBasis({class:'300',temperatureF:1000,allowScreeningTable:true}).ratingPsi,null);
  assert.equal(resolveFlangePressureBasis({class:'300',allowScreeningTable:true}).ratingPsi,null);
  const generic = resolveFlangePressureBasis({class:'300',temperatureF:200,allowScreeningTable:true});
  assert.equal(generic.ratingSource,'ASME_B16_5_SCREENING_TABLE');
  assert.ok(generic.warnings.length);
  const assets = {flangeRatingTables:{'test-group':{'300#':{source:'user-supplied test basis',curve:[[100,500],[300,300]]}}}};
  const group = resolveFlangePressureBasis({class:'300',materialGroup:'test-group',temperatureF:200},assets);
  assert.equal(group.ratingPsi,400);
  assert.equal(group.ratingSource,'MATERIAL_GROUP_TABLE');
  assert.equal(resolveFlangePressureBasis({class:'300',materialGroup:'test-group',temperatureF:500},assets).ratingPsi,null);
  assert.equal(resolveFlangePressureBasis({ratingPsi:450}).ratingPsi,450);
});

test('IR: explicit material screening choice and invalid overrides do not silently substitute',()=>{assert.equal(resolveMaterialThermalProps('Carbon Steel',300,70,{allowFamilyScreening:false}),null);assert.equal(resolveMaterialThermalProps('Carbon Steel',300,70,{modulusPsi:0}),null);assert.equal(resolveMaterialThermalProps('Carbon Steel',300,70,{expansionInPer100ft:'bad'}),null);const r=resolveMaterialThermalProps('Custom',300,70,{allowFamilyScreening:false,modulusPsi:29000000,expansionInPer100ft:0});assert.equal(r.thermalStrain,0);assert.equal(r.basis,'USER_OVERRIDE');});
test('IR: conflicting exact pipe rows do not silently pick dimensions',()=>{const a={id:'PIPE|A',nps:'2',schedule:'40',odMm:60.3,wallMm:3.91};const b={...a,id:'PIPE|B',wallMm:4};const r=resolveCatalogPipe(2,'40',{pipeRows:[a,b]});assert.equal(r.dataSource,'AMBIGUOUS_SECTION');assert.equal(r.wallMm,null);});

import {resolveMaterialProperties} from '../src/engine/props/materialProps.js';
test('IR: independent material curves retain available modulus without thermal data',()=>{const p=resolveMaterialProperties('Custom',100,0,{allowFamilyScreening:false,materialCurves:{source:'analytical benchmark',modulusPsi:[[0,30000000],[200,28000000]]}});assert.equal(p.E_psi,29000000);assert.equal(p.thermalStrain,null);assert.equal(p.modulusBasis,'USER_CURVES');assert.equal(p.expansionBasis,'UNAVAILABLE');});

import {catalogIdentityConflicts} from '../src/db/runtimeCatalog.js';
test('IR: source identity conflicts retain later-pack precedence and disclose differing engineering fields',()=>{const rows=[{id:'PIPE|A',source:'old.csv',dimensions:{odMm:{value:60.3},wallMm:{value:3.91}}},{id:'PIPE|A',source:'new.csv',dimensions:{odMm:{value:60.3},wallMm:{value:4}},weights:{massKg:{value:2}}}];const c=catalogIdentityConflicts(rows);assert.equal(c.length,1);assert.deepEqual(c[0].differences,[{field:'dimensions.wallMm',previous:3.91,selected:4,previousSource:'old.csv',selectedSource:'new.csv'}]);assert.equal(canonicalCatalogRows(rows)[0],rows[1]);});
