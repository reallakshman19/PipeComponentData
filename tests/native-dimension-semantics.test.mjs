import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
import {factForSlot,factList} from '../pipetools/js/svg/svgSlotMatcher.js';
import {validateSvgSlotBinding} from '../pipetools/js/svg/svgSlotBindingNormalize.js';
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
  assert.equal(left?.value??null,right?.value??null,row.id);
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
 let checked=0,unmapped=0;
 for(const family of ['FITTING','VALVE'])for(const row of allRows(family)){
  const s=selectDxfSymbol(manifest,row);if(!s){unmapped++;continue;}
  const raw=String(row.endType||'').toUpperCase();const end=['BUTT_WELD','BUTTWELD'].includes(raw)?'BW':raw;
  if(family==='FITTING'&&end)assert.equal(s.endType,end,row.id);
  if(raw==='LUG')assert.notEqual(s.sourceCode,'Vlfl7',row.id);
  checked++;
 }
 assert.equal(unmapped,0);assert.ok(checked>0);console.log('CONNECTION_REAL',checked,'UNMAPPED',unmapped);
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
