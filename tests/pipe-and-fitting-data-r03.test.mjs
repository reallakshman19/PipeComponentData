import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseFlomReference,flomDesignations} from '../src/db/flomSourceReference.js';
import {fitOrientedFont,safeTypographyChange} from '../pipetools/js/svg/nativeDimensionLayout.js';
import {sourceReferenceMarkup} from '../pipetools/js/sourceReferenceView.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const pack=JSON.parse(read('pipetools/data/source-reference-flom.json'));
test('F01: seven original source tables regenerate every published row',()=>{
 assert.equal(pack.tables.length,7);
 for(const n of flomDesignations){
  const path='docs/Pipedata/Database/Flom/Flg'+n+'.csv',expected=parseFlomReference(path,n,read(path));
  assert.deepEqual(pack.tables.find(t=>t.source===path),expected);
 }
});
test('F02: 192 source rows retain 21 distinct size samples and exact original cell text',()=>{
 assert.equal(pack.tables.reduce((n,t)=>n+t.rows.length,0),192);
 for(const table of pack.tables){
  const sample=[table.rows[0],table.rows[Math.floor(table.rows.length/2)],table.rows.at(-1)];
  assert.equal(new Set(sample.map(r=>r.cells[0])).size,3);
  const raw=read(table.source).split(/\r?\n/);
  for(const row of sample)assert.equal(row.cells.join(','),raw[row.sourceRowNumber-1]);
 }
});
test('F03: actual Class 300 source retains different RF/RTJ lengths without standard assumption',()=>{
 const t=pack.tables.find(t=>t.sourceDesignation==='300'),r=t.rows.find(r=>r.cells[0]==='0+1/2');
 assert.deepEqual(r.cells,['0+1/2','15','95','53','56.54']);
 assert.equal(t.standard,undefined);
 assert.equal(t.geometry,undefined);
});
test('F04: existing main flange identities not overwritten by reference records',()=>{
 const index=JSON.parse(read('pipetools/data/db-index.json'));
 const family=index.families.find(f=>f.family==='FLANGE');
 assert.ok(family.repositoryPaths.every(p=>!p.includes('source-reference')));
 assert.match(sourceReferenceMarkup('FLANGE'),/Orifice-meter flange source references/);
 assert.equal(sourceReferenceMarkup('FITTING'),'');
});
test('F05: rotated glyph sizing maximizes feasible height without violating measured rectangles',()=>{
 const box=(left,top,right,bottom)=>({left,top,right,bottom,width:right-left,height:bottom-top});
 const before={height:6,rect:box(10,10,16,34)},bounds=box(0,0,100,100),obs=box(25,0,40,100);
 const measure=n=>({height:n,rect:box(10,10,10+n,10+4*n)});
 const fitted=fitOrientedFont(6,16,before,[obs],bounds,measure);
 assert.ok(fitted>14&&fitted<=15.1);assert.ok(safeTypographyChange(before.rect,measure(fitted).rect,[obs],bounds));
});
test('G01: unavailable source fields remain literal, not defaulted',()=>{
 assert.ok(pack.tables.some(t=>t.rows.some(r=>r.cells.includes('N/A'))));
 assert.ok(pack.tables.some(t=>t.rows.some(r=>r.cells.includes(''))));
 assert.ok(pack.note.includes('no geometry inferred'));
});
test('G02: raw original database remains excluded from Pages policy',()=>{
 const contract=JSON.parse(read('data/audit/pages-artifact-contract.json'));
 assert.ok(contract.forbiddenPublishedPaths.includes('docs/Pipedata/Database'));
});
