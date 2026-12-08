import {runNetworkSolverJob} from './networkSolveJob.js';
globalThis.addEventListener('message',event=>{
 const {id,method,payload,rows}=event.data;
 const start=performance.now();
 try{globalThis.postMessage({id,result:runNetworkSolverJob({method,payload,rows}),elapsedMs:performance.now()-start});}
 catch(e){globalThis.postMessage({id,error:e.message});}
});
