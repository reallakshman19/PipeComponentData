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
 return Object.entries(r.componentResults??r.elementResults??{}).map(([id,m])=>({id,lengthMm:m.lengthMm,coverage:m.stationCoverage??[],sections:m.sectionRecovery?.sections??[],governingPositionMm:m.governingPositionMm??null})).filter(m=>m.sections.length);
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
