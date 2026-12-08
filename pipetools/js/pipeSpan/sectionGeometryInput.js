import {resolveSpanCatalogRow} from './engineeringBasis.js';
export const spanNumeric=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;
const own=(o,k)=>Object.hasOwn(o??{},k);
const fields=['material','materialGrade','materialCurveKey','materialPropertySource','installationTemperatureC','thermalExpansionMicroPerC','modulusBasis','temperatureC','hydrotestTemperatureC','emptyTemperatureC','hydrotestModulusNmm2','emptyModulusNmm2','hydrotestAllowableStressNmm2','emptyAllowableStressNmm2','customFluidDensityKgM3','youngsModulusNmm2','steelDensityGcm3','corrosionMm','millTolerancePct','service','insulation','insulationDensityKgM3','waterDensityKgM3','vapourDensityKgM3','testFluidDensityKgM3','additionalWeightNPerM','allowableStressNmm2','allowableDeflectionMm','allowableIndentationStressNmm2','bearingLengthMm','bearingBaseMmFor42In','bearingBaseOdMm'];
const lerp=(a,b,t)=>a===null||b===null?null:a+(b-a)*t;

export function sectionInput(record,base,t=0){
  if(!record)return base.input;
  const patch=Object.fromEntries(fields.filter(k=>own(record,k)).map(k=>[k,record[k]]));
  if(own(record,'material')&&record.material!==base.input.material){if(!own(record,'materialCurveKey'))patch.materialCurveKey='FAMILY';if(!own(record,'materialGrade'))patch.materialGrade='';if(!own(record,'materialPropertySource'))patch.materialPropertySource='';}
  const type=record.kind??'PIPE',source=record.geometrySource??'EXPLICIT';
  const nps=own(record,'nps')?record.nps:base.input.nps;
  const schedule=own(record,'schedule')?record.schedule:base.input.schedule;
  const insulationMm=own(record,'insulationMm')?record.insulationMm:base.row.insulationMm;
  if(record.modulusBasis==='USER_ENTERED'&&!own(record,'youngsModulusNmm2'))patch.youngsModulusNmm2=base.engineering?.E??base.constants.youngsModulusNmm2;
  const customRow=source==='DB'?null:{nps,schedule,
    odMm:type==='REDUCER'?lerp(spanNumeric(record.odMm),spanNumeric(record.endOdMm),t):own(record,'odMm')?record.odMm:base.row.odMm,
    thicknessMm:type==='REDUCER'?lerp(spanNumeric(record.wallMm),spanNumeric(record.endWallMm),t):own(record,'wallMm')?record.wallMm:base.row.thicknessMm,
    insulationMm};
  return {...base.input,...patch,nps,schedule,geometrySource:source==='DB'?'DB':'LEGACY',customRow,
    insulationThicknessMm:insulationMm};
}

export function resolveReducerEndpoints(records,assets,errors){
  return records.map((r,i)=>{
    if(r.kind!=='REDUCER'||r.geometrySource!=='ENDPOINT_DB')return r;
    const a=resolveSpanCatalogRow({nps:r.nps,schedule:r.schedule},assets.pipeRows??[]),b=resolveSpanCatalogRow({nps:r.endNps,schedule:r.endSchedule},assets.pipeRows??[]);
    if(a.catalogMissing||b.catalogMissing){errors.push('Reducer '+(i+1)+': exact endpoint catalogue geometry unavailable.');return {...r,odMm:null,wallMm:null,endOdMm:null,endWallMm:null};}
    return {...r,geometrySource:'EXPLICIT',odMm:a.odMm,wallMm:a.thicknessMm,endOdMm:b.odMm,endWallMm:b.thicknessMm,endpointSourceIds:[a.sourceId,b.sourceId]};
  });
}
