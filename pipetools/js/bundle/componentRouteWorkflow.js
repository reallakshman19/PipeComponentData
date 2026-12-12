import { MM_PER_IN,N_PER_LBF,GRAVITY_MM_S2 } from '../../../src/engine/units.js';
import { designRevision,rackCatalogRevision } from '../common/designProposals.js';
import { focusSolverTarget } from '../common/solverNavigation.js';
import { COMPONENT_TABLE,componentRouteSourceIssue,copyRackComponentRoute,editComponentRoute,emptyComponentRoute,prepareComponentRoute } from './componentRouteModel.js';

const draftKey = b=>b.screening2d?.componentDraftKey??'standalone';
const entryAt=(b,key)=>b.screening2d?.componentDrafts?.[key]??{route:emptyComponentRoute()};

export function currentComponentStudy(b,sd,assets) {
  const key=draftKey(b),entry=entryAt(b,key);
  const {route,errors,preview}=prepareComponentRoute(entry.route);
  const id=entry.source?.lineId??'Standalone route';
  const sourceIssue=entry.source?componentRouteSourceIssue(entry.source,sd,assets):'';
  const rows=assets.componentRows??assets.pipeRows??[];
  const job=errors.length?null:{method:'workspace-component-table',payload:{route,id},rows};
  return {key,entry,errors,sourceIssue,job,preview,id};
}

export function componentStudyResult(study,run) {
  if(run?.result)return run.result;
  return {id:study.id,caseId:'BASE',geometry:study.preview,inputErrors:study.errors,pending:run?.pending,
    warnings:run?.warning?[run.warning]:[]};
}

function focusInputs(host,actions){
  actions.rerender?.(true);
  focusSolverTarget(host,'solver-inputs');
}

function setDraft(actions,key,edit,extra={}){
  actions.updateBundleState?.(b=>{
    const s=b.screening2d??{},componentDrafts={...s.componentDrafts,[key]:edit(entryAt(b,key))};
    return {...b,screening2d:{...s,...extra,componentDrafts,componentDraftKey:key}};
  });
}

export function bindComponentRouteWorkflow(host,owner,b,assets,study,actions) {
  const begin=(id,refresh=false)=>{
    const key='rack:'+id;
    try{
      const saved=b.screening2d?.componentDrafts?.[key];
      const entry=saved&&!refresh?saved:copyRackComponentRoute(owner.sectionDesigner,assets,id);
      setDraft(actions,key,()=>entry,{mode:COMPONENT_TABLE,componentMessage:''});
      focusInputs(host,actions);
    }catch(error){
      const status=host.querySelector('[data-component-copy-status]');
      if(status)status.textContent=error.message;
    }
  };
  host.querySelector('[data-component-copy]')?.addEventListener('click',event=>begin(event.currentTarget.dataset.componentCopy));
  host.querySelector('[data-linked-open-owner]')?.addEventListener('click',event=>{
    const id=event.currentTarget.dataset.linkedOpenOwner,sd=owner.sectionDesigner;
    if(sd?.lines?.some(l=>l.id===id))actions.updateSectionDesigner({type:'SELECT_LINE',id,toggleEdit:sd.editingLineId!==id});
    actions.setModule?.('Section Designer');
    actions.rerender?.(true);
    focusSolverTarget(host,'sd-inputs');
  });
  if(!study)return;
  const root=host.querySelector('[data-component-route-table]');
  if(!root)return;
  const imperial=b.units==='Imperial';
  const length=imperial?MM_PER_IN:1,force=imperial?N_PER_LBF:1;
  const scalar=(el,factor=1)=>el.value===''?null:Number(el.value)*factor;
  const apply=action=>setDraft(actions,study.key,entry=>({...entry,route:editComponentRoute(entry.route,action)}));
  const tableFields=[
    ['node','node-field','node',el=>el.type==='number'?scalar(el,length):el.value],
    ['member','member-field','member',el=>el.type==='number'?scalar(el,length):el.value],
    ['load','load','node',el=>scalar(el,force)],
    ['elbow','elbow','member',el=>el.type==='number'?scalar(el,length):el.value],
    ['outlet','outlet','member',el=>scalar(el,length)],
  ];
  for(const [kind,attr,row,read] of tableFields)for(const el of root.querySelectorAll(`[data-component-${attr}]`)){
    el.addEventListener('change',()=>apply({kind,id:el.closest(`[data-component-${row}]`).getAttribute(`data-component-${row}`),
      key:el.getAttribute(`data-component-${attr}`),value:read(el)}));
  }
  for(const el of root.querySelectorAll('[data-component-setting]'))el.addEventListener('change',()=>{
    const key=el.dataset.componentSetting;
    const value=key==='thermalEnabled'?el.value==='true':el.hasAttribute('data-temperature')&&el.value!==''
      ?imperial?Number(el.value):Number(el.value)*9/5+32:el.value===''?null:el.value;
    apply({kind:'setting',key,value});
  });
  root.querySelector('[data-component-gravity]').addEventListener('change',e=>{
    const [x=0,y=0]=study.entry.route.settings?.accelerationMmS2??[];
    apply({kind:'setting',key:'accelerationMmS2',value:[x,y,e.target.checked?-GRAVITY_MM_S2:0]});
  });
  for(const button of root.querySelectorAll('[data-component-add-node], [data-component-add-support]')){
    button.addEventListener('click',()=>apply({kind:'addNode',support:button.hasAttribute('data-component-add-support')}));
  }
  for(const button of root.querySelectorAll('[data-component-add-member]'))button.addEventListener('click',()=>apply({kind:'addMember',value:button.dataset.componentAddMember}));
  for(const kind of ['node','member'])for(const button of root.querySelectorAll(`[data-component-remove-${kind}]`)){
    button.addEventListener('click',()=>apply({kind:kind==='node'?'removeNode':'removeMember',id:button.closest(`[data-component-${kind}]`).getAttribute(`data-component-${kind}`)}));
  }
  const source=study.entry.source;
  root.querySelector('[data-component-empty]')?.addEventListener('click',()=>setDraft(actions,'standalone',e=>e));
  root.querySelector('[data-component-return]')?.addEventListener('click',()=>setDraft(actions,study.key,e=>e,{mode:'RACK_LINKED_STATIC',rackLineId:source.lineId}));
  root.querySelector('[data-component-refresh]')?.addEventListener('click',()=>begin(source.lineId,true));
  root.querySelector('[data-component-save]')?.addEventListener('click',()=>{
    const sd=owner.sectionDesigner;
    if(componentRouteSourceIssue(source,sd,assets)){actions.rerender?.(true);return;}
    const prepared=prepareComponentRoute(entryAt(owner.bundleState,study.key).route);
    if(prepared.errors.length){actions.rerender?.(true);return;}
    const line=sd.lines.find(l=>l.id===source.lineId);
    const route={...prepared.route,revision:(line.physicalRoute?.revision??0)+1};
    actions.updateSectionDesigner({type:'UPDATE_LINE',id:line.id,key:'physicalRoute',value:route});
    setDraft(actions,study.key,e=>({...e,route,source:{...source,project:designRevision('rack',owner.sectionDesigner),
      catalog:rackCatalogRevision(assets)}}),{mode:'RACK_LINKED_STATIC',rackLineId:line.id,componentMessage:'Saved route to '+line.id+' in Section Designer.'});
    focusInputs(host,actions);
  });
}
