import {solveSpatialFrameKernel} from './solveSpatialFrame.js';
import {settingsFor} from './loadCases.js';
import {buildContactPath} from './contactLoadPath.js';
import {solveContactHistoryKernel} from './contactHistory.js';
import {resolveContactSpecs} from './contactSpecs.js';
const id=v=>typeof v==='string'&&v.trim().length>0;
export function mergeCaseSettings(base={},patch={}){
 const out=settingsFor(base,{settings:patch});
 const pressureOverrides={};for(const k of new Set([...Object.keys(base.pressureOverrides??{}),...Object.keys(patch.pressureOverrides??{})]))pressureOverrides[k]={...base.pressureOverrides?.[k],...patch.pressureOverrides?.[k]};
 return {...out,pressure:base.pressure||patch.pressure?{...base.pressure,...patch.pressure}:undefined,pressureOverrides,nodeLoadTerms:[...(base.nodeLoadTerms??[]),...(patch.nodeLoadTerms??[])]};
}
const full=f=>f?.status==='CALCULATED'&&f.results?.contact?.converged!==false;
function caseSettings(base,c){
 const s=mergeCaseSettings(base,c.settings);
 if(c.settings?.pressure)s.casePressure={...c.settings.pressure,...c.settings.casePressure};
 if(c.kind==='SUSTAINED'||c.kind==='OCCASIONAL'){s.thermalEnabled=false;s.includeMovements=false;}
 else if(c.kind==='THERMAL_ONLY'){s.thermalEnabled=true;s.caseMechanicalFactor=0;s.includeMovements=false;}
 else if(c.kind!=='OPERATING'&&c.kind!=='HISTORY')throw Error('Unknown load case kind.');
 return s;
}
export function solveProjectCases(geometry,project={}){
 const frames=Object.create(null),caseKinds=Object.create(null),warnings=[],base=project.frameSettings??{},history=project.loadHistory??[];
 let path;
 for(const c of project.cases??[]){
  if(!id(c?.id)||Object.hasOwn(frames,c.id)){warnings.push('Duplicate or missing case ID.');continue;}caseKinds[c.id]=c.kind;
  try{
   const s=caseSettings(base,c);
   if(c.kind==='HISTORY'){
    const ids=history.map(s=>s.id);if(!ids.includes(c.stageId)||new Set(ids).size!==ids.length||Object.keys(c.settings??{}).length)throw Error('History checkpoint missing, duplicate, or has incompatible case overrides.');
    if(!path){const stages=buildContactPath({contactLoadStages:history},{steps:base.contactLoadSteps??12,path:'PROPORTIONAL'});const steps=stages.map((v,i)=>({id:'stage-'+i,settings:{caseMechanicalFactor:v.m,caseThermalFactor:v.t,thermalEnabled:true}}));path={stages,result:solveContactHistoryKernel({geometry,baseSettings:{...base,contactLoadStages:undefined,contactLoadPath:'SINGLE_INCREMENT'},steps})};}
    const at=path.stages.findIndex(v=>v.stageId===c.stageId&&v.checkpoint),step=path.result.results.steps[at];if(!step?.frame)throw Error('Requested history checkpoint not reached.');
    const f=step.frame;frames[c.id]={...f,warnings:[...f.warnings,...path.result.warnings],results:{...f.results,contactHistory:{checkpoints:path.stages.slice(0,at+1).flatMap((v,i)=>v.checkpoint&&path.result.results.steps[i]?.frame?[{id:v.stageId,mechanicalFactor:v.m,thermalFactor:v.t,states:Object.fromEntries(path.result.results.steps[i].transitions.map(t=>[t.id,t.to])),frictionWorkEstimateNmm:path.result.results.steps[i].totalDissipationNmm}]:[])}}};
    continue;
   }
   if(c.continueFromCaseId){
    const previous=frames[c.continueFromCaseId];if(!full(previous))throw Error('Earlier complete operating state unavailable for continuation.');
    const refs=new Map((previous.results.contact?.records??[]).map(x=>[x.id,x]));
    s.contacts=resolveContactSpecs(geometry.nodes??[],s).map(x=>{const old=refs.get(x.id);if(!old||old.nodeId!==x.nodeId)throw Error('Contact identity changed: '+x.id);const ref=previous.results.nodeResults[x.nodeId]?.displacement?.slice(0,3);return {...x,referenceDisplacementMm:ref};});
    s.incrementalContact=true;s.contactLoadStages=undefined;s.contactLoadPath='SINGLE_INCREMENT';
   }
   const f=solveSpatialFrameKernel(geometry,s);
   if(c.continueFromCaseId){f.results.continuationBasis={previousCaseId:c.continueFromCaseId,method:'DISCRETE_DISPLACEMENT_REFERENCED_INCREMENT'};f.warnings.push('Continuation uses previous displacement reference and current load vector, not a complete Main restart checkpoint.');}
   if(c.operatingReferenceCaseId){f.status='PARTIAL';f.results.sustainedBasis={method:'INDEPENDENT_SUSTAINED_SCREEN',referenceCaseId:c.operatingReferenceCaseId};f.warnings.push('Frozen operating tangent redistribution is not implemented on the consolidated kernel; independent sustained equilibrium retained, not substituted as the requested tangent result.');}
   frames[c.id]=f;
  }catch(e){frames[c.id]={status:'UNDEFINED',warnings:[e.message]};}
  if(!full(frames[c.id]))warnings.push(c.id+': '+(frames[c.id].warnings??[]).join('; '));
 }
 return {frames,caseKinds,warnings};
}
