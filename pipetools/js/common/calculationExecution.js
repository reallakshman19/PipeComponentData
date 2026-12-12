// Execution changes latency, never the engineering method; thresholds editable in Network.
import {solverInputKey,createStaticSolveCache} from '../network3d/solveCache.js';
import {createBackgroundSolveCache} from '../network3d/backgroundSolveCache.js';
export const executionDefaults=Object.freeze({autoWorkerThresholdMs:50,estimatedMemberCaseMs:1.2,workerFallback:'same-method'});
const positive=(v,f)=>Number.isFinite(Number(v))&&Number(v)>0?Number(v):f;
export function calculationWork(payload){
 if(Number.isSafeInteger(payload?.workUnits)&&payload.workUnits>0)return payload.workUnits;
 const geometry=payload?.geometry??payload??{},project=payload?.project;
 const lines=project?.lines??[],rawCoupling=project?.globalSettings?.rackCouplingJson,coupled=payload?.basis!=='INDEPENDENT'&&(typeof rawCoupling==='string'?!!rawCoupling.trim():rawCoupling!=null),selected=payload?.caseId!=null&&!coupled?(lines.find(l=>l.id===project.selectedLineId)??lines[0]):null;
 const rackMembers=project?(selected?[selected]:lines).reduce((n,l)=>n+(l.physicalRoute?.geometry?.segments?.length??5*Math.max(1,project.globalSettings?.bays?.length??1)),0):0;
 const members=geometry.segments?.length??payload?.simpSegments?.length??rackMembers,cases=Math.max(1,payload?.cases?.length??(project?1+(project.globalSettings?.rackCases?.length??0):1));
 const arcs=(geometry.segments??[]).filter(s=>s.meta?.arc).length;
 return Math.max(1,(members+arcs)*cases);
}
export function planExecution({requested='foreground',payload,policy={},measuredMsPerUnit}={}){
 const thresholdMs=positive(policy.autoWorkerThresholdMs,executionDefaults.autoWorkerThresholdMs);
 const estimateRate=positive(measuredMsPerUnit,positive(policy.estimatedMemberCaseMs,executionDefaults.estimatedMemberCaseMs));
 const work=calculationWork(payload),estimatedMs=work*estimateRate,actual=requested==='auto'?(estimatedMs>=thresholdMs?'worker':'foreground'):requested==='worker'?'worker':'foreground';
 return {requested,actual,work,estimatedMs,thresholdMs,estimateBasis:measuredMsPerUnit>0?'OBSERVED':'CONFIGURED',allowFallback:policy.workerFallback!=='report'};
}
export function createCalculationCoordinator(solve){
 const sync=createStaticSolveCache(solve),background=createBackgroundSolveCache(sync),history=new WeakMap();
 function run(owner,method,payload,rows=[],notify,options={}){
  let rates=history.get(owner);if(!rates){rates=new Map();history.set(owner,rates);}
  const plan=planExecution({requested:options.mode,payload,policy:options.policy,measuredMsPerUnit:rates.get(method)}),key=options.key??solverInputKey(method,payload,rows);
  const prior=rates.get('decision'),policyKey=JSON.stringify(options.policy??{});
  const decision=prior?.key===key&&prior.mode===options.mode&&prior.policyKey===policyKey?prior.plan:plan;
  rates.set('decision',{key,mode:options.mode,policyKey,plan:decision});
  let result;
  if(decision.actual==='worker'&&typeof notify==='function'){sync.release(owner);result=background.run(owner,method,payload,rows,notify,{key,allowFallback:decision.allowFallback});}
  else{background.cancelPending(owner);background.releaseCompleted(owner);result={...sync(owner,method,payload,rows,key),execution:'foreground'};}
  if(!result.pending&&result.result&&result.elapsedMs>0&&(!result.reused||rates.get('sampled')!==key)){rates.set(method,result.elapsedMs/decision.work);rates.set('sampled',key);}
  return {...result,plan:decision,worker:background.diagnostics(owner)};
 }
 return {run,foreground:sync,cancelPending:background.cancelPending,retryFailed:background.retryFailed,dispose(owner){background.dispose(owner);sync.release(owner);history.delete(owner);},diagnostics:background.diagnostics};
}
