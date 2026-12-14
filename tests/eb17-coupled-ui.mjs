import {inspectRecordTable} from './eb13-record-capture.mjs';
export async function compareCoupledUI(page,panel,declared,expected,shot,open){
 const rows=[],add=(key,expected,actual,tol)=>rows.push({key,expected,actual,passed:typeof expected==='string'?actual===expected:Number.isFinite(actual)&&Math.abs(actual-expected)<=tol});
 const num=(v,j=0)=>v==null||v==='—'||v==='Not declared'?NaN:Number(v.split(' / ')[j]);
 expected.forEach((e,i)=>{const r=declared.find(r=>r[0]==='LOAD'+(i+1));add(e.step+'/input thermal',e.thermalEnabled?'Enabled':'Disabled',r?.[4],0);add(e.step+'/input pressure',e.P,num(r?.[7]),1e-9);add(e.step+'/input axial ownership',e.basis,r?.[8],0);});
 for(const e of expected){
  await open(panel);
  try{
   const info=await inspectRecordTable(page,panel,'calc-pressure',e.step,2);
   for(const id of ['P','Q']){const r=info.rows.find(r=>r[1]===id),k=e.step+'/'+id+'/';add(k+'basis',e.basis,r?.[2],0);add(k+'pressure',e.P,num(r?.[3]),1e-9);add(k+'closed axial',e.C,num(r?.[6]),1e-6);add(k+'closed force',e.closedForce,num(r?.[7]),1e-3);add(k+'strain',e.pressure,num(r?.[8]),1e-12);}
   if(e.step==='STEP3')await shot('pressure-calculation',panel.locator('[data-record-rows]'));
  }catch(error){for(const id of ['P','Q'])for(const name of ['basis','pressure','closed axial','closed force','strain'])rows.push({key:e.step+'/'+id+'/'+name,passed:false,error:error.message});}
  if(e.thermalEnabled)try{const info=await inspectRecordTable(page,panel,'calc-thermal',e.step,2);for(const id of ['P','Q'])add(e.step+'/'+id+'/thermal',e.thermal,num(info.rows.find(r=>r[1]===id)?.[3]),1e-12);if(e.step==='STEP3')await shot('thermal-calculation',panel.locator('[data-record-rows]'));}
  catch(error){for(const id of ['P','Q'])rows.push({key:e.step+'/'+id+'/thermal',passed:false,error:error.message});}
 }
 return rows;
}
