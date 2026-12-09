import {runStudyTasks} from './studyTasks.js';
let serial=0;
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
// Terminate the owning worker on cancellation; late messages are ignored.
export function startSpanStudy(task,{onResult=()=>{},onMode=()=>{}}={}){
 const id=++serial;
 let worker=null,closed=false,started=false,fallback=false,resolve,reject,count=0,mode='WORKER',warning=null;
 const promise=new Promise((a,b)=>{resolve=a;reject=b;});
 const finish=(cancelled=false,error=null)=>{
  if(closed)return;closed=true;worker?.terminate();worker=null;
  if(error)reject(error);else resolve({cancelled,count,mode,warning});
 };
 const emit=item=>{if(closed)return;count++;onResult(item,count);};
 const runFallback=async reason=>{
  if(closed||fallback)return;
  fallback=true;worker?.terminate();worker=null;mode='COOPERATIVE';warning='Worker unavailable: '+reason+'. Running same calculation on main thread between yields.';onMode(mode,warning);
  try{await pause();if(closed)return;for(const item of runStudyTasks(task)){if(closed)return;emit(item);await pause();}finish();}
  catch(e){finish(false,e);}
 };
 try{
  worker=new Worker(new URL('./studyWorker.js',import.meta.url),{type:'module'});
  worker.onmessage=e=>{
   const m=e.data;if(closed||m?.id!==id||fallback)return;
   if(m.type==='READY'){started=true;onMode(mode,null);}
   else if(m.type==='RESULT'){try{emit(m);}catch(err){finish(false,err);}}
   else if(m.type==='DONE')finish();
   else if(m.type==='ERROR')finish(false,Error(m.message));
  };
  worker.onerror=e=>{e.preventDefault?.();const error=Error(e.message||'Worker startup/runtime error');if(!started)void runFallback(error.message);else finish(false,error);};
  worker.onmessageerror=()=>finish(false,Error('Worker result could not be transferred.'));
  worker.postMessage({id,task});
 }catch(e){void runFallback(e.message);}
 return {promise,cancel:()=>finish(true)};
}
