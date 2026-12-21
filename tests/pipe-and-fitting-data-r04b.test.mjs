import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {describeBranchColumns} from '../pipetools/js/branchReferenceColumns.js';
import {renderSupportSourceSheet} from '../pipetools/js/svg/psvSourceSheet.js';
import {lineInsideRect,lineClearance} from '../pipetools/js/svg/dimensionLineClearance.js';
import {pinchPan} from '../pipetools/js/svg/touchZoomHelper.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),json=p=>JSON.parse(read(p));
const tables=json('pipetools/data/source-reference-branch.json').tables;
test('F01: support unavailable semantics distinct from actual source facts',()=>{
 for(const row of json('data/normalized/supports.json').rows){
  const svg=renderSupportSourceSheet(row);
  for(const [k,f] of Object.entries(row.dimensionValues)){
   assert.equal(svg.includes('data-source-sheet-fact="dimensionValues.'+k+'"'),f.value!=null);
   assert.equal(svg.includes('data-source-sheet-unavailable="dimensionValues.'+k+'"'),f.value==null);
  }
 }
});
test('F02: 56 real tables preserve explicit column evidence',()=>{
 for(const t of tables){
  const d=describeBranchColumns(t);assert.ok(d.firstDataRow>1,t.id);
  for(const c of d.columns)for(const h of c.labels)assert.equal(t.rows.find(r=>r.sourceRowNumber===h.sourceRowNumber).cells[c.column-1],h.text);
 }
});
test('F03: actual schedule, mass and unresolved units never inferred from name',()=>{
 const get=id=>describeBranchColumns(tables.find(t=>t.id===id)).columns;
 assert.equal(get('Wbol/Elboflange150')[2].unit,null);
 assert.equal(get('Wbol/Elboflange150')[4].unit,null);
 assert.equal(get('Wbpi/Wbpi1_STD')[4].unit,'kg');
 assert.equal(get('Wbpi/Wbpi1_STD')[3].unit,null);
 assert.equal(get('Wbpi/ThreadedPipet_3000')[4].unit,'kg');
});
test('F04: independent segment geometry rejects newly intersecting labels',()=>{
 const r={left:0,top:0,right:10,bottom:10},far={left:0,top:12,right:10,bottom:22},l=[-5,5,15,5];
 assert.equal(lineInsideRect(l,r),10);assert.equal(lineInsideRect(l,far),0);
 assert.equal(lineClearance(far,r,[l]),false);assert.equal(lineClearance(r,far,[l]),true);
});
test('F05: midpoint anchored zoom preserves source coordinates',()=>{
 for(const [pan,mid,next,center,s,t] of [[0,100,110,50,1,2],[20,130,140,100,2,3],[-30,45,40,80,1,0.5]]){
  const world=(mid-center-pan)/s,newPan=pinchPan({pan,initialMid:mid,currentMid:next,center,initialScale:s,nextScale:t});
  assert.ok(Math.abs(center+newPan+world*t-next)<1e-9);
 }
});
test('G01: actual branch witness sets unchanged',()=>{
 assert.equal(tables.length,56);assert.equal(tables.reduce((n,t)=>n+t.witnesses.length,0),168);
 assert.equal(tables.reduce((n,t)=>n+t.rows.length,0),804);
});
test('G02: reference geometry not promoted and existing index unchanged',()=>{
 const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
 assert.equal(manifest.symbols.filter(s=>s.referenceOnly&&!s.sourceAlternatives).length,8);
 assert.equal(json('pipetools/data/db-index.json').families.reduce((n,f)=>n+f.rowCount,0),14327 + 640);
});
