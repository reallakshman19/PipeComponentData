import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {remainingReferenceFacts} from '../pipetools/js/svg/remainingReferencePanels.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const rows=p=>JSON.parse(read('data/normalized/'+p)).rows;
const csv=p=>read(p).split(/\r?\n/).map(s=>splitCsvLine(s).map(x=>x.trim()));
const bush=rows('fittings-forged-named-expanded.json').filter(r=>r.subtype==='FLUSH_BUSHING');
const lat=rows('olets-branch-expanded.json').filter(r=>r.oletType==='LATROLET');
const red=rows('reducers-sch80-wave1.json').filter(r=>r.reducerType==='UNKNOWN');
test('CF1: 24 flush bushings retain ordinal thread lengths and mass from original cells',()=>{
 assert.equal(bush.length,24);let n=0;
 for(const r of bush){
  const c=csv(r.source),facts=remainingReferenceFacts(r,'Ftsc13');
  assert.deepEqual(c[1].slice(2,5),['Thread Length','Thread Length','Thread Length']);
  assert.deepEqual(facts.map(f=>f.fact.rawValue),c[r.sourceRowNumber-1].slice(2,6).map(Number));
  assert.deepEqual(facts.slice(0,3).map(f=>f.label),['Thread length (col 3)','Thread length (col 4)','Thread length (col 5)']);
  assert.equal(r.smallNps,undefined);assert.deepEqual(remainingReferenceFacts(r,'Wbol3'),[]);n+=facts.length;
 }
 assert.equal(n,96);
});
test('CF2: all 22 latrolets preserve source labels and unavailable/corrupt source cells',()=>{
 assert.equal(lat.length,22);let valid=0,missing=0,invalid=0;
 for(const r of lat){
  const c=csv(r.source)[r.sourceRowNumber-1],facts=remainingReferenceFacts(r,'Wbol3');
  assert.deepEqual(facts.map(f=>f.label),['Height A','OD','Hole','D','E','Mass']);
  for(let i=0;i<facts.length;i++){
   const f=facts[i].fact,v=c[i+2];
   assert.equal(f.sourceCell,v);
   if(i===2&&Number(v)>Number(c[3])){assert.equal(f.rawValue,null);assert.equal(f.sourceIssue,'HOLE_EXCEEDS_OD');invalid++;}
   else if(!v||!Number.isFinite(Number(v))||Number(v)<=0){assert.equal(f.rawValue,null);missing++;}
   else{assert.equal(f.rawValue,+v);valid++;}
  }
  assert.deepEqual(remainingReferenceFacts(r,'Ftsc13'),[]);
 }
 assert.deepEqual({valid,missing,invalid},{valid:124,missing:7,invalid:1});
 console.log('R05D2_LATROLET',JSON.stringify({valid,missing,invalid}));
});
test('CF3: six unknown reducers retain exact matrix dimensions, remain PARTIAL and do not choose construction',()=>{
 assert.equal(red.length,6);let n=0;
 for(const r of red){
  const c=csv(r.source),h=c[1],line=c[r.sourceRowNumber-1],small=c.find((l,i)=>i>=2&&l[0]===r.smallNps);
  const normalized=normalizePipeSpecRow(r),facts=remainingReferenceFacts(normalized,'FtbwReducerReference');
  assert.equal(normalized.reducerType,'UNKNOWN');assert.equal(normalized.dataStatus,'PARTIAL');
  assert.equal(r.dataStatus,'READY');assert.equal(normalized.provenance.dataStatus,'READY');
  assert.deepEqual(facts.map(f=>f.fact.rawValue),[+line[2],+small[2],+line[h.indexOf(r.smallNps,4)],+line[h.indexOf(r.smallNps,42)]]);
  assert.deepEqual(remainingReferenceFacts(normalized,'Ftbw9'),[]);n+=facts.length;
 }
 assert.equal(n,24);
});
test('GF1: all three source profiles remain reference-only and panel fields are not native arrow slots',()=>{
 const m=JSON.parse(read('pipetools/symbols/dxf/dxf-symbol-manifest.json'));
 for(const code of ['Ftsc13','Wbol3','FtbwReducerReference'])assert.equal(m.symbols.find(s=>s.sourceCode===code).referenceOnly,true);
 const source=read('pipetools/js/svg/remainingReferencePanels.js');
 assert.ok(!source.includes('dimensionSegment')&&!source.includes('draftingLine'));
 console.log('R05D2_SOURCE',JSON.stringify({rows:52,validFacts:244,missing:7,invalid:1}));
});
