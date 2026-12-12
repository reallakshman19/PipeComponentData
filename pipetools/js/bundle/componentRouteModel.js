import { circularCenterline } from '../../../src/engine/frame/circularCenterline.js';
import { supportPreset,SUPPORT_PRESETS } from '../../../src/engine/frame/supportPresets.js';
import { add,cross,dot,norm,scale,sub } from '../../../src/engine/flexibility/vector.js';
import { compilePhysicalGeometry } from '../../../src/engine/project/physicalInputCompiler.js';
import { fittingContext } from '../../../src/engine/project/resolvedFittingProperties.js';
import { resolveRackLineInput } from '../../../src/engine/rack/rackProject.js';
import { routeEditPatch,routeIssues } from '../network3d/geometryEditor.js';
import { designRevision,rackCatalogRevision } from '../common/designProposals.js';
import { linkedRackProject } from './bundleSourceSelection.js';

export const COMPONENT_TABLE='COMPONENT_TABLE';
export const tableComponentKinds=['PIPE','ELBOW','TEE','REDUCER'];
const axes={XY:[0,0,1],XZ:[0,-1,0],YZ:[1,0,0]};
const xyz=n=>n?[n.x,n.y,n.z]:[];
const complete=p=>p.length===3&&p.every(Number.isFinite);
const sectionOk=(d,w)=>Number.isFinite(d)&&Number.isFinite(w)&&d>2*w&&w>0;
const sections=s=>[s.meta?.pipe?.od_mm??s.meta?.od_mm??s.diameter,s.meta?.pipe?.wall_mm??s.meta?.wall_mm??s.thickness];

export const emptyComponentRoute=()=>({schema:'rack-physical-route/v1',sourceCaseId:'BASE',geometry:{unit:'mm',nodes:[],segments:[]},
  settings:{staticAnalysisMethod:'auto',thermalEnabled:false,accelerationMmS2:[0,0,0]}});

export function copyRackComponentRoute(sd,assets,lineId) {
  const resolved=resolveRackLineInput(linkedRackProject(sd,lineId),assets,'BASE');
  if(!resolved.geometry)throw Error('This line has no route to copy. Resolve its pipe section and loop dimensions in Section Designer.');
  const line=sd.lines.find(l=>l.id===resolved.id),existing=line.physicalRoute;
  const {nozzleDefinitions,componentRows,...settings}=resolved.spec.baseSettings;
  if(Array.isArray(componentRows))settings.componentRows=componentRows;
  const route=existing?{...existing,settings:{...settings,...existing.settings}}:
    {schema:'rack-physical-route/v1',sourceCaseId:'BASE',geometry:resolved.geometry,settings};
  if(route.settings.catalogAuthority==='LIVE')delete route.settings.componentRows;
  return {route:structuredClone(route),source:{lineId:line.id,project:designRevision('rack',sd),catalog:rackCatalogRevision(assets)}};
}

export function tableElbow(s,geometry) {
  if(s.meta?.tableElbow)return s.meta.tableElbow;
  const arc=s.meta?.arc;
  if(!arc)return {plane:'XY',turn:'LEFT',radiusMm:null};
  const [a,b]=[s.startNodeId,s.endNodeId].map(id=>xyz(geometry.nodes.find(n=>n.id===id)));
  const curve=circularCenterline(a,b,arc);
  if(!curve)return {plane:'XY',turn:'LEFT',radiusMm:null};
  const n=scale(arc.normal,1/norm(arc.normal));
  const plane=Object.keys(axes).find(key=>Math.abs(dot(n,axes[key]))>1-1e-7);
  return {plane:plane??'SOURCE',turn:plane&&dot(n,axes[plane])*arc.sweepRad<0?'RIGHT':'LEFT',radiusMm:curve.radiusMm};
}

function elbowArc(start,end,input) {
  const normal=axes[input.plane],r=input.radiusMm,dir=input.turn==='RIGHT'?-1:1;
  if(!normal||!complete(start)||!complete(end)||!(r>0))return null;
  const chord=sub(end,start),span=norm(chord);
  if(span<=0||span>2*r||Math.abs(dot(chord,normal))>1e-7*span)return null;
  const midpoint=scale(add(start,end),.5);
  const offset=Math.sqrt(Math.max(0,r*r-span*span/4));
  const centerMm=add(midpoint,scale(cross(normal,chord),dir*offset/span));
  return {centerMm,normal,sweepRad:dir*2*Math.asin(Math.min(1,span/(2*r)))};
}

function renderable(geometry) {
  const nodes=geometry.nodes.filter(n=>complete(xyz(n))),positions=new Map(nodes.map(n=>[n.id,xyz(n)]));
  const segments=geometry.segments.filter(s=>{
    const a=positions.get(s.startNodeId),b=positions.get(s.endNodeId);
    return a&&b&&(s.type!=='ELBOW'||circularCenterline(a,b,s.meta?.arc));
  });
  return {...geometry,nodes,segments};
}

export function prepareComponentRoute(route) {
  const g=route.geometry,nodes=new Map(g.nodes.map(n=>[n.id,n]));
  const geometry={...g,segments:g.segments.map(s=>{
    const input=s.type==='ELBOW'&&s.meta?.tableElbow;
    if(!input)return s;
    const arc=elbowArc(xyz(nodes.get(s.startNodeId)),xyz(nodes.get(s.endNodeId)),input);
    return {...s,meta:{...s.meta,arc}};
  })};
  const compiled=compilePhysicalGeometry(geometry,route.editorInputs);
  const errors=routeIssues(compiled).map(message=>({message}));
  if(!g.segments.length)errors.push({message:'Add nodes and connect them with a pipe or fitting.'});
  const tableTees=compiled.segments.filter(s=>s.meta?.tableTee);
  const branches=tableTees.length?fittingContext(compiled).branches:null;
  for(const s of compiled.segments){
    const label=s.id+': ';
    if(tableComponentKinds.includes(s.type)&&!s.meta?.useCatalogSection&&!sectionOk(...sections(s)))errors.push({message:label+'Enter OD and a positive wall thickness less than half the OD.'});
    if(s.type==='ELBOW'&&!circularCenterline(xyz(nodes.get(s.startNodeId)),xyz(nodes.get(s.endNodeId)),s.meta?.arc)){
      errors.push({message:label+'Enter an elbow radius with a chord no longer than twice the radius. Both endpoints must be in the selected plane.'});
    }
    if(s.type==='REDUCER'&&!s.meta?.useCatalogSection&&!sectionOk(s.meta?.outletOdMm,s.meta?.outletWallMm))errors.push({message:label+'Enter valid outlet OD and wall thickness.'});
    if(s.meta?.tableTee&&branches?.get(s.startNodeId)?.branch?.memberId!==s.id)errors.push({message:label+'Start the tee branch at the shared node of two opposing run pipes.'});
  }
  const outputRoute={...route,geometry};
  return {route:outputRoute,errors,preview:renderable(compiled)};
}

function nativeEdit(route,action) {
  const settings=route.settings??{};
  const edited=routeEditPatch({...route.editorInputs,editableGeometry:route.geometry,frameSettings:settings,
    contacts:settings.contacts,pressureSurfaces:settings.pressureSurfaces},action);
  const nextSettings={...edited.frameSettings};
  for(const key of ['contacts','pressureSurfaces'])if(edited[key]!=null)nextSettings[key]=edited[key];
  return {...route,geometry:edited.editableGeometry,settings:nextSettings,
    editorInputs:{...route.editorInputs,componentOverrides:edited.componentOverrides,arcDrafts:edited.arcDrafts,junctionEdits:edited.junctionEdits}};
}

export function editComponentRoute(route,action) {
  const {kind,id,key,value}=action,g=route.geometry;
  if(kind==='setting')return {...route,settings:{...route.settings,[key]:value}};
  if(kind==='addNode'){
    const next=nativeEdit(route,action),z=g.nodes.at(-1)?.z??0;
    Object.assign(next.geometry.nodes.at(-1),{z,restraint:action.support?'VERTICAL':'FREE'});
    return next;
  }
  if(kind==='addMember'){
    const next=nativeEdit(route,action),s=next.geometry.segments.at(-1),prior=g.segments.at(-1);
    const [d,w]=prior?.type==='REDUCER'?[prior.meta?.outletOdMm,prior.meta?.outletWallMm]:prior?sections(prior):[null,null];
    Object.assign(s,{type:value,diameter:d??null,thickness:w??null,material:prior?.material||'Carbon Steel'});
    if(value==='TEE')s.meta.tableTee=true;
    if(prior&&value!=='TEE')s.startNodeId=prior.endNodeId;
    return next;
  }
  if(kind==='elbow'||kind==='outlet'||kind==='load'){
    const next=structuredClone(route);
    if(kind==='load'){
      const node=next.geometry.nodes.find(n=>n.id===id);
      const owns=next.settings?.nodeOverrides?.[id];
      const loads={...(owns?.loads??node.meta?.loads)};
      if(value==null)delete loads[key];else loads[key]=value;
      if(owns?.loads)owns.loads=loads;
      else node.meta={...node.meta,loads};
      return next;
    }
    const s=next.geometry.segments.find(member=>member.id===id);
    const overrides=next.editorInputs?.componentOverrides?.[id];
    if(kind==='elbow'){
      s.meta={...s.meta,tableElbow:{...tableElbow(s,g),[key]:value}};
      if(overrides)delete overrides.arc;
      if(next.editorInputs?.arcDrafts)delete next.editorInputs.arcDrafts[id];
    }else{
      s.meta={...s.meta,[key]:value};
      if(overrides)delete overrides[key];
    }
    return next;
  }
  const next=nativeEdit(route,action);
  if(kind==='node'&&key==='restraint'&&SUPPORT_PRESETS.includes(value)){
    const current=next.settings?.nodeOverrides?.[id];
    if(current?.restraint)current.restraint=supportPreset(value);
  }
  if(kind==='member'&&key==='type'){
    const s=next.geometry.segments.find(m=>m.id===id);
    delete s.meta.tableElbow;
    delete s.meta.tableTee;
    if(value==='TEE')s.meta.tableTee=true;
    if(value!=='REDUCER'){delete s.meta.outletOdMm;delete s.meta.outletWallMm;}
  }
  return next;
}

export function componentRouteSourceIssue(source,sd,assets) {
  if(!sd.lines?.some(l=>l.id===source.lineId)||designRevision('rack',sd)!==source.project||rackCatalogRevision(assets)!==source.catalog)
    return 'The rack project or catalog changed. Start a fresh copy to update the source line.';
  return '';
}
