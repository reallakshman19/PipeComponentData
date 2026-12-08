import {solveSpatialFrameKernel} from '../frame/solveSpatialFrame.js';
import {settingsFor} from '../frame/loadCases.js';
import {clearanceModel,minimumClearance} from './clearance.js';
const finite=Number.isFinite;
function cross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
export function transferRackReactions(model,frame,lineId,groups={}){
 for(const n of model.nodes){
  const id=n.meta?.rackGroup,r=frame.results.nodeResults[n.id]?.reaction;
  if(!id||!r)continue;
  const g=groups[id]??={id,stationMm:n.x,elevationMm:n.z,forceN:[0,0,0],momentNmm:[0,0,0],pipeOnRackForceN:[0,0,0],pipeOnRackMomentNmm:[0,0,0],contributors:[]};
  const shift=cross([n.x-g.stationMm,n.y,n.z-g.elevationMm],r.slice(0,3));
  for(let i=0;i<3;i++){g.forceN[i]+=r[i];g.momentNmm[i]+=r[i+3]+shift[i];g.pipeOnRackForceN[i]-=r[i];g.pipeOnRackMomentNmm[i]-=r[i+3]+shift[i];}
  g.contributors.push({lineId,nodeId:n.id,x_mm:n.x,y_mm:n.y,z_mm:n.z,reaction:r});
 }
 return groups;
}
export function solveRackCaseSet(geometries,baseSettings,cases=[],opts={}){
 const results={},warnings=[],ids=Object.keys(geometries),samples=opts.clearanceSubdivisions??8;
 if(!Number.isInteger(samples)||samples<1||samples>64)throw Error('Clearance subdivisions must be 1–64.');
 for(const c of cases){
  if(!c?.id||Object.hasOwn(results,c.id)){warnings.push('Missing or duplicate rack case ID.');continue;}
  const frames={},groups={},failedLines=[],lineSummary={},envelopes={},caseWarnings=[];
  for(const id of ids){
   const model=geometries[id];
   try{
    const global=settingsFor(baseSettings,c),local=settingsFor(global,c.lineOverrides?.[id]??{});
    if(local.accelerationMmS2){const base=baseSettings.accelerationMmS2??[0,0,-9806.65];local.accelerationMmS2=local.accelerationMmS2.map((v,i)=>v??base[i]);}
    const frame=solveSpatialFrameKernel(model,local);
    frames[id]=frame;transferRackReactions(model,frame,id,groups);
    caseWarnings.push(...frame.warnings.map(w=>id+': '+w));
    const components=Object.values(frame.results.componentResults??{}).filter(x=>finite(x.nominalMaxEquivalentStressMPa));
    const peak=components.length?Math.max(...components.map(x=>x.nominalMaxEquivalentStressMPa)):null;
    lineSummary[id]={status:frame.status,massKg:frame.results.totalMassKg,peakNominalStressMPa:peak,firstFrequencyHz:frame.results.modal?.modes?.[0]?.frequencyHz??null};
    if(frame.status==='CALCULATED')envelopes[id]=clearanceModel(model,frame,samples);
   }catch(e){failedLines.push(id);caseWarnings.push(id+': '+e.message);}
  }
  const pairs=[];
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
   const a=ids[i],b=ids[j],hit=envelopes[a]&&envelopes[b]?minimumClearance(envelopes[a],envelopes[b]):null;
   pairs.push({a,b,minimumClearanceMm:hit?.clearanceMm??null,criticalSegments:hit?.criticalSegments??null});
  }
  const status=!Object.keys(frames).length?'UNDEFINED':failedLines.length||Object.values(frames).some(f=>f.status!=='CALCULATED')?'PARTIAL':'CALCULATED';
  results[c.id]={id:c.id,category:c.category??'OPERATING',status,frames,supportGroups:groups,lineSummary,clearancePairs:pairs,failedLines,totalMassKg:Object.values(lineSummary).reduce((s,x)=>s+x.massKg,0),warnings:[...new Set(caseWarnings)]};
 }
 const supportEnvelope={},clearanceEnvelope={};
 for(const c of Object.values(results)){
  for(const g of Object.values(c.supportGroups)){
   const r=supportEnvelope[g.id]??={id:g.id,force:Array(3).fill(null),moment:Array(3).fill(null)};
   for(const [k,v] of [['force',g.pipeOnRackForceN],['moment',g.pipeOnRackMomentNmm]])for(let i=0;i<3;i++)if(r[k][i]===null||Math.abs(v[i])>Math.abs(r[k][i].value))r[k][i]={value:v[i],caseId:c.id};
  }
  for(const p of c.clearancePairs)if(finite(p.minimumClearanceMm)){const key=JSON.stringify([p.a,p.b]),old=clearanceEnvelope[key];if(!old||p.minimumClearanceMm<old.minimumClearanceMm)clearanceEnvelope[key]={...p,caseId:c.id};}
 }
 return {cases:results,supportEnvelope,clearanceEnvelope:Object.values(clearanceEnvelope),warnings:[...warnings,'Case envelopes are component-wise extrema, not simultaneous resultant vectors. Rack lines are solved separately; structural steel flexibility and pipe-to-pipe contact are not coupled.']};
}
