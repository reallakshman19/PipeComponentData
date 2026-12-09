import {createMaterialSnapshot} from './materialSnapshot.js';
import {mapSectionLineToSpanPatch} from './continuousModel.js';
import {restoreRackSpanStudy} from './rackSpanExchange.js';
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

export function createPipeSpanActions(state,root,requestRender,defaults,openModule){
  const keys=['continuousSpansCsv','overhangM','supportPositionsCsv','supportLayoutMode','supportOverrides','supportIdentityRecords','supportIdentitySequence','supportIdentityDraft','supportIdentityNotice','spanEIOverrides','supportLastValidSpansCsv'];
  const snapshot=()=>Object.fromEntries(keys.map(k=>[k,state.spanInput[k]]));
  const undo=[],redo=[];
  const resetHistory=()=>{undo.length=0;redo.length=0;};
  const publish=next=>{state.spanInput={...state.spanInput,...next};requestRender();};
  return {
    commitSpanSupportEdit(next){const before=snapshot();const after={...before,...next};if(JSON.stringify(before)===JSON.stringify(after))return;undo.push({before,after});if(undo.length>100)undo.shift();redo.length=0;publish(next);},
    undoSpanSupportEdit(){const e=undo.at(-1);if(!e||JSON.stringify(snapshot())!==JSON.stringify(e.after))return;undo.pop();redo.push(e);publish(e.before);},
    redoSpanSupportEdit(){const e=redo.at(-1);if(!e||JSON.stringify(snapshot())!==JSON.stringify(e.before))return;redo.pop();undo.push(e);publish(e.after);},
    loadSpanComponentCatalog:()=>loadSpanComponentCatalog(state,root,requestRender),
    openRackSpanStudy(id){
      try{
        const line=state.sectionDesigner.lines.find(l=>l.id===id);if(!line)throw Error('Rack line not found.');
        const p=line.pipeSpanStudy?restoreRackSpanStudy(line.pipeSpanStudy,id):createSpanProject({...defaults,...state.settings.pipeSpanDefaults,...mapSectionLineToSpanPatch(line,state.sectionDesigner.globalSettings,{pipeRows:state.pipeCatalogRows})},{pipeRows:state.pipeCatalogRows,componentRows:state.spanComponentRows},{name:'Rack '+id+' — Pipe Span'});
        resetHistory();applySpanProject(state,p);openModule?.('Pipe Span');requestRender();return {ok:true};
      }catch(e){return {ok:false,message:e.message};}
    },
    newSpanProject(){resetHistory();state.spanInput={...defaults,...state.settings.pipeSpanDefaults};state.spanProjectAssets=null;state.spanProjectMetadata={name:'Pipe Span project',reference:''};requestRender();},
    replaceSpanProject(p){resetHistory();applySpanProject(state,p);requestRender();},
    useCurrentMaterialCurves(){if(state.spanProjectAssets){state.spanProjectAssets={...state.spanProjectAssets,materialCurves:createMaterialSnapshot()};requestRender();}},
    useLiveSpanSources(){state.spanProjectAssets=null;requestRender();},
    setSpanMetadata(p){state.spanProjectMetadata={...state.spanProjectMetadata,...p};},
    saveSpanBrowser(metadata=state.spanProjectMetadata){state.spanProjectMetadata=metadata;return saveSpanProject(createSpanProject(state.spanInput,effectiveSpanAssets(state),metadata));},
    restoreSpanBrowser(){const p=readSpanProject();if(!p)return false;resetHistory();applySpanProject(state,p);requestRender();return true;},
    updateSpanInput(next){
      const merged={...state.spanInput,...next};
      if(JSON.stringify(merged)===JSON.stringify(state.spanInput))return;
      if(keys.some(k=>Object.hasOwn(next,k)&&JSON.stringify(next[k])!==JSON.stringify(state.spanInput[k])))resetHistory();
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
