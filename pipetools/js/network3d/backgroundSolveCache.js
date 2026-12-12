// Reuse idle workers; terminate only to cancel an in-flight synchronous kernel or dispose.
import {solverInputKey,catalogContentKey,packSolverPayload} from './solveCache.js';
export function createBackgroundSolveCache(syncSolve){
 const work=new WeakMap();let sequence=0;
 function state(owner){let s=work.get(owner);if(!s){s={worker:null,job:null,completed:null,catalogKey:null,catalogRevision:0,starts:0,transfers:0,cancellations:0};work.set(owner,s);}return s;}
 function stop(s){s.worker?.terminate();s.worker=null;s.catalogKey=null;s.catalogRevision=0;}
 function dispose(owner){const s=work.get(owner);if(s)stop(s);work.delete(owner);}
 function cancelPending(owner){const s=work.get(owner);if(s?.job){s.job=null;s.cancellations++;stop(s);}}
 function releaseCompleted(owner){const s=work.get(owner);if(s)s.completed=null;}
 function retryFailed(owner){const s=work.get(owner);if(!s?.completed?.error||s.job)return false;s.completed=null;return true;}
 function diagnostics(owner){const s=work.get(owner);return s?{workerStarts:s.starts,catalogTransfers:s.transfers,cancellations:s.cancellations,pending:!!s.job,workerAlive:!!s.worker}:null;}
 function run(owner,method,payload,rows=[],notify,options={}){
  const key=options.key??solverInputKey(method,payload,rows),s=state(owner);
  if(s.job?.key===key){s.job.notify=notify;return {result:null,reused:true,pending:true,progress:s.job.progress??null,elapsedMs:0,execution:'worker'};}
  if(s.job)cancelPending(owner);
  const fallback=error=>options.allowFallback===false?{result:null,pending:false,reused:false,elapsedMs:0,execution:'unavailable',retryable:true,warning:'Worker calculation unavailable: '+error}:{...syncSolve(owner,method,payload,rows,key),execution:'fallback',retryable:true,warning:'Background calculation failed: '+error+'; same method executed on the main thread.'};
  if(s.completed?.key===key){const c=s.completed;if(c.error)return fallback(c.error);return {result:c.result,reused:true,pending:false,elapsedMs:c.elapsedMs,wallMs:c.wallMs,execution:'worker'};}
  s.completed=null; // a superseded full result must not coexist in this cache with the next solve
  const job={id:++sequence,key,notify,start:performance.now()};s.job=job;
  const finish=(worker,error,data)=>{if(work.get(owner)!==s||s.worker!==worker||s.job!==job)return;s.job=null;s.completed={key,error,result:data?.result,elapsedMs:data?.elapsedMs??0,wallMs:performance.now()-job.start};if(error)stop(s);job.notify?.();};
  try{
   if(!s.worker){s.worker=new Worker(new URL('./networkSolveWorker.js',import.meta.url),{type:'module'});s.starts++;}
   const worker=s.worker;
   worker.onmessage=e=>{if(e.data?.id!==job.id||s.job!==job||s.worker!==worker)return;if(e.data.progress){job.progress=e.data.progress;job.notify?.();return;}finish(worker,e.data.error,e.data);};
   worker.onerror=e=>{e.preventDefault?.();finish(worker,e.message||'Worker execution failed.');};
   worker.onmessageerror=()=>finish(worker,'Worker result transfer failed.');
   const catalogKey=catalogContentKey(rows),changed=s.catalogKey!==catalogKey;
   if(changed){s.catalogKey=catalogKey;s.catalogRevision++;s.transfers++;}
   worker.postMessage({id:job.id,method,...packSolverPayload(payload,rows),catalogRevision:s.catalogRevision,...(changed?{rows}:{})});
   return {result:null,reused:false,pending:true,elapsedMs:0,execution:'worker'};
  }catch(e){s.job=null;stop(s);s.completed={key,error:e.message};return fallback(e.message);}
 }
 return {run,dispose,cancelPending,releaseCompleted,retryFailed,diagnostics};
}
