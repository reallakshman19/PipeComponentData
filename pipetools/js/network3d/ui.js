import {createStaticSolveCache} from './solveCache.js';
import {createBackgroundSolveCache} from './backgroundSolveCache.js';
import {renderRouteView,bindRouteView} from './routeView.js';
import {staticFrameMap,renderStaticLoads,bindStaticLoads} from './staticLoads.js';
import {copyEditableRoute,routeIssues,renderRouteEditor,bindRouteEditor,switchRouteSource} from './geometryEditor.js';
import {renderDynamicInputs,bindDynamicInputs,renderDynamicResults} from './dynamicInputs.js';
import {applyJunctionEdits,advancedSolverInput,renderAdvancedInputs,bindAdvancedInputs,renderAdvancedResults} from './advancedInputs.js';
import {renderBoundaryResults} from './boundaryInputs.js';
import { applyNetworkComponents,networkFrameSettings,networkCaseSpec,networkCatalogRows,networkCatalogState,retryNetworkCatalog,renderNetworkInputs,bindNetworkInputs,renderNetworkCaseResults,renderSupportResults } from './analysisInputs.js';
import {selectRackLineCase} from '../../../src/engine/rack/caseSelection.js';
import {settingsFor} from '../../../src/engine/frame/loadCases.js';
import {buildRackProjectGeometry} from '../../../src/engine/rack/rackProject.js';
import { createDefaultEngine, graphToCanonicalGeometry } from '../../../src/engine/index.js';
import { classifyGeometryApplicability } from '../../../src/validation/index.js';
import { SAMPLE_BRANCH_TEE, SAMPLE_ORTHO_3D } from './samples.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const solveCached=createStaticSolveCache(engine.runSolver),background=createBackgroundSolveCache(solveCached);
export function disposeNetwork3d(state){background.dispose(state);}

export function resolveNetwork3dGeometry(state) {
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
  const sd = state.sectionDesigner;
  const line = sd?.lines?.find((l) => l.id === sd.selectedLineId) || sd?.lines?.[0];
  const assets = { pipeRows: state.pipeCatalogRows || [], flangeRows: state.flangeCatalogRows || [] };
  if(!line)return {geom:{unit:'mm',nodes:[],segments:[]},error:'Add or select a line in Section Designer.'};
  try{
    const project=buildRackProjectGeometry({lines:sd.lines,globalSettings:sd.globalSettings,structuralSettings:sd.structuralSettings},assets);
    const geom=project.geometries[line.id],selected=selectRackLineCase(sd,line.id,n3.sourceRackCaseId??'BASE',assets);
    return {geom:geom?{...geom,warnings:[...new Set([...(geom.warnings??[]),...project.warnings,...selected.warnings])]}:{unit:'mm',nodes:[],segments:[]},error:geom?null:project.warnings.join(' ')||'Selected rack line geometry unavailable.',sourceSettings:selected.settings,sourceCaseId:selected.caseId};
  }catch(e){return {geom:{unit:'mm',nodes:[],segments:[]},error:e.message};}
}

export function renderNetwork3dStrip(host, state, actions) {
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d' };
  const sdLines = state.sectionDesigner?.lines || [];
  const selId = state.sectionDesigner?.selectedLineId || '';
  host.innerHTML = `<section class="strip"><div class="strip-title">3D Stress &amp; Network</div><div class="segment-row">
    <label>Geometry Source <select class="seg-select" id="n3d-source">
      <option value="sectionLine" ${n3.sourceMode === 'sectionLine' ? 'selected' : ''}>Section Line (${esc(selId || sdLines[0]?.id || 'L1')})</option>
      <option value="orthogonal3d" ${n3.sourceMode === 'orthogonal3d' ? 'selected' : ''}>Sample: 3D Z-Rise Loop</option>
      <option value="branchTee" ${n3.sourceMode === 'branchTee' ? 'selected' : ''}>Sample: Branched Header + Tee</option>
      <option value="editableRoute" ${n3.sourceMode==='editableRoute'?'selected':''}>Editable 3D route</option>
      <option value="customJson" ${n3.sourceMode === 'customJson' ? 'selected' : ''}>Import JSON / AdapterGraph</option>
    </select></label>
    ${n3.sourceMode==='sectionLine'?`<label>Rack source load case <select id="n3d-rack-case">${['BASE',...(state.sectionDesigner?.globalSettings?.rackCases??[]).map(c=>c.id)].map(id=>`<option value="${esc(id)}" ${id===(n3.sourceRackCaseId??'BASE')?'selected':''}>${esc(id)}</option>`).join('')}</select></label>`:''}
    <label>Solver Kernel <select class="seg-select" id="n3d-solver">
      <option value="spatial-frame-3d" ${n3.solverId === 'spatial-frame-3d' ? 'selected' : ''}>6-DOF Spatial Frame FEA</option>
      <option value="response-spectrum-3d" ${n3.solverId==='response-spectrum-3d'?'selected':''}>Response spectrum</option>
      <option value="modal-frame-3d" ${n3.solverId==='modal-frame-3d'?'selected':''}>Modal analysis</option>
      <option value="contact-history" ${n3.solverId==='contact-history'?'selected':''}>Contact history</option>
      <option value="piping-load-cases" ${n3.solverId==='piping-load-cases'?'selected':''}>Piping load cases</option>
      <option value="gc3d-cantilever" ${n3.solverId === 'gc3d-cantilever' ? 'selected' : ''}>Thermal Frame Screening</option>
      <option value="branch-screening" ${n3.solverId === 'branch-screening' ? 'selected' : ''}>Branch / Tee Screening</option>
      <option value="simplified-2d" ${n3.solverId === 'simplified-2d' ? 'selected' : ''}>2D Planar Screening</option>
    </select></label>
    <label>Calculation execution <select class="seg-select" id="n3d-execution"><option value="foreground" ${(n3.executionMode??'foreground')==='foreground'?'selected':''}>Foreground</option><option value="worker" ${n3.executionMode==='worker'?'selected':''}>Background worker</option></select></label><button type="button" id="n3d-copy-route">Edit copy of current route</button><span class="chip">Shared static 3D engine</span>
  </div></section>`;
  host.querySelector('#n3d-rack-case')?.addEventListener('change',e=>actions.updateNetwork3d?.({sourceRackCaseId:e.target.value}));
  host.querySelector('#n3d-source')?.addEventListener('change', (e) => actions.updateNetwork3d?.(switchRouteSource(n3,e.target.value)));
  host.querySelector('#n3d-copy-route')?.addEventListener('click',()=>{const {geom,sourceSettings}=resolveNetwork3dGeometry(state);const next=switchRouteSource(n3,'editableRoute',{editableGeometry:copyEditableRoute(geom)});actions.updateNetwork3d?.({...next,frameSettings:settingsFor(sourceSettings??{},{settings:next.frameSettings})});});
  host.querySelector('#n3d-execution')?.addEventListener('change',e=>actions.updateNetwork3d?.({executionMode:e.target.value}));
  host.querySelector('#n3d-solver')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ solverId: e.target.value }));
}

export function renderNetwork3dMain(state, actions, target = document.getElementById('module-stage') || document.getElementById('table-frame')) {
  if (!target) return;
  // A catalog completion or unrelated UI render must not destroy an active pointer gesture.
  if(target.querySelector('#n3d-svg[data-route-dragging="true"]'))return;
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  const resolved=resolveNetwork3dGeometry(state),error=resolved.error,geom=applyJunctionEdits(applyNetworkComponents(resolved.geom,n3),n3);
  const appCheck = classifyGeometryApplicability(geom);
  const solverId = n3.solverId || 'spatial-frame-3d';
  const componentRows=networkCatalogRows(state,geom,actions.rerender);
  const settings=settingsFor(resolved.sourceSettings??{},{settings:{...networkFrameSettings(n3,geom),componentRows}});
  const caseSpec=networkCaseSpec(n3,geom),input=advancedSolverInput(n3,caseSpec,settings,geom,solverId);
  const payload={...input,params:{tOperate:settings.tOperateOverrideF??geom.segments?.[0]?.meta?.tOperate??300}};
  if(error||n3.executionMode!=='worker')background.dispose(state);
  const run=error?{result:null,reused:false,elapsedMs:0,execution:'none'}:n3.executionMode==='worker'?background.run(state,solverId,payload,componentRows,actions.rerender):{...solveCached(state,solverId,payload,componentRows),execution:'foreground'},res=run.result;
  const frames=staticFrameMap(solverId,res),caseIds=Object.keys(frames),selectedCase=caseIds.includes(n3.displayCaseId)?n3.displayCaseId:caseIds[0];
  const displayRes=solverId==='piping-load-cases'?frames[selectedCase]:solverId==='contact-history'?[...(res?.results?.steps??[])].reverse().find(s=>s.frame)?.frame:res;

  const customEditor = n3.sourceMode === 'customJson'
    ? `<section class="bundle-card"><h4>Canonical / AdapterGraph JSON Input</h4><label>Connection tolerance (mm; blank inherits source, otherwise exact coincidence)<input id="n3d-connect-tolerance" type="number" min="0" step="any" value="${esc(n3.connectionToleranceMm??'')}"></label><textarea id="n3d-json" style="width:100%;height:110px;font-family:monospace;background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px">${esc(n3.customJson || JSON.stringify(SAMPLE_ORTHO_3D, null, 2))}</textarea></section>`
    : '';

  const displayGeometry={...geom,nodes:(geom.nodes??[]).filter(n=>[n.x,n.y,n.z].every(Number.isFinite))};
  const svg=renderRouteView(displayGeometry,displayRes,n3.frameSettings?.screenAllowablePsi??state.sectionDesigner?.globalSettings?.allowableStressPsi,n3);
  const preDiags = [...(appCheck.diagnostics || []), ...(res?.validation?.pre?.diagnostics || []), ...(res?.validation?.post?.diagnostics || []), ...(res?.diagnostics || [])];
  const diagRows = preDiags.map((d) => `<li><strong>[${esc(d.severity)}] ${esc(d.code)}</strong>: ${esc(d.message)}</li>`).join('');
  const elRows=solverId==='piping-load-cases'?renderNetworkCaseResults(res?.results):renderResultRows(displayRes);
  const warningRows=[...(run.warning?[run.warning]:[]),...(resolved.geom.warnings??[]),...(res?.warnings??[]),...(displayRes===res?[]:displayRes?.warnings??[])].map(w=>'<li>'+esc(w)+'</li>').join('');

  const expanded=[...target.querySelectorAll('details[data-n3-section]')].filter(e=>e.open).map(e=>e.dataset.n3Section);
  const previousScroll=target.querySelector('[data-static-workspace-scroll]');
  const scrollTop=previousScroll?.scrollTop??0,scrollLeft=previousScroll?.scrollLeft??0;
  target.innerHTML = `<div class="pipe-span-shell no-calculator-rail"><section class="pipe-span-main">
    <header class="pipe-span-header">
      <div><h3>3D Stress &amp; Network</h3><p>Topology class: <strong>${esc(appCheck.topologyClass)}</strong> · Eligible solvers: ${esc(appCheck.eligibleSolvers.join(', ') || 'none')}</p></div>
      <div class="pipe-span-header-actions" data-static-solve-reused="${run.reused}" data-static-solve-ms="${run.elapsedMs.toFixed(3)}" data-static-execution="${esc(run.execution)}" data-static-pending="${Boolean(run.pending)}"><span class="chip">Method: ${esc(res?.methodId || solverId)}</span><span class="chip">Status: ${esc(run.pending?'CALCULATING':res?.status||'ERROR')}</span></div>
    </header>
    <div class="pipe-span-scroll" data-static-workspace-scroll>
      ${svg}
      ${customEditor}${n3.sourceMode==='editableRoute'?renderRouteEditor(n3):''}${error?'<p class="muted">'+esc(error)+'</p>':''}
      ${renderNetworkInputs(n3,geom,componentRows,networkCatalogState(state))}
      ${caseIds.length>1?`<label>Displayed static load case <select data-display-case>${caseIds.map(id=>`<option ${id===selectedCase?'selected':''}>${esc(id)}</option>`).join('')}</select></label>`:''}
      ${renderStaticLoads(n3,geom,frames)}
      ${renderAdvancedInputs(n3,geom,caseSpec.cases)}
      ${renderDynamicInputs(n3)}
      ${warningRows?'<div class="sd-alert-banner"><ul>'+warningRows+'</ul></div>':''}
      ${diagRows ? `<div class="sd-alert-banner"><ul>${diagRows}</ul></div>` : ''}
      <section class="bundle-card" data-static-result><h4>Calculated Stress / Reaction Output</h4>${run.pending?'<p class="muted" role="status">Calculating current input in background. Edit or change source to supersede the calculation.</p>':''}<div class="bundle-table-scroll">${elRows}</div>${renderSupportResults(displayRes?.results)}${renderBoundaryResults(displayRes?.results)}${renderAdvancedResults(displayRes?.results)}${renderDynamicResults(displayRes?.results)}${solverId==='contact-history'?renderAdvancedResults(res?.results):''}</section>
    </div>
  </section></div>`;

  target.querySelectorAll('details[data-n3-section]').forEach(el=>{el.open=expanded.includes(el.dataset.n3Section)||el.dataset.n3Section==='route-editor';});
  const nextScroll=target.querySelector('[data-static-workspace-scroll]');if(nextScroll){nextScroll.scrollTop=scrollTop;nextScroll.scrollLeft=scrollLeft;}
  bindRouteEditor(target,n3,actions);bindRouteView(target,n3,displayGeometry,actions);
  bindNetworkInputs(target,n3,geom,actions);
  bindStaticLoads(target,n3,actions);target.querySelector('[data-display-case]')?.addEventListener('change',e=>actions.updateNetwork3d?.({displayCaseId:e.target.value}));
  target.querySelector('[data-n3-retry-catalog]')?.addEventListener('click',()=>{retryNetworkCatalog(state);actions.rerender?.();});
  bindAdvancedInputs(target,n3,actions);
  bindDynamicInputs(target,n3,actions);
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
