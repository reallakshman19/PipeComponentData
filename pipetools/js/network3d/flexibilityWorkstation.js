import {frameDecision,renderDesignDecision} from '../common/designDecision.js';
import {renderDesignNavigation,bindDesignNavigation} from '../common/designNavigation.js';
import {jsonChunks,resultBlob} from './resultSerialization.js';
import {engineeringOutput,renderEngineeringOutput,bindEngineeringOutput} from './engineeringOutput.js';
import {rackNetworkPanel} from './rackNetworkPanel.js';
import {renderJunctionInputs,bindAdvancedInputs} from './advancedInputs.js';
import {resultTables} from './flexibilityResultsView.js';
import {workstationView,pagedRows,bindPaging,captureView,restoreView,pageSizes} from './workstationPaging.js';
import {methodDescription} from '../common/analysisMethodView.js';
// Non-FEA workstation: one source model, case request, and revision-keyed result.
import {createFlexibilityRequests,flexibilityRequestKey} from './flexibilityRequest.js';
export {flexibilityRequestKey} from './flexibilityRequest.js';
import {renderRouteView,bindRouteView} from './routeView.js';
import {renderRouteEditor,bindRouteEditor} from './geometryEditor.js';
import {renderNetworkInputs,bindNetworkInputs,networkCatalogState,retryNetworkCatalog} from './analysisInputs.js';
import {renderPortableProject,bindPortableProject} from './portableProjectUI.js';
import {renderStaticLoads,bindStaticLoads} from './staticLoads.js';
import {isLiveCatalog,setRackCatalogAuthority} from '../../../src/engine/project/catalogAuthority.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=v=>Number.isFinite(v)?Number(v.toPrecision(6)).toString():'—',vector=(v,f=1)=>Array.isArray(v)?v.map(x=>number(x*f)).join(' / '):'—';
const tabs=['Model','Properties','Supports','Loads','Results'],requests=createFlexibilityRequests();
const table=(head,rows)=>'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr>'+head.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
const td=v=>'<td>'+esc(v)+'</td>',row=a=>'<tr>'+a.map(td).join('')+'</tr>';
const select=(attr,values,current)=>'<select '+attr+'>'+values.map(v=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
const btn=(attr,id,label,selected)=>'<button type="button" '+attr+'="'+esc(id)+'" aria-pressed="'+Boolean(selected)+'">'+esc(label)+'</button>';
const style='<style>.physical-flex-shell{display:flex;flex-direction:column;min-height:0;height:100%;min-width:0;overflow:hidden}.physical-flex-shell>.pipe-span-header,.physical-flex-shell>.flex-tabs{flex:0 0 auto;position:relative;z-index:2}.physical-flex-scroll{flex:1 1 auto;min-height:0;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:8px}.physical-flex-scroll>*{flex:0 0 auto}.flex-workstation{display:grid;grid-template-columns:minmax(120px,18%) minmax(0,1fr) minmax(250px,36%);gap:8px;align-items:start}.flex-workstation aside{min-width:0;max-height:58vh;overflow:auto}.flex-workstation [data-flex-inspector]{min-width:0;max-height:62vh;overflow:auto}.flex-tree{display:flex;flex-direction:column;gap:3px}.flex-tree button{text-align:left;overflow-wrap:anywhere}.flex-tree input{min-width:0;width:100%;box-sizing:border-box}.flex-page-controls{flex-wrap:wrap}.flex-workstation .bundle-table-scroll{max-width:100%;overflow:auto}.flex-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.flex-tabs button[aria-selected="true"],.flex-tree button[aria-pressed="true"]{border-color:var(--accent,#38bdf8);background:var(--input-bg);font-weight:bold}.flex-workstation [data-flex-view]{min-width:0}.flex-results{margin-top:10px}.flex-workstation [hidden],.flex-results[hidden]{display:none!important}@media(max-width:900px){.flex-workstation{grid-template-columns:minmax(0,1fr)}.flex-workstation aside{max-height:130px}.flex-workstation [data-flex-inspector]{max-height:none}}</style>';
export function cancelFlexibilityRequest(state){requests.cancel(state);}
function inputInspector(geom,frame,n3,tab,settings){
 const m=geom.segments.find(x=>x.id===n3.selectedComponentId)??geom.segments[0],n=geom.nodes.find(x=>x.id===n3.selectedBoundaryNodeId)??geom.nodes[0],rec=frame?.results?.inputRecords?.[m?.id];
 if(tab==='Properties'&&m)return '<h4>'+esc(m.id)+' · '+esc(m.type)+'</h4>'+table(['Property','Value'],[['Material',m.material],['OD mm',m.meta?.pipe?.od_mm??m.meta?.od_mm??m.diameter],['Wall mm',m.meta?.pipe?.wall_mm??m.meta?.wall_mm??m.thickness],['Operating °F',settings.tOperateOverrideF??m.meta?.tOperate??settings.tOperate],['Installation °F',m.meta?.tInstall??settings.tInstall],['E MPa',rec?.section?.E??m.meta?.modulusMPa??settings.modulusMPa],['G MPa',rec?.section?.G??m.meta?.shearModulusMPa??settings.shearModulusMPa],['Dry kg',rec?.mass?.steelKg],['Fluid kg',rec?.mass?.fluidKg],['Insulation kg',rec?.mass?.insKg],['Catalog',rec?.mass?.catalogRowId??m.meta?.catalogRowId],['Fitting basis',rec?.fitting?.status],['In-plane flexibility',rec?.fitting?.factors?.flexibilityInPlane],['Out-of-plane flexibility',rec?.fitting?.factors?.flexibilityOutOfPlane],['In-plane SIF',rec?.fitting?.stressFactors?.inPlane],['Out-of-plane SIF',rec?.fitting?.stressFactors?.outOfPlane],['Factor source',rec?.fitting?.factors?.source],['Material record',rec?.material?.engineeringSource?.materialId],['Material registry revision',rec?.material?.engineeringSource?.registryRevision],['Modulus source',rec?.material?.engineeringSource?.modulus?.source?.reference],['Density source',rec?.mass?.inputBasis?.density?.source?.source?.reference],['Stress factor basis',rec?.fitting?.stressFactors?'Bending factor screen':'Not supplied / nominal only']].map(x=>row(x.map(v=>v??'Not supplied'))));
 if(tab==='Supports'&&n)return '<h4>'+esc(n.id)+'</h4>'+table(['Item','Input'],[['Coordinates mm',vector([n.x,n.y,n.z])],['Restraint',n.restraint??'Not supplied'],['Resolved support DOF',Object.keys(frame?.results?.physicalProject?.nodes?.find(x=>x.id===n.id)?.supports??{}).join(', ')||'Not calculated'],['Reaction N / Nmm',vector(frame?.results?.nodeResults?.[n.id]?.reaction)]].map(row));
 if(tab==='Loads')return table(['Item','Input'],[['Acceleration mm/s²',vector(settings.accelerationMmS2)],['Pressure MPa',settings.pressure?.internalMPa??settings.pressureMPa??'Not supplied'],['Thermal',settings.thermalEnabled===false?'Off':'On'],['Mechanical factor',settings.caseMechanicalFactor??1]].map(row));
 return '<p class="muted">Select a physical component or node. Source inputs remain available independently of calculation.</p>';
}
function saveResult(data){const url=URL.createObjectURL(resultBlob(jsonChunks(data),'application/json'));const a=document.createElement('a');a.href=url;a.download='physical-flexibility-results.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function renderFlexibilityWorkstation(state,actions,target,input,runStatic,cancelPending,prepareCurrent){
 const {n3,resolved,error,linked,geom,settings,caseSpec,componentRows}=input,raw=state.network3d??{},tab=tabs.includes(raw.flexibilityTab)?raw.flexibilityTab:'Model';
 const rackPanel=rackNetworkPanel(state,actions,linked,tab==='Results');
 const view=workstationView(state);captureView(target,view);
 const show={Model:[],Properties:['engineering-settings','components'],Supports:['boundaries'],Loads:['cases','boundaries'],Results:[]};
 const memberPage=pagedRows('treeMembers',geom.segments,view,s=>btn('data-flex-member',s.id,s.id+' · '+s.type,s.id===n3.selectedComponentId),s=>s.id+' '+s.type),nodePage=pagedRows('treeNodes',geom.nodes,view,n=>btn('data-flex-node',n.id,n.id+' · '+(n.restraint??'FREE'),n.id===n3.selectedBoundaryNodeId),n=>n.id+' '+(n.restraint??'FREE'));
 const editOwner=Boolean(n3.rackPhysicalOwner),editActions=editOwner?{...actions,updateNetwork3d:patch=>actions.updateRackPhysicalEditor?.(n3.rackPhysicalOwner,patch)}:actions;
 const key=flexibilityRequestKey(input),requested=requests.matches(state,input);
 if(!requested)cancelPending(state);
 const run=requested&&!error?runStatic(state,{...input,key},actions.rerender):{result:null,pending:false};
 const all=run.result?.results?.cases??{},frames=Object.fromEntries(Object.entries(all).map(([k,c])=>[k,c.frame]));
 const caseIds=Object.keys(frames),caseId=caseIds.includes(raw.displayCaseId)?raw.displayCaseId:caseIds.includes(resolved.sourceCaseId)?resolved.sourceCaseId:caseIds[0];
 const frame=frames[caseId],recordOpen=tab==='Results'&&raw.showEngineeringRecord===true&&Boolean(frame?.results?.nodeResults),record=recordOpen?engineeringOutput(geom,frames,settings.nozzleDefinitions??[],run.result):null,warnings=[...new Set([...(resolved.sourceWarnings??[]),...(input.analysisMethod?.warnings??[]),...(error?[error]:[]),...(run.warning?[run.warning]:[]),...(run.result?.warnings??[]),...(frame?.warnings??[])])];
 const sourceLabel=linked?'Linked rack '+resolved.sourceLineId+' / '+resolved.sourceCaseId+' · '+(all[caseId]?.coupling?.basis??run.rackResultBasis??(input.rackOwnerJob?'Owner case basis':'Independent line')):n3.sourceMode==='editableRoute'?'Editable project':'Independent source';
 const nodes=(geom.nodes??[]).filter(n=>[n.x,n.y,n.z].every(Number.isFinite)),viewGeometry={...geom,nodes};
 // Physical displacement is recovered by integrating the solved section strain field.
 const routeOptions=JSON.stringify([n3.routeView,n3.showDeformed,n3.deformationScale,n3.deformationSamples,n3.selectedComponentId,n3.selectedBoundaryNodeId,n3.sourceMode,n3.rackPhysicalOwner,caseId]);
 const oldRoute=target.querySelector('[data-flex-view]'),reuseRoute=oldRoute&&view.route?.key===key&&view.route?.frame===frame&&view.route?.options===routeOptions&&!oldRoute.querySelector('[data-route-dragging]');
 const route=reuseRoute?'':renderRouteView(viewGeometry,frame,null,n3).replace('Samples per beam','Samples per physical member').replace('Displaced beam overlay','Integrated displaced centerline');
 view.route={key,frame,options:routeOptions};
 const owned=editOwner?state.sectionDesigner.lines.find(l=>l.id===n3.rackPhysicalOwner)?.physicalRoute:null;
 const editable=!linked||editOwner,editorGeometry=editOwner?n3.editableGeometry:geom;
 if(view.importDraft&&view.importDraft.base!==n3.customJson)view.importDraft=null;
 const importSource=tab==='Model'&&n3.sourceMode==='customJson'?'<label>Canonical / AdapterGraph JSON<textarea data-flex-import rows="8">'+esc(view.importDraft?.value??n3.customJson)+'</textarea></label>':'';
 const project=tab!=='Model'?'':editOwner?'<p>Editing rack-owned physical inputs. Changes affect the rack line.</p><button data-flex-catalog="LIVE">Use live catalog</button> <button data-flex-catalog="FROZEN">Freeze catalog</button>':renderPortableProject(n3);
 const warningPage=pagedRows('warnings',warnings,view,w=>'<li>'+esc(w)+'</li>');
 const sourceInputs=editable&&show[tab].length?renderNetworkInputs(n3,editorGeometry,componentRows,networkCatalogState(state),show[tab])+(tab==='Properties'?'<details open class="bundle-card" data-n3-section="linear-junction"><summary>Linear junction mechanics</summary>'+renderJunctionInputs(n3,editorGeometry)+'</details>':''):'';
 target.innerHTML='<section class="physical-flex-shell" data-active-tab="'+tab+'">'+style+'<header class="pipe-span-header"><div><h3>3D Stress &amp; Network</h3><p>'+esc(sourceLabel)+' · Physical force/flexibility · no FEA mesh</p><p data-flex-method>'+methodDescription(input.analysisMethod)+'</p><p data-flex-execution>'+esc(run.plan?'Execution: '+run.plan.requested+' → '+run.execution+' · estimate '+run.plan.estimatedMs.toFixed(1)+' ms'+(run.pending?'':' · solve '+(run.elapsedMs??0).toFixed(1)+' ms'):'Execution: '+(n3.executionMode??'foreground'))+'</p></div><div><button type="button" data-flex-calculate>Calculate</button> <button type="button" data-flex-cancel>Cancel / clear</button> <span class="chip" data-flex-status>'+esc(error?'Input incomplete':run.pending?'Calculating':all[caseId]?.status??frame?.status??'Not calculated / inputs changed')+'</span></div></header>'+
 '<div class="flex-tabs" role="tablist">'+tabs.map(t=>'<button type="button" role="tab" data-flex-tab="'+t+'" aria-selected="'+(tab===t)+'">'+t+'</button>').join('')+'</div>'+
 '<div class="physical-flex-scroll" data-flex-scroll-key="main"><div class="flex-workstation"><aside class="bundle-card" data-flex-scroll-key="tree"><label>Rows per page '+select('data-flex-page-size',pageSizes,view.pageSize)+'</label><div class="flex-tree"><strong>Components ('+geom.segments.length+')</strong><input data-flex-search="treeMembers" aria-label="Search components" placeholder="Search components" value="'+esc(view.queries.treeMembers??'')+'">'+memberPage.rows.join('')+memberPage.controls+'<strong>Nodes ('+geom.nodes.length+')</strong><input data-flex-search="treeNodes" aria-label="Search nodes" placeholder="Search nodes" value="'+esc(view.queries.treeNodes??'')+'">'+nodePage.rows.join('')+nodePage.controls+'</div></aside>'+
 '<div data-flex-view>'+route+'</div><aside data-flex-inspector data-flex-scroll-key="inspector" class="bundle-card"><h4>'+tab+'</h4>'+inputInspector(geom,frame,n3,tab,settings)+
 (!editable?'<p class="muted">Linked source is read-only here. Edit in Section Designer, choose local overrides or edit a copy.</p>':'')+
 (tab==='Model'?'<div data-flex-project>'+project+importSource+(n3.sourceMode==='editableRoute'?renderRouteEditor(n3,view):'')+'</div>':'')+
 '<div data-flex-inputs>'+sourceInputs+'</div></aside></div>'+
 (tab==='Results'?'<section class="flex-results"><div class="segment-row"><label>Result case '+select('data-flex-case',caseIds,caseId)+'</label> <button data-flex-export '+(!frame?.results?.nodeResults?'disabled':'')+'>Export signed result JSON</button></div>'+(frame?renderDesignDecision(frameDecision(frames,run.result)):'')+resultTables(frame,geom,n3,run.result?.results?.ranges,view)+(caseIds.length?renderStaticLoads(n3,geom,frames):'')+'<button type="button" data-flex-record-toggle '+(!frame?.results?.nodeResults?'disabled':'')+'>'+(recordOpen?'Hide':'Show')+' engineering record / archive</button>'+(record?renderEngineeringOutput(record):'')+rackPanel.html+renderDesignNavigation(state,resolved.sourceLineId,caseId??'BASE')+'</section>':'')+
 (warnings.length?'<details class="bundle-card" data-flex-disclosure="warnings"><summary>Engineering warnings ('+warnings.length+')</summary><ul>'+warningPage.rows.join('')+'</ul>'+warningPage.controls+'</details>':'')+'</div></section>';
 if(reuseRoute)target.querySelector('[data-flex-view]').replaceWith(oldRoute);
 target.querySelectorAll('[data-flex-inputs] [data-n3-section]').forEach(el=>{if(el.tagName==='DETAILS')el.open=true;});
 bindPaging(target,view,()=>actions.rerender?.());restoreView(target,view,tab);
 // Keep advanced numerical and unsupported code controls out of the primary editor.
 target.querySelectorAll('[data-flex-inputs] [data-n3-frame]').forEach(el=>{if(['sparseThresholdDof','taperRecoverySamples','factorCacheSize','contactLoadSteps','contactMaxStepCuts'].includes(el.dataset.n3Frame))el.closest('label')?.setAttribute('hidden','');if(el.dataset.n3Frame==='poisson'&&!el.value)el.placeholder='0.3 (screening; editable)';});
 target.querySelectorAll('[data-flex-inputs] [data-n3-setting="arcMaxAngleDeg"]').forEach(el=>el.closest('label')?.setAttribute('hidden',''));
 target.querySelectorAll('[data-flex-tab]').forEach(el=>el.addEventListener('click',()=>actions.updateNetwork3d?.({flexibilityTab:el.dataset.flexTab})));
 target.querySelectorAll('[data-flex-member]').forEach(el=>el.addEventListener('click',()=>actions.updateNetwork3d?.({selectedComponentId:el.dataset.flexMember})));
 target.querySelectorAll('[data-flex-node]').forEach(el=>el.addEventListener('click',()=>actions.updateNetwork3d?.({selectedBoundaryNodeId:el.dataset.flexNode})));
 target.querySelector('[data-flex-calculate]').addEventListener('click',()=>{const draft=target.querySelector('[data-flex-import]');if(draft&&draft.value!==state.network3d?.customJson){const value=draft.value;view.importDraft=null;actions.updateNetwork3d?.({customJson:value});}const current=prepareCurrent?prepareCurrent():input;requests.request(state,current);actions.updateNetwork3d?.({flexibilityTab:'Results'},true);});
 target.querySelector('[data-flex-cancel]').addEventListener('click',()=>{cancelFlexibilityRequest(state);cancelPending(state);actions.rerender?.(true);});
 target.querySelector('[data-flex-case]')?.addEventListener('change',e=>actions.updateNetwork3d?.({displayCaseId:e.target.value}));
 target.querySelector('[data-flex-export]')?.addEventListener('click',()=>{if(frame?.results?.nodeResults)saveResult({method:'physical-flexibility-cases',analysisMethod:input.analysisMethod,execution:{plan:run.plan,actual:run.execution,elapsedMs:run.elapsedMs,wallMs:run.wallMs,worker:run.worker},caseId,geometry:geom,settings:run.rackEffectiveSpec??caseSpec,rackResultBasis:all[caseId]?.coupling?.basis??run.rackResultBasis,frame});});
 const draft=target.querySelector('[data-flex-import]');draft?.addEventListener('input',e=>{view.importDraft={base:n3.customJson,value:e.target.value};});draft?.addEventListener('change',e=>{const value=e.target.value;view.importDraft=null;actions.updateNetwork3d?.({customJson:value});});
 target.querySelectorAll('[data-flex-catalog]').forEach(el=>el.addEventListener('click',()=>{if(!owned)return;if(el.dataset.flexCatalog==='LIVE')retryNetworkCatalog(state,true);actions.updateSectionDesigner?.({type:'UPDATE_LINE',id:n3.rackPhysicalOwner,key:'physicalRoute',value:setRackCatalogAuthority(owned,el.dataset.flexCatalog,componentRows)});}));
 if(!reuseRoute)bindRouteView(target,n3,editOwner?n3.editableGeometry:viewGeometry,editActions);
 bindRouteEditor(target,n3,editActions);bindNetworkInputs(target,n3,editorGeometry,editActions);bindAdvancedInputs(target,n3,editActions);bindStaticLoads(target,n3,actions);
 target.querySelector('[data-flex-record-toggle]')?.addEventListener('click',()=>actions.updateNetwork3d?.({showEngineeringRecord:!recordOpen}));
 if(record)bindEngineeringOutput(target,()=>({details:{workspace:'NETWORK_3D',sourceId:(n3.sourceMode==='editableRoute'?n3.portableProject?.id:undefined)??resolved.sourceLineId,projectRevision:n3.portableProject?.revision,selectedCaseId:caseId,geometry:geom,inputs:{solverId:input.solverId,payload:run.rackEffectiveSpec??input.payload,componentRows,rackResultBasis:run.rackResultBasis},result:run.result,warnings},output:record,projectSpec:run.rackEffectiveSpec??caseSpec}),actions);
 rackPanel.bind(target);
 bindDesignNavigation(target,state,actions);
 bindPortableProject(target,{...n3,solverId:'physical-flexibility-cases'},{geometry:resolved.geom,settings,caseSpec,rows:componentRows,refreshCatalog:()=>retryNetworkCatalog(state,true),linked,selectedCaseId:caseId??input.staticCaseId,source:{mode:n3.sourceMode,sourceId:resolved.sourceLineId}},actions);
 target.querySelector('[data-n3-retry-catalog]')?.addEventListener('click',()=>{retryNetworkCatalog(state);actions.rerender?.();});
}
