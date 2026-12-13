import {multisupportCases,exportComparisons} from './eb16-multisupport-project.mjs';
import {dimensions,profiles,frictionCoefficients,thermalEnabled} from './eb17-raw-inputs.mjs';
import {coupledReference} from './eb17-coupled-reference.mjs';
export function coupledCases(){
 const base=multisupportCases();
 return profiles.flatMap(profile=>frictionCoefficients.map(mu=>{
  const b=structuredClone(base.find(c=>c.scenario.id==='TIP-LIFTOFF'&&c.mu===mu).b);
  b.id='EB17-'+profile.id+(mu?'-FRICTION':'-FRICTIONLESS');
  for(const s of b.geometry.segments)Object.assign(s.meta,{thermalStrain:dimensions.thermalStrain,explicitStrainOverride:true});
  const settings=(s,i)=>({...s,thermalEnabled:thermalEnabled[i],pressureMPa:profile.pressure[i],pressure:{internalMPa:profile.pressure[i],externalMPa:0,axialBasis:profile.basis}});
  b.baseSettings=settings(b.baseSettings,0);
  b.caseDefinitions=b.caseDefinitions.map((c,i)=>({...c,settings:settings(c.settings,i)}));
  b.steps=b.caseDefinitions.map((c,i)=>({...c,id:'STEP'+(i+1)}));
  return {b,mu,profile,expected:coupledReference(profile,mu)};
 }));
}
export function coupledExportComparisons(data,expected){
 const rows=exportComparisons(data,expected),add=(key,expected,actual,tol)=>rows.push({key,expected,actual,passed:typeof expected==='string'?actual===expected:Number.isFinite(actual)&&Math.abs(actual-expected)<=tol});
 expected.forEach((e,i)=>{
  const r=data?.results?.steps?.[i]?.frame?.results;
  for(const [j,id] of ['P','Q'].entries()){
   const m=r?.elementResults?.[id],p=m?.pressure,k=e.step+'/'+id+'/';
   for(const [name,w,v,t] of [['thermal',e.thermal,m?.thermalStrain,1e-12],['pressure strain',e.pressure,m?.pressureStrain,1e-12],['pressure',e.P,p?.internalMPa,1e-9],['basis',e.basis,p?.axialBasis,0],['axial membrane',e.membrane,p?.axialMembraneMPa,1e-8],['closed end axial',e.C,p?.stress?.closedEndAxialMPa,1e-8],['local start axial',-e.axial[j],m?.localEndForces?.[0],1e-5],['local end axial',e.axial[j],m?.localEndForces?.[6],1e-5]])add(k+name,w,v,t);
  }
 });
 return rows;
}
