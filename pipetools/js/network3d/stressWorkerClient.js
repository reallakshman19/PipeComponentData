// A worker owns each calculation; superseding/cancelling terminates its computation.
let active=null,serial=0;
export function cancelStressCalculation(){
  if(!active)return;
  const job=active;active=null;job.worker.terminate();job.reject(Error('Calculation cancelled.'));
}
export function runStressCalculation(geometry,project,createWorker=()=>new Worker(new URL('./stressWorker.js',import.meta.url),{type:'module'})){
  cancelStressCalculation();
  return new Promise((resolve,reject)=>{
    let worker;try{worker=createWorker();}catch(e){reject(e);return;}
    const id=++serial;
    const finish=(error,value)=>{if(active?.id!==id)return;active=null;worker.terminate();if(error)reject(error);else resolve(value);};
    active={id,worker,reject};
    worker.onmessage=e=>{if(e.data?.id!==id)return;finish(e.data.error?Error(e.data.error):null,e.data.result);};
    worker.onerror=e=>finish(Error(e.message||'Calculation worker failed.'));
    worker.onmessageerror=()=>finish(Error('Calculation result could not be transferred.'));
    try{worker.postMessage({id,geometry,project});}catch(e){finish(e);}
  });
}
