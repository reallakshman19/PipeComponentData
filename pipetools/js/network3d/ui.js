import {rackNetworkPanel,clearRackNetwork} from './rackNetworkPanel.js';
import {renderFlexibilityWorkstation,cancelFlexibilityRequest} from './flexibilityWorkstation.js';
import {rackCatalogAssets} from '../project/rackCatalogAssets.js';
import {isLiveCatalog,setRackCatalogAuthority} from '../../../src/engine/project/catalogAuthority.js';
import {renderStressProjectPanel,bindStressProjectPanel} from './stressProjectUI.js';
import {cancelStressCalculation} from './stressWorkerClient.js';
import {rackPhysicalEditorView} from './rackPhysicalEditor.js';
import {captureRackPhysicalRoute} from '../../../src/engine/rack/physicalRoute.js';
import {renderPortableProject,bindPortableProject} from './portableProjectUI.js';
import {executionDefaults} from '../common/calculationExecution.js';
import {workspaceCalculations as calculations,rackJobInput} from '../common/workspaceExecution.js';
import {renderRouteView,bindRouteView} from './routeView.js';
import {staticFrameMap,renderStaticLoads,bindStaticLoads} from './staticLoads.js';
import {engineeringOutput,renderEngineeringOutput,bindEngineeringOutput} from './engineeringOutput.js';
import {copyEditableRoute,routeIssues,renderRouteEditor,bindRouteEditor,switchRouteSource} from './geometryEditor.js';
import {renderDynamicInputs,bindDynamicInputs,renderDynamicResults} from './dynamicInputs.js';
import {renderModalPlotPanel,bindModalPlotPanel} from './modalPlotView.js';
import {applyJunctionEdits,advancedSolverInput,renderAdvancedInputs,bindAdvancedInputs,renderAdvancedResults} from './advancedInputs.js';
import {renderBoundaryResults} from './boundaryInputs.js';
import { applyNetworkComponents,networkFrameSettings,networkCaseSpec,networkCatalogRows,networkCatalogState,retryNetworkCatalog,renderNetworkInputs,bindNetworkInputs,renderNetworkCaseResults,renderSupportResults } from './analysisInputs.js';
import {settingsFor} from '../../../src/engine/frame/loadCases.js';
import {resolveRackLineInput} from '../../../src/engine/rack/rackProject.js';
import { graphToCanonicalGeometry } from '../../../src/engine/index.js';
import { classifyGeometryApplicability } from '../../../src/validation/index.js';
import {resolveAnalysisMethod,PHYSICAL_METHOD,REFERENCE_METHOD} from '../../../src/engine/project/analysisMethod.js';
import {methodDescription} from '../common/analysisMethodView.js';
import { SAMPLE_BRANCH_TEE, SAMPLE_ORTHO_3D } from './samples.js';
import {renderSourceStrip} from './sourceStrip.js';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function disposeNetwork3d(state){calculations.dispose(state);clearRackNetwork(state);cancelFlexibilityRequest(state);cancelStressCalculation();}
export function cancelNetworkPending(state){calculations.cancelPending(state);}

export function resolveNetwork3dGeometry(state,rerender) {
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  if(n3.sourceMode==='editableRoute'){const geom=n3.editableGeometry??{unit:'mm',nodes:[],segments:[]};const issues=routeIssues(geom);return {geom,error:issues.length?issues.join(' '):null};}
  if (n3.sourceMode === 'orthogonal3d') return { geom: SAMPLE_ORTHO_3D, error: null };
  if (n3.sourceMode === 'branchTee') return { geom: SAMPLE_BRANCH_TEE, error: null };
  if (n3.sourceMode === 'customJson') {
    try {
      const parsed = JSON.parse(n3.customJson || '{}');
      return { geom: graphToCanonicalGeometry(parsed,{assets:{pipeRows:state.pipeCatalogRows??[]},...(Number.isFinite(n3.connectionToleranceMm)?{connectionToleranceMm:n3.connectionToleranceMm}:{})}), error: null };
    } catch (e) {
      return { geom: { unit: 'mm', nodes: [], segments: [] }, error: `Invalid JSON: ${e.message}` };
    }
  }
  const sd=state.sectionDesigner??{},assets=rackCatalogAssets(state,rerender);
  try{
   const source=resolveRackLineInput(sd,assets,n3.sourceRackCaseId??'BASE');
   return {geom:source.geometry??{unit:'mm',nodes:[],segments:[]},error:source.error,sourceSettings:source.settings,sourceCaseId:source.caseId,sourceSpec:source.spec,sourceWarnings:source.warnings,sourceLineId:source.id};
  }catch(e){return {geom:{unit:'mm',nodes:[],segments:[]},error:e.message};}
}

export function renderNetwork3dStrip(host, state, actions) {
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d' };
  const sdLines = state.sectionDesigner?.lines || [];
  const selId = state.sectionDesigner?.selectedLineId || '';
  const actual=sdLines.find(l=>l.id===selId)?.physicalRoute;
  renderSourceStrip(host, `<section class="strip"><div class="strip-title">3D Stress &amp; Network</div><div class="segment-row">
    <label>Geometry Source <select class="seg-select" id="n3d-source">
      <option value="sectionLine" ${n3.sourceMode === 'sectionLine' ? 'selected' : ''}>Section Line (${esc(selId || sdLines[0]?.id || 'L1')})</option>
      <option value="orthogonal3d" ${n3.sourceMode === 'orthogonal3d' ? 'selected' : ''}>Sample: 3D Z-Rise Loop</option>
      <option value="branchTee" ${n3.sourceMode === 'branchTee' ? 'selected' : ''}>Sample: Branched Header + Tee</option>
      <option value="editableRoute" ${n3.sourceMode==='editableRoute'?'selected':''}>Editable 3D route</option>
      <option value="customJson" ${n3.sourceMode === 'customJson' ? 'selected' : ''}>Import JSON / AdapterGraph</option>
    </select></label>
    ${n3.sourceMode==='sectionLine'?`<label>Rack inputs <select id="n3d-rack-input-mode"><option value="linked" ${(n3.rackInputMode??'linked')==='linked'?'selected':''}>Inherit rack case</option><option value="local" ${n3.rackInputMode==='local'?'selected':''}>Local Network overrides</option>${actual?'<option value="physical" '+(n3.rackInputMode==='physical'?'selected':'')+'>Edit rack physical inputs directly</option>':''}</select></label><label>Rack result basis <select id="n3d-rack-result-basis"><option value="AUTO" ${n3.rackResultBasis!=='INDEPENDENT'?'selected':''}>Follow owner for inherited method</option><option value="INDEPENDENT" ${n3.rackResultBasis==='INDEPENDENT'?'selected':''}>Independent line screening</option></select></label><label>Rack source load case <select id="n3d-rack-case">${['BASE',...(state.sectionDesigner?.globalSettings?.rackCases??[]).map(c=>c.id)].map(id=>`<option value="${esc(id)}" ${id===(n3.sourceRackCaseId??'BASE')?'selected':''}>${esc(id)}</option>`).join('')}</select></label>`:''}
    <button type="button" id="n3d-flex-workstation">Physical piping workstation (non-FEA)</button><label>Analysis method <select class="seg-select" id="n3d-solver">
      <option value="auto" ${n3.solverId==='auto'?'selected':''}>Auto — recommended</option>
      <option value="inherit-rack-static" ${n3.solverId==='inherit-rack-static'?'selected':''}>Inherit rack static method</option>
      <option value="physical-flexibility-cases" ${n3.solverId==='physical-flexibility-cases'?'selected':''}>Physical force/flexibility (non-FEA)</option>
      <option value="spatial-frame-3d" ${n3.solverId === 'spatial-frame-3d' ? 'selected' : ''}>6-DOF Spatial Frame FEA</option>
      <option value="response-spectrum-3d" ${n3.solverId==='response-spectrum-3d'?'selected':''}>Response spectrum</option>
      <option value="modal-frame-3d" ${n3.solverId==='modal-frame-3d'?'selected':''}>Modal analysis</option>
      <option value="contact-history" ${n3.solverId==='contact-history'?'selected':''}>Contact history</option>
      <option value="piping-load-cases" ${n3.solverId==='piping-load-cases'?'selected':''}>Piping load cases</option>
      <option value="gc3d-cantilever" ${n3.solverId === 'gc3d-cantilever' ? 'selected' : ''}>Thermal Frame Screening</option>
      <option value="branch-screening" ${n3.solverId === 'branch-screening' ? 'selected' : ''}>Branch / Tee Screening</option>
      <option value="simplified-2d" ${n3.solverId === 'simplified-2d' ? 'selected' : ''}>2D Planar Screening</option>
    </select></label>
    <label>Calculation execution <select class="seg-select" id="n3d-execution"><option value="auto" ${n3.executionMode==='auto'?'selected':''}>Auto — recommended</option><option value="foreground" ${(n3.executionMode??'foreground')==='foreground'?'selected':''}>Foreground</option><option value="worker" ${n3.executionMode==='worker'?'selected':''}>Background worker</option></select></label><details class="bundle-card"><summary>Execution settings</summary><label>Auto worker threshold (ms)<input id="n3d-worker-threshold" type="number" min="1" step="1" value="${esc(n3.executionPolicy?.autoWorkerThresholdMs??executionDefaults.autoWorkerThresholdMs)}"></label><label>Initial estimate (ms/member-case)<input id="n3d-worker-rate" type="number" min="0.001" step="0.01" value="${esc(n3.executionPolicy?.estimatedMemberCaseMs??executionDefaults.estimatedMemberCaseMs)}"></label><label>Worker failure<select id="n3d-worker-fallback"><option value="same-method" ${n3.executionPolicy?.workerFallback!=='report'?'selected':''}>Same method in foreground</option><option value="report" ${n3.executionPolicy?.workerFallback==='report'?'selected':''}>Report; choose execution manually</option></select></label></details><button type="button" id="n3d-copy-route">Edit copy of current route</button>${n3.sourceMode==='editableRoute'&&selId?`<button type="button" id="n3d-adopt-rack">Adopt current route/state as ${esc(selId)} rack BASE</button>`:''}<span class="chip">Shared static 3D engine</span>
  </div></section>`);
  host.querySelector('#n3d-rack-input-mode')?.addEventListener('change',e=>actions.updateNetwork3d?.({rackInputMode:e.target.value}));
  host.querySelector('#n3d-rack-result-basis')?.addEventListener('change',e=>actions.updateNetwork3d?.({rackResultBasis:e.target.value}));
  host.querySelector('#n3d-rack-case')?.addEventListener('change',e=>actions.updateNetwork3d?.({sourceRackCaseId:e.target.value,displayCaseId:e.target.value}));
  const sourceControl=host.querySelector('#n3d-source');
  if(sourceControl){
    const selectSource=e=>{const current=state.network3d??n3,value=e.currentTarget.value;if(value!==current.sourceMode)actions.updateNetwork3d?.(switchRouteSource(current,value),true);};
    sourceControl.oninput=selectSource;sourceControl.onchange=selectSource;
  }
  host.querySelector('#n3d-copy-route')?.addEventListener('click',()=>{const {geom,sourceSettings}=resolveNetwork3dGeometry(state);const prepared=prepareNetworkStaticInput(state);const shared=n3.sourceMode==='sectionLine'&&n3.rackInputMode!=='local';const next=switchRouteSource(n3,'editableRoute',{editableGeometry:copyEditableRoute(shared?geom:applyJunctionEdits(applyNetworkComponents(geom,n3),n3)),portableProject:undefined,projectCatalogRows:undefined,projectCaseSpec:undefined,projectCaseDraft:undefined,projectMessage:undefined});actions.updateNetwork3d?.({...next,frameSettings:shared?sourceSettings:settingsFor(sourceSettings??{},{settings:networkFrameSettings(n3,geom)}),...(shared?{solverId:prepared.solverId,componentOverrides:{},junctionEdits:[],contacts:sourceSettings?.contacts,pressureSurfaces:sourceSettings?.pressureSurfaces??[],wind:sourceSettings?.wind}: {})});});
  host.querySelector('#n3d-adopt-rack')?.addEventListener('click',()=>{
   try{const input=prepareNetworkStaticInput(state),selected=n3.displayCaseId,caseDefinition=input.caseSpec?.cases?.find(c=>c.id===selected);
    const settings=caseDefinition?settingsFor(input.caseSpec.baseSettings??input.settings,caseDefinition):input.settings;
    const route=captureRackPhysicalRoute({...input,settings,staticCaseId:caseDefinition?.id??input.staticCaseId},caseDefinition?.id??input.staticCaseId);
    actions.updateSectionDesigner({type:'UPDATE_LINE',id:selId,key:'physicalRoute',value:route});
    actions.updateSectionDesigner({type:'PUSH_LOG',message:'[PHYSICAL] '+selId+' adopted actual route and selected operating state as BASE. Named rack cases remain separately editable.'});
    actions.updateNetwork3d({...switchRouteSource(n3,'sectionLine'),rackInputMode:'physical',sourceRackCaseId:'BASE',displayCaseId:'BASE'});
   }catch(e){actions.updateNetwork3d({projectMessage:'Rack physical route adoption: '+e.message+'; editable route retained.'});}
  });
  host.querySelector('#n3d-flex-workstation')?.addEventListener('click',()=>actions.updateNetwork3d?.({solverId:'physical-flexibility-cases',flexibilityTab:'Model'}));
  host.querySelector('#n3d-execution')?.addEventListener('change',e=>actions.updateNetwork3d?.({executionMode:e.target.value}));
  for(const [id,key] of [['n3d-worker-threshold','autoWorkerThresholdMs'],['n3d-worker-rate','estimatedMemberCaseMs'],['n3d-worker-fallback','workerFallback']])host.querySelector('#'+id)?.addEventListener('change',e=>{const value=key==='workerFallback'?e.target.value:Number(e.target.value);if(key==='workerFallback'||Number.isFinite(value)&&value>0)actions.updateNetwork3d?.({executionPolicy:{...n3.executionPolicy,[key]:value}});});
  host.querySelector('#n3d-solver')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ solverId: e.target.value }));
}

// The same route construction and foreground dispatch used by the rendered workspace.
export function prepareNetworkStaticInput(state,rerender){
  const raw = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  const resolved=resolveNetwork3dGeometry(state,rerender),error=resolved.error,linked=Boolean(resolved.sourceSpec)&&raw.rackInputMode!=='local';
  const n3=linked&&raw.rackInputMode==='physical'?rackPhysicalEditorView(state,resolved.sourceLineId)??raw:raw;
  const geom=linked?resolved.geom:applyJunctionEdits(applyNetworkComponents(resolved.geom,n3),n3);
  const componentRows=linked?(resolved.sourceSettings.componentRows??[]):n3.sourceMode==='editableRoute'&&Array.isArray(n3.projectCatalogRows)&&!isLiveCatalog(n3.frameSettings)?n3.projectCatalogRows:networkCatalogRows(state,geom,rerender);
  const baseSettings=linked?resolved.sourceSettings:settingsFor(resolved.sourceSettings??{},{settings:{...networkFrameSettings(n3,geom),componentRows}});
  const caseSpec=linked?resolved.sourceSpec:{...networkCaseSpec(n3,geom,resolved.sourceSettings??{}),baseSettings};
  const analysisMethod=resolveAnalysisMethod({requested:n3.solverId,linked,ownerMethod:caseSpec?.baseSettings?.staticAnalysisMethod??resolved.sourceSettings?.staticAnalysisMethod,legacyMethod:'spatial-frame-3d',geometry:geom,settings:baseSettings}),solverId=analysisMethod.actual;
  const portableCase=!linked&&n3.sourceMode==='editableRoute'&&n3.projectCaseSpec&&['spatial-frame-3d','gc3d-cantilever'].includes(solverId)?caseSpec.cases.find(c=>c.id===n3.displayCaseId):null;
  const settings=portableCase?settingsFor(baseSettings,portableCase):baseSettings,staticCaseId=linked?resolved.sourceCaseId:portableCase?.id??'BASE';
  const input=linked&&solverId==='piping-load-cases'?caseSpec:advancedSolverInput(linked||portableCase?{...n3,wind:undefined}:n3,caseSpec,settings,geom,solverId);
  const payload=solverId==='physical-flexibility-cases'?{...caseSpec,geometry:geom,baseSettings:caseSpec.baseSettings??settings}: {...input,params:{tOperate:settings.tOperateOverrideF??geom.segments?.[0]?.meta?.tOperate??300}};
  const coupling=state.sectionDesigner?.globalSettings?.rackCouplingJson,configured=typeof coupling==='string'?!!coupling.trim():coupling!=null;
  const ownerMethod=linked?resolveAnalysisMethod({requested:caseSpec?.baseSettings?.staticAnalysisMethod,staticOnly:true}).actual:null;
  const followOwner=linked&&configured&&raw.rackInputMode!=='physical'&&raw.rackResultBasis!=='INDEPENDENT'&&[PHYSICAL_METHOD,REFERENCE_METHOD].includes(solverId)&&solverId===ownerMethod;
  const rackOwnerJob=followOwner?rackJobInput(state.sectionDesigner,rackCatalogAssets(state,rerender),true,staticCaseId,resolved.sourceLineId,'AUTO'):null;
  if(followOwner)resolved.sourceWarnings=(resolved.sourceWarnings??[]).filter(w=>!w.startsWith('Selected-line calculation is independent;'));
  else if(linked&&configured)resolved.sourceWarnings=[...(resolved.sourceWarnings??[]),'Selected Network method/input mode is an independent line screen; use the inherited rack method and Follow owner to calculate the coupled result.'];
  return {n3,resolved,error,linked,geom,solverId,componentRows,settings,caseSpec,payload,staticCaseId,analysisMethod,rackOwnerJob};
}
function networkDispatch(input){
 return input.rackOwnerJob??{method:input.solverId,payload:input.payload,rows:input.componentRows};
}
// Both execution modes use the same owner case job; expose the native case result to existing views.
function projectNetworkRun(run,input){
 if(!input.rackOwnerJob||!run.result)return run;
 const linked=run.result,result=linked.result;
 return {...run,result:result?{...result,warnings:[...new Set([...(result.warnings??[]),...(linked.warnings??[])])],rackResultBasis:linked.resultBasis}:null,rackResultBasis:linked.resultBasis,rackEffectiveSpec:linked.spec,warning:run.warning??(!result?linked.warnings?.join('; '):undefined)};
}
export function runNetworkForeground(state,input){
 if(input.error)return {result:null,reused:false,elapsedMs:0,execution:'none'};
 const job=networkDispatch(input);return projectNetworkRun({...calculations.foreground(state,job.method,job.payload,job.rows,input.key),execution:'foreground'},input);
}
export function runNetworkStatic(state,input,notify){
 if(input.error){calculations.cancelPending(state);return runNetworkForeground(state,input);}
 const job=networkDispatch(input);
 return projectNetworkRun(calculations.run(state,job.method,job.payload,job.rows,notify,{mode:input.n3?.executionMode??'foreground',policy:input.n3?.executionPolicy,key:input.key}),input);
}

export function renderNetwork3dMain(state, actions, target = document.getElementById('module-stage') || document.getElementById('table-frame')) {
  if (!target) return;
  // A catalog completion or unrelated UI render must not destroy an active pointer gesture.
  if(target.querySelector('#n3d-svg[data-route-dragging="true"]'))return;
  const prepared=prepareNetworkStaticInput(state,actions.rerender);
  if(prepared.solverId==='physical-flexibility-cases'){renderFlexibilityWorkstation(state,actions,target,prepared,runNetworkStatic,owner=>calculations.cancelPending(owner),()=>prepareNetworkStaticInput(state,actions.rerender));return;}
  const {n3,resolved,error,linked,geom,solverId,componentRows,settings,caseSpec,payload,staticCaseId}=prepared;
  const editingOwner=Boolean(n3.rackPhysicalOwner),editActions=editingOwner?{...actions,updateNetwork3d:patch=>actions.updateRackPhysicalEditor?.(n3.rackPhysicalOwner,patch)}:actions;
  const editorGeometry=editingOwner?applyNetworkComponents(n3.editableGeometry,n3):geom;
  const rackOwner=editingOwner?state.sectionDesigner.lines.find(l=>l.id===n3.rackPhysicalOwner)?.physicalRoute:null;
  const appCheck=classifyGeometryApplicability(geom);
  const run=runNetworkStatic(state,prepared,actions.rerender),res=run.result;
  const frames=staticFrameMap(solverId,res,staticCaseId),caseIds=Object.keys(frames),selectedCase=caseIds.includes(n3.displayCaseId)?n3.displayCaseId:caseIds.includes(resolved.sourceCaseId)?resolved.sourceCaseId:(solverId==='contact-history'?caseIds.at(-1):caseIds[0]);
  const displayRes=['piping-load-cases','contact-history'].includes(solverId)?frames[selectedCase]:res;

  const engineering=engineeringOutput(geom,frames,settings.nozzleDefinitions??[],solverId==='piping-load-cases'?res:null,{settings,...(solverId==='contact-history'?{caseSettings:Object.fromEntries((payload.steps??[]).filter(s=>!Object.hasOwn(s,'unresolvedCaseId')).map(s=>[s.id,settingsFor(payload.baseSettings,s)]))}:{})});
  const rackPanel=rackNetworkPanel(state,actions,linked);
  const customEditor = n3.sourceMode === 'customJson'
    ? `<section class="bundle-card"><h4>Canonical / AdapterGraph JSON Input</h4><label>Connection tolerance (mm; blank inherits source, otherwise exact coincidence)<input id="n3d-connect-tolerance" type="number" min="0" step="any" value="${esc(n3.connectionToleranceMm??'')}"></label><textarea id="n3d-json" style="width:100%;height:110px;font-family:monospace;background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px">${esc(n3.customJson || JSON.stringify(SAMPLE_ORTHO_3D, null, 2))}</textarea></section>`
    : '';

  const displayGeometry={...geom,nodes:(geom.nodes??[]).filter(n=>[n.x,n.y,n.z].every(Number.isFinite))};
  const svg=renderRouteView(displayGeometry,run.pending?null:displayRes,n3.frameSettings?.screenAllowablePsi??state.sectionDesigner?.globalSettings?.allowableStressPsi,{...n3,routeResultCase:run.pending?'':selectedCase??staticCaseId,routeResultRevision:run.pending?'':n3.portableProject?.revision??rackOwner?.revision??''});
  const preDiags = [...(appCheck.diagnostics || []), ...(res?.validation?.pre?.diagnostics || []), ...(res?.validation?.post?.diagnostics || []), ...(res?.diagnostics || [])];
  const diagRows = preDiags.map((d) => `<li><strong>[${esc(d.severity)}] ${esc(d.code)}</strong>: ${esc(d.message)}</li>`).join('');
  const elRows=solverId==='piping-load-cases'?renderNetworkCaseResults(res?.results):renderResultRows(displayRes);
  const warningRows=[...(run.warning?[run.warning]:[]),...(resolved.sourceWarnings??[]),...(resolved.geom.warnings??[]),...(res?.warnings??[]),...(displayRes===res?[]:displayRes?.warnings??[])].map(w=>'<li>'+esc(w)+'</li>').join('');

  target.innerHTML = `<div class="pipe-span-shell no-calculator-rail"><section class="pipe-span-main">
    <header class="pipe-span-header">
      <div><h3>3D Stress &amp; Network</h3><p>Topology: <strong>${esc(appCheck.topologyClass)}</strong> · ${methodDescription(prepared.analysisMethod)}</p></div>
      <div class="pipe-span-header-actions" data-static-solve-reused="${run.reused}" data-static-solve-ms="${run.elapsedMs.toFixed(3)}" data-static-execution="${esc(run.execution)}" data-static-pending="${Boolean(run.pending)}" data-static-project-revision="${esc(n3.portableProject?.revision??'')}"><span class="chip">Method: ${esc(res?.methodId || solverId)}</span><span class="chip">Execution: ${esc(run.execution)}${run.plan?' · estimate '+run.plan.estimatedMs.toFixed(1)+' ms':''}</span><span class="chip">Status: ${esc(run.pending?'CALCULATING':res?.status||'ERROR')}</span></div>
    </header>
    <div class="pipe-span-scroll" data-static-workspace-scroll>
      ${svg}
      ${editingOwner?'<section class="bundle-card" data-rack-physical-owner="'+esc(n3.rackPhysicalOwner)+'"><strong>Editing actual rack line '+esc(n3.rackPhysicalOwner)+'</strong><p>Changes are saved to the rack line immediately. BASE inputs are editable here; named rack cases remain in Section Designer. Switch to Inherit rack case for read-only review or Edit copy for independent analysis.</p><p>Catalog authority: '+(isLiveCatalog(rackOwner?.settings)?'Live source':'Frozen snapshot')+' · '+componentRows.length+' rows</p><button type="button" data-rack-catalog-live>Use / refresh live catalog</button> <button type="button" data-rack-catalog-freeze>Freeze currently resolved catalog</button></section>':renderPortableProject(n3)}${customEditor}${n3.sourceMode==='editableRoute'?renderRouteEditor(n3):''}${error?'<p class="muted">'+esc(error)+'</p>':''}
      ${linked&&!editingOwner?`<section class="bundle-card" data-rack-linked-inputs><h4>Rack-owned engineering inputs</h4><p>Line ${esc(resolved.sourceLineId)} · Case ${esc(resolved.sourceCaseId)}. Geometry, catalog, restraints and loads inherited from Section Designer. Result basis: ${esc(run.rackResultBasis??(prepared.rackOwnerJob?'Awaiting owner calculation':'Independent line'))}. Select Local Network overrides or Edit copy to change these inputs independently.</p></section>`:renderNetworkInputs(n3,editorGeometry,componentRows,networkCatalogState(state))}
      ${caseIds.length>1?`<label>Displayed static load case <select data-display-case>${caseIds.map(id=>`<option ${id===selectedCase?'selected':''}>${esc(id)}</option>`).join('')}</select></label>`:''}
      ${renderStaticLoads(n3,geom,frames)}${!error&&geom.segments?.length?renderStressProjectPanel(state,geom,settings):''}${Object.keys(frames).length?renderEngineeringOutput(engineering):''}${rackPanel.html}
      ${linked&&!editingOwner&&solverId!=='contact-history'&&solverId!=='modal-frame-3d'&&solverId!=='response-spectrum-3d'?'':renderAdvancedInputs(n3,editorGeometry,caseSpec.cases)}
      ${linked&&solverId!=='modal-frame-3d'&&solverId!=='response-spectrum-3d'?'':renderDynamicInputs(n3)}
      ${warningRows?'<div class="sd-alert-banner"><ul>'+warningRows+'</ul></div>':''}
      ${diagRows ? `<div class="sd-alert-banner"><ul>${diagRows}</ul></div>` : ''}
      <section class="bundle-card" data-static-result><h4>Calculated Stress / Reaction Output</h4>${run.pending?'<p class="muted" role="status">Calculating current input in background. Edit or change source to supersede the calculation.</p>':''}<div class="bundle-table-scroll">${elRows}</div>${renderSupportResults(displayRes?.results)}${renderBoundaryResults(displayRes?.results)}${renderAdvancedResults(displayRes?.results)}${renderModalPlotPanel(displayGeometry,displayRes?.results?.modal)}${renderDynamicResults(displayRes?.results)}${solverId==='contact-history'?renderAdvancedResults(res?.results):''}</section>
    </div>
  </section></div>`;

  if(!error&&geom.segments?.length)bindStressProjectPanel(target,state,geom,settings,actions);
  bindPortableProject(target,n3,{geometry:resolved.geom,settings,caseSpec,rows:componentRows,refreshCatalog:()=>retryNetworkCatalog(state,true),linked,selectedCaseId:selectedCase??staticCaseId,source:{mode:n3.sourceMode,sourceId:resolved.sourceLineId}},actions);
  bindRouteEditor(target,n3,editActions);bindRouteView(target,n3,editingOwner?n3.editableGeometry:displayGeometry,editActions);
  bindNetworkInputs(target,n3,editorGeometry,editActions);
  const changeCatalog=mode=>{if(!rackOwner)return;if(mode==='LIVE')retryNetworkCatalog(state,true);actions.updateSectionDesigner?.({type:'UPDATE_LINE',id:n3.rackPhysicalOwner,key:'physicalRoute',value:setRackCatalogAuthority(rackOwner,mode,componentRows)});};
  target.querySelector('[data-rack-catalog-live]')?.addEventListener('click',()=>changeCatalog('LIVE'));
  target.querySelector('[data-rack-catalog-freeze]')?.addEventListener('click',()=>changeCatalog('FROZEN'));
  bindEngineeringOutput(target,()=>({details:{workspace:'NETWORK_3D',sourceId:(n3.sourceMode==='editableRoute'?n3.portableProject?.id:undefined)??resolved.sourceLineId,projectRevision:editingOwner?state.sectionDesigner.lines.find(l=>l.id===n3.rackPhysicalOwner)?.physicalRoute?.revision??0:n3.sourceMode==='editableRoute'?n3.portableProject?.revision:undefined,selectedCaseId:selectedCase??null,geometry:geom,inputs:{solverId,payload:run.rackEffectiveSpec??payload,componentRows,rackResultBasis:run.rackResultBasis},result:res,warnings:[...(resolved.sourceWarnings??[]),...(res?.warnings??[])]},output:engineering,projectSpec:solverId==='piping-load-cases'?(run.rackEffectiveSpec??payload):solverId==='spatial-frame-3d'?{baseSettings:payload.settings}:null}),actions);
  rackPanel.bind(target);
  bindStaticLoads(target,n3,actions);target.querySelector('[data-display-case]')?.addEventListener('change',e=>actions.updateNetwork3d?.({displayCaseId:e.target.value}));
  target.querySelector('[data-n3-retry-catalog]')?.addEventListener('click',()=>{retryNetworkCatalog(state);actions.rerender?.();});
  bindAdvancedInputs(target,n3,editActions);
  bindModalPlotPanel(target,displayGeometry,displayRes?.results?.modal);
  bindDynamicInputs(target,n3,editActions);
  target.querySelector('#n3d-connect-tolerance')?.addEventListener('change',e=>{const raw=e.target.value.trim(),v=raw===''?null:Number(raw);if(v!==null&&(!Number.isFinite(v)||v<0)){e.target.setCustomValidity('Enter a nonnegative tolerance or leave blank.');e.target.reportValidity();return;}e.target.setCustomValidity('');actions.updateNetwork3d?.({connectionToleranceMm:v});});
  target.querySelector('#n3d-json')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ customJson: e.target.value }));
}

function renderResultRows(res) {
  const r = res?.results || {};
  if (r.elementResults) {
    const rows = Object.entries(r.elementResults).map(([id, e]) => `<tr><td class="mono sky">${esc(id)}</td><td class="mono">${e.nominalMaxEquivalentStressMPa.toFixed(2)} MPa</td><td class="mono">${Number.isFinite(e.intensifiedMaxEquivalentStressMPa)?e.intensifiedMaxEquivalentStressMPa.toFixed(2)+' MPa':'—'}</td><td class="mono">${e.governingPositionMm.toFixed(0)} mm</td><td class="mono">${(e.lengthMm / 1000).toFixed(2)} m</td></tr>`).join('');
    return `<table class="bundle-table"><thead><tr><th>Segment</th><th>Nominal VM stress</th><th>Factor-intensified VM screen</th><th>Nominal critical pos</th><th>Length</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  if (r.legResults?.length) {
    const rows = r.legResults.map((l) => `<tr><td class="mono sky">${esc(l.segmentId)}</td><td class="mono">${l.axis}</td><td class="mono">${Number.isFinite(l.forceLbf)?l.forceLbf.toFixed(1):'—'} lbf</td><td class="mono">${Number.isFinite(l.SE_psi)?l.SE_psi.toFixed(0):'—'} psi</td><td class="mono">${Number.isFinite(l.ratio)?(l.ratio*100).toFixed(1)+'%':'—'}</td></tr>`).join('');
    return `<table class="bundle-table"><thead><tr><th>Segment</th><th>Axis</th><th>Force</th><th>SE</th><th>Ratio</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  if (r.stats) {
    return `<p class="mono">Geometry: ${esc(r.geometryType)} | L_req=${Number.isFinite(r.stats.Lreq)?r.stats.Lreq.toFixed(2):'—'} ft | Ratio=${Number.isFinite(r.stats.ratio)?r.stats.ratio.toFixed(3):'—'}</p>`;
  }
  return '<p class="muted">Select a compatible solver for this topology.</p>';
}
