import {methodDescription} from '../common/analysisMethodView.js';
// Non-FEA workstation: one source model, case request, and revision-keyed result.
import {solverInputKey} from './solveCache.js';
import {renderRouteView,bindRouteView} from './routeView.js';
import {renderRouteEditor,bindRouteEditor} from './geometryEditor.js';
import {renderNetworkInputs,bindNetworkInputs,networkCatalogState,retryNetworkCatalog} from './analysisInputs.js';
import {renderPortableProject,bindPortableProject} from './portableProjectUI.js';
import {renderStaticLoads,bindStaticLoads} from './staticLoads.js';
import {isLiveCatalog,setRackCatalogAuthority} from '../../../src/engine/project/catalogAuthority.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=v=>Number.isFinite(v)?Number(v.toPrecision(6)).toString():'—',vector=(v,f=1)=>Array.isArray(v)?v.map(x=>number(x*f)).join(' / '):'—';
const tabs=['Model','Properties','Supports','Loads','Results'],requests=new WeakMap();
const table=(head,rows)=>'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const td=v=>'<td>'+esc(v)+'</td>',row=a=>'<tr>'+a.map(td).join('')+'</tr>';
const select=(attr,values,current)=>'<select '+attr+'>'+values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
const btn=(attr,id,label,selected)=>'<button type="button" '+attr+'="'+esc(id)+'" aria-pressed="'+Boolean(selected)+'">'+esc(label)+'</button>';
const style='<style>.physical-flex-shell{display:flex;flex-direction:column;min-height:0;height:100%;min-width:0;overflow:hidden}.physical-flex-shell>.pipe-span-header,.physical-flex-shell>.flex-tabs{flex:0 0 auto;position:relative;z-index:2}.physical-flex-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:8px}.physical-flex-scroll>*{flex:0 0 auto}.flex-workstation{display:grid;grid-template-columns:minmax(120px,18%) minmax(0,1fr) minmax(250px,36%);gap:8px;align-items:start}.flex-workstation aside{min-width:0;max-height:58vh;overflow:auto}.flex-workstation [data-flex-inspector]{min-width:0;max-height:62vh;overflow:auto}.flex-tree{display:flex;flex-direction:column;gap:3px}.flex-tree button{text-align:left;overflow-wrap:anywhere}.flex-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.flex-tabs button[aria-selected="true"],.flex-tree button[aria-pressed="true"]{border-color:var(--accent,#38bdf8);background:var(--input-bg);font-weight:bold}.flex-workstation [data-flex-view]{min-width:0}.flex-results{margin-top:10px}.flex-workstation [hidden],.flex-results[hidden]{display:none!important}@media(max-width:900px){.flex-workstation{grid-template-columns:minmax(0,1fr)}.flex-workstation aside{max-height:130px}.flex-workstation [data-flex-inspector]{max-height:none}}</style>';
export function flexibilityRequestKey(input){return solverInputKey('physical-flexibility-cases',input.payload,input.componentRows);}
export function cancelFlexibilityRequest(state){requests.delete(state);}
function inputInspector(geom,frame,n3,tab,settings){
 const m=geom.segments.find(x=>x.id===n3.selectedComponentId)??geom.segments[0],n=geom.nodes.find(x=>x.id===n3.selectedBoundaryNodeId)??geom.nodes[0],rec=frame?.results?.inputRecords?.[m?.id];
 if(tab==='Properties'&&m)return '<h4>'+esc(m.id)+' · '+esc(m.type)+'</h4>'+table(['Property','Value'],[['Material',m.material],['OD mm',m.meta?.pipe?.od_mm??m.meta?.od_mm??m.diameter],['Wall mm',m.meta?.pipe?.wall_mm??m.meta?.wall_mm??m.thickness],['Operating °F',settings.tOperateOverrideF??m.meta?.tOperate??settings.tOperate],['Installation °F',m.meta?.tInstall??settings.tInstall],['E MPa',rec?.section?.E??m.meta?.modulusMPa??settings.modulusMPa],['G MPa',rec?.section?.G??m.meta?.shearModulusMPa??settings.shearModulusMPa],['Dry kg',rec?.mass?.steelKg],['Fluid kg',rec?.mass?.fluidKg],['Insulation kg',rec?.mass?.insKg],['Catalog',rec?.mass?.catalogRowId??m.meta?.catalogRowId],['Fitting basis',rec?.fitting?.status],['In-plane flexibility',rec?.fitting?.factors?.flexibilityInPlane],['Out-of-plane flexibility',rec?.fitting?.factors?.flexibilityOutOfPlane],['In-plane SIF',rec?.fitting?.stressFactors?.inPlane],['Out-of-plane SIF',rec?.fitting?.stressFactors?.outOfPlane],['Factor source',rec?.fitting?.factors?.source],['Stress factor basis',rec?.fitting?.stressFactors?'Bending factor screen':'Not supplied / nominal only']].map(x=>row(x.map(v=>v??'Not supplied'))));
 if(tab==='Supports'&&n)return '<h4>'+esc(n.id)+'</h4>'+table(['Item','Input'],[['Coordinates mm',vector([n.x,n.y,n.z])],['Restraint',n.restraint??'Not supplied'],['Resolved support DOF',Object.keys(frame?.results?.physicalProject?.nodes?.find(x=>x.id===n.id)?.supports??{}).join(', ')||'Not calculated'],['Reaction N / Nmm',vector(frame?.results?.nodeResults?.[n.id]?.reaction)]].map(row));
 if(tab==='Loads')return table(['Item','Input'],[['Acceleration mm/s²',vector(settings.accelerationMmS2)],['Pressure MPa',settings.pressure?.internalMPa??settings.pressureMPa??'Not supplied'],['Thermal',settings.thermalEnabled===false?'Off':'On'],['Mechanical factor',settings.caseMechanicalFactor??1]].map(row));
 return '<p class="muted">Select a physical component or node. Source inputs remain available independently of calculation.</p>';
}
function resultTables(frame,geom,n3,ranges={}){
 if(!frame?.results?.nodeResults)return '<p>No current solved result. Calculate using the current inputs.</p>';
 const r=frame.results,m=geom.segments.find(s=>s.id===n3.selectedComponentId)??geom.segments[0],stations=r.memberResults?.[m?.id]?.stations??[];
 const nodes=Object.entries(r.nodeResults),members=Object.entries(r.memberResults??{});
 const maxU=Math.max(0,...nodes.map(([,n])=>Math.hypot(...n.displacement)));
 const supports=nodes.filter(([,n])=>n.fixed?.length||n.springs?.some(v=>v>0));
 return '<div class="bundle-form-grid"><div><strong>Maximum node movement</strong><p>'+number(maxU)+' mm</p></div><div><strong>Known applied mass</strong><p>'+number(r.totalMassKg)+' kg</p></div><div><strong>Physical members</strong><p>'+number(r.diagnostics?.physicalMembers)+'</p></div></div>'+
 '<details open class="bundle-card"><summary>Support reactions (support on pipe)</summary>'+table(['Node','Fx / Fy / Fz kN','Mx / My / Mz kNm'],supports.map(([id,n])=>row([id,vector(n.reaction.slice(0,3),.001),vector(n.reaction.slice(3),1e-6)])))+'</details>'+
 '<details class="bundle-card"><summary>Node movements</summary>'+table(['Node','Ux / Uy / Uz mm','Rx / Ry / Rz rad'],nodes.map(([id,n])=>row([id,vector(n.displacement),vector(n.rotation)])))+'</details>'+
 '<details open class="bundle-card"><summary>Physical member stress and force results</summary>'+table(['Member','Length mm','Sampled |axial| MPa','Sampled bending MPa','Factor-intensified VM MPa'],members.map(([id,m])=>'<tr><td>'+btn('data-flex-member',id,id,id===n3.selectedComponentId)+'</td>'+td(number(m.lengthMm))+td(number(Math.max(...m.stations.map(s=>Math.abs(s.nominalAxialMPa??NaN)))))+td(number(Math.max(...m.stations.map(s=>s.nominalBendingMPa??NaN))))+td(number(m.intensifiedMaxEquivalentStressMPa))+'</tr>'))+
 '<h4>'+esc(m?.id)+' — recovered physical stations</h4>'+table(['Station mm','Side','Axial kN','Global force kN','Global moment kNm','Bending MPa','Ux / Uy / Uz mm','Rx / Ry / Rz rad','Pressure + mechanical VM MPa'],stations.map(s=>row([number(s.stationMm),s.side,number(s.axialN*.001),vector(s.forceN,.001),vector(s.momentNmm,1e-6),number(s.nominalBendingMPa),vector(s.displacement),vector(s.rotation),number(s.pressureCombined?.governing?.vonMisesMPa)])))+'<p class="muted">Nominal station values; not code stress compliance or continuous extrema.</p></details>'+
 '<details class="bundle-card"><summary>Physical mass and source record</summary>'+table(['Member','Dry kg','Fluid kg','Insulation kg','Known kg','Source'],Object.entries(r.inputRecords??{}).map(([id,m])=>row([id,number(m.mass.steelKg),number(m.mass.fluidKg),number(m.mass.insKg),number(m.mass.totalKg),m.mass.basis])))+'</details>'+
 Object.values(ranges).map(range=>'<details class="bundle-card"><summary>Signed force range '+esc(range.id)+'</summary>'+table(['Member','Sampled nominal range MPa','Status'],Object.entries(range.members??{}).map(([id,v])=>row([id,number(v.stressMPa),v.status])))+(range.warnings??[]).map(w=>'<p>'+esc(w)+'</p>').join('')+'</details>').join('')+
 (r.memberResults?.[m?.id]?.extrema?'<details open class="bundle-card"><summary>Continuous section extrema — numerical search</summary>'+table(['Quantity','Minimum','Station mm','Maximum','Station mm'],Object.entries(r.memberResults[m.id].extrema.quantities).map(([k,v])=>row([k,number(v.min?.value),number(v.min?.stationMm),number(v.max?.value),number(v.max?.stationMm)])))+'<p class="muted">Numerical search, not a certified upper bound or code stress check.</p></details>':'')+
 '<details class="bundle-card"><summary>Calculation diagnostics</summary>'+table(['Metric','Value'],Object.entries(r.diagnostics??{}).map(([k,v])=>row([k,v])))+'</details>';
}
function saveResult(data){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='physical-flexibility-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function renderFlexibilityWorkstation(state,actions,target,input,runStatic,cancelPending){
 const {n3,resolved,error,linked,geom,settings,caseSpec,componentRows}=input,raw=state.network3d??{},tab=tabs.includes(raw.flexibilityTab)?raw.flexibilityTab:'Model';
 const editOwner=Boolean(n3.rackPhysicalOwner),editActions=editOwner?{...actions,updateNetwork3d:patch=>actions.updateRackPhysicalEditor?.(n3.rackPhysicalOwner,patch)}:actions;
 const key=flexibilityRequestKey(input),requested=requests.get(state)===key;
 if(!requested)cancelPending(state);
 const run=requested&&!error?runStatic(state,input,actions.rerender):{result:null,pending:false};
 const all=run.result?.results?.cases??{},frames=Object.fromEntries(Object.entries(all).map(([k,c])=>[k,c.frame]));
 const caseIds=Object.keys(frames),caseId=caseIds.includes(raw.displayCaseId)?raw.displayCaseId:caseIds.includes(resolved.sourceCaseId)?resolved.sourceCaseId:caseIds[0];
 const frame=frames[caseId],warnings=[...new Set([...(resolved.sourceWarnings??[]),...(input.analysisMethod?.warnings??[]),...(error?[error]:[]),...(run.warning?[run.warning]:[]),...(run.result?.warnings??[]),...(frame?.warnings??[])])];
 const sourceLabel=linked?'Linked rack '+resolved.sourceLineId+' / '+resolved.sourceCaseId:n3.sourceMode==='editableRoute'?'Editable project':'Independent source';
 const nodes=(geom.nodes??[]).filter(n=>[n.x,n.y,n.z].every(Number.isFinite)),viewGeometry={...geom,nodes};
 // Physical displacement is recovered by integrating the solved section strain field.
 const route=renderRouteView(viewGeometry,frame,null,n3).replace('Samples per beam','Samples per physical member').replace('Displaced beam overlay','Integrated displaced centerline');
 const owned=editOwner?state.sectionDesigner.lines.find(l=>l.id===n3.rackPhysicalOwner)?.physicalRoute:null;
 const editable=!linked||editOwner,editorGeometry=editOwner?n3.editableGeometry:geom;
 const importSource=n3.sourceMode==='customJson'?'<label>Canonical / AdapterGraph JSON<textarea data-flex-import rows="8">'+esc(n3.customJson)+'</textarea></label>':'';
 const project=editOwner?'<p>Editing rack-owned physical inputs. Changes affect the rack line.</p><button data-flex-catalog="LIVE">Use live catalog</button> <button data-flex-catalog="FROZEN">Freeze catalog</button>':renderPortableProject(n3);
 const sourceInputs=editable?renderNetworkInputs(n3,editorGeometry,componentRows,networkCatalogState(state)):'';
 target.innerHTML='<section class="physical-flex-shell">'+style+'<header class="pipe-span-header"><div><h3>3D Stress &amp; Network</h3><p>'+esc(sourceLabel)+' · Physical force/flexibility · no FEA mesh</p><p data-flex-method>'+methodDescription(input.analysisMethod)+'</p></div><div><button type="button" data-flex-calculate>Calculate</button> <button type="button" data-flex-cancel>Cancel / clear</button> <span class="chip" data-flex-status>'+esc(error?'Input incomplete':run.pending?'Calculating':frame?.status??'Not calculated / inputs changed')+'</span></div></header>'+
 '<div class="flex-tabs" role="tablist">'+tabs.map(t=>'<button type="button" role="tab" data-flex-tab="'+t+'" aria-selected="'+(tab===t)+'">'+t+'</button>').join('')+'</div>'+
 '<div class="physical-flex-scroll"><div class="flex-workstation"><aside class="bundle-card"><div class="flex-tree"><strong>Components ('+geom.segments.length+')</strong>'+geom.segments.map(s=>btn('data-flex-member',s.id,s.id+' · '+s.type,s.id===n3.selectedComponentId)).join('')+'<strong>Nodes ('+geom.nodes.length+')</strong>'+geom.nodes.map(n=>btn('data-flex-node',n.id,n.id+' · '+(n.restraint??'FREE'),n.id===n3.selectedBoundaryNodeId)).join('')+'</div></aside>'+
 '<div data-flex-view>'+route+'</div><aside data-flex-inspector class="bundle-card"><h4>'+tab+'</h4>'+inputInspector(geom,frame,n3,tab,settings)+
 (!editable?'<p class="muted">Linked source is read-only here. Edit in Section Designer, choose local overrides or edit a copy.</p>':'')+
 '<div data-flex-project '+(tab==='Model'?'':'hidden')+'>'+project+importSource+(n3.sourceMode==='editableRoute'?renderRouteEditor(n3):'')+'</div>'+
 '<div data-flex-inputs>'+sourceInputs+'</div></aside></div>'+
 '<section class="flex-results" '+(tab==='Results'?'':'hidden')+'><div class="segment-row"><label>Result case '+select('data-flex-case',caseIds,caseId)+'</label> <button data-flex-export '+(!frame?.results?.nodeResults?'disabled':'')+'>Export signed result JSON</button></div>'+resultTables(frame,geom,n3,run.result?.results?.ranges)+(caseIds.length?renderStaticLoads(n3,geom,frames):'')+'</section>'+
 (warnings.length?'<details class="bundle-card"><summary>Engineering warnings ('+warnings.length+')</summary><ul>'+warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul></details>':'')+'</div></section>';
 const show={Model:['route-editor'],Properties:['engineering-settings','components'],Supports:['boundaries'],Loads:['cases','boundaries'],Results:[]};
 target.querySelectorAll('[data-flex-inputs] [data-n3-section]').forEach(el=>{el.hidden=!show[tab].includes(el.dataset.n3Section);if(!el.hidden&&el.tagName==='DETAILS')el.open=true;});
 // Keep advanced numerical and unsupported code controls out of the primary editor.
 target.querySelectorAll('[data-flex-inputs] [data-n3-frame]').forEach(el=>{if(['sparseThresholdDof','taperRecoverySamples','factorCacheSize','contactLoadSteps','contactMaxStepCuts','codeEdition'].includes(el.dataset.n3Frame))el.closest('label')?.setAttribute('hidden','');if(el.dataset.n3Frame==='poisson'&&!el.value)el.placeholder='0.3 (screening; editable)';});
 target.querySelectorAll('[data-flex-inputs] [data-n3-setting="arcMaxAngleDeg"]').forEach(el=>el.closest('label')?.setAttribute('hidden',''));
 target.querySelectorAll('[data-flex-tab]').forEach(el=>el.addEventListener('click',()=>actions.updateNetwork3d?.({flexibilityTab:el.dataset.flexTab})));
 target.querySelectorAll('[data-flex-member]').forEach(el=>el.addEventListener('click',()=>actions.updateNetwork3d?.({selectedComponentId:el.dataset.flexMember})));
 target.querySelectorAll('[data-flex-node]').forEach(el=>el.addEventListener('click',()=>actions.updateNetwork3d?.({selectedBoundaryNodeId:el.dataset.flexNode})));
 target.querySelector('[data-flex-calculate]').addEventListener('click',()=>{requests.set(state,key);actions.updateNetwork3d?.({flexibilityTab:'Results'});});
 target.querySelector('[data-flex-cancel]').addEventListener('click',()=>{cancelFlexibilityRequest(state);cancelPending(state);actions.rerender?.();});
 target.querySelector('[data-flex-case]')?.addEventListener('change',e=>actions.updateNetwork3d?.({displayCaseId:e.target.value}));
 target.querySelector('[data-flex-export]')?.addEventListener('click',()=>{if(frame?.results?.nodeResults)saveResult({method:'physical-flexibility-cases',analysisMethod:input.analysisMethod,caseId,geometry:geom,settings:caseSpec,frame});});
 target.querySelector('[data-flex-import]')?.addEventListener('change',e=>actions.updateNetwork3d?.({customJson:e.target.value}));
 target.querySelectorAll('[data-flex-catalog]').forEach(el=>el.addEventListener('click',()=>{if(!owned)return;if(el.dataset.flexCatalog==='LIVE')retryNetworkCatalog(state,true);actions.updateSectionDesigner?.({type:'UPDATE_LINE',id:n3.rackPhysicalOwner,key:'physicalRoute',value:setRackCatalogAuthority(owned,el.dataset.flexCatalog,componentRows)});}));
 bindRouteView(target,n3,editOwner?n3.editableGeometry:viewGeometry,editActions);
 bindRouteEditor(target,n3,editActions);bindNetworkInputs(target,n3,editorGeometry,editActions);bindStaticLoads(target,n3,actions);
 bindPortableProject(target,{...n3,solverId:'physical-flexibility-cases'},{geometry:resolved.geom,settings,caseSpec,rows:componentRows,refreshCatalog:()=>retryNetworkCatalog(state,true),linked,selectedCaseId:caseId??input.staticCaseId,source:{mode:n3.sourceMode,sourceId:resolved.sourceLineId}},actions);
 target.querySelector('[data-n3-retry-catalog]')?.addEventListener('click',()=>{retryNetworkCatalog(state);actions.rerender?.();});
}
