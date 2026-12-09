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
 return {value:p[key],chainageMm:p.chainageMm??null,sectionId:p.sectionId??null,supportId:p.siteId??null,supportUid:p.supportUid??null};
}
export function caseResponse(a){
 const {result:r,stress,supports,thermal}=a;
 const stations=r.status==='CALCULATED'?(r.memberResults??[]).flatMap(e=>e.stations??[]):[];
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
export function gravityCaseEnvelope(cases=[]){
 const unavailableCases=cases.filter(c=>c.status!=='CALCULATED').map(c=>c.name);
 const thermalUnavailableCases=cases.filter(c=>c.thermalStatus==='UNDEFINED').map(c=>c.name);
 const governing=ENVELOPE_FIELDS.map(([key,label,unit,mode])=>{
   const rows=cases.filter(c=>c.response?.[key]&&finite(c.response[key].value)).map(c=>({case:c.name,...c.response[key]}));
   const score=x=>mode==='abs'?Math.abs(x.value):mode==='min'?-x.value:x.value;
   return {key,label,unit,governing:rows.length?rows.reduce((a,b)=>score(b)>score(a)?b:a):null};
 });
 return {status:!cases.length?'UNAVAILABLE':unavailableCases.length||thermalUnavailableCases.length?'PARTIAL':'AVAILABLE',unavailableCases,thermalUnavailableCases,governing,
 liftOff:cases.flatMap(c=>(c.releasedSiteIds??[]).map(siteId=>({case:c.name,siteId,supportUid:c.supports?.find(s=>s.siteId===siteId)?.supportUid??null,chainageMm:c.supports?.find(s=>s.siteId===siteId)?.chainageMm??null})))};
}
