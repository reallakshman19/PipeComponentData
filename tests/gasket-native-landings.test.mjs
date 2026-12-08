import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
import {validateSvgSlotBinding} from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import {buildDimensionCalloutDiagnosticModel} from '../pipetools/js/svg/dimensionCalloutDiagnostics.js';
import {renderSectionDrawing} from '../pipetools/js/svg/sectionDrawing.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const pack=json('data/normalized/gaskets-expanded.json').rows;
const rows=pack.filter(r=>r.subtype==='SPIRAL_WOUND');
const validation=validateSvgSlotBinding(json('pipetools/symbols/dxf/slots/Gspr1.json'));
assert.ok(validation.ok,validation.errors.join(';'));const slots=validation.binding.slots;
test('296 spiral wound rows match the original CSV class-specific landing dimensions',()=>{
 const source=new Map();let distinct=0;
 for(const r of rows){
  if(!source.has(r.source))source.set(r.source,read(r.source).trimEnd().split(/\r?\n/).map(l=>l.split(',').map(c=>c.trim())));
  const table=source.get(r.source),header=table[1],cells=table[r.sourceRowNumber-1],cls=String(r.classRating);
  assert.equal(cells[0],r.nps,r.id);
  const large=!r.source.endsWith('/Gspr1.csv');
  const expectedId=Number(cells[header.indexOf('landing id '+cls+(large?'#':''))]);
  const odHeader=large?'landing od '+cls+'#':Number(cls)<=600?'landing od 150-600':'landing od 900-2500';
  const expectedOd=Number(cells[header.indexOf(odHeader)]);
  for(const [label,key,expected] of [['Landing ID','landingIdMm',expectedId],['Landing OD','landingOdMm',expectedOd]]){
   assert.ok(expected>0,r.id+' raw '+label);
   assert.equal(r.dimensions[key].value,expected,r.id);
   assert.deepEqual(slots[label].preferredValueKeys,['dimensions.'+key]);assert.equal(slots[label].strictValueKeys,true);
   const found=factForSlot(factList(r),label,slots[label],r);
   assert.equal(found.path,'dimensions.'+key);assert.equal(found.value,expected);
  }
  if(expectedId!==expectedOd)distinct++;
 }
 assert.equal(rows.length,296);assert.equal(distinct,296);assert.equal(source.size,3);
 console.log('GASKET_LANDING_SOURCE',JSON.stringify({rows:rows.length,distinct,sourceFiles:source.size,bindings:rows.length*2}));
});
function scan(raw){
 const lines=raw.split(/\r?\n/),out=new Map();let e=null,sec='';
 for(let i=0;i+1<lines.length;i+=2){
  const k=lines[i].trim(),v=lines[i+1].trim();
  if(k==='0'){if(e?.type==='LINE'&&sec==='ENTITIES')out.set(e[5],e);if(v==='SECTION')sec=lines[i+3]?.trim();if(v==='ENDSEC')sec='';e={type:v};}else if(e)e[k]=v;
 }return out;
}
test('both winding diameter labels coincide with original blue placeholders and green radial boundary witnesses',()=>{
 const raw=scan(read('docs/Pipedata/Database/Gspr/Gspr1.dxf'));
 const a=raw.get('1432'),scale=(10552-9408)/(+a[11]-+a[10]);
 const toX=x=>9408+(x-Number(a[10]))*scale,toY=y=>15188-(y-Number(a[20]))*scale;
 const svg=read('pipetools/symbols/dxf/symbols/Gspr1.svg');
 for(const [label,blue,green,body,x] of [['Landing ID','1466','1442','143B',11711],['Landing OD','1467','1441','1438',10552]]){
  const p=raw.get(blue),g=raw.get(green),b=raw.get(body),anchor=slots[label].target.valueAnchor;
  assert.equal(p[62],'5');assert.equal(g[62],'3');assert.equal(b[62],'7');
  assert.ok(Math.abs(+g[10]-+b[10])<.001);
  assert.ok(Math.abs(toX(+g[10])-x)<2);
  assert.ok(Math.abs(toX((+p[10]+ +p[11])/2)-anchor.x)<3);
  assert.ok(Math.abs(toY(+p[20])-anchor.y)<3);
  assert.match(svg,new RegExp('x1="'+x+'" y1="\\d+" x2="'+x+'"'));
 }
});
test('unequal real gasket values reject swapped paths and omitted landing cannot use bore or outside diameter',()=>{
 const r=rows.find(r=>r.dimensions.landingIdMm.value!==r.dimensions.innerDiaMm.value&&r.dimensions.landingOdMm.value!==r.dimensions.landingIdMm.value);
 assert.ok(r);const slot=slots['Landing ID'],f=factForSlot(factList(r),'Landing ID',slot,r);
 const wrong=factForSlot(factList(r),'Landing ID',{...slot,preferredValueKeys:['dimensions.innerDiaMm']},r);
 assert.notEqual(f.value,wrong.value);assert.throws(()=>assert.equal(wrong.value,r.dimensions.landingIdMm.value));
 const missing=structuredClone(r);delete missing.dimensions.landingIdMm;
 assert.equal(factForSlot(factList(missing),'Landing ID',slot,missing),null);
});
test('220 flat rings lack source thickness; actual section reports unavailable rather than pretending to draw it',()=>{
 const flat=pack.filter(r=>r.subtype==='FLAT_RING');assert.equal(flat.length,220);
 for(const r of flat){
  assert.equal(r.dimensions.thicknessMm.value,null);
  const section=renderSectionDrawing(r,'Gflt1');
  const missing=section.slotPopulation.slots.find(s=>s.slot==='Axial thickness');assert.equal(missing.reasonCode,'SOURCE_UNAVAILABLE');
  const hud=buildDimensionCalloutDiagnosticModel(r,{family:'GASKET',sourceCode:'Gflt1'},[],{slotPopulation:section.slotPopulation});
  assert.ok(hud.missing.includes('Axial thickness (source unavailable)'));
  assert.ok(!hud.shown.some(f=>f.path==='dimensions.thicknessMm'));
 }
});
test('real source-backed spiral facts stay visible in DB when target fails; cleanup is not misreported as source missing',()=>{
 const r=rows[0];
 // Exercise classification with a deliberately failed target result on a real record, without substituting any engineering data.
 const facts=factList(r);
 const found=factForSlot(facts,'Landing ID',slots['Landing ID'],r);
 const pop={slots:[{slot:'Landing ID',status:'not-populated',sourceFactAvailable:true,expectedFactPath:found.path,reasonCode:'TARGET_UNAVAILABLE'}]};
 const hud=buildDimensionCalloutDiagnosticModel(r,{sourceCode:'Gspr1',family:'GASKET'},[],{slotPopulation:pop});
 assert.equal(hud.shown.find(f=>f.path===found.path).tag,'DB');
 assert.ok(hud.warnings.some(w=>w.includes('Landing ID: source value retained')));
 assert.ok(!hud.missing.some(w=>w.startsWith('Landing ID')));
 const absent=structuredClone(r);delete absent.dimensions.landingIdMm;
 const unbound=buildDimensionCalloutDiagnosticModel(absent,{sourceCode:'Gspr1',family:'GASKET'},[],{slotPopulation:{slots:[{slot:'Landing ID',status:'not-populated',sourceFactAvailable:false,reasonCode:'SOURCE_UNAVAILABLE',hiddenGeometryCount:3}]}});
 assert.ok(unbound.missing.includes('Landing ID (source unavailable)'));assert.equal(unbound.hiddenNativeCleanupCount,0);
});
