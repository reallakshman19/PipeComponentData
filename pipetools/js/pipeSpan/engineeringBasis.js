import {resolveCatalogPipe,parseNps,normalizeSchedule} from '../../../src/engine/props/catalogBridge.js';
import {interpolateMaterialTable} from '../../../src/engine/props/materialProps.js';
import {materialTable} from './materialSnapshot.js';
import {operatingFitDensity} from './processDensity.js';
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
export function spanMaterialCurveKey(input){return input.materialCurveKey&&input.materialCurveKey!=='FAMILY'?input.materialCurveKey:input.material;}
export function resolveSpanEngineeringBasis(input,constants,row){
  const errors=[],warnings=[];
  const corrosion=Object.hasOwn(input,'corrosionMm')?number(input.corrosionMm):0;
  const mill=Object.hasOwn(input,'millTolerancePct')?number(input.millTolerancePct):0;
  if(corrosion===null||corrosion<0||mill===null||mill<0||mill>=100)errors.push('Corrosion must be nonnegative and mill tolerance must be 0 to less than 100%.');
  const effective=row.thicknessMm>0&&corrosion!==null&&mill!==null?row.thicknessMm*(1-mill/100)-corrosion:null;
  if(!(effective>0&&2*effective<row.odMm))errors.push('Effective structural wall is not positive.');
  const loadCase=input.gravityCase??'OPERATING';
  if(!['OPERATING','HYDROTEST','EMPTY'].includes(loadCase))errors.push('Unknown gravity load case.');
  const testDensity=Object.hasOwn(input,'testFluidDensityKgM3')?number(input.testFluidDensityKgM3):1000;
  const process=operatingFitDensity(input);
  const declaredFluidDensity=loadCase==='EMPTY'?0:loadCase==='HYDROTEST'?testDensity:input.service==='CUSTOM'?number(input.customFluidDensityKgM3):input.service==='WATER'?constants.waterDensityKgM3:constants.vapourDensityKgM3;
  const fluidDensity=process.selected&&process.density!==null?process.density:declaredFluidDensity;
  if(process.selected)warnings.push(process.density===null?'Homogeneous density selected but phase inputs incomplete; declared structural density retained.':'Operating structural density uses selected homogeneous FIT mixture; section density overrides are superseded for this case.');
  if(!Number.isFinite(fluidDensity)||fluidDensity<0||(loadCase!=='EMPTY'&&(loadCase==='HYDROTEST'||input.service==='CUSTOM'||input.service==='WATER')&&fluidDensity<=0))errors.push(loadCase==='OPERATING'?'Enter operating fluid density (positive kg/m³).':loadCase==='HYDROTEST'?'Enter hydrotest fluid density (positive kg/m³).':'Enter a valid fluid density for the active case.');
  const temperatureKey=loadCase==='HYDROTEST'?'hydrotestTemperatureC':loadCase==='EMPTY'?'emptyTemperatureC':'temperatureC';
  const temperature=number(input[temperatureKey]),mode=input.modulusBasis??'AUTO';
  const curve=materialTable(input,spanMaterialCurveKey(input),'modulus'),curveKey=curve.key;
  warnings.push(...(input.materialSnapshotAudit?.warnings??[]));
  if(input.materialFamilyApproximate&&(!input.materialCurveKey||input.materialCurveKey==='FAMILY'))warnings.push('Transferred material grade has no exact curve mapping; displayed reference family is an approximation. Select the applicable curve or manual properties.');
  if(input.materialCurveKey&&input.materialCurveKey!=='FAMILY'&&!curveKey)warnings.push('Selected material curve is unavailable; verify manual properties.');
  if(input.materialGrade&&!input.materialPropertySource)warnings.push('Material grade declared; density and allowable remain user-entered values without a recorded source.');
  if(loadCase==='OPERATING'&&input.service==='VAPOUR'&&fluidDensity===0)warnings.push('Operating vapour density is zero; confirm negligible contents weight or enter actual density.');
  let E=constants.youngsModulusNmm2,modulusSource='USER_ENTERED';
  const manualKey=loadCase==='HYDROTEST'?'hydrotestModulusNmm2':loadCase==='EMPTY'?'emptyModulusNmm2':null;
  if(manualKey&&input[manualKey]!=null&&input[manualKey]!==''){E=number(input[manualKey]);modulusSource='USER_ENTERED_CASE';}
  else if(mode==='MATERIAL_TABLE'||(mode==='AUTO'&&temperature!==null)){
    const key=curveKey,val=temperature===null?null:interpolateMaterialTable(curve.table,key,temperature*1.8+32);
    E=val===null?null:val*1e6*PSI_TO_MPA;
    modulusSource=key?'Repository SPL2 modulus curve: '+key:'Unknown material curve';
    if(!(E>0))errors.push('Material modulus unavailable at selected case temperature. Enter a case temperature within the source curve or use manual E.');
    else warnings.push('Repository SPL2 modulus curve: verify source edition and material applicability.');
  }else if(mode==='USER_ENTERED'&&temperature!==null)warnings.push('Manual elastic modulus selected; temperature does not change E.');
  else if(mode==='AUTO'&&temperature===null&&number(input.temperatureC)!==null&&loadCase!=='OPERATING')warnings.push('Case temperature not entered; using displayed manual modulus for this case.');
  if(!['AUTO','USER_ENTERED','MATERIAL_TABLE'].includes(mode))errors.push('Unknown elastic modulus basis.');
  if(!(E>0))errors.push('Elastic modulus must be positive.');
  const allowableKey=loadCase==='HYDROTEST'?'hydrotestAllowableStressNmm2':loadCase==='EMPTY'?'emptyAllowableStressNmm2':'allowableStressNmm2';
  const allowable=allowableKey==='allowableStressNmm2'||input[allowableKey]==null||input[allowableKey]===''?constants.allowableStressNmm2:number(input[allowableKey]);
  const allowableSource=allowableKey!=='allowableStressNmm2'&&input[allowableKey]!=null&&input[allowableKey]!==''?'USER_ENTERED_CASE':allowableKey==='allowableStressNmm2'?'USER_ENTERED_OPERATING':'INHERITED_OPERATING_LIMIT';
  if(!(allowable>0))errors.push('Selected case allowable bending stress must be positive.');
  const addedWeight=Object.hasOwn(input,'additionalWeightNPerM')?number(input.additionalWeightNPerM):0;
  if(addedWeight===null||addedWeight<0)errors.push('Additional distributed weight must be nonnegative.');
  return {errors,warnings,effectiveWallMm:effective,nominalWallMm:row.thicknessMm,corrosionMm:corrosion,millTolerancePct:mill,E,modulusSource,temperatureC:temperature,temperatureKey,loadCase,testDensity,fluidDensityKgM3:fluidDensity,fluidDensityBasis:process.selected&&process.density!==null?'HOMOGENEOUS_FIT':'DECLARED_CASE',allowableStressNmm2:allowable,allowableSource,addedWeight,materialProperties:{grade:input.materialGrade||null,referenceFamily:input.material,curveKey,curveSourceBlob:curve.source,curveSnapshot:curve.saved,curveIntegrity:input.materialSnapshotAudit?.status??null,referenceFamilyApproximate:!!input.materialFamilyApproximate,propertySource:input.materialPropertySource||null,densityGcm3:constants.steelDensityGcm3,densityBasis:'USER_ENTERED',allowableMPa:allowable,allowableBasis:allowableSource}};
}
// Inverse of legacy indentation relation: compression only, not shell code compliance.
export function supportBearingStressMPa(reactionN,row,result,contact={}){
  if(!Number.isFinite(reactionN)||!result.engineering)return null;
  if(reactionN<=0)return 0;
  const t=result.engineering.effectiveWallMm,c=result.constants;
  const length=contact.lengthMm??c.bearingLengthMm,b=contact.widthMm??c.bearingBaseMmFor42In*row.odMm/c.bearingBaseOdMm;
  if(!(Number.isFinite(length)&&length>0&&Number.isFinite(b)&&b>0))return null;
  return .644*reactionN*Math.sqrt(row.odMm/2*t)/((length+b)*t*t);
}
