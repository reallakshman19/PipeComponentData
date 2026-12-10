// Physical state screening, independent of edition-specific stress utilization.
// All output derives from achieved solver states; physical owner IDs are stable
// across direct physical integration and the reference frame mesh.
const finite=Number.isFinite,peak=rows=>rows.filter(r=>finite(r.value)).reduce((a,b)=>!a||b.value>a.value?b:a,null);
function sourcePeak(component,e,value,childPositionMm,side){
 const interval=component?.stations?.find(s=>s.childId===e.id);
 if(!interval||!finite(childPositionMm)||!(e.lengthMm>0))return {value,childId:e.id,childPositionMm,stationMm:null,side:null};
 const t=childPositionMm/e.lengthMm;
 return {value,childId:e.id,childPositionMm,stationMm:interval.startMm+(interval.endMm-interval.startMm)*(interval.reversed?1-t:t),side:interval.reversed?({LEFT:'RIGHT',RIGHT:'LEFT'}[side]??side):side};
}
function knownFluid(m){return m&&finite(m.fluidKg)&&m.fluidBasis!=='UNAVAILABLE'&&m.fluidBasis!=='CASE_VOLUME_UNAVAILABLE'&&!(m.inputIssues??[]).some(x=>x.startsWith('FLUID_'))?m.fluidKg:null;}
export function caseStateScreens(frame,geometry,definition={}){
 const category=definition.category??'OPERATING',r=frame?.results;
 if(!['OPERATING','HYDROTEST'].includes(category)||!r?.nodeResults)return null;
 const physical=!!r.memberResults,rows=Object.create(null);
 for(const source of geometry.segments??[]){
  const id=source.id,record=physical?r.memberResults[id]:null,component=r.componentResults?.[id];
  const elastic=physical?(record&&!record.recovery?.member?.rigid?[record]:[]):(component?.children??[id]).map(k=>r.elementResults?.[k]).filter(Boolean);
  const rigid=source.type==='RIGID'||source.meta?.rigid===true;
  const childIds=component?.children??r.componentMesh?.[id]?.children??[id];
  const children=physical?[record?.input?.mass]:childIds.map(k=>r.elementResults?.[k]?.mass??r.rigidResults?.[k]?.mass);
  const fluidParts=children.map(knownFluid),fluidKg=children.length&&fluidParts.every(finite)?fluidParts.reduce((s,v)=>s+v,0):null;
  const mechanical=peak(elastic.map(e=>physical?{value:e.nominalMaxEquivalentStressMPa,childId:id,stationMm:e.extrema?.quantities?.nominalEquivalentStressMPa?.max?.stationMm,side:e.extrema?.quantities?.nominalEquivalentStressMPa?.max?.side}:sourcePeak(component,e,e.nominalMaxEquivalentStressMPa,e.governingPositionMm,e.sectionRecovery?.governing?.side)));
  const pressures=elastic.map(e=>physical?e.input?.pressure:e.pressure);
  const combinedRows=elastic.map(e=>physical?{value:e.extrema?.quantities?.pressureCombinedVMMPa?.max?.value,childId:id,stationMm:e.extrema?.quantities?.pressureCombinedVMMPa?.max?.stationMm,side:e.extrema?.quantities?.pressureCombinedVMMPa?.max?.side}:sourcePeak(component,e,e.pressureCombinedPeak?.result?.governing?.vonMisesMPa,e.pressureCombinedPeak?.positionMm,e.pressureCombinedPeak?.side));
  const combined=combinedRows.length&&combinedRows.every(x=>finite(x.value))?peak(combinedRows):null;
  const zero=pressures.length>0&&pressures.every(p=>p?.internalMPa===0&&p?.externalMPa===0),family=rigid?'RIGID':source.meta?.arc?'ELBOW':String(source.type??'PIPE').toUpperCase();
  const pressurePeak=combined??(zero?mechanical:null);
  const warnings=[];
  if(rigid)warnings.push('Rigid component transfers loads; local body stress not computed.');
  else if(!pressurePeak)warnings.push('Combined pressure stress unavailable for this physical member; mechanical stress retained.');
  if(family!=='PIPE'&&!rigid)warnings.push('Local section screen only; fitting shell/junction stress not established.');
  if(!physical&&children.some(x=>!x))warnings.push('Source member child recovery incomplete; mass subtotal cannot establish complete fluid mass.');
  if(fluidKg===null)warnings.push('Fluid mass not fully established.');
  if(r.missingThermalMembers?.length)warnings.push('Requested thermal state unavailable; achieved mechanical state only.');
  if(category==='HYDROTEST'&&definition.settings?.fluidDensityOverrideKgM3==null)warnings.push('Hydrotest fluid density not explicitly overridden in this case; inherited mass basis shown.');
  rows[id]={id,category,family,nominalMechanicalVMMPa:mechanical?.value??null,nominalPressureCombinedVMMPa:pressurePeak?.value??null,mechanicalPeak:mechanical,pressurePeak,fluidKg,
   pressureStates:pressures.map(p=>p?{internalMPa:p.internalMPa,externalMPa:p.externalMPa,axialBasis:p.axialBasis,axialMembraneMPa:p.axialMembraneMPa}:null),
   basis:rigid?'RIGID_LOAD_TRANSFER_ONLY':family==='PIPE'?'NOMINAL_CIRCULAR_SECTION':'NOMINAL_LOCAL_SECTION_ONLY',status:rigid||warnings.length||frame.status!=='CALCULATED'?'PARTIAL':'CALCULATED',warnings,codeCompliance:'NOT_ASSESSED'};
 }
 return {category,rows,knownMassKg:r.totalMassKg??null,pressureBasis:'ACHIEVED_STATE',status:Object.keys(rows).length&&Object.values(rows).every(x=>x.status==='CALCULATED')?'CALCULATED':'PARTIAL'};
}
