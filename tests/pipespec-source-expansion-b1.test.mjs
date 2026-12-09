import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {splitCsvLine} from '../src/sourceParsers/csvCells.js';
import {buildDbB1Pack,sourcePaths} from '../src/db/sourceExpansionB1.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {expandSearchIndexEntries} from '../pipetools/js/search/searchIndexLoader.js';
import {applySearchToRows} from '../pipetools/js/search/search.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {renderPipeSpecInspector} from '../pipetools/js/pipespecInspector.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const names={FITTING:'fittings-swage-nipple-expanded',LINE_BLANK:'lineblanks-paddle-expanded',OLET:'olets-branch-expanded'};
const packs=Object.entries(names).map(([f,p])=>[f,json('data/normalized/'+p+'.json')]);
const all=packs.flatMap(([,p])=>p.rows);
const search=expandSearchIndexEntries(json('pipetools/data/search-index.json').entries);
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
test('CF01: 11 exact source tables reproduce every stored row and cell location',()=>{
 assert.equal(all.length,817);assert.equal(new Set(all.map(r=>r.id)).size,817);
 let facts=0,unavailable=0;
 for(const [family,pack] of packs){
  assert.deepEqual(buildDbB1Pack(family,read,splitCsvLine),pack);
  const sources=new Map(sourcePaths(family).map(p=>[p,read(p).replace(/^\uFEFF/,'').split(/\r?\n/)]));
  for(const row of pack.rows){
   const lines=sources.get(row.source),headers=splitCsvLine(lines[1]).map(x=>x.trim()),cells=splitCsvLine(lines[row.sourceRowNumber-1]).map(x=>x.trim());
   assert.equal(row.sourceRowNumber>=3,true);
   for(const f of [...Object.values(row.dimensions),...Object.values(row.weights)]){
    const i=headers.indexOf(f.sourceColumn);
    assert.ok(i>=0,row.id+' '+f.sourceColumn);
    assert.equal(f.sourceCell,cells[i]);
    if(f.value==null){assert.equal(f.basis,'UNAVAILABLE');unavailable++;}
    else {assert.equal(f.value,Number(cells[i]));assert.equal(f.basis,'SOURCE_VALUE');facts++;}
   }
  }
 }
 assert.ok(facts>3000&&unavailable>0);console.log('DB_B1_SOURCE_FACTS',facts,unavailable);
});
test('CF02: source identity and search preserve each new component type',()=>{
 for(const [q,n] of [['SWAGE NIPPLE',508],['FITTING NIPPLE',60],['PADDLE BLANK',110],['PADDLE SPACER',110],['LATROLET',22],['ELBOLET 6000#',7]]){
  assert.equal(applySearchToRows(q,search).rows.length,n,q);
  assert.equal(applySearchToRows(q,all.map(normalizePipeSpecRow)).rows.length,n,q);
 }
 assert.equal(applySearchToRows('SWAGE NIPPLE BW',search).rows.length,0);
 assert.equal(applySearchToRows('LATROLET 9999#',search).rows.length,0);
});
test('CF03: source geometry and mass not invented; unsupported drawing routes stay explicit',()=>{
 const missing=all.find(r=>r.id==='OLET|LATROLET|NPS10|3000');
 assert.equal(missing.dimensions.holeMm.value,null);
 assert.equal(missing.dimensions.holeMm.sourceCell,'39370');
 assert.equal(missing.dimensions.holeMm.sourceIssue,'HOLE_EXCEEDS_OD');
 assert.match(renderPipeSpecInspector(normalizePipeSpecRow(missing)),/39370/);
 for(const row of all){
  if(row.subtype==='ELBOLET')assert.equal(selectDxfSymbol(manifest,row)?.sourceCode,'Wbol2');
  else if(['SWAGE_NIPPLE','NIPPLE'].includes(row.subtype)){
   const symbol=selectDxfSymbol(manifest,row);assert.equal(symbol?.sourceCode,row.subtype==='SWAGE_NIPPLE'?'FswaReference':'Fswa3');assert.equal(symbol.referenceOnly,true);assert.equal(selectDxfSymbol(manifest,{...row,endType:'BUTTWELD'}),null);
  }else {
   const symbol=selectDxfSymbol(manifest,row);
   assert.equal(symbol?.sourceCode,({PADDLE_BLANK:'Blnu2Blank',PADDLE_SPACER:'Blnu2Spacer',LATROLET:'Wbol3'})[row.subtype],row.id);
   assert.equal(symbol.referenceOnly,true);
  }
  if(row.subtype==='NIPPLE'){assert.equal(row.weights.weightKg,undefined);assert.equal(row.weights.weightKgPerM.unit,'kg/m');}
  if(row.subtype.startsWith('PADDLE_')){assert.equal(row.dimensions.outerDiaMm,undefined);assert.equal(row.dimensions.innerDiaMm,undefined);assert.equal(row.facing,undefined);}
 }
});
test('GF01: actual source witnesses distinguish variant weights and preserve length roles',()=>{
 const a=all.find(r=>r.id==='LINE_BLANK|PADDLE_BLANK|NPS1|CL150'),b=all.find(r=>r.id==='LINE_BLANK|PADDLE_SPACER|NPS1|CL150');
 assert.equal(a.weights.weightKg.value,.07);assert.equal(b.weights.weightKg.value,.06);
 const nipple=all.find(r=>r.id==='FITTING|NIPPLE|NPS1|SCH40|METRIC');
 assert.equal(nipple.dimensions.closedLengthMm.value,38);assert.equal(nipple.dimensions.shortLengthMm.value,51);assert.equal(nipple.weights.weightKgPerM.value,2.5);
 const swage=all.find(r=>r.id==='FITTING|SWAGE_NIPPLE|NPS0+1/4x0+1/8|SCH160|METRIC');
 assert.equal(swage.dimensions.largeWallMm.value,3.7);assert.equal(swage.dimensions.smallWallMm.value,null);
});
test('GF02: every new source property is visible in canonical property facts',()=>{
 for(const row of all){
  const facts=componentPropertyFacts(normalizePipeSpecRow(row));
  for(const group of ['dimensions','weights'])for(const [key,value] of Object.entries(row[group])){
   const fact=facts.find(f=>f.path===group+'.'+key);
   assert.ok(fact,row.id+' '+key);
   assert.equal(fact.rawValue,value.value,row.id+' '+key);
   assert.equal(fact.sourceCell,value.sourceCell);
  }
 }
});
