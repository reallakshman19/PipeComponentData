import {inspectPhysicalProject} from '../../../src/validation/projectDiagnostics.js';
import {solveRackProjectKernel,resolveRackLineInput} from '../../../src/engine/rack/rackProject.js';
import {rackCatalogAssets} from '../project/rackCatalogAssets.js';
import {prepareNetworkStaticInput,runNetworkForeground} from '../network3d/ui.js';
import {networkCatalogState} from '../network3d/networkCatalog.js';
import {solveLinkedRackStatic} from '../bundle/linkedRackStatic.js';
const staticMethods=new Set(['spatial-frame-3d','piping-load-cases']);
const clone=v=>JSON.parse(JSON.stringify(v));
export function activeProjectKey(state){
 const sd=state.sectionDesigner,n=state.network3d??{},b=state.bundleState?.screening2d;
 const network=Object.fromEntries(['sourceMode','solverId','rackInputMode','sourceRackCaseId','displayCaseId','editableGeometry','customJson','frameSettings','framePressureMPa','componentOverrides','arcDrafts','junctionEdits','pressureSurfaces','contacts','wind','cases','caseNodeOverrides','projectCaseSpec','projectCatalogRows','portableProject','arcMaxAngleDeg','range','staticLoads'].map(k=>[k,n[k]]));
 return JSON.stringify([sd?.selectedLineId,sd?.lines,sd?.globalSettings,sd?.structuralSettings,network,b?.mode,b?.rackCaseId,state.dbIndex,networkCatalogState(state)]);
}
export function runActiveProjectValidation(state,runId,runAt){
 const sd=state.sectionDesigner??{},line=sd.lines?.find(l=>l.id===sd.selectedLineId)??sd.lines?.[0],n=state.network3d??{},linkedCase=state.bundleState?.screening2d?.rackCaseId??'BASE',workspaces=[];
 const append=(workspace,source,frame,extra={})=>{
  const report=inspectPhysicalProject({...source,frame,...extra});
  workspaces.push({workspace,sourceId:source.id??null,caseId:source.caseId??null,requestedCaseId:extra.requestedCaseId??source.caseId??null,sourceKind:extra.sourceKind??null,revision:extra.revision??null,inputs:{geometry:source.geometry??null,settings:source.settings??{},rawSettings:extra.rawSettings??source.settings??{}},reactions:Object.fromEntries(Object.entries(frame?.results?.nodeResults??{}).filter(([id])=>source.geometry?.nodes?.some(n=>n.id===id)).map(([id,v])=>[id,{reaction:v.reaction,displacement:v.displacement}])),...report});
 };
 const failed=(workspace,error)=>workspaces.push({workspace,sourceId:null,caseId:null,sourceKind:null,inputs:null,reactions:{},...inspectPhysicalProject({error:error.message??String(error)})});
 const assets=rackCatalogAssets(state),rackCatalog=assets.catalogState??[],requested=n.sourceRackCaseId??'BASE';
 let selected;
 try{selected=resolveRackLineInput(sd,assets,requested);const solved=solveRackProjectKernel(sd,assets),c=solved.results.caseSet?.lineCalculations?.[selected.id]?.results.cases?.[selected.caseId],frame=c?.frame??(selected.caseId==='BASE'?solved.results.frameResults?.[selected.id]:null);append('PIPE_RACK',selected,frame,{rack:true,requestedCaseId:requested,revision:line?.physicalRoute?.revision??0,sourceKind:line?.physicalRoute?'AUTHORED_RACK_ROUTE':'SCHEMATIC_RACK',rawSettings:line?.physicalRoute?.settings??selected.settings,catalogState:rackCatalog,sourceWarnings:[...selected.warnings,...solved.warnings],error:selected.error});}catch(e){failed('PIPE_RACK',e);}
 try{const input=prepareNetworkStaticInput(state),mode=n.sourceMode??'sectionLine',requestedCase=n.displayCaseId??input.staticCaseId;let frame=null,settings=input.settings,caseId=input.staticCaseId,error=input.error;
  if(!error&&staticMethods.has(input.solverId)){const result=runNetworkForeground(state,input).result;if(input.solverId==='piping-load-cases'){const cases=result?.results?.cases??{},c=cases[requestedCase];frame=c?.frame??null;settings=c?.effectiveSettings??settings;caseId=requestedCase;if(!frame)error='Selected static case unavailable: '+requestedCase;}else frame=result;}else if(!error)error='Selected method '+input.solverId+' is outside basic static validation; not substituted.';
  append('NETWORK_3D',{id:input.resolved.sourceLineId??n.portableProject?.id??mode,caseId,geometry:input.geom,settings},frame,{sourceKind:input.linked?'LINKED_RACK':mode==='editableRoute'?'AUTHORED_NETWORK':mode==='customJson'?'IMPORTED_NETWORK':'SAMPLE_OR_LOCAL',revision:input.linked?line?.physicalRoute?.revision??0:n.portableProject?.revision??null,requestedCaseId:requestedCase,rawSettings:input.linked?line?.physicalRoute?.settings??settings:{...settings,pressureSurfaces:n.pressureSurfaces??settings.pressureSurfaces},rack:input.linked,catalogState:input.linked?rackCatalog:n.projectCatalogRows&&!n.frameSettings?.catalogAuthority?.includes('LIVE')?[]:networkCatalogState(state),sourceWarnings:input.resolved.sourceWarnings??[],error});
 }catch(e){failed('NETWORK_3D',e);}
 try{const result=solveLinkedRackStatic(sd,linkedCase,assets);append('LINKED_SIMPLIFIED',result,result.frame,{rack:true,requestedCaseId:linkedCase,sourceKind:line?.physicalRoute?'AUTHORED_RACK_ROUTE':'SCHEMATIC_RACK',revision:line?.physicalRoute?.revision??0,rawSettings:line?.physicalRoute?.settings??result.settings,catalogState:rackCatalog,sourceWarnings:result.warnings,error:result.error});}catch(e){failed('LINKED_SIMPLIFIED',e);}
 // Store immutable evidence, never silently combine an older result and new inputs.
 return clone({schema:'pipetools-active-project-validation/v1',runId,runAt,scope:'SELECTED_RACK_LINE_AND_CURRENT_NETWORK_AND_LINKED_CASE',workspaces,counts:Object.fromEntries(['PASS','WARNING','FAIL','NOT_RUN','NOT_APPLICABLE'].map(k=>[k,workspaces.flatMap(w=>w.rows).filter(r=>r.status===k).length]))});
}
