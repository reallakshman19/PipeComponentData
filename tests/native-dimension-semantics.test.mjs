import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
import {validateSvgSlotBinding} from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import {convertSourceDrawing,parseSourceLines} from '../pipetools/symbols/dxf/source-line-converter.mjs';
import {teeRunODGeometry} from '../pipetools/js/svg/sourceBoundDimensions.js';
const root=new URL('../',import.meta.url);
const read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const manifest=read('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const index=read('pipetools/data/db-index.json');
function allRows(family){
 const rows=new Map();for(const path of index.families.find(x=>x.family===family).repositoryPaths)for(const row of read(path).rows)rows.set(row.id,row);return [...rows.values()];
}
function binding(code){const v=validateSvgSlotBinding(read('pipetools/symbols/dxf/slots/'+code+'.json'));assert.ok(v.ok,v.errors.join(';'));return v.binding;}
const pick=(row,code,label)=>factForSlot(factList(row),label,binding(code).slots[label],row);
const unwrap=v=>v&&typeof v==='object'?v.value:v;
test('real tee records keep run and branch C-E independent',()=>{
 let cases=0,unequal=0;
 for(const row of allRows('FITTING')){
  const code=selectDxfSymbol(manifest,row)?.sourceCode;if(!['Ftbw6','Ftbw7'].includes(code))continue;
  const run=unwrap(row.dimensions?.centerToEndMm),branch=unwrap(row.dimensions?.branchCenterToEndMm);
  const left=pick(row,code,'Center to End'),right=pick(row,code,'Run C to E right'),vertical=pick(row,code,'Branch C to E');
  assert.equal(left?.value??null,run==null?null:Math.round(run*1000)/1000,row.id);
  assert.equal(right?.value??null,run==null?null:Math.round(run*1000)/1000,row.id);
  assert.equal(vertical?.value??null,branch==null?null:Math.round(branch*1000)/1000,row.id);
  if(run!=null&&branch!=null&&run!==branch)unequal++;
  cases++;
 }
 assert.ok(cases>0&&unequal>0);console.log('TEE_REAL',cases,'UNEQUAL',unequal);
});
test('new tee OD witnesses correspond to actual CAD outline endpoints',()=>{
 for(const [code,file,upper,lower] of [['Ftbw6','ftbw6.svg',[7871,14938],[7871,19080]],['Ftbw7','ftbw7.svg',[9764,14886],[9764,16045]]]){
  const svg=readFileSync(new URL('pipetools/symbols/dxf/symbols/'+file,root),'utf8');
  const lines=[...svg.matchAll(/<line\b[^>]*stroke="rgb\(15,15,15\)"[^>]*>/g)].map(x=>x[0]);
  const generated=teeRunODGeometry(code);
  for(const [x,y] of [upper,lower]){
   assert.ok(lines.some(l=>l.includes('x1="'+x+'" y1="'+y+'"')||l.includes('x2="'+x+'" y2="'+y+'"')),code+' source endpoint');
   assert.ok(generated.includes('x1="'+x+'" y1="'+y+'"'),code+' witness');
  }
 }
});
test('all actual fitting and valve records select compatible source connection',()=>{
 let checked=0,unmapped=0,ballBw=0,psv=0;const pendingNative={SWAGE_NIPPLE:0,NIPPLE:0,SQUARE_HEAD_PLUG:0,HEX_HEAD_PLUG:0,ROUND_HEAD_PLUG:0,HEX_HEAD_BUSHING:0,FLUSH_BUSHING:0};
 for(const family of ['FITTING','VALVE'])for(const row of allRows(family)){
  const s=selectDxfSymbol(manifest,row);
  const newSource=family==='FITTING'&&Object.hasOwn(pendingNative,row.subtype)&&((['SWAGE_NIPPLE','NIPPLE'].includes(row.subtype)&&row.datasetVersion==='pipedata-db/2026.12.db-b1')||(['STUB_END_SHORT','STUB_END_LONG'].includes(row.subtype)&&row.datasetVersion==='pipedata-db/2026.12.db-b2a-stub')||(['ELBOW_90_SR','RETURN_180_LR','RETURN_180_SR'].includes(row.subtype)&&row.datasetVersion==='pipedata-db/2026.12.db-b2a-curves')||(['SQUARE_HEAD_PLUG','HEX_HEAD_PLUG','ROUND_HEAD_PLUG','HEX_HEAD_BUSHING','FLUSH_BUSHING'].includes(row.subtype)&&row.datasetVersion==='pipedata-db/2026.12.db-b2b-named'));
  if(newSource){assert.equal(s,null,row.id+' must not borrow another drawing');pendingNative[row.subtype]++;continue;}
  if(row.datasetVersion==='pipedata-db/2026.12.db-b2b-ball'&&row.endType==='BUTTWELD'){assert.equal(s,null,row.id+' cannot borrow flanged drawing');ballBw++;continue;}
  if(row.datasetVersion==='pipedata-db/2026.12.db-b2b-psv'){assert.equal(s,null,row.id+' cannot borrow valve drawing');psv++;continue;}
  if(!s){unmapped++;continue;}
  const raw=String(row.endType||'').toUpperCase();const end=['BUTT_WELD','BUTTWELD'].includes(raw)?'BW':raw;
  if(family==='FITTING'&&end)assert.equal(s.endType,end,row.id);
  if(raw==='LUG')assert.notEqual(s.sourceCode,'Vlfl7',row.id);
  checked++;
 }
 assert.equal(unmapped,0);assert.equal(checked,6307);assert.equal(ballBw,106);assert.equal(psv,38);assert.deepEqual(pendingNative,{SWAGE_NIPPLE:508,NIPPLE:60,SQUARE_HEAD_PLUG:24,HEX_HEAD_PLUG:24,ROUND_HEAD_PLUG:24,HEX_HEAD_BUSHING:24,FLUSH_BUSHING:24});
 console.log('CONNECTION_REAL',checked,'UNEXPECTED_UNMAPPED',unmapped,'NEW_NATIVE_PENDING',JSON.stringify(pendingNative));
});
test('all mapped native binding documents validate and strict valve source values do not borrow aliases',()=>{
 for(const s of manifest.symbols)if(!s.referenceOnly)binding(s.sourceCode);
 let checked=0;
 for(const row of allRows('VALVE')){
  const code=selectDxfSymbol(manifest,row)?.sourceCode;
  if(!code||!['Vlfl1','Vlfl2','Vlfl4','Vlfl5','Vlfl6'].includes(code))continue;
  for(const [label,s] of Object.entries(binding(code).slots)){
   if(!s.strictValueKeys)continue;
   const found=pick(row,code,label);
   if(found){assert.ok(s.preferredValueKeys.includes(found.path),row.id+' '+label+' '+found.path);checked++;}
  }
 }
 assert.ok(checked>0);console.log('VALVE_STRICT_REAL',checked);
});
test('all actual WN/SO rows preserve distinct weld-diameter and bore source paths',()=>{
 let count=0;
 for(const row of allRows('FLANGE')){
  const code=selectDxfSymbol(manifest,row)?.sourceCode;
  if(['Flan1','FLAP1'].includes(code)){const f=pick(row,code,'Weld dia');if(f){assert.match(f.path,/weldDiaMm$/);count++;}}
  else if(code==='Flan2'){const f=pick(row,code,'Bore');if(f){assert.match(f.path,/(?:soBoreMm|boreMm)$/);count++;}}
 }
 assert.ok(count>0);console.log('FLANGE_STRICT_REAL',count);
});

// A different physical source field must be rejected even if the matcher reports success.
test('independent tee source oracle rejects a swapped run/branch association on a real unequal row',()=>{
 const row=allRows('FITTING').find(r=>r.dimensions?.centerToEndMm?.value!=null&&r.dimensions?.branchCenterToEndMm?.value!=null&&r.dimensions.centerToEndMm.value!==r.dimensions.branchCenterToEndMm.value&&['Ftbw6','Ftbw7'].includes(selectDxfSymbol(manifest,r)?.sourceCode));
 assert.ok(row,'real unequal tee');
 const code=selectDxfSymbol(manifest,row).sourceCode,slot=binding(code).slots['Branch C to E'];
 const expected=Math.round(row.dimensions.branchCenterToEndMm.value*1000)/1000;
 const correct=factForSlot(factList(row),'Branch C to E',slot,row);
 assert.equal(correct.value,expected);
 const swapped={...slot,strictValueKeys:true,preferredValueKeys:['dimensions.centerToEndMm']};
 const wrong=factForSlot(factList(row),'Branch C to E',swapped,row);
 assert.ok(wrong,'mutation must reach matcher');assert.throws(()=>assert.equal(wrong.value,expected));
 console.log('TEE_SWAPPED_PATH_REJECTED',row.id,correct.value,wrong.value);
});

// Real source curves and stub ends must use their own CAD route, never an LR elbow fallback.
test('CF01: every new BW curve and stub row maps to its exact physical CAD family',()=>{
 const expected={RETURN_180_LR:['Ftbw3',345],RETURN_180_SR:['Ftbw5',311],ELBOW_90_SR:['Ftbw4',311],STUB_END_SHORT:['Ftbw11',63],STUB_END_LONG:['Ftbw11Long',63]};
 const rows=allRows('FITTING');
 for(const [type,[code,count]] of Object.entries(expected)){
  const group=rows.filter(r=>r.subtype===type);
  assert.equal(group.length,count);
  for(const row of group){
   assert.equal(selectDxfSymbol(manifest,row)?.sourceCode,code,row.id);
   assert.equal(selectDxfSymbol(manifest,{...row,endType:'THREADED'}),null,row.id);
   for(const [label,slot] of Object.entries(binding(code).slots)){
    const path=slot.preferredValueKeys[0];
    const value=path.split('.').reduce((v,k)=>v?.[k],row)?.value;
    const fact=pick(row,code,label);
    assert.equal(fact?.value??null,value==null?null:Math.round(value*1000)/1000,row.id+' '+path);
    if(fact)assert.equal(fact.path,path);
   }
  }
 }
});
test('CF02: return source total stays distinct from developed length; no unsupported field borrowed',()=>{
 const row=allRows('FITTING').find(r=>r.subtype==='RETURN_180_LR'&&r.nps==='0+1/2'&&r.schedule==='10');
 assert.equal(row.dimensions.centerToEndMm.value,38);
 assert.equal(row.dimensions.flatToBackMm.value,48);
 assert.equal(row.dimensions.sourceTotalMm.value,76);
 assert.equal(pick(row,'Ftbw3','Source Total').path,'dimensions.sourceTotalMm');
 assert.equal(pick({...row,dimensions:{...row.dimensions,sourceTotalMm:{value:null},developedLengthMm:{value:999}}},'Ftbw3','Source Total'),null);
});
test('CF03: both stub patterns retain their own source lengths',()=>{
 const rows=allRows('FITTING');
 const short=rows.find(r=>r.subtype==='STUB_END_SHORT'&&r.nps==='0+1/2'&&r.schedule==='5S');
 const long=rows.find(r=>r.subtype==='STUB_END_LONG'&&r.nps==='0+1/2'&&r.schedule==='5S');
 assert.notEqual(short.dimensions.overallLengthMm.value,long.dimensions.overallLengthMm.value);
 assert.equal(pick(short,'Ftbw11','Stub Length').value,short.dimensions.overallLengthMm.value);
 assert.equal(pick(long,'Ftbw11Long','Stub Length').value,long.dimensions.overallLengthMm.value);
});

test('GF02: committed native drawings regenerate deterministically from original CAD geometry',()=>{
 const rootPath='pipetools/symbols/dxf/';
 for(const spec of read(rootPath+'bw-source-drawing-specs.json')){
  const source=readFileSync(new URL('docs/Pipedata/Database/Ftbw/'+spec.source+'.dxf',root),'utf8');
  const expected=convertSourceDrawing(source,spec);
  assert.equal(expected.bodyCount,parseSourceLines(source).lines.filter(l=>[7,4].includes(l.color)).length);
  assert.equal(readFileSync(new URL(rootPath+'symbols/'+spec.code+'.svg',root),'utf8'),expected.svg);
  assert.deepEqual(read(rootPath+'slots/'+spec.code+'.json'),expected.binding);
 }
});
