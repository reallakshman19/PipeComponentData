import {runStudyTasks} from './studyTasks.js';
self.onmessage=e=>{
 const {id,task}=e.data;
 self.postMessage({id,type:'READY'});
 try{
  let count=0;
  for(const item of runStudyTasks(task))self.postMessage({id,type:'RESULT',count:++count,...item});
  self.postMessage({id,type:'DONE',count});
 }catch(error){self.postMessage({id,type:'ERROR',message:error.message});}
};
