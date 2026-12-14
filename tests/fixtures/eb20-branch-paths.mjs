// Compare a solver-selected path against all independently admissible branches.
// Same Stage 1-3, then explicit thermal switch at first subincrement and
// linearly interpolated mechanical loads, constant Stage4 pressure.
// This is discrete load-path sensitivity, not proof of continuous stability.
import {integratedCases,integratedComparisons} from './eb20-multicontact-project.mjs';
import {d,stages,enumerateStage} from './eb20-multicontact-reference.mjs';
export function branchCases(){
 const original=integratedCases().find(c=>c.system.id==='MEDIUM-ON'&&c.mu===.3);
 return [1,2,4,8].flatMap(n=>[false,true].map(reorder=>{
  const c=structuredClone(original),b=c.b;
  const history=[...structuredClone(stages.slice(0,3)),...Array.from({length:n},(_,j)=>({P:stages[3].P,t:stages[3].t,F:stages[2].F.map((v,i)=>v+(stages[3].F[i]-v)*(j+1)/n)}))];
  b.id='EB20-BRANCH-'+n+(reorder?'-REORDER':'');
  const at=(s,h)=>({...s,thermalEnabled:!!h.t,pressureMPa:h.P,pressure:{...s.pressure,internalMPa:h.P},contacts:s.contacts.map(t=>({...t,frictionCoefficient:.85})),nodeOverrides:Object.fromEntries(['B','C'].map((node,j)=>[node,{loads:{x:h.F[3*j],y:h.F[3*j+1],z:0,rx:0,ry:0,rz:h.F[3*j+2]}}]))});
  b.baseSettings=at(b.baseSettings,history[0]);
  b.caseDefinitions=history.map((h,i)=>({...b.caseDefinitions[Math.min(i,3)],id:'LOAD'+(i+1),settings:at(b.caseDefinitions[Math.min(i,3)].settings,h)}));
  b.steps=b.caseDefinitions.map((x,i)=>({...x,id:'STEP'+(i+1)}));
  if(reorder){b.geometry.nodes.reverse();b.geometry.segments.reverse();for(const s of [b.baseSettings,...b.steps.map(s=>s.settings)])s.contacts.reverse();}
  return {...c,b,mu:.85,n,reorder,history};
 }));
}
export function checkBranchPath(c,actual){
 let states=[{plastic:[0,0],work:0,path:[]}],matched=0,trace=[];
 const total=c.history.length*38;
 for(const [i,h] of c.history.entries()){
  const branches=states.flatMap(p=>enumerateStage(c.system,c.mu,h,p.plastic,p.work,i,d.kt).map(e=>({e,path:[...p.path,e]})));
  const step=actual?.results?.steps?.[i];
  // Each candidate is compared on all 38 quantities. The denominator counts
  // the achieved step once, not the number of alternative candidate branches.
  const alternatives=branches.map(({e,path})=>({e,path,rows:integratedComparisons({results:{steps:[step]}},[e])}));
  const valid=alternatives.filter(x=>x.rows.every(r=>r.passed));
  const best=alternatives.reduce((b,x)=>!b||x.rows.filter(r=>r.passed).length>b.rows.filter(r=>r.passed).length?x:b,null);
  matched+=best?.rows.filter(r=>r.passed).length??0;
  trace.push({step:'STEP'+(i+1),status:step?.status??'NOT_REACHED',admissible:branches.map(({e})=>({mode:e.mode,N:e.normal,f:e.friction,work:e.work})),matchedBranches:valid.length,firstMismatch:best?.rows.find(r=>!r.passed),actual:step?.transitions?.map(t=>({node:t.nodeId,mode:t.to,N:t.normalReactionN,f:t.frictionGlobalN,plastic:t.plasticReferenceMm})),work:step?.totalDissipationNmm});
  if(!valid.length)return {matched,total,trace,complete:false};
  states=valid.map(x=>({...x.e,path:x.path}));
 }
 const stepCount=actual?.results?.steps?.length;
 return {matched,total,trace,complete:stepCount===c.history.length,stepCount,matchedPaths:states.map(s=>s.path)};
}
