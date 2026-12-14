import {physicalRecoveryBasis,sectionAt} from '../flexibility/recovery.js';
import {forceKeys,sectionForceIntervals,evaluatePolynomial} from './sectionForcePolynomials.js';
// Source-station recovery already accounts for computational subdivisions and local axes.
// Do not extrapolate section forces through rigid or unavailable intervals.
const finite=Number.isFinite;
export const stationQuantities=[
 ['axialN','Axial force','N'],['shearYN','Local shear Y','N'],['shearZN','Local shear Z','N'],
 ['torsionNmm','Torsion','N·mm'],['bendingYNmm','Local moment Y','N·mm'],['bendingZNmm','Local moment Z','N·mm'],
 ['nominalEquivalentStressMPa','Nominal stress','MPa'],['intensifiedEquivalentStressMPa','Intensified stress','MPa']];
export function stationMembers(frame){
 const r=frame?.results??{};
 if(r.memberResults)return Object.entries(r.memberResults).map(([id,m])=>({id,lengthMm:m.lengthMm,coverage:[],sections:m.stations.map(s=>({...s,positionMm:s.stationMm,nominalEquivalentStressMPa:s.nominalEquivalentStressMPa})),governingPositionMm:null}));
 return Object.entries(r.componentResults??r.elementResults??{}).map(([id,m])=>{
  const coverage=m.stationCoverage??[];
  const spans=coverage.length?coverage:(r.elementResults?.[id]?.recoveryInput?[{childId:id,startMm:0,endMm:m.lengthMm,reversed:false,status:'RECOVERED_ELASTIC'}]:[]);
  const recovery=spans.filter(c=>c.status==='RECOVERED_ELASTIC').flatMap(c=>{
   const e=r.elementResults?.[c.childId];
   return e?.curveRecord?[{...c,curveRecord:e.curveRecord}]:e?.recoveryInput?[{...c,input:e.recoveryInput,localAxes:e.localAxes}]:[];
  });
  return {id,lengthMm:m.lengthMm,coverage,recovery,sections:m.sectionRecovery?.sections??[],governingPositionMm:m.governingPositionMm??null};
 }).filter(m=>m.sections.length);
}
export function stationSeries(member,key){
 if(!stationQuantities.some(q=>q[0]===key))return [];
 const groups=new Map();
 for(const row of member?.sections??[]){
  if(!finite(row.positionMm))continue;
  const id=row.childId??member.id;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(row);
 }
 const series=[];
 for(const [childId,rows] of groups){
  let interval=null;
  for(const row of rows.sort((a,b)=>a.positionMm-b.positionMm)){
   if(!finite(row[key])){interval=null;continue;}
   if(!interval){interval={childId,points:[]};series.push(interval);}
   interval.points.push({positionMm:row.positionMm,value:row[key],side:row.side,localAxes:row.localAxes??null});
  }
 }
 return series;
}
export function nodalMotion(frame,geometry,exclude=[]){
 return (geometry?.nodes??[]).filter(n=>!exclude.includes(n.id)).flatMap(n=>{const nr=frame?.results?.nodeResults?.[n.id],d=nr?.displacement?.length===3&&nr.rotation?.length===3?[...nr.displacement,...nr.rotation]:nr?.displacement;return Array.isArray(d)&&d.length===6&&d.every(finite)?[{nodeId:n.id,pointMm:[n.x,n.y,n.z],translationMm:d.slice(0,3),rotationRad:d.slice(3)}]:[];});
}

// Lazy plot-only recovery: preserve exact original extrema/table; never bridge child or load discontinuities.
export function stationPlotSeries(member,key,subdivisions){
 const recovered=stationSeries(member,key);
 if(!forceKeys.includes(key)||!Number.isInteger(subdivisions)||subdivisions<1||subdivisions>256)return {series:recovered,basis:'RECOVERED_STATIONS_ONLY'};
 const dense=[],covered=new Set();
 for(const span of member?.recovery??[]){
  try{
   const length=span.endMm-span.startMm;
   if(span.curveRecord){const b=physicalRecoveryBasis(span.curveRecord);if(b&&length>0){const points=Array.from({length:subdivisions+1},(_,i)=>{const t=i/subdivisions,p=sectionAt(b.el,b.w,b.el.path.L*t);return {positionMm:span.startMm+length*(span.reversed?1-t:t),value:p[key],side:i===0?'RIGHT':i===subdivisions?'LEFT':'INTERIOR',localAxes:p.localAxes};}).sort((a,b)=>a.positionMm-b.positionMm);dense.push({childId:span.childId,points});covered.add(span.childId);}continue;}
   const intervals=sectionForceIntervals(span.input);
   if(!(length>0))continue;
   const runs=intervals.map(({lo,hi,coefficients})=>{
    const points=Array.from({length:subdivisions+1},(_,i)=>{
     const t=i===subdivisions?hi:lo+(hi-lo)*i/subdivisions;
     const side=i===0?'RIGHT':i===subdivisions?'LEFT':'INTERIOR';
     return {positionMm:span.startMm+length*(span.reversed?1-t:t),value:evaluatePolynomial(coefficients[key],t),side:span.reversed?({LEFT:'RIGHT',RIGHT:'LEFT'}[side]??side):side,localAxes:span.localAxes};
    }).sort((a,b)=>a.positionMm-b.positionMm);
    return {childId:span.childId,points};
   });
   dense.push(...runs);covered.add(span.childId);
  }catch{} // Legacy/incomplete recovery remains visible as recovered stations.
 }
 const fallback=recovered.filter(s=>!covered.has(s.childId));
 return {series:[...dense,...fallback].sort((a,b)=>a.points[0].positionMm-b.points[0].positionMm),basis:!dense.length?'RECOVERED_STATIONS_ONLY':fallback.length?'MIXED_RECOVERY':member.recovery?.some(x=>x.curveRecord)?'EVALUATED_PHYSICAL_CENTRELINE':'EVALUATED_RECOVERY_POLYNOMIAL'};
}
