// Linear translational compatibility at explicitly mapped shared rack DOFs.
// Reuse the selected physical line kernel; only the small condensed rack
// interface is solved here. No extra pipe model, artificial restraints or loads.
import {solveCommonStatic} from '../flexibility/staticDispatch.js';
import {solveDenseScaled} from '../frame/sparseLdl.js';
import {modelRestraint} from '../frame/supportPresets.js';
import {resolveContactSpecs} from '../frame/contactSpecs.js';
import {rackStiffnessMatrix} from './rackStiffnessMatrix.js';
const axes=['x','y','z'],finite=Number.isFinite;
const key=(group,axis)=>JSON.stringify([String(group),axis]);
export function parseRackCoupling(text){
 if(text==null||typeof text==='string'&&!text.trim())return [];
 const rows=typeof text==='string'?JSON.parse(text):text;
 if(!Array.isArray(rows))throw Error('Shared support definitions must be an array.');
 const seen=new Set();
 const parsed=rows.map(r=>{
  if(!r||typeof r.groupId!=='string'||!r.groupId.trim()||!axes.includes(r.axis)||!finite(r.stiffnessNPerMm)||r.stiffnessNPerMm<0)throw Error('Supply exact groupId, global x/y/z axis and nonnegative stiffnessNPerMm.');
  const k=key(r.groupId,r.axis);if(seen.has(k))throw Error('Duplicate rack support axis '+k);seen.add(k);
  return {groupId:r.groupId,axis:r.axis,stiffnessNPerMm:r.stiffnessNPerMm,...(typeof r.source==='string'&&r.source.trim()?{source:r.source}:{}),...(typeof r.sourceRevision==='string'&&r.sourceRevision.trim()?{sourceRevision:r.sourceRevision}:{}),...(r.crossStiffness!==undefined?{crossStiffness:r.crossStiffness}: {})};
 });
 rackStiffnessMatrix(parsed);return parsed;
}
function movementsFor(line,u){
 const movements=Object.create(null);
 for(const p of line.ports)(movements[p.nodeId]??=Object.create(null))[p.axis]=u[p.index];
 return {...line.settings,rackCompatibilityMovements:movements};
}
function solveLine(line,u){
 const settings=movementsFor(line,u),frame=solveCommonStatic(line.geometry,settings);
 if(!frame?.results?.nodeResults||!['CALCULATED','PARTIAL'].includes(frame.status))throw Error(line.id+': physical line equilibrium unavailable: '+(frame?.warnings??[]).join('; '));
 const sum=Array(u.length).fill(0);
 for(const p of line.ports){
  const n=frame.results.nodeResults[p.nodeId],i=axes.indexOf(p.axis),d=n?.displacement?.[i],r=n?.reaction?.[i];
  if(!finite(d)||!finite(r)||Math.abs(d-u[p.index])>1e-7*Math.max(1,Math.abs(u[p.index])))throw Error(line.id+'/'+p.nodeId+': prescribed common support movement not recovered.');
  sum[p.index]+=r;
 }
 return {sum,frame,settings};
}
export function solveRackCompatibility(specs,caseId,definitions,expectedLineIds=Object.keys(specs)){
 const rows=parseRackCoupling(definitions),n=rows.length;if(!n)return null;
 if(expectedLineIds.some(id=>!Object.hasOwn(specs,id)))throw Error('Requested rack line geometry is missing; coupled solution unavailable.');
 const index=new Map(rows.map((r,i)=>[key(r.groupId,r.axis),i])),members=rows.map(()=>[]),lines=[];
 for(const [id,spec] of Object.entries(specs)){
  const c=spec.cases.find(c=>c.id===caseId);if(!c)throw Error(id+': missing case '+caseId);
  const settings={...c.settings,staticAnalysisMethod:spec.baseSettings?.staticAnalysisMethod},geometry=spec.geometry,ports=[];
  if(settings.rackCompatibilityMovements)throw Error(id+': nested rack compatibility inputs are not permitted.');
  if(resolveContactSpecs(geometry.nodes??[],settings).length||settings.constraints?.length||settings.modalAnalysis||settings.responseSpectrum||settings.contactRestart||settings.frozenContactStates||settings.contactLoadStages?.length)throw Error(id+': shared translational support coupling is linear-static only.');
  for(const node of geometry.nodes??[]){
   if(node.meta?.rackGroup==null)continue;
   const o=settings.nodeOverrides?.[node.id]??{},fixed={...modelRestraint(node),...o.restraint},springs={...node.meta?.springs,...o.springs},moves=settings.includeMovements===false?{}:{...node.meta?.movement,...o.movement};
   for(const axis of axes){
    const i=index.get(key(node.meta.rackGroup,axis));if(i===undefined)continue;
    // A guide releases its free directions. Do not attach them artificially.
    if(fixed[axis]!==true&&moves[axis]==null){if(springs[axis])throw Error(id+'/'+node.id+': local spring in coupled direction requires an explicit interface spring model.');continue;}
    if(node.meta?.analysisDatum||springs[axis]||moves[axis]!=null)throw Error(id+'/'+node.id+': coupled direction conflicts with datum, local spring or prescribed movement.');
    const p={index:i,axis,nodeId:node.id,lineId:id};ports.push(p);members[i].push({lineId:id,nodeId:node.id});
   }
  }
  lines.push({id,geometry,settings,ports});
 }
 for(let i=0;i<n;i++)if(!members[i].length)throw Error(rows[i].groupId+'/'+rows[i].axis+': no physical restrained connection.');
 const K=Array.from({length:n},()=>Array(n).fill(0)),r0=Array(n).fill(0),zero=Array(n).fill(0);let probes=0;
 // Each line only responds to the interface DOFs it actually touches.
 for(const line of lines.filter(l=>l.ports.length)){
  const base=solveLine(line,zero);probes++;
  base.sum.forEach((v,i)=>r0[i]+=v);
  for(const j of new Set(line.ports.map(p=>p.index))){
   const u=zero.slice();u[j]=1;
   const probe=solveLine(line,u);probes++;
   probe.sum.forEach((v,i)=>K[i][j]+=v-base.sum[i]);
  }
 }
 // Maxwell reciprocity: detect non-linear/inconsistent responses rather than
 // silently forcing symmetry. Average numerical roundoff only.
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  const a=K[i][j],b=K[j][i],scale=Math.max(1,Math.abs(a),Math.abs(b),Math.sqrt(Math.abs(K[i][i]*K[j][j])));
  if(Math.abs(a-b)>1e-6*scale)throw Error('Condensed interface reciprocity failed.');
  K[i][j]=K[j][i]=(a+b)/2;
 }
 const rackK=rackStiffnessMatrix(rows),total=K.map((r,i)=>r.map((v,j)=>v+rackK[i][j]));
 const u=solveDenseScaled(total,r0.map(v=>-v),rows.map((_,i)=>i),new Map(),zero).u;
 if(!u.every(finite))throw Error('Rack interface solution unavailable.');
 const settingsByLine=Object.create(null),frames=Object.create(null),force=zero.slice();
 for(const line of lines){
  const out=solveLine(line,u);probes++;settingsByLine[line.id]=out.settings;frames[line.id]=out.frame;out.sum.forEach((v,i)=>force[i]+=v);
 }
 const resultRows=rows.map((r,i)=>{
  const pipeOnRackForceN=-force[i],groundReactionN=-rackK[i].reduce((sum,k,j)=>sum+k*u[j],0),residualN=pipeOnRackForceN+groundReactionN;
  if(Math.abs(residualN)>1e-6*Math.max(1,Math.abs(pipeOnRackForceN),Math.abs(groundReactionN),Math.abs(r0[i])))throw Error(r.groupId+'/'+r.axis+': final rack force equilibrium failed.');
  return {...r,displacementMm:u[i],pipeOnRackForceN,groundReactionN,residualN,contributors:members[i]};
 });
 return {settingsByLine,frames,record:{caseId,status:Object.values(frames).every(x=>x.status==='CALCULATED')?'CALCULATED':'PARTIAL',basis:'COUPLED_LINEAR_TRANSLATION',rows:resultRows,lineSolveCount:probes,interfaceDofCount:n,rackStiffnessBasis:rows.some(r=>r.crossStiffness?.length)?'EXPLICIT_CONDENSED_TRANSLATIONAL_MATRIX':'INDEPENDENT_TRANSLATIONAL_SPRINGS',rackStiffnessNPerMm:rackK,warnings:['Explicit linear translational rack stiffness only; steel rotations and unilateral contact not represented. No structural stiffness inferred.',...(rows.some(r=>!r.source)?['One or more explicit stiffness ports have no declared source; results retain the supplied stiffness as an engineering assumption.']:[])]}};
}
export function reconcileRackCompatibility(specs,text,expectedLineIds,compareColdState=false){
 const records=Object.create(null),warnings=[],caseIds=[...new Set(Object.values(specs).flatMap(s=>s.cases.map(c=>c.id)))],unavailable=(id,e)=>({caseId:id,status:'UNAVAILABLE',basis:'INDEPENDENT_SCREEN_ONLY',rows:[],warnings:[e.message+' Independent pipe results retained; not a coupled rack solution.']});
 let config;try{config=parseRackCoupling(text);}catch(e){for(const id of caseIds)records[id]=unavailable(id,e);return {records,specs,warnings:Object.values(records).flatMap(r=>r.warnings),coldFrames:null};}
 if(!config.length)return null;
 const updated=Object.fromEntries(Object.entries(specs).map(([id,s])=>[id,{...s,cases:s.cases.slice()}]));
 for(const id of caseIds){
  try{
   const out=solveRackCompatibility(specs,id,config,expectedLineIds);records[id]=out.record;
   for(const [lineId,s] of Object.entries(updated))s.cases=s.cases.map(c=>c.id===id?{...c,settingsBasis:'RESOLVED',settings:out.settingsByLine[lineId]}:c);
  }catch(e){records[id]=unavailable(id,e);}
 }
 let coldFrames=null;
 if(compareColdState){
  const cold=Object.fromEntries(Object.entries(specs).map(([id,s])=>[id,{...s,cases:[{...s.cases.find(c=>c.id==='BASE'),settings:{...s.cases.find(c=>c.id==='BASE').settings,thermalEnabled:false}}]}]));
  try{const out=solveRackCompatibility(cold,'BASE',config,expectedLineIds);coldFrames=out.frames;records.COLD_COMPARISON={...out.record,caseId:'COLD_COMPARISON'};}catch(e){records.COLD_COMPARISON=unavailable('COLD_COMPARISON',e);}
 }
 for(const r of Object.values(records))warnings.push(...r.warnings.map(w=>r.caseId+': '+w));
 return {records,specs:updated,warnings,coldFrames};
}
