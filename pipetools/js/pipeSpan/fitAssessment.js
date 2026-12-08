import {homogeneousFitDensity} from './processDensity.js';
import {fitSupportClass} from './fitScreening.js';
const positive=x=>Number.isFinite(x)&&x>0;
const numeric=x=>x==null||x===''?null:Number.isFinite(Number(x))?Number(x):null;
const density=s=>s?.calculation?.engineering?.fluidDensityKgM3;
const area=s=>Math.PI*((s.odMm-2*s.wallMm)/1000)**2/4;
// Finite elastic contacts do not establish rigid restraint. Gravity-plane screening only.
export function resolveFitZones(model,result,settings={}){
 const active=model.supports.filter(s=>!result.releasedSiteIds?.includes(s.siteId));
 const rigid=active.filter(s=>s.stiffnessNPerMm==null);
 const bounds=[...new Set([0,...rigid.map(s=>s.chainageMm),model.endMm])].sort((a,b)=>a-b);
 const zones=bounds.slice(1).map((end,i)=>{
   const start=bounds[i],left=rigid.find(s=>s.chainageMm===start),right=rigid.find(s=>s.chainageMm===end);
   return {id:'FIT-Z'+(i+1),startMm:start,endMm:end,spanM:(end-start)/1000,
     leftSupportUid:left?.supportUid??left?.siteId??null,rightSupportUid:right?.supportUid??right?.siteId??null,
     elasticSupportIds:active.filter(s=>s.stiffnessNPerMm!=null&&s.chainageMm>=start&&s.chainageMm<=end).map(s=>s.supportUid??s.siteId),bracketed:!!left&&!!right};
 }).filter(z=>positive(z.spanM));
 const longest=zones.reduce((m,z)=>Math.max(m,z.spanM),0);
 // Standard main-line screen uses the longest effective span. Local zones are an
 // explicit engineering assumption, not automatic permission to reduce line LOF.
 const wholeLine=settings.assessmentBasis!=='LOCAL_ZONE',unbracketed=zones.some(z=>!z.bracketed);
 return zones.map(z=>({...z,assessmentSpanM:wholeLine?longest:z.spanM,basis:wholeLine?'WHOLE_LINE':'LOCAL_ZONE',
   longestEffectiveSpanM:longest,wholeLineUnbracketed:wholeLine&&unbracketed,localShorter:!wholeLine&&z.spanM<longest}));
}
export function zoneClass(zone,section,settings={}){
 const nominal=fitSupportClass(section.odMm,zone.assessmentSpanM).category;
 const unbracketed=!zone.bracketed||zone.wholeLineUnbracketed;
 const provisional=unbracketed||zone.localShorter||zone.elasticSupportIds.length>0,automatic=unbracketed?'FLEXIBLE':nominal;
 const entered=settings.supportClass&&settings.supportClass!=='AUTO'?settings.supportClass:null;
 return {category:entered??automatic,nominal,automatic,provisional,
   warnings:[...(unbracketed?['Unbracketed length: flexible screening estimate; confirm effective restraints.']:[]),
     ...(zone.localShorter?['Local assessment is shorter than the longest effective span; verify independent support arrangement before using reduced LOF.']:[]),
     ...(zone.elasticSupportIds.length?['Elastic contacts are not treated as rigid FIT span boundaries; review effective support arrangement.']:[]),
     ...(entered&&entered!==automatic?['Entered class differs from provisional gravity-plane classification.']:[])]};
}
export function resolveFitFlow(settings,sections){
 const basis=settings.flowBasis||'VELOCITY',warnings=[];
 if(settings.phase==='MULTIPHASE'){
   const mixtureDensity=homogeneousFitDensity(settings);
   return {settings:{...settings,flowBasis:basis},basis:'PHASE_MASS_FLOW',mixtureDensity,warnings};
 }
 if(basis==='MASS_FLOW')return {settings:{...settings,flowBasis:basis},basis,warnings};
 if(basis==='LOCAL_VELOCITY'){
   warnings.push('Uniform entered local velocity is an independent screening assumption; mass continuity is not enforced.');
   return {settings:{...settings,flowBasis:'VELOCITY'},basis,warnings};
 }
 const referenceM=numeric(settings.velocityReferenceM);
 const x=referenceM===null?sections[0]?.startMm:referenceM*1000;
 const reference=sections.find(s=>x>=s.startMm&&x<s.endMm)??(x===sections.at(-1)?.endMm?sections.at(-1):null);
 const v=numeric(settings.velocityMps),rho=density(reference);
 const fraction=reference?(x-reference.startMm)/(reference.endMm-reference.startMm):0;
 const start=reference?.startCalculation?.row,end=reference?.endCalculation?.row;
 const geometry=start&&end?{odMm:start.odMm+(end.odMm-start.odMm)*fraction,wallMm:start.thicknessMm+(end.thicknessMm-start.thicknessMm)*fraction}:reference;
 const a=geometry?area(geometry):null;
 if(!reference||!positive(rho)||!positive(a)||v===null||v<0){
   if(v!==null)warnings.push('Velocity reference requires a valid section, density and nonnegative velocity.');
   return {settings:{...settings,flowBasis:'MASS_FLOW',massFlowKgHr:null},basis:'REFERENCE_VELOCITY',referenceM:x==null?null:x/1000,warnings};
 }
 const massFlowKgHr=v*rho*a*3600;
 return {settings:{...settings,flowBasis:'MASS_FLOW',massFlowKgHr},basis:'REFERENCE_VELOCITY',
   referenceM:x/1000,referenceSectionId:reference.id,referenceVelocityMps:v,massFlowKgHr,warnings};
}
export function resolveFitFrequency(settings,frequency,zones){
 if(settings.frequencyBasis==='ENTERED'){
   const value=numeric(settings.representativeFrequencyHz);
   return {value:positive(value)?value:null,basis:'USER_ENTERED',source:'User-declared representative frequency'};
 }
 if(settings.frequencyBasis==='GLOBAL_F1'){
   return {value:frequency.modes[0]?.frequencyHz??null,basis:'USER_SELECTED_GLOBAL_F1',source:'User selected gravity-plane global mode 1',
     warning:zones.length>1?'Global mode selected for multiple zones; confirm mode participation and applicability in each zone.':null};
 }
 return {value:null,basis:'STANDARD_ONLY',source:'No representative advanced-screening frequency selected'};
}
export function intersectFitSections(sections,zones){
 return sections.flatMap(s=>zones.filter(z=>s.startMm<z.endMm&&s.endMm>z.startMm).map(z=>({
   section:s,zone:z,startMm:Math.max(s.startMm,z.startMm),endMm:Math.min(s.endMm,z.endMm)
 })));
}

// The selected advanced correlation may apply to only part of the line. Preserve
// all standard rows and take the maximum of the individually applicable results.
export function summarizeFitRows(rows){
 const calculated=rows.filter(x=>x.status==='CALCULATED'&&Number.isFinite(x.lof));
 const max=(items,key)=>items.length?items.reduce((a,b)=>b[key]>a[key]?b:a):null;
 const refined=calculated.filter(x=>Number.isFinite(x.refinedLof));
 const applied=calculated.map(s=>({...s,appliedLof:Number.isFinite(s.refinedLof)?s.refinedLof:s.lof,appliedLofBasis:Number.isFinite(s.refinedLof)?'ADVANCED':'STANDARD'}));
 return {governing:max(calculated,'lof'),governingRefined:max(refined,'refinedLof'),governingApplied:max(applied,'appliedLof'),coverage:{totalRows:rows.length,calculatedRows:calculated.length,refinedRows:refined.length,standardRows:calculated.length-refined.length},status:!calculated.length?'UNDEFINED':calculated.length===rows.length?'CALCULATED':'PARTIAL'};
}
