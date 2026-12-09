// Presentation state belongs to a workspace, not the last result DOM.
// A pending calculation may omit result panels entirely. Absence is not a close.
export function engineeringViewScope(state){
 const module=state.activeModule;
 if(module==='3D Stress & Network')return 'NETWORK';
 if(module==='Section Designer')return 'RACK:'+String(state.sectionDesigner?.ui?.centerTab??'section');
 if(module==='2D Bundle Calc'){const tab=state.bundleState?.activeSubTab??'loop';return 'BUNDLE:'+tab+':'+(state.bundleState?.sharedProjectViews?.[tab]===true?'shared':'source');}
 return null;
}
export function mergePanelState(previous,observations){
 const next=new Map(previous);
 for(const [key,open] of observations)next.set(key,Boolean(open));
 return next;
}
const views=new WeakMap();
const panels=host=>Array.from(host.querySelectorAll('details[data-n3-section]'));
const scroll=host=>host.querySelector('[data-static-workspace-scroll]');
export function preserveEngineeringPanels(owner,host,scope,draw){
 if(!host)return draw();
 let memory=views.get(owner);if(!memory){memory={active:null,scopes:new Map()};views.set(owner,memory);}
 const get=key=>memory.scopes.get(key)??{panels:new Map(),scroll:null};
 if(memory.active!==null){
  const prior=get(memory.active),s=scroll(host);
  memory.scopes.set(memory.active,{panels:mergePanelState(prior.panels,panels(host).map(el=>[el.dataset.n3Section,el.open])),scroll:s?{top:s.scrollTop,left:s.scrollLeft}:prior.scroll});
 }
 const result=draw();
 memory.active=scope;
 if(scope!==null){
  const saved=get(scope);
  for(const el of panels(host)){const id=el.dataset.n3Section;if(saved.panels.has(id))el.open=saved.panels.get(id);else if(id==='route-editor')el.open=true;}
  const s=scroll(host);if(s&&saved.scroll){s.scrollTop=saved.scroll.top;s.scrollLeft=saved.scroll.left;}
 }
 return result;
}
