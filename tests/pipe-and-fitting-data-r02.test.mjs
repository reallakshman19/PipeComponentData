import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {completeTableFields} from '../pipetools/js/pipeSpecExactColumns.js';
import {tableFields,tablePropertyFact} from '../pipetools/js/pipespecTableView.js';
import {componentPropertyFacts} from '../pipetools/js/componentSpecFacts.js';
import {normalizePipeSpecRow} from '../pipetools/js/loaders/rowNormalizer.js';
import {canonicalCatalogRows} from '../src/db/runtimeCatalog.js';
import {glyphScreenHeight} from '../pipetools/js/svg/nativeDimensionLayout.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const index=json('pipetools/data/db-index.json');
const groups=index.families.map(f=>({family:f,rows:canonicalCatalogRows(f.repositoryPaths.flatMap(p=>json(p).rows)).map(normalizePipeSpecRow)}));
const sampleRows=rows=>[rows[0],rows[Math.floor(rows.length/2)],rows.at(-1)].filter(Boolean);
test('F01: all nine actual component families expose every available property path for sampled rows',()=>{
 for(const {family,rows} of groups){
  const map=new Map();for(const row of rows){const k=row.subtype+'|'+row.endType+'|'+row.facing+'|'+row.standard;if(!map.has(k))map.set(k,[]);map.get(k).push(row);}
  for(const rs of map.values()){
   const sample=sampleRows(rs),base=tableFields(family,sample[0].subtype),fields=completeTableFields(sample,base,tablePropertyFact);
   for(const row of sample){
    const actual=new Map(fields.map(k=>tablePropertyFact(row,k)).filter(Boolean).map(f=>[f.path,f]));
    for(const f of componentPropertyFacts(row).filter(f=>f.available)){
     assert.ok(actual.has(f.path),row.id+' '+f.path);assert.equal(actual.get(f.path).rawValue,f.rawValue);assert.equal(actual.get(f.path).unit,f.unit);
    }
   }
  }
 }
});
test('F02: exact fields preserve actual PSV inlet/outlet and source column indices',()=>{
 const rows=groups.find(g=>g.family.family==='VALVE').rows.filter(r=>r.subtype==='PRESSURE_SAFETY');
 for(const row of sampleRows(rows)){
  const f=tablePropertyFact(row,'fact:dimensions.outletDimensionAMm');assert.equal(f.rawValue,row.dimensions.outletDimensionAMm.value);assert.equal(f.sourceColumnNumber,5);
  assert.equal(tablePropertyFact(row,'fact:dimensions.inletDimensionBMm').sourceColumnNumber,6);
 }
});
test('F03: exact property routing never substitutes a missing fact from another field',()=>{
 const rows=groups.find(g=>g.family.family==='SUPPORT').rows;
 for(const row of rows)assert.equal(tablePropertyFact(row,'fact:dimensions.outletDimensionAMm'),null);
});
test('F04: real threaded and socket-weld rows retain raw stored source ownership',()=>{
 const rows=groups.find(g=>g.family.family==='FITTING').rows.filter(r=>r.dimensions?.odMm?.sourceColumn==='SocketDia');
 assert.ok(rows.length);
 for(const row of sampleRows(rows)){assert.equal(tablePropertyFact(row,'od'),null);const f=tablePropertyFact(row,'fact:dimensions.odMm');assert.equal(f.label,'Socket bore (source)');assert.equal(f.rawValue,row.dimensions.odMm.value);}
});
test('F05: mathematical glyph thickness is independent of rotation angle',()=>{
 // Deterministic matrix witness, not a substitute for real browser rendering.
 const node={getBBox:()=>({height:12}),getScreenCTM:()=>({c:-2,d:0})};assert.equal(glyphScreenHeight(node),24);
});
test('G01: exact fields stable across three distinct actual flange rows',()=>{
 const rows=sampleRows(groups.find(g=>g.family.family==='FLANGE').rows),base=tableFields({family:'FLANGE'});
 assert.deepEqual(completeTableFields(rows,base,tablePropertyFact),completeTableFields([...rows].reverse(),base,tablePropertyFact));
});
test('G02: existing source index covers exactly the current canonical database',()=>{
 assert.equal(groups.reduce((n,g)=>n+g.rows.length,0),index.families.reduce((n,f)=>n+f.rowCount,0));
});
