import {integrateSectionWeight,contactSectionAt} from './sectionProperties.js';
import {ledgerInterval,replacementOwners} from './massLedger.js';
import {geometryAt,recoverTaperStations} from './sectionRecovery.js';
import {normalizeIdentities,identityNotice} from './physicalIdentity.js';
import {spanNumeric,sectionInput,resolveReducerEndpoints} from './sectionGeometryInput.js';
import {calculatePipeSpan} from './calculate.js';
import {resolveComponentStiffness} from './componentStiffness.js';
import {supportBearingStressMPa} from './engineeringBasis.js';

export {spanNumeric} from './sectionGeometryInput.js';
const own=(o,k)=>Object.hasOwn(o??{},k);
const within=(x,a,b)=>x>=a&&x<=b;
function sectionResult(record,base,assets,t=0){
  return record?calculatePipeSpan(sectionInput(record,base,t),base.constants,assets):base;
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
  const physical=normalizeIdentities(records,'section');
  if(physical.repairs.length)notices.push(identityNotice(physical.repairs));
  const resolvedRecords=resolveReducerEndpoints(physical.rows,assets,errors);
  const intervals=validateIntervals(resolvedRecords,endMm,errors);
  if(!base.engineering||!(endMm>0))return {sections,errors:[...errors,'Base pipe geometry and load basis are unavailable.'],notices};
  const componentRecords=normalizeIdentities(input.componentLoads??[],'component');
  if(componentRecords.repairs.length)notices.push(identityNotice(componentRecords.repairs));
  const stiffness=resolveComponentStiffness(componentRecords.rows,endMm);
  errors.push(...stiffness.errors);notices.push(...stiffness.notices);
  if(errors.length)return {sections,errors,notices};
  const cuts=new Set([0,endMm,...bays.flatMap(b=>[b.startMm,b.endMm]),...stiffness.zones.flatMap(z=>[z.startMm,z.endMm])]);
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
    const e=rc.engineering,componentZone=stiffness.zones.find(z=>mid>=z.startMm&&mid<z.endMm);
    // Linear D and wall yield quadratic annular areas; Simpson integrates weight
    // exactly over each taper cell. Midpoint EI is a display/reference value;
    // the solver receives the full serializable local EI and owner profiles.
    const section={id:'SEG'+i,physicalUid:record?.physicalUid??'BASE_PIPE',recordIndex:record?.index??null,kind:record?.kind??'PIPE',startMm:a,endMm:b,factor,
      odMm:rc.row.odMm,wallMm:rc.row.thicknessMm,effectiveWallMm:e.effectiveWallMm,insulationMm:rc.row.insulationMm,
      startOdMm:ra.row.odMm,endOdMm:rb.row.odMm,sectionModulusMm3:e.sectionModulusMm3,EI_Nmm2:componentZone?.EI_Nmm2??e.E*e.momentOfInertiaMm4*factor,
      stiffnessBasis:componentZone?'COMPONENT_USER_EI':'PIPE_SECTION',stiffnessSource:componentZone?.source??null,stiffnessComponentIndex:componentZone?.componentIndex??null,stiffnessComponentUid:componentZone?componentRecords.rows[componentZone.componentIndex]?.physicalUid??null:null,
      allowableStressMPa:rc.constants.allowableStressNmm2,
      material:rc.input.material,sourceId:record?.endpointSourceIds?.filter(Boolean).join(' → ')||rc.row.sourceId||null,geometryBasis:record?.endpointSourceIds?'DB_ENDPOINTS':e.geometryBasis,calculation:rc,startCalculation:ra,endCalculation:rb};
    section.forceN=integrateSectionWeight(section,a,b);section.weightNPerM=section.forceN*1000/(b-a);sections.push(section);
  }
  if(intervals.some(r=>r.kind==='REDUCER'))notices.push('Concentric reducer: equilibrium-based Euler–Bernoulli bending with integrated local stiffness and spatial gravity/mass; modal mesh convergence remains advisory. Stress is nominal at local taper stations, not a reducer SIF or shell stress.');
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
  for(const [i,r] of normalizeIdentities(records??[],'component').rows.entries()){
    const x=spanNumeric(r.chainageM),{mass,source}=sourceMass(r,assets),mode=r.massMode??'ADDITIONAL',kind=r.kind??'VALVE';
    if(!['VALVE','FLANGE','FITTING','OTHER'].includes(kind)||x===null||x<0||x*1000>endMm||!(mass>0)||!['ADDITIONAL','REPLACE'].includes(mode)){
      errors.push('Component '+(i+1)+': valid chainage, kind, mass and load ownership required.');continue;
    }
    let removedN=0,removedByOwner={},ownership=null;
    if(mode==='REPLACE'){
      const length=spanNumeric(r.lengthM),a=(x-length/2)*1000,b=(x+length/2)*1000;
      if(r.massSource==='DB'||!(length>0)||a<0||b>endMm||replacements.some(z=>a<z.b&&b>z.a)){errors.push('Component '+(i+1)+': replacement requires explicit gross operating mass and non-overlapping footprint inside pipe.');continue;}
      replacements.push({a,b});
      ownership=replacementOwners(r);
      let covered=0;
      for(const s of sections){
        const lo=Math.max(a,s.startMm),hi=Math.min(b,s.endMm);
        if(hi<=lo)continue;
        const removed=ledgerInterval(s,lo,hi,ownership.owners,-1);
        loads.push({...removed,componentIndex:i,componentUid:r.physicalUid,kind:'REMOVED_PIPE',massOwnership:'REMOVED_PIPE_MASS'});
        for(const e of removed.ownerProfiles)removedByOwner[e.owner]=(removedByOwner[e.owner]??0)-e.forceN;
        removedN-=removed.forceN;covered+=hi-lo;
      }
      if(Math.abs(covered-(b-a))>1e-6){removedN=null;errors.push('Component '+(i+1)+': removed pipe gravity unavailable; gross mass retained.');}
      if(ownership.unresolved.length)notices.push('Component '+(i+1)+': legacy optional mass ownership is unconfirmed. Insulation and additional weight are retained where not explicitly replaced. Confirm both controls in Components; results are provisional.');
      notices.push('Component '+(i+1)+': gross case mass replaces the declared owners over its footprint; beam stiffness remains assigned section stiffness.');
    }else if(r.massSource==='DB')notices.push('Component '+(i+1)+': catalogue component-only mass is added; contents/overlap adjustments must be entered explicitly.');
    const forceN=mass*9.81;
    loads.push({chainageMm:x*1000,forceN,massKg:mass,massOwnership:mode==='REPLACE'?'GROSS_REPLACEMENT_COMPONENT':'ATTACHED_COMPONENT',componentIndex:i,componentUid:r.physicalUid,physicalUid:r.physicalUid,kind,label:r.label||kind});
    components.push({index:i,physicalUid:r.physicalUid,kind,chainageMm:x*1000,massKg:mass,forceN,removedN,netForceN:removedN===null?null:forceN-removedN,source,mode,ownership,removedByOwner,label:r.label||kind});
  }
  return {loads,components,errors,notices};
}
export function recoverSectionStress(model,result){
  const all=[];
  for(const el of result.memberResults??[]){
    const mid=(el.startMm+el.endMm)/2,s=model.sections.find(q=>mid>=q.startMm&&mid<q.endMm);
    if(!s||!(s.sectionModulusMm3>0))continue;
    for(const point of [...(el.stations??[]),...recoverTaperStations(s,el)]){
      const z=s.kind==='REDUCER'?geometryAt(s,point.chainageMm).Z_mm3:s.sectionModulusMm3;
      const stressMPa=point.momentNmm/z;
      all.push({...point,sectionId:s.id,physicalUid:s.physicalUid,stressMPa,stressBasis:s.stiffnessBasis==='COMPONENT_USER_EI'?'NOMINAL_PIPE_SCREEN':'PIPE_SECTION',allowableMPa:s.allowableStressMPa,utilization:Math.abs(stressMPa)/s.allowableStressMPa});
    }
  }
  const extreme=k=>all.length?all.reduce((a,b)=>Math.abs(b[k])>Math.abs(a[k])?b:a):null;
  return {stations:all,peakStress:extreme('stressMPa'),peakUtilization:extreme('utilization')};
}
export function recoverSupportBearing(model,support,reactionN){
  if(!Number.isFinite(reactionN))return null;
  const adjacent=model.sections.filter(s=>within(support.chainageMm,s.startMm,s.endMm));
  if(!adjacent.length)return null;
  const specified=['bearingLengthMm','bearingWidthMm','bearingAllowableMPa'].filter(k=>support[k]!=null);
  if(specified.some(k=>!(Number.isFinite(support[k])&&support[k]>0)))return {stressMPa:null,allowableMPa:null,utilization:null,warning:'Enter positive support-specific bearing dimensions and allowable stress.'};
  const values=adjacent.map(s=>{const c=contactSectionAt(s,support.chainageMm);
    const lengthMm=support.bearingLengthMm??c.constants.bearingLengthMm,widthMm=support.bearingWidthMm??c.constants.bearingBaseMmFor42In*c.row.odMm/c.constants.bearingBaseOdMm;
    const allowableMPa=support.bearingAllowableMPa??c.constants.allowableIndentationStressNmm2,stressMPa=supportBearingStressMPa(reactionN,c.row,c,{lengthMm,widthMm});
    return {sectionId:s.id,odMm:c.row.odMm,wallMm:c.row.thicknessMm,effectiveWallMm:c.engineering.effectiveWallMm,stressMPa,allowableMPa,utilization:Number.isFinite(stressMPa)&&allowableMPa>0?stressMPa/allowableMPa:null,lengthMm,widthMm,lengthBasis:support.bearingLengthMm!=null?'SUPPORT':'SECTION_REFERENCE',widthBasis:support.bearingWidthMm!=null?'SUPPORT':'OD_SCALED_REFERENCE',allowableBasis:support.bearingAllowableMPa!=null?'SUPPORT':'SECTION_REFERENCE'};});
  // At a diameter/material transition the contact-side geometry is not known.
  // Report both sides and use the worst utilization as an explicitly conservative screen.
  const valid=values.filter(v=>Number.isFinite(v.utilization));
  if(!valid.length)return {stressMPa:null,allowableMPa:null,utilization:null,adjacent:values,warning:'Bearing estimate unavailable for the declared contact.'};
  const worst=valid.reduce((a,b)=>b.utilization>a.utilization?b:a);
  return {...worst,adjacent:values,transition:values.length>1&&values.some(s=>Math.abs(s.odMm-values[0].odMm)>1e-8||Math.abs(s.effectiveWallMm-values[0].effectiveWallMm)>1e-8)};
}
