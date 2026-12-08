import {resolveSpanCatalogRow} from './engineeringBasis.js';
import {calculatePipeSpan} from './calculate.js';
import {supportBearingStressMPa} from './engineeringBasis.js';

export const spanNumeric=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;
const own=(o,k)=>Object.hasOwn(o??{},k);
const within=(x,a,b)=>x>=a&&x<=b;
const fields=['material','installationTemperatureC','thermalExpansionMicroPerC','modulusBasis','temperatureC','hydrotestTemperatureC','emptyTemperatureC','hydrotestModulusNmm2','emptyModulusNmm2','hydrotestAllowableStressNmm2','emptyAllowableStressNmm2','customFluidDensityKgM3','youngsModulusNmm2','steelDensityGcm3','corrosionMm','millTolerancePct','service','insulation','insulationDensityKgM3','waterDensityKgM3','vapourDensityKgM3','testFluidDensityKgM3','additionalWeightNPerM','allowableStressNmm2','allowableDeflectionMm','allowableIndentationStressNmm2','bearingLengthMm','bearingBaseMmFor42In','bearingBaseOdMm'];
const lerp=(a,b,t)=>a+(b-a)*t;

function sectionResult(record,base,assets,t=0){
  if(!record)return base;
  const patch=Object.fromEntries(fields.filter(k=>own(record,k)).map(k=>[k,record[k]]));
  const type=record.kind??'PIPE',source=record.geometrySource??'EXPLICIT';
  const nps=own(record,'nps')?record.nps:base.input.nps;
  const schedule=own(record,'schedule')?record.schedule:base.input.schedule;
  const insulationMm=own(record,'insulationMm')?record.insulationMm:base.row.insulationMm;
  if(record.modulusBasis==='USER_ENTERED'&&!own(record,'youngsModulusNmm2'))patch.youngsModulusNmm2=base.engineering.E;
  const customRow=source==='DB'?null:{nps,schedule,
    odMm:type==='REDUCER'?lerp(spanNumeric(record.odMm),spanNumeric(record.endOdMm),t):own(record,'odMm')?record.odMm:base.row.odMm,
    thicknessMm:type==='REDUCER'?lerp(spanNumeric(record.wallMm),spanNumeric(record.endWallMm),t):own(record,'wallMm')?record.wallMm:base.row.thicknessMm,
    insulationMm};
  return calculatePipeSpan({...base.input,...patch,nps,schedule,geometrySource:source==='DB'?'DB':'LEGACY',customRow,
    insulationThicknessMm:insulationMm},base.constants,assets);
}

function validateIntervals(records,endMm,errors){
  const accepted=[];
  for(const [i,r] of records.entries()){
    const a=spanNumeric(r.startM),b=spanNumeric(r.endM),kind=r.kind??'PIPE';
    if(a===null||b===null||a<0||b<=a||b*1000>endMm){errors.push('Section '+(i+1)+': interval must be inside the pipe and have positive length.');continue;}
    if(!['PIPE','REDUCER'].includes(kind)){errors.push('Section '+(i+1)+': unsupported section kind.');continue;}
    if(kind==='REDUCER'){
      const D=spanNumeric(r.odMm),d=spanNumeric(r.endOdMm),t=spanNumeric(r.wallMm),u=spanNumeric(r.endWallMm),n=spanNumeric(r.divisions??8);
      if(!(D>0&&d>0&&t>0&&u>0&&2*t<D&&2*u<d&&Number.isInteger(n)&&n>=1&&n<=128)||r.geometrySource==='DB'){
        errors.push('Reducer '+(i+1)+': enter positive explicit endpoint geometry and 1–128 mesh divisions.');continue;
      }
    }
    accepted.push({...r,index:i,startMm:a*1000,endMm:b*1000,kind});
  }
  accepted.sort((a,b)=>a.startMm-b.startMm);
  for(let i=1;i<accepted.length;i++)if(accepted[i].startMm<accepted[i-1].endMm)errors.push('Section intervals '+(accepted[i-1].index+1)+' and '+(accepted[i].index+1)+' overlap.');
  return accepted;
}

export function buildVariableSections(input,base,bays,endMm,assets={}){
  const errors=[],notices=[],sections=[],records=Array.isArray(input.sectionOverrides)?input.sectionOverrides:[];
  const resolvedRecords=records.map((r,i)=>{
    if(r.kind!=='REDUCER'||r.geometrySource!=='ENDPOINT_DB')return r;
    const a=resolveSpanCatalogRow({nps:r.nps,schedule:r.schedule},assets.pipeRows??[]),b=resolveSpanCatalogRow({nps:r.endNps,schedule:r.endSchedule},assets.pipeRows??[]);
    if(a.catalogMissing||b.catalogMissing){errors.push('Reducer '+(i+1)+': exact endpoint catalogue geometry unavailable.');return r;}
    return {...r,geometrySource:'EXPLICIT',odMm:a.odMm,wallMm:a.thicknessMm,endOdMm:b.odMm,endWallMm:b.thicknessMm,endpointSourceIds:[a.sourceId,b.sourceId]};
  });
  const intervals=validateIntervals(resolvedRecords,endMm,errors);
  if(!base.engineering||!(endMm>0))return {sections,errors:[...errors,'Base pipe geometry and load basis are unavailable.'],notices};
  if(errors.length)return {sections,errors,notices};
  const cuts=new Set([0,endMm,...bays.flatMap(b=>[b.startMm,b.endMm])]);
  for(const r of intervals){
    cuts.add(r.startMm);cuts.add(r.endMm);
    if(r.kind==='REDUCER'){
      const n=spanNumeric(r.divisions??8);
      for(let j=1;j<n;j++)cuts.add(r.startMm+(r.endMm-r.startMm)*j/n);
    }
  }
  const sorted=[...cuts].sort((a,b)=>a-b);
  for(let i=1;i<sorted.length;i++){
    const a=sorted[i-1],b=sorted[i],mid=(a+b)/2,record=intervals.find(r=>mid>=r.startMm&&mid<r.endMm);
    const bay=bays.find(r=>mid>=r.startMm&&mid<r.endMm);
    const factor=bay?bay.factor:1;
    if(!(Number.isFinite(factor)&&factor>0)){errors.push('Invalid EI multiplier in interval '+(i)+'.');continue;}
    const fraction=x=>record?(x-record.startMm)/(record.endMm-record.startMm):0;
    const rc=sectionResult(record,base,assets,fraction(mid));
    const ra=record?.kind==='REDUCER'?sectionResult(record,base,assets,fraction(a)):rc;
    const rb=record?.kind==='REDUCER'?sectionResult(record,base,assets,fraction(b)):rc;
    if([ra,rc,rb].some(r=>!r.engineering)){errors.push('Section '+(record?record.index+1:'base')+': '+[ra,rc,rb].find(r=>!r.engineering).warnings.join(' '));continue;}
    const e=rc.engineering;
    // Linear D and wall yield quadratic annular areas; Simpson integrates weight
    // exactly over each taper cell. Constant EI/Z and uniform cell load are approximations.
    const weight=(ra.engineering.totalWeightNPerM+4*e.totalWeightNPerM+rb.engineering.totalWeightNPerM)/6;
    sections.push({id:'SEG'+i,recordIndex:record?.index??null,kind:record?.kind??'PIPE',startMm:a,endMm:b,factor,
      odMm:rc.row.odMm,wallMm:rc.row.thicknessMm,effectiveWallMm:e.effectiveWallMm,insulationMm:rc.row.insulationMm,
      startOdMm:ra.row.odMm,endOdMm:rb.row.odMm,sectionModulusMm3:e.sectionModulusMm3,EI_Nmm2:e.E*e.momentOfInertiaMm4*factor,
      weightNPerM:weight,forceN:weight*(b-a)/1000,allowableStressMPa:rc.constants.allowableStressNmm2,
      material:rc.input.material,sourceId:record?.endpointSourceIds?.filter(Boolean).join(' → ')||rc.row.sourceId||null,geometryBasis:record?.endpointSourceIds?'DB_ENDPOINTS':e.geometryBasis,calculation:rc,startCalculation:ra,endCalculation:rb});
  }
  if(intervals.some(r=>r.kind==='REDUCER'))notices.push('Concentric reducer: piecewise Euler–Bernoulli approximation, Simpson-integrated gravity mass; verify deflection/stress convergence by refining mesh. No local reducer SIF or shell stress.');
  if(bays.some(b=>b.factor!==1))notices.push('EI multipliers change stiffness only, not section modulus or weight. Enter actual section geometry for stress recovery.');
  return {sections,errors,notices};
}

const tag=v=>v&&typeof v==='object'&&own(v,'value')?v.value:v;
export function componentMassOptions(row){
  const options=[];
  const add=(key,value,basis)=>{const n=spanNumeric(tag(value));if(n>0&&basis==='SOURCE_VALUE')options.push({key,massKg:n});};
  add('weightKg',row.weightKg,row.weightKg?.basis??row.valueBasis?.weightKg);
  add('dimensions.weightKg',row.dimensions?.weightKg,row.dimensions?.weightKg?.basis??row.valueBasis?.weightKg);
  for(const [k,val] of Object.entries(row.weights??{}))if(/kg$/i.test(k))add('weights.'+k,val,val?.basis??row.valueBasis?.[k]);
  return options;
}
function sourceMass(record,assets){
  if(record.massSource!=='DB')return {mass:spanNumeric(record.massKg),source:'USER_ENTERED'};
  const rows=(assets.componentRows??[]).filter(r=>r.id===record.sourceId&&String(r.componentType).toUpperCase()===record.kind);
  const options=rows.map(componentMassOptions);
  const key=record.weightKey??(options[0]?.length===1?options[0][0].key:null);
  const values=options.map(opts=>opts.find(o=>o.key===key)?.massKg);
  if(!key||!values.length||values.some(x=>!(x>0)||x!==values[0]))return {mass:null,source:'UNAVAILABLE_OR_CONFLICTING'};
  return {mass:values[0],source:(rows[0].source??rows[0].id)+' · '+key};
}
export function buildComponentLoads(records,sections,endMm,assets={}){
  const errors=[],notices=[],loads=[],components=[],replacements=[];
  for(const [i,r] of (records??[]).entries()){
    const x=spanNumeric(r.chainageM),{mass,source}=sourceMass(r,assets),mode=r.massMode??'ADDITIONAL',kind=r.kind??'VALVE';
    if(!['VALVE','FLANGE','FITTING','OTHER'].includes(kind)||x===null||x<0||x*1000>endMm||!(mass>0)||!['ADDITIONAL','REPLACE'].includes(mode)){
      errors.push('Component '+(i+1)+': valid chainage, kind, mass and load ownership required.');continue;
    }
    let removedN=0;
    if(mode==='REPLACE'){
      const length=spanNumeric(r.lengthM),a=(x-length/2)*1000,b=(x+length/2)*1000;
      if(r.massSource==='DB'||!(length>0)||a<0||b>endMm||replacements.some(z=>a<z.b&&b>z.a)){errors.push('Component '+(i+1)+': replacement requires explicit gross operating mass and non-overlapping footprint inside pipe.');continue;}
      replacements.push({a,b});
      for(const s of sections){
        const lo=Math.max(a,s.startMm),hi=Math.min(b,s.endMm);
        if(hi<=lo)continue;
        const forceN=-s.weightNPerM*(hi-lo)/1000;
        loads.push({startMm:lo,endMm:hi,forceN,componentIndex:i,kind:'REMOVED_PIPE'});
        removedN-=forceN;
      }
      notices.push('Component '+(i+1)+': gross operating mass replaces distributed gravity over its footprint; beam stiffness remains assigned section stiffness.');
    }else if(r.massSource==='DB')notices.push('Component '+(i+1)+': catalogue component-only mass is added; contents/overlap adjustments must be entered explicitly.');
    const forceN=mass*9.81;
    loads.push({chainageMm:x*1000,forceN,componentIndex:i,kind,label:r.label||kind});
    components.push({index:i,kind,chainageMm:x*1000,massKg:mass,forceN,removedN,netForceN:forceN-removedN,source,mode,label:r.label||kind});
  }
  return {loads,components,errors,notices};
}
export function recoverSectionStress(model,result){
  const all=[];
  for(const el of result.memberResults??[]){
    const mid=(el.startMm+el.endMm)/2,s=model.sections.find(q=>mid>=q.startMm&&mid<q.endMm);
    if(!s||!(s.sectionModulusMm3>0))continue;
    for(const point of el.stations??[]){
      const stressMPa=point.momentNmm/s.sectionModulusMm3;
      all.push({...point,sectionId:s.id,stressMPa,allowableMPa:s.allowableStressMPa,utilization:Math.abs(stressMPa)/s.allowableStressMPa});
    }
  }
  const extreme=k=>all.length?all.reduce((a,b)=>Math.abs(b[k])>Math.abs(a[k])?b:a):null;
  return {stations:all,peakStress:extreme('stressMPa'),peakUtilization:extreme('utilization')};
}
export function recoverSupportBearing(model,support,reactionN){
  if(!Number.isFinite(reactionN))return null;
  const adjacent=model.sections.filter(s=>within(support.chainageMm,s.startMm,s.endMm));
  if(!adjacent.length)return null;
  const values=adjacent.map(s=>{const c=support.chainageMm===s.startMm?s.startCalculation:support.chainageMm===s.endMm?s.endCalculation:s.calculation;return {sectionId:s.id,stressMPa:supportBearingStressMPa(reactionN,c.row,c),allowableMPa:c.constants.allowableIndentationStressNmm2};});
  // At a diameter/material transition the contact-side geometry is not known.
  // Report both sides and use the worst utilization as an explicitly conservative screen.
  const worst=values.reduce((a,b)=>b.stressMPa/b.allowableMPa>a.stressMPa/a.allowableMPa?b:a);
  return {...worst,adjacent:values,transition:adjacent.length>1&&adjacent.some(s=>s.odMm!==adjacent[0].odMm||s.effectiveWallMm!==adjacent[0].effectiveWallMm)};
}
