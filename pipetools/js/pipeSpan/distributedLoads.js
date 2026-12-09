import {normalizeIdentities} from './physicalIdentity.js';
const numeric=x=>x==null||x===''||typeof x==='boolean'?null:Number.isFinite(Number(x))?Number(x):null;
export const LOAD_CASES=['ALL','OPERATING','HYDROTEST','EMPTY'];
export const LOAD_OWNERS=['EXTERNAL_FORCE','ATTACHED_WEIGHT'];
export function resolveDistributedLoads(records,endMm,caseName){
 const loads=[],warnings=[],rows=normalizeIdentities(records??[],'distributed').rows;
 for(const [i,r] of rows.entries()){
  if(r.caseName&&LOAD_CASES.includes(r.caseName)&&r.caseName!=='ALL'&&r.caseName!==caseName)continue;
  const a=numeric(r.startM),b=numeric(r.endM),q=numeric(r.forceNPerM);
  if(!(a!==null&&a>=0&&b!==null&&b>a&&b*1000<=endMm&&q!==null&&LOAD_CASES.includes(r.caseName)&&LOAD_OWNERS.includes(r.ownership)&&(r.ownership!=='ATTACHED_WEIGHT'||q>=0))){
   warnings.push('Distributed load '+(i+1)+': incomplete/invalid declaration omitted from '+caseName+'; enter extent, signed N/m, case and ownership.');continue;
  }
  const forceN=q*(b-a);
  loads.push({startMm:a*1000,endMm:b*1000,forceN,massKg:r.ownership==='ATTACHED_WEIGHT'?forceN/9.81:0,massOwnership:r.ownership,kind:'DISTRIBUTED_USER',physicalUid:r.physicalUid,caseName:r.caseName,label:r.label??''});
 }
 return {loads,warnings,rows};
}
