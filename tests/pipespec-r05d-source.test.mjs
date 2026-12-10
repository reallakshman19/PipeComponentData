import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {swageReferenceFacts,swageWitnesses} from '../pipetools/js/svg/swageReferenceDimensions.js';
import {nippleReferenceFacts} from '../pipetools/js/svg/nippleReferencePanel.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const rows=JSON.parse(read('data/normalized/fittings-swage-nipple-expanded.json')).rows;
const swage=rows.filter(r=>r.subtype==='SWAGE_NIPPLE'),nipple=rows.filter(r=>r.subtype==='NIPPLE');
const sources=new Map([...new Set(rows.map(r=>r.source))].map(p=>[p,read(p).split(/\r?\n/).map(s=>splitCsvLine(s).map(x=>x.trim()))]));
const cells=r=>sources.get(r.source)[r.sourceRowNumber-1];
test('CF1 all 508 swage records use only original terminal dimensions and no invented construction',()=>{
 assert.equal(swage.length,508);let n=0;
 for(const r of swage){
  const c=cells(r),facts=swageReferenceFacts(r,'FswaReference');
  assert.deepEqual(facts.map(f=>[f.path,f.fact.rawValue]),[['dimensions.largeEndOdMm',+c[4]],['dimensions.smallEndOdMm',+c[5]],['dimensions.overallLengthMm',+c[6]]],r.id);
  assert.deepEqual(swageReferenceFacts(r,'Fswa3'),[]);n+=facts.length;
 }
 assert.equal(n,1524);
 console.log('R05D_SWAGE_FACTS',JSON.stringify({rows:508,facts:n}));
});
test('CF2 60 nipple rows retain all four distinct source length alternatives and exact schedule mass per metre',()=>{
 assert.equal(nipple.length,60);let n=0;
 for(const r of nipple){
  const c=cells(r),facts=nippleReferenceFacts(r,'Fswa3'),weightCol={40:6,80:7,160:8,XXS:9}[r.schedule];
  assert.deepEqual(facts.map(f=>[f.path,f.fact.rawValue]),[['dimensions.closedLengthMm',+c[2]],['dimensions.shortLengthMm',+c[3]],['dimensions.minLongLengthMm',+c[4]],['dimensions.maxLongLengthMm',+c[5]],['weights.weightKgPerM',+c[weightCol]]],r.id);
  assert.equal(facts[4].fact.unit,'kg/m');assert.deepEqual(nippleReferenceFacts(r,'FswaReference'),[]);n+=facts.length;
 }
 assert.equal(n,300);console.log('R05D_NIPPLE_FACTS',JSON.stringify({rows:60,facts:n}));
});
test('CF3 every swage endpoint exists in original Fswa1 CAD and preserves its original group transform',()=>{
 const svg=read('pipetools/symbols/dxf/symbols/FswaReference.svg').split('<g data-original-source="Fswa2"')[0];
 assert.match(svg,/<g data-original-source="Fswa1" transform="translate\(-328\.32946 1052\.10428\)">/);
 const points=[...svg.matchAll(/<line x1="([^"]+)" y1="([^"]+)" x2="([^"]+)" y2="([^"]+)" stroke="#172535"/g)].flatMap(m=>[[+m[1],+m[2]],[+m[3],+m[4]]]);
 for(const w of swageWitnesses)for(const e of w.ends)assert.ok(points.some(([x,y])=>Math.abs(x-e.x)<1e-5&&Math.abs(y-e.y)<1e-5),w.slot);
});
test('GF1 original reference classification and no inferred dimensions or total mass',()=>{
 const manifest=JSON.parse(read('pipetools/symbols/dxf/dxf-symbol-manifest.json'));
 for(const code of ['FswaReference','Fswa3'])assert.equal(manifest.symbols.find(s=>s.sourceCode===code).referenceOnly,true);
 for(const r of nipple){assert.equal(r.weights.weightKg,undefined);assert.equal(r.dimensions.overallLengthMm,undefined);}
 for(const r of swage){assert.equal(r.endType,undefined);assert.equal(r.reducerType,undefined);}
});
