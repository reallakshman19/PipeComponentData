// Main's terminate-on-supersession model, scoped to an individual workspace.
import {solverInputKey} from './solveCache.js';
export function createBackgroundSolveCache(syncSolve){
 const work=new WeakMap();let sequence=0;
 function dispose(owner){const job=work.get(owner);if(job?.worker)job.worker.terminate();work.delete(owner);}
 function cancelPending(owner){if(work.get(owner)?.pending)dispose(owner);}
 function run(owner,method,payload,rows=[],notify){
  const key=solverInputKey(method,payload,rows),old=work.get(owner);
  if(old?.key===key){
   if(old.pending){old.notify=notify;return {result:null,reused:true,pending:true,elapsedMs:0,execution:'worker'};}
   if(old.error){const fallback=syncSolve(owner,method,payload,rows);return {...fallback,execution:'fallback',warning:'Background calculation failed: '+old.error+'; same engine executed on the main thread.'};}
   return {result:old.result,reused:true,pending:false,elapsedMs:old.elapsedMs,execution:'worker'};
  }
  dispose(owner);
  const job={id:++sequence,key,pending:true,worker:null,notify};
  work.set(owner,job);
  function finish(error,data){
   if(work.get(owner)!==job)return;
   job.worker?.terminate();job.worker=null;job.pending=false;
   if(error)job.error=error;else{job.result=data.result;job.elapsedMs=data.elapsedMs;}
   job.notify?.();
  }
  try{
   job.worker=new Worker(new URL('./networkSolveWorker.js',import.meta.url),{type:'module'});
   job.worker.onmessage=e=>{if(e.data?.id!==job.id)return;finish(e.data.error,e.data);};
   job.worker.onerror=e=>{e.preventDefault?.();finish(e.message||'Worker execution failed.');};
   job.worker.onmessageerror=()=>finish('Worker result transfer failed.');
   job.worker.postMessage({id:job.id,method,payload,rows});
   return {result:null,reused:false,pending:true,elapsedMs:0,execution:'worker'};
  }catch(e){
   job.worker?.terminate();job.worker=null;job.pending=false;job.error=e.message;
   return {...syncSolve(owner,method,payload,rows),execution:'fallback',warning:'Background calculation unavailable: '+e.message+'; same engine executed on the main thread.'};
  }
 }
 return {run,dispose,cancelPending};
}
