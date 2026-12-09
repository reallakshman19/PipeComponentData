// Serializable physical profiles. Coefficients use t=(x-start)/(end-start).
// Force density: N/mm; mass density: kg/mm. Signed removal rows cancel only
// named physical owners, never user-applied forces or independent attachments.
export const GRAVITY=9.81;
export const polyAt=(p,t)=>p.reduceRight((a,b)=>a*t+b,0);
export const quadratic=(a,m,b)=>[a,-3*a+4*m-b,2*a-4*m+2*b];
export const profileIntegral=p=>p.reduce((v,c,i)=>v+c/(i+1),0);
export const profileFirstMoment=p=>p.reduce((v,c,i)=>v+c/(i+2),0);
export const sumProfiles=ps=>Array.from({length:Math.max(1,...ps.map(p=>p.length))},(_,i)=>ps.reduce((v,p)=>v+(p[i]??0),0));
export function ownerDensityAt(s,x,owner){
 const f=c=>c?.engineering?.weightOwnersNPerM?.[owner];
 const a=f(s.startCalculation??s.calculation),m=f(s.calculation),b=f(s.endCalculation??s.calculation);
 if(![a,m,b].every(Number.isFinite))return null;
 return polyAt(quadratic(a,m,b),(x-s.startMm)/(s.endMm-s.startMm))/1000;
}
export function ownerProfiles(s,lo,hi,owners=null,sign=1){
 const keys=Object.keys(s.calculation?.engineering?.weightOwnersNPerM??{});
 if(!keys.length){
  // Historical direct callers without decomposed source data retain their
  // original total load basis; do not fabricate a metal/contents split.
  const at=x=>{if(s.kind!=='REDUCER')return (s.weightNPerM??s.calculation.engineering.totalWeightNPerM)/1000;const a=s.startCalculation.engineering.totalWeightNPerM,m=s.calculation.engineering.totalWeightNPerM,b=s.endCalculation.engineering.totalWeightNPerM;return polyAt(quadratic(a,m,b),(x-s.startMm)/(s.endMm-s.startMm))/1000;};
  return [{owner:'LEGACY_UNCLASSIFIED_SECTION',forceDensityNPerMm:quadratic(at(lo),at((lo+hi)/2),at(hi)).map(v=>v*sign)}];
 }
 return keys.filter(k=>!owners||owners.includes(k)).map(owner=>({owner,forceDensityNPerMm:quadratic(ownerDensityAt(s,lo,owner),ownerDensityAt(s,(lo+hi)/2,owner),ownerDensityAt(s,hi,owner)).map(v=>v*sign)}));
}
export function ledgerInterval(s,lo,hi,owners=null,sign=1){
 const L=hi-lo,entries=ownerProfiles(s,lo,hi,owners,sign).map(e=>{
  const forceN=L*profileIntegral(e.forceDensityNPerMm),forceFirstMomentNmm=lo*forceN+L*L*profileFirstMoment(e.forceDensityNPerMm);
  return {...e,forceN,forceFirstMomentNmm,massKg:forceN/GRAVITY,massFirstMomentKgMm:forceFirstMomentNmm/GRAVITY,massDensityKgPerMm:e.forceDensityNPerMm.map(v=>v/GRAVITY)};
 });
 const forceDensityNPerMm=sumProfiles(entries.map(e=>e.forceDensityNPerMm)),forceN=entries.reduce((v,e)=>v+e.forceN,0);
 return {startMm:lo,endMm:hi,forceN,forceDensityNPerMm,massKg:forceN/GRAVITY,massDensityKgPerMm:forceDensityNPerMm.map(v=>v/GRAVITY),forceFirstMomentNmm:entries.reduce((v,e)=>v+e.forceFirstMomentNmm,0),massFirstMomentKgMm:entries.reduce((v,e)=>v+e.massFirstMomentKgMm,0),ownerProfiles:entries,sectionId:s.id,physicalUid:s.physicalUid,caseName:s.calculation?.engineering?.loadCase,source:s.sourceId??s.geometryBasis};
}
export function replacementOwners(record){
 const resolve=k=>['RETAIN','REPLACE'].includes(record[k])?record[k]:'RETAIN';
 const insulation=resolve('replacementInsulationOwnership'),additional=resolve('replacementAdditionalOwnership');
 const owners=['PIPE_METAL','CONTENTS',...(insulation==='REPLACE'?['INSULATION']:[]),...(additional==='REPLACE'?['ADDITIONAL_WEIGHT']:[])];
 return {owners,insulation,additional,unresolved:['replacementInsulationOwnership','replacementAdditionalOwnership'].filter(k=>!['RETAIN','REPLACE'].includes(record[k]))};
}
