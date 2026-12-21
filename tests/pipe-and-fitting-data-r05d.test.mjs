import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lineClearance} from '../pipetools/js/svg/dimensionLineClearance.js';
import {perLabelLineBudget} from '../pipetools/js/svg/sharedDimensionTypography.js';
import {buildApi6bReferences} from '../src/db/api6bSourceReference.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
test('F01 cumulative subpixel intersections cannot hide new ink',()=>{const before={left:0,right:10,top:0,bottom:10},after={left:0,right:10.2,top:0,bottom:10};const lines=[1,2,3].map(y=>[0,y,20,y]);assert.equal(lineClearance(before,after,lines),false);assert.equal(lineClearance(before,after,lines.slice(0,2)),true);});
test('F02 sheet line-growth budget allocated across all measured labels',()=>{
 const source=read('pipetools/js/svg/sharedDimensionTypography.js');
 assert.match(source,/lineClearance\(before,after,lines,perLabelLineBudget\(records.length\)\)/);
 for(const count of [1,2,3,10,64,100]){
  const budget=perLabelLineBudget(count);
  assert.ok(budget>0&&Math.abs(count*budget-.5)<1e-12);
  const before={left:0,right:10,top:0,bottom:10},line=[[0,5,20,5]];
  assert.equal(lineClearance(before,{...before,right:10+budget*.9},line,budget),true);
  assert.equal(lineClearance(before,{...before,right:10+budget*1.1},line,budget),false);
 }
 assert.equal(perLabelLineBudget(0),.5);
});
test('F03 retired reader preference cannot recreate duplicate panel',()=>{const s=readFileSync(new URL('../pipetools/js/svg/nativeDimensionLayout.js',import.meta.url),'utf8');assert.doesNotMatch(s,/dimensionReaderPreference|readerShouldOpen|pipetools\.dimensionReader\.v1/);});
test('F04 three actual API source tables reproduce byte-derived cells',()=>{const pack=json('pipetools/data/source-reference-api6b.json');assert.deepEqual(pack,buildApi6bReferences(read));assert.deepEqual(pack.tables.map(t=>t.sourceDesignation),['2000 psi','3000 psi','5000 psi']);assert.equal(pack.tables.reduce((n,t)=>n+t.rows.length,0),30);for(const t of pack.tables)assert.ok(t.rows.every(r=>r.cells.length===43));});
test('F05 source pressure, groove alternatives and uncertain units remain original',()=>{const pack=json('pipetools/data/source-reference-api6b.json');assert.match(pack.tables[0].header[15],/inch/);assert.equal(pack.tables[0].rows[0].cells[15],'130');assert.match(pack.tables[0].rows[0].cells[16],/R23 or RX23/);assert.match(pack.note,/no dimensional conversion/);});
test('G01 reference count 66; original catalogue unchanged',()=>{assert.equal(['flom','branch','api6b'].reduce((n,k)=>n+json('pipetools/data/source-reference-'+k+'.json').tables.length,0),66);assert.equal(json('pipetools/data/db-index.json').families.reduce((n,f)=>n+f.rowCount,0),14327 + 640);});
test('G02 40 physical gaps and eight source-only symbols retained',()=>{assert.equal(json('data/normalized/valves-psv-expanded.json').rows.length,38);assert.equal(json('data/normalized/supports.json').rows.length,2);assert.equal(json('pipetools/symbols/dxf/dxf-symbol-manifest.json').symbols.filter(s=>s.referenceOnly&&!s.sourceAlternatives).length,8);});
