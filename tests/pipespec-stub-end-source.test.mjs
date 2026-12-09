import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildStubEndPack,STUB_END_SOURCES} from '../src/db/sourceExpansionStubEnd.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {tablePropertyFact} from '../pipetools/js/pipespecTableView.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const pack=json('data/normalized/fittings-stub-end-expanded.json');
const rows=pack.rows,normalized=rows.map(normalizePipeSpecRow);
const index=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
test('CF01: three original stub-end sources reproduce all 126 records and 882 facts',()=>{
 assert.deepEqual(buildStubEndPack(read),pack);
 assert.equal(rows.length,126);assert.equal(new Set(rows.map(r=>r.id)).size,126);
 let facts=0;
 for(const r of rows){
  const lines=read(r.source).split(/\r?\n/),c=lines[r.sourceRowNumber-1].split(','),h=lines[1].split(',');
  assert.equal(c[0],r.nps);assert.equal(Number(c[1]),r.dn);
  const short=r.subtype==='STUB_END_SHORT';
  assert.equal(r.dimensions.overallLengthMm.sourceColumnNumber,short?5:6);
  assert.equal(r.weights.weightKg.sourceColumnNumber,short?11:12);
  for(const f of [...Object.values(r.dimensions),...Object.values(r.weights)]){
   const i=f.sourceColumnNumber-1;assert.equal(f.sourceColumn,h[i]);assert.equal(f.sourceCell,c[i]);assert.equal(f.value,Number(c[i]));facts++;
  }
 }
 assert.equal(facts,882);assert.equal(STUB_END_SOURCES.length,3);
 execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/sync-pipespec-stub-ends.mjs',import.meta.url))],{encoding:'utf8'});
});
test('CF02: short and long lengths and weights never cross-assigned',()=>{
 for(const schedule of ['5S','10S','40S']){
  const s=rows.find(r=>r.subtype==='STUB_END_SHORT'&&r.nps==='1'&&r.schedule===schedule);
  const l=rows.find(r=>r.subtype==='STUB_END_LONG'&&r.nps==='1'&&r.schedule===schedule);
  assert.equal(s.dimensions.overallLengthMm.value,51);assert.equal(l.dimensions.overallLengthMm.value,102);
  assert.ok(s.weights.weightKg.value<l.weights.weightKg.value);
 }
 assert.equal(rows.find(r=>r.subtype==='STUB_END_SHORT'&&r.nps==='1'&&r.schedule==='40S').weights.weightKg.value,0.1);
 assert.equal(rows.find(r=>r.subtype==='STUB_END_LONG'&&r.nps==='1'&&r.schedule==='40S').weights.weightKg.value,0.16);
});
test('CF03: no unsupported size, wall or native drawing fabricated',()=>{
 for(const r of rows){
  assert.equal(r.dimensions.wallMm,undefined);assert.equal(r.standard,undefined);
  assert.ok(r.dimensions.lapOdMm.value>r.dimensions.odMm.value);
  assert.ok(r.dimensions.minEndOdMm.value<=r.dimensions.odMm.value);
  assert.ok(r.dimensions.odMm.value<=r.dimensions.maxEndOdMm.value);
  assert.equal(selectDxfSymbol(manifest,r)?.sourceCode,r.subtype==='STUB_END_SHORT'?'Ftbw11':'Ftbw11Long',r.id);
 }
 assert.equal(rows.filter(r=>['0+1/4','0+3/8'].includes(r.nps)).length,0);
});
test('GF01: full and compact source identity search returns exact same IDs',()=>{
 for(const [q,n] of [['STUB END',126],['SHORT STUB END',63],['LONG STUB END',63],['SHORT STUB END SCH 40S',21],['LONG STUB END SCH 40S',21],['STUB END SCH 80',0]]){
  const a=applySearchToRows(q,normalized).rows,b=applySearchToRows(q,index).rows;
  assert.equal(a.length,n,q);assert.deepEqual(a.map(r=>r.id).sort(),b.map(r=>r.id).sort(),q);
 }
});
test('GF02: live table and inspector expose selected pattern-specific properties',()=>{
 for(const r of normalized){
  const facts=componentPropertyFacts(r);
  for(const [key,value] of Object.entries(r.dimensions)){
   const f=facts.find(f=>f.path==='dimensions.'+key);assert.ok(f,r.id+' '+key);assert.equal(f.rawValue,value.value);
  }
  assert.equal(tablePropertyFact(r,'overallLength').rawValue,r.dimensions.overallLengthMm.value);
  assert.equal(tablePropertyFact(r,'weight').rawValue,r.weights.weightKg.value);
  assert.equal(tablePropertyFact(r,'lapOd').rawValue,r.dimensions.lapOdMm.value);
 }
});
