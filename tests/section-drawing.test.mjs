import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {renderSectionDrawing,sectionDrawingModel} from '../pipetools/js/svg/sectionDrawing.js';
import {concentricReducerODGeometry} from '../pipetools/js/svg/sourceBoundDimensions.js';
const read=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const index=read('pipetools/data/db-index.json');
function rows(family){
 const m=new Map();for(const p of index.families.find(f=>f.family===family).repositoryPaths)for(const r of read(p).rows)m.set(r.id,r);return [...m.values()];
}
for(const [family,code] of [['PIPE','Pipe1'],['GASKET','Gflt1']])test(family+' actual annular geometry and missing-source behavior',()=>{
 const records=rows(family).filter(r=>family==='PIPE'||r.subtype==='FLAT_RING');
 assert.ok(records.length>0);
 let complete=0,partial=0;
 for(const row of records){
  const {model:m,markup,slotPopulation}=renderSectionDrawing(row,code);
  const od=family==='PIPE'?row.odMm:row.dimensions?.outerDiaMm?.value;
  const id=family==='PIPE'?row.idMm:row.dimensions?.innerDiaMm?.value;
  const valid=od>0&&id>0&&id<od;
  assert.equal(m.inner,valid,row.id);
  if(valid){
   complete++;assert.ok(Math.abs(m.boreRadius/m.radius-id/od)<1e-12,row.id);
   assert.match(markup,/data-section-inner="true"/);
   assert.equal(slotPopulation.slots.find(s=>s.slot==='ID').status,'populated');
  }else{partial++;assert.doesNotMatch(markup,/data-section-inner="true"/);}
  if(!(od>0))assert.doesNotMatch(markup,/data-section-outer="true"/);
  if(family==='PIPE'){
   const wall=row.wallMm;
   const should=valid&&wall>0&&2*wall<od&&Math.abs(id-(od-2*wall))<=.100001;
   assert.equal(m.thicknessValid,should,row.id);
   assert.equal(markup.includes('data-section-dimension="Wall / Thk"'),should,row.id);
  }
  if(m.outer){
   const odGroup=markup.match(/<g data-dimension-segment="true" data-section-dimension="OD">([\s\S]*?)<\/g>/)?.[1];
   assert.ok(odGroup,row.id+' missing OD dimension');
   const tips=[...odGroup.matchAll(/<polygon points="([\d.-]+),([\d.-]+)/g)].map(a=>[Number(a[1]),Number(a[2])]);
   assert.equal(tips.length,2);
   assert.ok(Math.abs(tips[1][0]-tips[0][0]-2*m.radius)<1e-5,row.id+' OD tips');
  }
  if(m.inner){
   const idGroup=markup.match(/<g data-dimension-segment="true" data-section-dimension="ID">([\s\S]*?)<\/g>/)?.[1];
   assert.ok(idGroup,row.id+' missing ID dimension');
   const tips=[...idGroup.matchAll(/<polygon points="([\d.-]+),([\d.-]+)/g)].map(a=>[Number(a[1]),Number(a[2])]);
   assert.equal(tips.length,2);
   assert.ok(Math.abs((tips[1][0]-tips[0][0])/(2*m.radius)-id/od)<1e-7,row.id+' ID tips');
  }
  assert.doesNotMatch(markup,/NaN|Infinity|undefined/);
 }
 console.log(family,records.length,'complete',complete,'partial',partial);
});
test('actual CAD reducer endpoints support the added large OD dimension',()=>{
 const cad=readFileSync(new URL('../pipetools/symbols/dxf/symbols/ftbw9.svg',import.meta.url),'utf8');
 assert.match(cad,/x1="7534" y1="12918" x2="8334" y2="12918"/);
 assert.match(cad,/x1="8298" y1="17233" x2="7534" y2="17233"/);
 const markup=concentricReducerODGeometry();
 assert.match(markup,/x1="7534" y1="12918"/);assert.match(markup,/x1="7534" y1="17233"/);
 assert.equal(read('pipetools/symbols/dxf/slots/Ftbw9.json').slots['Large OD'].preferredValueKeys.includes('dimensions.largeEndOdMm'),true);
});
