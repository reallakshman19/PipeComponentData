import {resolveCatalogPipe,parseNps,normalizeSchedule} from '../../../src/engine/props/catalogBridge.js';
import {resolveMaterialTableKey,interpolateMaterialTable} from '../../../src/engine/props/materialProps.js';
import {MATERIAL_MODULUS} from '../../../src/engine/props/materialCurves.js';
import {PSI_TO_MPA} from '../../../src/engine/units.js';
const number=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;
export function catalogSpanRows(rows=[]){
  const map=new Map();
  for(const r of rows){const nps=parseNps(r.nps),schedule=normalizeSchedule(r.schedule);if(nps>0&&schedule)map.set(nps+'|'+schedule,{nps,schedule});}
  return [...map.values()].sort((a,b)=>a.nps-b.nps||a.schedule.localeCompare(b.schedule,undefined,{numeric:true}));
}
export function resolveSpanCatalogRow(input,rows,legacy){
  const m=resolveCatalogPipe(input.nps,input.schedule,{pipeRows:rows});
  return {nps:input.nps,schedule:input.schedule,odMm:m.odMm,thicknessMm:m.wallMm,insulationMm:legacy?.insulationMm??null,
    sourceId:m.sourceId??null,source:m.source??null,geometryBasis:m.dataSource,catalogMissing:m.missing};
}
export function resolveSpanEngineeringBasis(input,constants,row){
  const errors=[],warnings=[];
  const corrosion=Object.hasOwn(input,'corrosionMm')?number(input.corrosionMm):0;
  const mill=Object.hasOwn(input,'millTolerancePct')?number(input.millTolerancePct):0;
  if(corrosion===null||corrosion<0||mill===null||mill<0||mill>=100)errors.push('Corrosion must be nonnegative and mill tolerance must be 0 to less than 100%.');
  const effective=row.thicknessMm>0&&corrosion!==null&&mill!==null?row.thicknessMm*(1-mill/100)-corrosion:null;
  if(!(effective>0&&2*effective<row.odMm))errors.push('Effective structural wall is not positive.');
  let E=constants.youngsModulusNmm2,modulusSource='USER_ENTERED';
  if(input.modulusBasis==='MATERIAL_TABLE'){
    const key=resolveMaterialTableKey(input.material),temp=number(input.temperatureC);
    const val=temp===null?null:interpolateMaterialTable(MATERIAL_MODULUS,key,temp*1.8+32);
    E=val===null?null:val*1e6*PSI_TO_MPA;
    modulusSource=key?'Repository SPL2 modulus curve: '+key:'Unknown material curve';
    if(!(E>0))errors.push('Material modulus unavailable at selected temperature. Use an explicit modulus or change temperature.');
    else warnings.push('Repository SPL2 modulus curve: verify source edition and material applicability.');
  }
  if(!(E>0))errors.push('Elastic modulus must be positive.');
  const loadCase=input.gravityCase??'OPERATING';
  if(!['OPERATING','HYDROTEST','EMPTY'].includes(loadCase))errors.push('Unknown gravity load case.');
  const testDensity=Object.hasOwn(input,'testFluidDensityKgM3')?number(input.testFluidDensityKgM3):1000;
  if(loadCase==='HYDROTEST'&&!(testDensity>0))errors.push('Hydrotest fluid density must be positive.');
  const addedWeight=Object.hasOwn(input,'additionalWeightNPerM')?number(input.additionalWeightNPerM):0;
  if(addedWeight===null||addedWeight<0)errors.push('Additional distributed weight must be nonnegative.');
  return {errors,warnings,effectiveWallMm:effective,nominalWallMm:row.thicknessMm,corrosionMm:corrosion,millTolerancePct:mill,E,modulusSource,loadCase,testDensity,addedWeight};
}
// Inverse of legacy indentation relation: compression only, not shell code compliance.
export function supportBearingStressMPa(reactionN,row,result){
  if(!Number.isFinite(reactionN)||!result.engineering)return null;
  if(reactionN<=0)return 0;
  const t=result.engineering.effectiveWallMm,c=result.constants,b=c.bearingBaseMmFor42In*row.odMm/c.bearingBaseOdMm;
  return .644*reactionN*Math.sqrt(row.odMm/2*t)/((c.bearingLengthMm+b)*t*t);
}
