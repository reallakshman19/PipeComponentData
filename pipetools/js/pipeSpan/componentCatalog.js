import {applySpanProject,effectiveSpanAssets,createSpanProject,saveSpanProject,readSpanProject} from './project.js';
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

export function createPipeSpanActions(state,root,requestRender,defaults){
  return {
    loadSpanComponentCatalog:()=>loadSpanComponentCatalog(state,root,requestRender),
    newSpanProject(){state.spanInput={...defaults,...state.settings.pipeSpanDefaults};state.spanProjectAssets=null;state.spanProjectMetadata={name:'Pipe Span project',reference:''};requestRender();},
    replaceSpanProject(p){applySpanProject(state,p);requestRender();},
    useLiveSpanSources(){state.spanProjectAssets=null;requestRender();},
    setSpanMetadata(p){state.spanProjectMetadata={...state.spanProjectMetadata,...p};},
    saveSpanBrowser(metadata=state.spanProjectMetadata){state.spanProjectMetadata=metadata;return saveSpanProject(createSpanProject(state.spanInput,effectiveSpanAssets(state),metadata));},
    restoreSpanBrowser(){const p=readSpanProject();if(!p)return false;applySpanProject(state,p);requestRender();return true;},
    updateSpanInput(next){
      const merged={...state.spanInput,...next};
      if(JSON.stringify(merged)===JSON.stringify(state.spanInput))return;
      state.spanInput=merged;requestRender();
    },
    clearSpanHandoff(){
      // Reset the selected base pipe only. Keep independent layout and loads.
      const old=state.spanInput;
      state.spanInput={...old,...defaults,...state.settings.pipeSpanDefaults,customRow:null,handoffSource:null,linkedSectionLineId:'',geometrySource:'LEGACY',insulationThicknessMm:null};
      requestRender();
    },
  };
}
