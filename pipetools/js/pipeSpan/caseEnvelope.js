import {memberStationIdentity} from './sectionRecovery.js';
import {distributedLoadCoverage,GRAVITY_DEPENDENT_RESPONSES} from './loadCoverage.js';
// Signed extrema retain the station and case that actually generated them.
export const ENVELOPE_FIELDS=[
 ['positiveMoment','Positive bending moment','N·mm','max'],['negativeMoment','Negative bending moment','N·mm','min'],
 ['downwardDisplacement','Downward displacement','mm','min'],['upwardDisplacement','Upward displacement','mm','max'],
 ['compressionReaction','Upward support reaction','N','max'],['tensionReaction','Downward support reaction','N','min'],
 ['rotationReaction','Absolute restraint moment','N·mm','abs'],['axialReaction','Absolute axial restraint force','N','abs'],
 ['bendingUtilization','Bending utilization','ratio','max'],['combinedStress','Combined normal stress magnitude','MPa','max'],
 ['bearingUtilization','Bearing utilization','ratio','max']
];
const finite=x=>Number.isFinite(x);
function extreme(points,key,mode,sign=0){
 const values=points.filter(x=>finite(x[key]));
 // Scale roundoff suppression to the solved response, not an engineering acceptance tolerance.
 const scale=values.reduce((m,x)=>Math.max(m,Math.abs(x[key])),0),roundoff=64*Number.EPSILON*scale;
 const valid=values.filter(x=>!sign||sign*x[key]>roundoff);
 if(!valid.length)return null;
 const score=x=>mode==='abs'?Math.abs(x[key]):mode==='min'?-x[key]:x[key];
 const p=valid.reduce((a,b)=>score(b)>score(a)?b:a);
 return {value:p[key],chainageMm:p.chainageMm??null,sectionId:p.sectionId??null,supportId:p.siteId??null,supportUid:p.supportUid??null,physicalUid:p.physicalUid??null,side:p.side??null,memberStartMm:p.memberStartMm??null,memberEndMm:p.memberEndMm??null};
}
export function caseResponse(a){
 const {result:r,stress,supports,thermal}=a;
 const stations=r.status==='CALCULATED'?(r.memberResults??[]).flatMap(e=>{
  const mid=(e.startMm+e.endMm)/2,s=a.model?.sections?.find(s=>mid>=s.startMm&&mid<s.endMm);
  return (e.stations??[]).map(p=>({...p,...memberStationIdentity(s,e,p.chainageMm)}));
 }):[];
 const valid=r.status==='CALCULATED'?supports:[];
 const contact=valid.filter(s=>finite(s.bearing?.utilization)).map(s=>({...s,bearingUtilization:s.bearing.utilization,sectionId:s.bearing.sectionId}));
 return {positiveMoment:extreme(stations,'momentNmm','max',1),negativeMoment:extreme(stations,'momentNmm','min',-1),
 downwardDisplacement:extreme(stations,'displacementMm','min',-1),upwardDisplacement:extreme(stations,'displacementMm','max',1),
 compressionReaction:extreme(valid,'reactionN','max',1),tensionReaction:extreme(valid,'reactionN','min',-1),
 rotationReaction:extreme(valid.filter(s=>s.fixedRotation),'rotationReactionNmm','abs'),axialReaction:extreme(supports.filter(s=>s.axialFixed),'axialReactionN','abs'),
 bendingUtilization:extreme(r.status==='CALCULATED'?(stress.stations??[]):[],'utilization','max'),
 combinedStress:thermal.peakCombined?extreme([thermal.peakCombined],'absoluteMPa','max'):null,
 bearingUtilization:extreme(contact,'bearingUtilization','max')};
}
// Null signed extrema can be valid absence; missing applicable quantities are unknown.
export function caseResponseCoverage(a){
 const {result:r,stress,supports,thermal}=a;
 const solved=r.status==='CALCULATED',unknown='UNKNOWN',known='CALCULATED',na='NOT_APPLICABLE';
 const coverage=Object.fromEntries(ENVELOPE_FIELDS.map(([key])=>[key,solved?known:unknown]));
 const contact=supports.filter(s=>Number.isFinite(s.reactionN)&&s.reactionN>0);
 coverage.bearingUtilization=!solved?unknown:!contact.length?na:contact.some(s=>!finite(s.bearing?.utilization)||s.bearing?.adjacent?.some(x=>!finite(x.utilization)))?unknown:known;
 coverage.rotationReaction=!supports.some(s=>s.fixedRotation)?na:solved?known:unknown;
 coverage.axialReaction=thermal.status==='OFF'||!supports.some(s=>s.axialFixed)?na:thermal.status==='CALCULATED'?known:unknown;
 coverage.combinedStress=thermal.status==='OFF'?na:thermal.status==='CALCULATED'&&finite(thermal.peakCombined?.absoluteMPa)?known:unknown;
 coverage.bendingUtilization=solved&&stress.stations?.length&&stress.stations.every(s=>finite(s.utilization))?known:unknown;
 if(solved&&distributedLoadCoverage(a.model).status==='PARTIAL')for(const key of GRAVITY_DEPENDENT_RESPONSES)if(coverage[key]==='CALCULATED'||(key==='bearingUtilization'&&coverage[key]==='NOT_APPLICABLE'))coverage[key]='PARTIAL';
 return coverage;
}
export function gravityCaseEnvelope(cases=[]){
 const unavailableCases=cases.filter(c=>c.status!=='CALCULATED').map(c=>c.name);
 const thermalUnavailableCases=cases.filter(c=>c.thermalStatus==='UNDEFINED').map(c=>c.name);
 const governing=ENVELOPE_FIELDS.map(([key,label,unit,mode])=>{
   const rows=cases.filter(c=>c.response?.[key]&&finite(c.response[key].value)).map(c=>({case:c.name,...c.response[key]}));
   const score=x=>mode==='abs'?Math.abs(x.value):mode==='min'?-x.value:x.value;
   const coverage=cases.map(c=>({case:c.name,status:c.responseCoverage?.[key]??(c.status!=='CALCULATED'?'UNKNOWN':c.response?.[key]?'CALCULATED':key==='bearingUtilization'?'UNKNOWN':'NOT_APPLICABLE')}));
   const unknownCases=coverage.filter(x=>x.status==='UNKNOWN'||x.status==='PARTIAL').map(x=>x.case);
   return {key,label,unit,coverage,unknownCases,status:unknownCases.length?'PARTIAL':coverage.every(x=>x.status==='NOT_APPLICABLE')?'NOT_APPLICABLE':'AVAILABLE',governing:rows.length?rows.reduce((a,b)=>score(b)>score(a)?b:a):null};
 });
 return {status:!cases.length?'UNAVAILABLE':unavailableCases.length||thermalUnavailableCases.length||governing.some(g=>g.status==='PARTIAL')?'PARTIAL':'AVAILABLE',unavailableCases,thermalUnavailableCases,governing,
 liftOff:cases.flatMap(c=>(c.releasedSiteIds??[]).map(siteId=>({case:c.name,siteId,supportUid:c.supports?.find(s=>s.siteId===siteId)?.supportUid??null,chainageMm:c.supports?.find(s=>s.siteId===siteId)?.chainageMm??null})))};
}
