import {runNetworkSolverJob} from './networkSolveJob.js';
import {restoreSolverPayload} from './solveCache.js';
let catalogRevision=0,rows=[];
globalThis.addEventListener('message',event=>{
 const {id,method,payload,catalogPaths,catalogRevision:revision}=event.data;
 const start=performance.now();
 try{if(Array.isArray(event.data.rows)){rows=event.data.rows;catalogRevision=revision;}
  if(revision!==catalogRevision)throw Error('Worker catalog revision unavailable.');
  const result=runNetworkSolverJob({method,payload:restoreSolverPayload(payload,catalogPaths,rows),rows});
  globalThis.postMessage({id,result,elapsedMs:performance.now()-start});}
 catch(e){globalThis.postMessage({id,error:e.message});}
});
