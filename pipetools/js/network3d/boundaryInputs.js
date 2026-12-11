import {ALL_CASES,projectBoundaryMap,patchProjectBoundary} from './projectCaseEdits.js';
import {supportPreset,modelRestraint,SUPPORT_PRESETS} from '../../../src/engine/frame/supportPresets.js';
const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
const sel=(attr,items,v)=>`<select ${attr}>${items.map(([k,label])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
const inp=(attr,v)=>`<input type="number" step="any" ${attr} value="${esc(v)}">`;
const keys=['x','y','z','rx','ry','rz'];
export function boundaryCaseSelection(n3,cases){const common=n3.projectCaseSpec?ALL_CASES:'BASE',requested=n3.selectedBoundaryCaseId;const caseId=requested??common,stale=caseId!==common&&!cases.some(c=>c.id===caseId);return {caseId,stale,common};}
export function boundaryNodeSelection(n3,geometry){const nodes=geometry.nodes??[],requested=n3.selectedBoundaryNodeId,node=requested==null?nodes[0]:nodes.find(n=>n.id===requested);return {node,nodeId:requested??node?.id??null,nodeStale:requested!=null&&!node};}
function selection(n3,geometry,cases){return {...boundaryNodeSelection(n3,geometry),...boundaryCaseSelection(n3,cases)};}
export function updateBoundaryPreset(n3,nodeId,caseId,preset){
 const owned=patchProjectBoundary(n3,caseId,nodeId,'restraint',null,preset==='INHERIT'?{}:supportPreset(preset));if(owned)return owned;
 const map=caseId==='BASE'?n3.frameSettings?.nodeOverrides??{}:n3.caseNodeOverrides?.[caseId]??{};
 const node={...map[nodeId],restraint:preset==='INHERIT'?{}:supportPreset(preset)};
 const updated={...map,[nodeId]:node};
 return caseId==='BASE'?{frameSettings:{...n3.frameSettings,nodeOverrides:updated}}:{caseNodeOverrides:{...n3.caseNodeOverrides,[caseId]:updated}};
}
export function updateBoundaryField(n3,nodeId,caseId,group,key,value){
 const owned=patchProjectBoundary(n3,caseId,nodeId,group,key,value);if(owned)return owned;
 const map=caseId==='BASE'?n3.frameSettings?.nodeOverrides??{}:n3.caseNodeOverrides?.[caseId]??{};
 const node={...map[nodeId]},fields={...node[group]};
 if(value==null||value==='')delete fields[key];else fields[key]=value;
 const updated={...map,[nodeId]:{...node,[group]:fields}};
 return caseId==='BASE'?{frameSettings:{...n3.frameSettings,nodeOverrides:updated}}:{caseNodeOverrides:{...n3.caseNodeOverrides,[caseId]:updated}};
}
export function renderBoundaryInputs(n3,geometry,cases){
 const {node,nodeId,nodeStale,caseId,stale,common}=selection(n3,geometry,cases),base=n3.frameSettings?.nodeOverrides?.[node?.id]??{},current=projectBoundaryMap(n3,caseId)?.[node?.id]??(caseId==='BASE'?base:n3.caseNodeOverrides?.[caseId]?.[node?.id]??{});
 const model=modelRestraint(node);
 const rows=keys.map((k,i)=>{
  const inherited=n3.projectCaseSpec||caseId==='BASE'?model[k]??false:base.restraint?.[k]??model[k]??false;
  return `<tr><td>${k.toUpperCase()}</td><td>${sel('data-n3-restraint="'+k+'"',[['','Inherit ('+(inherited?'fixed':'free')+')'],['true','Fixed'],['false','Free']],current.restraint?.[k]??'')}</td><td>${inp('data-n3-load="'+k+'"',current.loads?.[k])} ${i<3?'N':'Nmm'}</td><td>${inp('data-n3-spring="'+k+'"',current.springs?.[k])} ${i<3?'N/mm':'Nmm/rad'}</td><td>${inp('data-n3-movement="'+k+'"',current.movement?.[k])} ${i<3?'mm':'rad'}</td></tr>`;
 }).join('');
 const surfaces=(n3.pressureSurfaces??[]).map((p,i)=>`<tr data-n3-surface-row="${i}"><td>${esc(p.id)}</td><td><input data-n3-surface="actionId" value="${esc(p.actionId)}" placeholder="Physical action ID"></td><td>${sel('data-n3-surface="segmentId"',[['','Select member'],...(geometry.segments??[]).map(s=>[s.id,s.id])],p.segmentId)}</td><td>${sel('data-n3-surface="end"',[['START','Start'],['END','End']],p.end)}</td><td>${inp('data-n3-surface="pressureMPa"',p.pressureMPa)}</td><td>${inp('data-n3-surface="effectiveAreaMm2"',p.effectiveAreaMm2)}</td><td><button data-n3-remove-surface="${i}" type="button">Remove</button></td></tr>`).join('');
 return `<details class="bundle-card" data-n3-section="boundaries"><summary><strong>Restraints, springs and nodal loads</strong></summary><div class="bundle-form-grid"><label>Node ${sel('data-n3-boundary-node',[...(geometry.nodes??[]).map(n=>[n.id,n.id]),...(nodeStale?[[nodeId,'Unavailable: '+nodeId]]:[])],nodeId)}</label><label>Input state ${sel('data-n3-boundary-case',[[common,'Base / all cases'],...cases.map(c=>[c.id,c.id]),...(stale?[[caseId,'Unavailable: '+caseId]]:[])],caseId)}</label></div><p class="muted">${n3.projectCaseSpec?'Captured cases own their effective settings; select an actual case or explicitly edit all cases. Blank removes that override.':'Blank values inherit model/base values.'} Loads are signed global components; case overrides replace matching base components. Prescribed movement imposes a fixed pipe displacement, not elastic support-base motion. A spring on that DOF does not model a moving spring base.</p>${stale?'<p role="status">Selected input state '+esc(caseId)+' is unavailable. Choose the actual case or explicitly select all cases; other inputs remain editable.</p>':nodeStale?'<p role="status">Selected node '+esc(nodeId)+' is unavailable. Select an actual node; no different boundary has been substituted.</p>':node?`<label>Support preset ${sel('data-n3-preset',[['','Select preset'],['INHERIT','Clear restraint overrides'],...SUPPORT_PRESETS.map(k=>[k,k.replaceAll('_',' ')])],'')}</label><div class="bundle-form-grid"><label>Exact linear support record ID<input data-n3-support-source="supportRecordId" value="${esc(base.supportRecordId??node.meta?.supportRecordId)}"></label><label>Support identity<input data-n3-support-source="supportIdentity" value="${esc(base.supportIdentity??node.meta?.supportIdentity)}"></label></div><p class="muted">Source selections apply to base state; explicit spring values and restraints retain precedence. Guides and stops are bilateral global-axis constraints. Springs and imposed movements remain separate.</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>DOF</th><th>Restraint</th><th>Force/moment</th><th>Spring</th><th>Movement</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p>No nodes available.</p>'}<h4>Closed-end pressure boundaries</h4><p class="muted">Use actual closed terminals only. Blank pressure uses frame/case pressure; blank area uses nominal bore. Use the same physical action ID for alternate representations; distinct IDs for independent actions.</p><label>Standalone pressure (MPa) ${inp('data-n3-frame-pressure',n3.framePressureMPa)}</label><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>Action owner</th><th>Member</th><th>Port</th><th>Override MPa</th><th>Area mm²</th><th></th></tr></thead><tbody>${surfaces}</tbody></table></div><button data-n3-add-surface type="button">Add closed end</button></details>`;
}
export function bindBoundaryInputs(host,n3,geometry,cases,actions){
 const patch=p=>actions.updateNetwork3d?.(p),{node,caseId}=selection(n3,geometry,cases),val=el=>el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
 for(const [attr,key] of [['boundary-node','selectedBoundaryNodeId'],['boundary-case','selectedBoundaryCaseId'],['frame-pressure','framePressureMPa']])host.querySelector('[data-n3-'+attr+']')?.addEventListener('change',e=>patch({[key]:val(e.target)}));
 for(const [a,g] of [['restraint','restraint'],['load','loads'],['spring','springs'],['movement','movement']]){
  const attr='data-n3-'+a;host.querySelectorAll('['+attr+']').forEach(el=>el.addEventListener('change',()=>{const v=val(el);patch(updateBoundaryField(n3,node.id,caseId,g,el.getAttribute(attr),a==='restraint'?(v===''?null:v==='true'):v));}));
 }
 host.querySelector('[data-n3-preset]')?.addEventListener('change',e=>{if(node&&e.target.value)patch(updateBoundaryPreset(n3,node.id,caseId,e.target.value));});
 host.querySelectorAll('[data-n3-support-source]').forEach(el=>el.addEventListener('change',()=>{const overrides={...n3.frameSettings?.nodeOverrides},old={...overrides[node.id]},key=el.dataset.n3SupportSource;if(el.value.trim())old[key]=el.value.trim();else delete old[key];overrides[node.id]=old;patch({frameSettings:{...n3.frameSettings,nodeOverrides:overrides}});}));
 const surfaces=n3.pressureSurfaces??[];
 host.querySelectorAll('[data-n3-surface]').forEach(el=>el.addEventListener('change',()=>{const i=Number(el.closest('[data-n3-surface-row]').dataset.n3SurfaceRow);patch({pressureSurfaces:surfaces.map((p,j)=>i===j?{...p,[el.dataset.n3Surface]:val(el)}:p)});}));
 host.querySelector('[data-n3-add-surface]')?.addEventListener('click',()=>{let i=1;while(surfaces.some(p=>p.id==='END'+i))i++;patch({pressureSurfaces:[...surfaces,{id:'END'+i,kind:'CLOSED_END',segmentId:'',end:'END'}]});});
 host.querySelectorAll('[data-n3-remove-surface]').forEach(el=>el.addEventListener('click',()=>patch({pressureSurfaces:surfaces.filter((_,i)=>i!==Number(el.dataset.n3RemoveSurface))})));
}
export function renderBoundaryResults(result){
 const p=result?.pressureThrusts??[],nodes=Object.entries(result?.nodeResults??{}).filter(([,r])=>r.fixed?.length||r.springs?.some(k=>k>0)||r.contacts?.length||r.reaction?.some(x=>Math.abs(x)>1e-8));
 return `${nodes.length?`<h4>Nodal reactions and displacement</h4><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>Fx/Fy/Fz N</th><th>Mx/My/Mz Nmm</th><th>Ux/Uy/Uz mm</th></tr></thead><tbody>${nodes.map(([id,r])=>`<tr><td>${esc(id)}</td><td>${esc(r.reaction.slice(0,3).map(num).join(' / '))}</td><td>${esc(r.reaction.slice(3).map(num).join(' / '))}</td><td>${esc(r.displacement.slice(0,3).map(num).join(' / '))}</td></tr>`).join('')}</tbody></table></div>`:''}${p.length?`<h4>Resolved pressure thrusts</h4><table class="bundle-table"><thead><tr><th>Surface</th><th>Node</th><th>Basis</th><th>Force N</th><th>Moment Nmm</th></tr></thead><tbody>${p.map(r=>`<tr><td>${esc(r.id??'—')}</td><td>${esc(r.nodeId)}</td><td>${esc(r.kind??r.basis)}</td><td>${esc(r.forceN.map(num).join(' / '))}</td><td>${esc((r.momentNmm??[]).map(num).join(' / '))}</td></tr>`).join('')}</tbody></table>`:''}`;
}
