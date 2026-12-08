import {loadComponentRows} from '../loaders/componentLoader.js';
export async function loadSpanComponentCatalog(state,root,onLoaded){
  if(state.spanComponentLoading)return;
  state.spanComponentLoading=true;
  try{
    const results=await Promise.all(['VALVE','FLANGE','FITTING'].map(component=>loadComponentRows(component,{root,dbIndex:state.dbIndex})));
    state.spanComponentRows=results.flatMap(r=>r.rows??[]);
    state.spanComponentIssues=results.flatMap(r=>r.issues??[]);
  }finally{state.spanComponentLoading=false;onLoaded?.();}
}
