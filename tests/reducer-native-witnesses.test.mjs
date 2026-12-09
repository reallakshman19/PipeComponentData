import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {REDUCER_WITNESSES,reducerODGeometry,isObsoleteEccentricOffsetLine} from '../pipetools/js/svg/reducerDimensionWitnesses.js';
import {projectReducerMatrixRow} from '../src/db/reducerMatrixDimensions.js';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
import {validateSvgSlotBinding} from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const json=p=>JSON.parse(read(p));
const base='pipetools/symbols/dxf/',rawBase='docs/Pipedata/Database/Ftbw/';
const codes=['Ftbw9','Ftbw10'];
const binding=Object.fromEntries(codes.map(code=>{const v=validateSvgSlotBinding(json(base+'slots/'+code+'.json'));assert.ok(v.ok,v.errors.join(';'));return [code,v.binding.slots];}));
function rawEntities(text){
 const lines=text.split(/\r?\n/),out=new Map();let e=null,section='';
 for(let i=0;i+1<lines.length;i+=2){
  const k=lines[i].trim(),v=lines[i+1].trim();
  if(k==='0'){if(e?.type==='LINE'&&section==='ENTITIES')out.set(e[5],e);
   if(v==='SECTION')section=lines[i+3]?.trim();if(v==='ENDSEC')section='';e={type:v};
  }else if(e)e[k]=v;
 }return out;
}
const points=e=>[[+e[10],+e[20]],[+e[11],+e[21]]];
const svgLines=text=>[...text.matchAll(/<line\b[^>]*>/g)].map(m=>{
 const line=m[0],get=k=>line.match(new RegExp(k+'="([^"]+)"'))?.[1];
 return {stroke:get('stroke'),p:['x1','y1','x2','y2'].map(k=>Number(get(k)))};
});
const near=(a,b,msg)=>assert.ok(Math.abs(a-b)<=2.5,msg+' '+a+' != '+b);
test('four end witnesses match raw DXF outside tangencies and independent converted coordinates',()=>{
 // Derive the affine conversion independently from face-axis endpoints, not witness settings.
 const cases=[
  {code:'Ftbw9',axis:['1F0',0,1],axisSvg:[[7377,15075],[13340,15075]],ends:{'Large OD':[['1F2',0],['1FC',1]],'Small OD':[['844',0],['1F9',0]]}},
  {code:'Ftbw10',axis:['250',0,1],axisSvg:[[7927,17790],[14886,17790]],ends:{'Large OD':[['244',0],['252',0]],'Small OD':[['243',0],['252',1]]}}
 ];
 for(const c of cases){
  const source=rawEntities(read(rawBase+c.code.toLowerCase()+'.dxf'));
  const [a,b]=points(source.get(c.axis[0])),[u,v]=c.axisSvg;
  const scale=(v[0]-u[0])/(b[0]-a[0]);
  const convert=([x,y])=>[u[0]+(x-a[0])*scale,u[1]-(y-a[1])*scale];
  const lines=svgLines(read(base+'symbols/'+c.code.toLowerCase()+'.svg')).filter(l=>l.stroke==='rgb(15,15,15)');
  for(const [label,refs] of Object.entries(c.ends)){
   const w=REDUCER_WITNESSES[c.code][label],generated=reducerODGeometry(c.code,label);
   for(const [i,key] of ['upper','lower'].entries()){
    const [handle,end]=refs[i],raw=source.get(handle);
    assert.equal(raw[62],'7');
    const p=convert(points(raw)[end]);near(p[0],w[key][0],c.code+' '+label+' x');near(p[1],w[key][1],c.code+' '+label+' y');
    assert.ok(lines.some(l=>(l.p[0]===w[key][0]&&l.p[1]===w[key][1])||(l.p[2]===w[key][0]&&l.p[3]===w[key][1])));
    assert.ok(generated.includes('x1="'+w[key][0]+'" y1="'+w[key][1]+'"'));
   }
   const span=w.lower[1]-w.upper[1];assert.ok(span>0);
   assert.ok(generated.includes('data-source-dimension="'+label+'"'));
  }
 }
});
test('eccentric incorrect centreline-offset scaffold only: ten raw green entities, no body or length cleanup',()=>{
 const raw=rawEntities(read(rawBase+'ftbw10.dxf'));
 const oldUpper=points(raw.get('267'))[0][1],oldLower=points(raw.get('264'))[0][1];
 assert.ok(Math.abs(oldUpper-oldLower-128)<.001);
 const actualLarge=points(raw.get('244'))[0][1]-points(raw.get('252'))[0][1];
 assert.ok(actualLarge>430);
 const lines=svgLines(read(base+'symbols/ftbw10.svg'));
 const hidden=lines.filter(l=>isObsoleteEccentricOffsetLine(l.stroke,l.p));
 assert.equal(hidden.length,10);assert.ok(hidden.every(l=>l.stroke==='rgb(0,255,0)'&&Math.max(l.p[0],l.p[2])<=7520));
 assert.equal(lines.filter(l=>l.stroke==='rgb(0,255,0)'&&!isObsoleteEccentricOffsetLine(l.stroke,l.p)).length,9);
 assert.equal(isObsoleteEccentricOffsetLine('rgb(15,15,15)',hidden[0].p),false);
});
const packs=['reducers-expanded','reducers-sch80-wave1','reducers-sch80-wave2','reducers'];
const rows=[...new Map(packs.flatMap(p=>json('data/normalized/'+p+'.json').rows).map(r=>[r.id,projectReducerMatrixRow(r)])).values()];
const manifest=json(base+'dxf-symbol-manifest.json');
test('all typed reducer records independently match exact large/small OD and H source paths; unknown types not guessed',()=>{
 let typed=0,small=0,missing=0,unknown=0;
 for(const r of rows){
  const code=selectDxfSymbol(manifest,r)?.sourceCode;
  if(r.reducerType==='UNKNOWN'){assert.equal(code,'FtbwReducerReference');assert.equal(selectDxfSymbol(manifest,r).referenceOnly,true);unknown++;continue;}
  assert.equal(code,r.reducerType==='CONCENTRIC'?'Ftbw9':'Ftbw10');typed++;
  for(const [label,key] of [['Large OD','largeEndOdMm'],['Small OD','smallEndOdMm'],['Overall length','overallLengthMm']]){
   const slot=binding[code][label];assert.equal(slot.strictValueKeys,true);assert.deepEqual(slot.preferredValueKeys,['dimensions.'+key]);
   const value=r.dimensions[key]?.value??null,actual=factForSlot(factList(r),label,slot,r);
   assert.equal(actual?.value??null,value,r.id+' '+label);
   if(actual)assert.equal(actual.path,'dimensions.'+key);
   if(label==='Small OD'){if(actual)small++;else missing++;}
  }
 }
 assert.equal(typed,3202);assert.equal(small,3162);assert.equal(missing,40);assert.equal(unknown,6);
 console.log('REDUCER_NATIVE_BINDINGS',JSON.stringify({typed,small,missing,unknown,witnesses:4}));
});
test('real unequal reducer rejects swapped paths and unavailable small OD does not substitute large OD',()=>{
 const r=rows.find(r=>r.reducerType==='CONCENTRIC'&&r.largeNps==='6'&&r.smallNps==='4'&&r.largeSchedule==='40');
 assert.ok(r);const slot=binding.Ftbw9['Small OD'],facts=factList(r);
 assert.equal(factForSlot(facts,'Small OD',slot,r).value,114);
 const wrong=factForSlot(facts,'Small OD',{...slot,preferredValueKeys:['dimensions.largeEndOdMm']},r);
 assert.equal(wrong.value,168);assert.throws(()=>assert.equal(wrong.value,114));
 const missing=rows.find(r=>r.reducerType==='CONCENTRIC'&&r.dimensions.smallEndOdMm.value==null&&r.dimensions.largeEndOdMm.value!=null);
 assert.ok(missing);assert.equal(factForSlot(factList(missing),'Small OD',slot,missing),null);
});
