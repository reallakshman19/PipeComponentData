import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildCurvePack,BW_CURVE_GROUPS,curveSourcePaths} from '../src/db/sourceExpansionBwCurves.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {tablePropertyFact} from '../pipetools/js/pipespecTableView.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const types=Object.keys(BW_CURVE_GROUPS),packs=types.map(t=>json('data/normalized/'+BW_CURVE_GROUPS[t].pack));
const rows=packs.flatMap(p=>p.rows),normalized=rows.map(normalizePipeSpecRow);
const index=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries),manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const counts=[311,345,311];
test('CF01: all 51 source tables reproduce each curve identity and 4213 source facts',()=>{
 assert.equal(rows.length,967);assert.equal(new Set(rows.map(r=>r.id)).size,967);
 let available=0,missing=0,files=0;
 for(const [i,type] of types.entries()){
  const pack=packs[i];assert.deepEqual(buildCurvePack(type,read),pack);assert.equal(pack.rows.length,counts[i]);files+=curveSourcePaths(type).length;
  for(const r of pack.rows){
   const lines=read(r.source).replace(/^\uFEFF/,'').split(/\r?\n/),c=lines[r.sourceRowNumber-1].split(',').map(s=>s.trim()),h=lines[1].split(',').map(s=>s.trim());
   assert.equal(r.nps,c[0]);assert.equal(r.dn,Number(c[1]));
   for(const f of [...Object.values(r.dimensions),...Object.values(r.weights)]){
    const j=f.sourceColumnNumber-1;assert.equal(f.sourceCell,c[j]);assert.equal(f.sourceColumn,h[j]);
    if(f.value==null){assert.ok(!/^\d+(?:\.\d+)?$/.test(c[j])||Number(c[j])<=0);missing++;}
    else {assert.equal(f.value,Number(c[j]));available++;}
   }
  }
 }
 assert.equal(files,51);assert.equal(available,4042);assert.equal(missing,171);
 execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/sync-pipespec-bw-curves.mjs',import.meta.url))],{encoding:'utf8'});
});
test('CF02: independent NPS1 SCH40 witnesses preserve radius-family geometry and weight',()=>{
 const [e,l,s]=types.map(t=>rows.find(r=>r.subtype===t&&r.nps==='1'&&r.schedule==='40'));
 assert.deepEqual([e,l,s].map(r=>r.dimensions.centerToEndMm.value),[25,38,25.5]);
 assert.deepEqual([e,l,s].map(r=>r.weights.weightKg.value),[0.1,0.31,0.2]);
 assert.deepEqual([l,s].map(r=>r.dimensions.flatToBackMm.value),[56,41]);
 assert.deepEqual([l,s].map(r=>r.dimensions.sourceTotalMm.value),[76,51]);
 assert.equal(e.provenance.unlabeledSourceCell.raw,'0');
});
test('CF03: no inferred geometry, weight or wrong native SVG',()=>{
 for(const r of rows){
  assert.equal(r.dimensions.radiusMm,undefined);assert.equal(r.dimensions.wallMm,undefined);
  assert.equal(r.dimensions.developedLengthMm,undefined);assert.equal(r.standard,undefined);
  assert.equal(selectDxfSymbol(manifest,r)?.sourceCode,({ELBOW_90_SR:'Ftbw4',RETURN_180_LR:'Ftbw3',RETURN_180_SR:'Ftbw5'})[r.subtype],r.id);
 }
 const r=rows.find(r=>r.subtype==='ELBOW_90_SR'&&r.nps==='22'&&r.schedule==='40');
 assert.equal(r.weights.weightKg.value,null);assert.equal(r.weights.weightKg.sourceCell,'N/A');
});
test('GF01: full and compact source identity search parity',()=>{
 for(const [q,n] of [['SHORT RADIUS ELBOW',311],['LONG RADIUS RETURN',345],['SHORT RADIUS RETURN',311],['RETURN',656],['LONG RADIUS RETURN SCH 40',21],['SHORT RADIUS RETURN SCH 40',19],['SHORT RADIUS ELBOW SCH 40',19]]){
  const a=applySearchToRows(q,normalized).rows,b=applySearchToRows(q,index).rows;
  assert.equal(a.length,n,q);assert.deepEqual(a.map(r=>r.id).sort(),b.map(r=>r.id).sort(),q);
 }
});
test('GF02: table and inspector retain distinct dimensions',()=>{
 for(const r of normalized){
  const facts=componentPropertyFacts(r);
  for(const [key,value] of Object.entries(r.dimensions)){
   const f=facts.find(f=>f.path==='dimensions.'+key);assert.ok(f,r.id+' '+key);assert.equal(f.rawValue,value.value);
  }
  for(const [field,key] of [['centerToEnd','centerToEndMm'],['flatToBack','flatToBackMm'],['sourceTotal','sourceTotalMm']]){
   const expected=r.dimensions[key]?.value??null,actual=tablePropertyFact(r,field);
   assert.equal(actual?.rawValue??null,expected,r.id+' '+field);
  }
 }
});
