const inputKeys=['componentOverrides','arcDrafts','junctionEdits'];
const settingKeys=['frameSettings','framePressureMPa','pressureSurfaces','contacts','wind','arcMaxAngleDeg'];
const physicalKeys=['editableGeometry',...settingKeys,...inputKeys];
const has=(o,k)=>Object.hasOwn(o,k);
const clone=v=>Array.isArray(v)?v.map(clone):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,clone(x)])):v;
export function rackPhysicalEditorView(state,lineId=state.sectionDesigner?.selectedLineId){
 const line=state.sectionDesigner?.lines?.find(l=>l.id===lineId),route=line?.physicalRoute;
 if(!route||route.schema!=='rack-physical-route/v1')return null;
 const settings=route.settings??{},n3=state.network3d??{};
 return {...n3,...Object.fromEntries(inputKeys.map(k=>[k,route.editorInputs?.[k]])),
  rackPhysicalOwner:lineId,sourceMode:'editableRoute',editableGeometry:route.geometry,
  frameSettings:settings,framePressureMPa:settings.pressureMPa,pressureSurfaces:settings.pressureSurfaces,
  contacts:settings.contacts,wind:settings.wind,arcMaxAngleDeg:settings.arcMaxAngleDeg,
  cases:[],caseNodeOverrides:{},projectCaseSpec:undefined,portableProject:undefined,projectCatalogRows:settings.componentRows,
  selectedBoundaryCaseId:'BASE'};
}
// Only the rack line owns authored geometry, overlays and physical settings.
// Keep partial input drafts; compile them for execution in the shared resolver.
export function applyRackPhysicalEditorPatch(state,lineId,patch={}){
 const view=rackPhysicalEditorView(state,lineId);if(!view)return {sectionDesigner:state.sectionDesigner,networkPatch:{projectMessage:'Rack physical source unavailable; select an actual rack line.'}};
 const line=state.sectionDesigner.lines.find(l=>l.id===lineId),route=line.physicalRoute,physical=physicalKeys.some(k=>has(patch,k));
 const networkPatch=Object.fromEntries(Object.entries(patch).filter(([k])=>!physicalKeys.includes(k)&&!['projectCaseSpec','portableProject','cases','caseNodeOverrides','projectCatalogRows','range','pressureDesign','sourceMode'].includes(k)));
 if(!physical)return {sectionDesigner:state.sectionDesigner,networkPatch};
 const next={...view,...patch};
 const settings=clone(has(patch,'frameSettings')?next.frameSettings??{}:route.settings??{});
 if(settings.catalogAuthority==='LIVE')delete settings.componentRows;
 for(const k of settingKeys.slice(1))if(has(patch,k)){
  const key=k==='framePressureMPa'?'pressureMPa':k,value=patch[k];
  if(value===undefined||value===null||value==='')delete settings[key];else settings[key]=clone(value);
 }
 const editorInputs=Object.fromEntries(inputKeys.filter(k=>next[k]!==undefined).map(k=>[k,clone(next[k])]));
 const updated={...route,geometry:clone(next.editableGeometry),settings,editorInputs,revision:(route.revision??0)+1};
 const sectionDesigner={...state.sectionDesigner,lines:state.sectionDesigner.lines.map(l=>l.id===lineId?{...l,physicalRoute:updated}:l),loopResults:null};
 return {sectionDesigner,networkPatch};
}

export function createRackPhysicalEditorActions(state,persistSession,requestRender){
 return {
  updateRackPhysicalEditor(lineId,patch) {
    const edited=applyRackPhysicalEditorPatch(state,lineId,patch);
    state.sectionDesigner=edited.sectionDesigner;
    state.network3d={...state.network3d,...edited.networkPatch};
    persistSession();
    requestRender();
  },
 };
}
