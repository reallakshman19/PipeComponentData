import { solveStressProjectKernel } from '../../../src/engine/frame/stressProject.js';
globalThis.addEventListener('message',event=>{
  const {id,geometry,project}=event.data;
  try{globalThis.postMessage({id,result:solveStressProjectKernel({geometry,project})});}
  catch(e){globalThis.postMessage({id,error:e.message});}
});
