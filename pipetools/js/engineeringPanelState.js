// Presentation state belongs to a workspace, not the last result DOM.
// A pending calculation may omit result panels entirely. Absence is not a close.
export function engineeringViewScope(state){
 const module=state.activeModule;
 if(module==='3D Iso Draw')return 'ISO3D';
 if(module==='3D Stress & Network')return 'NETWORK';
 if(module==='Reports')return 'REPORTS';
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
const fieldKeys = ['data-loop-field', 'data-rack-field', 'data-simp-field', 'data-simp-seg-field', 'data-scr-field', 'data-sd-line-field', 'data-sd-global',
 'data-component-node-field','data-component-member-field','data-component-setting','data-component-load','data-component-elbow','data-component-outlet'];

function focusedField(host) {
 const field = host.ownerDocument?.activeElement;
 if (!field || !host.contains(field)) return null;
 if (field.id && field.getAttribute('tabindex') === '-1') return { selector: `#${CSS.escape(field.id)}` };
 const key = fieldKeys.find(key => field.hasAttribute(key));
 if (!key) return null;
 const ownerKeys = ['data-rack-row-id', 'data-simp-seg-id','data-component-node','data-component-member'];
 const rowKey = ownerKeys.find(attr => field.closest(`[${attr}]`));
 const attr = (el, name) => `[${name}="${CSS.escape(el.getAttribute(name))}"]`;
 const row = rowKey ? attr(field.closest(`[${rowKey}]`), rowKey) + ' ' : '';
 const qualifier = field.hasAttribute('data-field') ? attr(field, 'data-field') : '';
 return { selector: row + attr(field, key) + qualifier, value: field.value, defaultValue: field.defaultValue, selection: field.selectionStart, end: field.selectionEnd };
}

function restoreField(host, focus) {
 const field = focus && host.querySelector(focus.selector);
 if (!field || field.disabled || !field.getClientRects().length) return;
 if (field.type !== 'checkbox' && focus.defaultValue !== undefined && field.defaultValue === focus.defaultValue) field.value = focus.value;
 field.focus({ preventScroll: true });
 if (focus.selection != null && typeof field.setSelectionRange === 'function') field.setSelectionRange(focus.selection, focus.end);
}

export function preserveEngineeringPanels(owner,host,scope,draw){
 if(!host)return draw();
 let memory=views.get(owner);if(!memory){memory={active:null,scopes:new Map()};views.set(owner,memory);}
 const focus = scope === memory.active && /^(RACK|BUNDLE):/.test(scope) ? focusedField(host) : null;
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
  restoreField(host,focus);
 }
 return result;
}
