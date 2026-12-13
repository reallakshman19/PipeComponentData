import {pagedRows} from './workstationPaging.js';
import {portableFields} from './portableProject.js';
import {detachChangedOwners,affectedPhysicalMembers,ownerInputKeys} from './physicalOwnerEdits.js';
import {supportPreset,supportKind,SUPPORT_PRESETS} from '../../../src/engine/frame/supportPresets.js';
// Editable canonical geometry. Source samples and imported routes remain unchanged.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const finite=Number.isFinite;
const clone=v=>JSON.parse(JSON.stringify(v));
const kinds=['PIPE','ELBOW','TEE','REDUCER','VALVE','FLANGE','OLET','RIGID'];
const dofs=['x','y','z','rx','ry','rz'];
const select=(attr,values,current)=>`<select ${attr}>${values.map(v=>`<option value="${esc(v)}" ${v===current?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
const number=(attr,v)=>`<input type="number" step="any" ${attr} value="${esc(v)}">`;
const nextId=(prefix,rows,seq)=>{let n=Number.isInteger(seq)?seq:1;while(rows.some(r=>r.id===prefix+n))n++;return {id:prefix+n,next:n+1};};
export function copyEditableRoute(geometry={}){
 return {...clone(geometry),unit:'mm',nodes:clone(geometry.nodes??[]),segments:clone(geometry.segments??[])};
}
export function editRoute(geometry={},action={}){
 const g=copyEditableRoute(geometry),{kind,id,key,value}=action;
 if(kind==='addNode'){const n=nextId('N',g.nodes,g.nextNodeId);g.nextNodeId=n.next;g.nodes.push({id:n.id,x:null,y:null,z:null,restraint:'FREE'});}
 if(kind==='addMember'){const n=nextId('M',g.segments,g.nextMemberId);g.nextMemberId=n.next;g.segments.push({id:n.id,type:'PIPE',startNodeId:'',endNodeId:'',diameter:null,thickness:null,material:'',meta:{}});}
 if(kind==='moveNode')g.nodes=g.nodes.map(n=>n.id===id?{...n,...Object.fromEntries(['x','y','z'].filter(k=>finite(value?.[k])).map(k=>[k,value[k]]))}:n);
 if(kind==='node')g.nodes=g.nodes.map(n=>{
  if(n.id!==id)return n;
  if(['x','y','z'].includes(key))return {...n,[key]:value};
  if(key==='massKg'){const meta={...n.meta};if(value===null||value===undefined||value==='')delete meta.massKg;else meta.massKg=value;return {...n,meta};}
  if(key==='rackGroup')return {...n,meta:{...n.meta,rackGroup:String(value??'').trim()||undefined}};
  if(key==='restraint'&&SUPPORT_PRESETS.includes(value))return {...n,restraint:value,meta:{...n.meta,analysisDatum:undefined,sketcherSupport:{...n.meta?.sketcherSupport,restraint:supportPreset(value)}}};
  return n;
 });
 if(kind==='member')g.segments=g.segments.map(s=>{
  if(s.id!==id||!['startNodeId','endNodeId','type','diameter','thickness','material'].includes(key))return s;
  const meta={...s.meta,pipe:s.meta?.pipe?{...s.meta.pipe}:undefined};
  if(key==='diameter'||key==='thickness'){const k=key==='diameter'?'od_mm':'wall_mm';meta[k]=value;if(meta.pipe)meta.pipe[k]=value;}
  if(['type','diameter','thickness'].includes(key)&&['SOURCE_VALUE','ENRICHED_SOURCE'].includes(meta.massBasis))for(const k of ['massKg','massKgPerM','massSource','massBasis','massSourceRow','massWeightKey'])delete meta[k];
  if(['type','diameter','thickness'].includes(key)){delete meta.catalogRowId;delete meta.catalogWeightKey;delete meta.useCatalogSection;delete meta.sectionSource;}
  if(key==='type'){delete meta.arc;delete meta.bendFactors;delete meta.bendFactorMethod;delete meta.rigid;}
  if(key==='material'&&meta.thermalDerived){delete meta.modulusMPa;delete meta.thermalStrain;delete meta.materialOptions;delete meta.materialCurves;}
  return {...s,[key]:value,meta};
 });
 if(kind==='removeMember')g.segments=g.segments.filter(s=>s.id!==id);
 if(kind==='removeNode'){g.nodes=g.nodes.filter(n=>n.id!==id);g.segments=g.segments.filter(s=>s.startNodeId!==id&&s.endNodeId!==id);g.junctions=(g.junctions??[]).filter(j=>j.startNodeId!==id&&j.endNodeId!==id);}
 // Mapping and diagnostics belonged to the imported graph, not this edited projection.
 delete g.adapterMapping;delete g.errors; // Preserve source warnings for traceability.
 return detachChangedOwners(geometry,g,action);
}
export function routeIssues(g){
 const issues=[],ids=new Set();
 for(const n of g.nodes??[]){if(!n.id||ids.has(n.id))issues.push('Duplicate or blank node ID: '+n.id);ids.add(n.id);if(![n.x,n.y,n.z].every(finite))issues.push(n.id+': supply all three coordinates.');if(n.meta?.massKg!=null&&(!finite(n.meta.massKg)||n.meta.massKg<0))issues.push(n.id+': nodal mass must be finite and nonnegative.');}
 const nodes=new Map((g.nodes??[]).map(n=>[n.id,n])),seen=new Set();
 for(const s of g.segments??[]){const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);if(seen.has(s.id)||!s.id)issues.push('Duplicate or blank member ID: '+s.id);seen.add(s.id);if(!a||!b||a===b)issues.push(s.id+': select two different endpoints.');else if([a.x,a.y,a.z,b.x,b.y,b.z].every(finite)&&Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)===0)issues.push(s.id+': member length is zero.');}
 return issues;
}
export function routeEditPatch(n3,action){
 const before=n3.editableGeometry??{unit:'mm',nodes:[],segments:[]},editableGeometry=editRoute(before,action),nodes=new Set(editableGeometry.nodes.map(n=>n.id)),members=new Set(editableGeometry.segments.map(s=>s.id));
 const keep=(o,set)=>Object.fromEntries(Object.entries(o??{}).filter(([id])=>set.has(id)));
 const componentOverrides=keep(n3.componentOverrides,members),{direct,detached,coordinate}=affectedPhysicalMembers(before,action);
 for(const id of new Set([...direct,...detached]))if(members.has(id)){const m={...componentOverrides[id]};if(detached.has(id))for(const k of [...ownerInputKeys,'useCatalogSection'])delete m[k];if(direct.has(id)&&(coordinate||['startNodeId','endNodeId'].includes(action.key)))for(const k of ['arc','bendFactors','bendFactorMethod'])delete m[k];componentOverrides[id]=m;}
 if(action.kind==='member'&&['type','diameter','thickness','material'].includes(action.key)){
  const m={...componentOverrides[action.id]};if(action.key==='material'){delete m.materialOverride;delete m.curveDraft;delete m.codeDraft;}else for(const k of ['catalogRowId','catalogWeightKey','useCatalogSection','arc','bendFactors','bendFactorMethod','rigid'])delete m[k];componentOverrides[action.id]=m;
 }
 return {editableGeometry,componentOverrides,staticLoads:n3.staticLoads&&nodes.has(n3.staticLoads.nodeId)?n3.staticLoads:undefined,arcDrafts:keep(n3.arcDrafts,new Set([...members].filter(id=>!direct.has(id)))),contacts:n3.contacts?.filter(c=>nodes.has(c.nodeId)),pressureSurfaces:n3.pressureSurfaces?.filter(s=>(!s.nodeId||nodes.has(s.nodeId))&&(!s.segmentId||members.has(s.segmentId))),junctionEdits:n3.junctionEdits?.filter(j=>members.has(j.segmentId)),frameSettings:{...n3.frameSettings,nodeOverrides:keep(n3.frameSettings?.nodeOverrides,nodes)},caseNodeOverrides:Object.fromEntries(Object.entries(n3.caseNodeOverrides??{}).map(([id,v])=>[id,keep(v,nodes)]))};
}
// Preserve source-specific inputs independently when switching between route sources.
export function switchRouteSource(n3,sourceMode,extra={}){
 const keys=[...new Set([...portableFields.filter(k=>!['solverId','executionMode'].includes(k)),'portableProject','projectMessage','selectedComponentId','selectedBoundaryNodeId','displayCaseId'])];
 const current=Object.fromEntries(keys.map(k=>[k,n3[k]]));current.nodeOverrides=n3.frameSettings?.nodeOverrides;
 const sourceEdits={...n3.sourceEdits,[n3.sourceMode??'sectionLine']:current};
 const saved=sourceEdits[sourceMode]??{},defaults={componentOverrides:{},arcDrafts:{},contacts:undefined,pressureSurfaces:[],caseNodeOverrides:{},selectedComponentId:null,selectedBoundaryNodeId:null,junctionEdits:[],historySteps:[],staticLoads:undefined,displayCaseId:undefined};
 const incoming=extra.editableGeometry?current:saved;
 for(const key of keys)if(!Object.hasOwn(defaults,key))defaults[key]=undefined;
 return {...defaults,...Object.fromEntries(keys.filter(k=>Object.hasOwn(incoming,k)).map(k=>[k,incoming[k]])),frameSettings:{...(incoming.frameSettings??{}),nodeOverrides:incoming.nodeOverrides??{}},sourceMode,sourceEdits,...extra};
}
export function renderRouteEditor(n3,view=null){
 const g=n3.editableGeometry??{nodes:[],segments:[]},nodeIds=['',...g.nodes.map(n=>n.id)];
 const nodePage=view?pagedRows('editNodes',g.nodes,view,n=>n):{rows:g.nodes,controls:''},memberPage=view?pagedRows('editMembers',g.segments,view,s=>s):{rows:g.segments,controls:''};
 const nodes=nodePage.rows.map(n=>`<tr data-route-node="${esc(n.id)}"><td>${esc(n.id)}${n.meta?.analysisDatum?' · analysis datum':''}</td>${['x','y','z'].map(k=>`<td>${number('data-route-node-field="'+k+'"',n[k])}</td>`).join('')}<td>${select('data-route-node-field="restraint"',[...SUPPORT_PRESETS,'CUSTOM'],supportKind(n))}</td><td><input data-route-node-field="rackGroup" value="${esc(n.meta?.rackGroup)}" placeholder="Optional bent ID"></td><td data-node-declared-mass="${esc(n.id)}">${number('data-route-node-field="massKg" min="0" aria-label="Declared nodal mass kg for '+esc(n.id)+'"',n.meta?.massKg)}${n3.frameSettings?.nodeOverrides?.[n.id]?.massKg!=null?'<small>Base override: '+esc(n3.frameSettings.nodeOverrides[n.id].massKg)+' kg takes precedence</small>':''}</td><td><button type="button" data-route-remove-node="${esc(n.id)}">Remove node + attached members</button></td></tr>`).join('');
 const sharedEndpoints=view&&nodeIds.length>view.pageSize,endpoint=(key,value)=>sharedEndpoints?'<input list="flex-route-endpoints" data-route-member-field="'+key+'" value="'+esc(value)+'" aria-label="'+key+'">':select('data-route-member-field="'+key+'"',nodeIds,value);
 const members=memberPage.rows.map(s=>`<tr data-route-member="${esc(s.id)}"><td>${esc(s.id)}</td><td>${endpoint('startNodeId',s.startNodeId)}</td><td>${endpoint('endNodeId',s.endNodeId)}</td><td>${select('data-route-member-field="type"',kinds.includes(s.type)?kinds:[...kinds,s.type],s.type)}</td><td>${number('data-route-member-field="diameter"',s.meta?.pipe?.od_mm??s.meta?.od_mm??s.diameter)}</td><td>${number('data-route-member-field="thickness"',s.meta?.pipe?.wall_mm??s.meta?.wall_mm??s.thickness)}</td><td><input data-route-member-field="material" value="${esc(s.material)}"></td><td><button type="button" data-route-remove-member="${esc(s.id)}">Remove</button></td></tr>`).join('');
 return `<details class="bundle-card" data-n3-section="route-editor" open><summary><strong>Editable 3D route — nodes and members</strong></summary><p class="muted">All coordinates and dimensions in mm. Select physical supports; use the existing restraint and load editor for additional directions, springs and forces. Blank values remain blank. Nodal mass is a translational point mass in kg, separate from component mass or rotary inertia. Named case/base mass overrides retain precedence.</p><h4>Nodes</h4><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>X</th><th>Y</th><th>Z</th><th>Support</th><th>Rack support ID</th><th>Declared nodal mass kg</th><th></th></tr></thead><tbody>${nodes}</tbody></table></div>${nodePage.controls}<button type="button" data-route-add-node>Add node</button><h4>Members</h4>${sharedEndpoints?'<datalist id="flex-route-endpoints">'+nodeIds.map(id=>'<option value="'+esc(id)+'"></option>').join('')+'</datalist>':''}<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>ID</th><th>Start</th><th>End</th><th>Type</th><th>OD</th><th>Wall</th><th>Material</th><th></th></tr></thead><tbody>${members}</tbody></table></div>${memberPage.controls}<button type="button" data-route-add-member>Add member</button>${routeIssues(g).map(w=>'<p class="muted">'+esc(w)+'</p>').join('')}</details>`;
}
export function bindRouteEditor(host,n3,actions){
 const apply=a=>actions.updateNetwork3d?.(routeEditPatch(n3,a)),value=el=>el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
 for(const kind of ['node','member'])host.querySelectorAll('[data-route-'+kind+'-field]').forEach(el=>el.addEventListener('change',()=>apply({kind,id:el.closest('[data-route-'+kind+']').getAttribute('data-route-'+kind),key:el.getAttribute('data-route-'+kind+'-field'),value:value(el)})));
 for(const [kind,tag] of [['addNode','add-node'],['addMember','add-member']])host.querySelector('[data-route-'+tag+']')?.addEventListener('click',()=>apply({kind}));
 for(const [kind,tag] of [['removeNode','remove-node'],['removeMember','remove-member']])host.querySelectorAll('[data-route-'+tag+']').forEach(el=>el.addEventListener('click',()=>apply({kind,id:el.getAttribute('data-route-'+tag)})));
}
