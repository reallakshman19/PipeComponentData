import {staticFrameMap,renderStaticLoads,bindStaticLoads} from './staticLoads.js';
import {copyEditableRoute,routeIssues,renderRouteEditor,bindRouteEditor,switchRouteSource} from './geometryEditor.js';
import {renderDynamicInputs,bindDynamicInputs,renderDynamicResults} from './dynamicInputs.js';
import {applyJunctionEdits,advancedSolverInput,renderAdvancedInputs,bindAdvancedInputs,renderAdvancedResults} from './advancedInputs.js';
import {renderBoundaryResults} from './boundaryInputs.js';
import { applyNetworkComponents,networkFrameSettings,networkCaseSpec,networkCatalogRows,networkCatalogState,retryNetworkCatalog,renderNetworkInputs,bindNetworkInputs,renderNetworkCaseResults,renderSupportResults } from './analysisInputs.js';
import { createDefaultEngine, graphToCanonicalGeometry, projectRackLineToCanonical } from '../../../src/engine/index.js';
import { classifyGeometryApplicability } from '../../../src/validation/index.js';
import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { SAMPLE_BRANCH_TEE, SAMPLE_ORTHO_3D } from './samples.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const proj = (x, y, z) => [(x - y) * 0.866, (x + y) * 0.43 - z * 0.85];

export function resolveNetwork3dGeometry(state) {
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  if(n3.sourceMode==='editableRoute'){const geom=n3.editableGeometry??{unit:'mm',nodes:[],segments:[]};const issues=routeIssues(geom);return {geom,error:issues.length?issues.join(' '):null};}
  if (n3.sourceMode === 'orthogonal3d') return { geom: SAMPLE_ORTHO_3D, error: null };
  if (n3.sourceMode === 'branchTee') return { geom: SAMPLE_BRANCH_TEE, error: null };
  if (n3.sourceMode === 'customJson') {
    try {
      const parsed = JSON.parse(n3.customJson || '{}');
      return { geom: graphToCanonicalGeometry(parsed,{assets:{pipeRows:state.pipeCatalogRows??[]}}), error: null };
    } catch (e) {
      return { geom: { unit: 'mm', nodes: [], segments: [] }, error: `Invalid JSON: ${e.message}` };
    }
  }
  const sd = state.sectionDesigner;
  const line = sd?.lines?.find((l) => l.id === sd.selectedLineId) || sd?.lines?.[0];
  const assets = { pipeRows: state.pipeCatalogRows || [], flangeRows: state.flangeCatalogRows || [] };
  const loops = line ? engine.runSolver('rack-loop-order', { lines: [line], globalSettings: sd.globalSettings }, { assets }) : null;
  const dim = loops?.results?.lines?.[0]?.dimensions;
  const geom = line ? projectRackLineToCanonical(line, {
    globalSettings: sd.globalSettings,
    widthMm: dim?.W_ft!=null?dim.W_ft*304.8:undefined,
    heightMm: dim?.H_ft!=null?dim.H_ft*304.8:undefined,
    assets,
  }) : null;
  return { geom: geom || { unit: 'mm', nodes: [], segments: [] }, error: !line?'Add or select a line in Section Designer.':!geom?'Selected line geometry or pipe dimensions unavailable.':null };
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
    <button type="button" id="n3d-copy-route">Edit copy of current route</button><span class="chip">Shared static 3D engine</span>
  </div></section>`;
  host.querySelector('#n3d-source')?.addEventListener('change', (e) => actions.updateNetwork3d?.(switchRouteSource(n3,e.target.value)));
  host.querySelector('#n3d-copy-route')?.addEventListener('click',()=>{const {geom}=resolveNetwork3dGeometry(state);actions.updateNetwork3d?.(switchRouteSource(n3,'editableRoute',{editableGeometry:copyEditableRoute(geom)}));});
  host.querySelector('#n3d-solver')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ solverId: e.target.value }));
}

export function renderNetwork3dMain(state, actions, target = document.getElementById('module-stage') || document.getElementById('table-frame')) {
  if (!target) return;
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  const resolved=resolveNetwork3dGeometry(state),error=resolved.error,geom=applyJunctionEdits(applyNetworkComponents(resolved.geom,n3),n3);
  const appCheck = classifyGeometryApplicability(geom);
  const solverId = n3.solverId || 'spatial-frame-3d';
  const componentRows=networkCatalogRows(state,geom,actions.rerender);
  const settings={...networkFrameSettings(n3,geom),componentRows};
  const caseSpec=networkCaseSpec(n3,geom),input=advancedSolverInput(n3,caseSpec,settings,geom,solverId);
  const res=!error?engine.runSolver(solverId,{...input,params:{tOperate:state.sectionDesigner?.lines?.[0]?.tOperate??300}},{assets:{componentRows}}):null;
  const frames=staticFrameMap(solverId,res),caseIds=Object.keys(frames),selectedCase=caseIds.includes(n3.displayCaseId)?n3.displayCaseId:caseIds[0];
  const displayRes=solverId==='piping-load-cases'?frames[selectedCase]:solverId==='contact-history'?[...(res?.results?.steps??[])].reverse().find(s=>s.frame)?.frame:res;

  const customEditor = n3.sourceMode === 'customJson'
    ? `<section class="bundle-card"><h4>Canonical / AdapterGraph JSON Input</h4><textarea id="n3d-json" style="width:100%;height:110px;font-family:monospace;background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px">${esc(n3.customJson || JSON.stringify(SAMPLE_ORTHO_3D, null, 2))}</textarea></section>`
    : '';

  const displayGeometry={...geom,nodes:(geom.nodes??[]).filter(n=>[n.x,n.y,n.z].every(Number.isFinite))};
  const svg = renderNetworkSvg(displayGeometry, displayRes, n3.frameSettings?.screenAllowablePsi??state.sectionDesigner?.globalSettings?.allowableStressPsi);
  const preDiags = [...(appCheck.diagnostics || []), ...(res?.validation?.pre?.diagnostics || []), ...(res?.validation?.post?.diagnostics || []), ...(res?.diagnostics || [])];
  const diagRows = preDiags.map((d) => `<li><strong>[${esc(d.severity)}] ${esc(d.code)}</strong>: ${esc(d.message)}</li>`).join('');
  const elRows=solverId==='piping-load-cases'?renderNetworkCaseResults(res?.results):renderResultRows(displayRes);
  const warningRows=[...(res?.warnings??[]),...(displayRes===res?[]:displayRes?.warnings??[])].map(w=>'<li>'+esc(w)+'</li>').join('');

  const expanded=[...target.querySelectorAll('details[data-n3-section]')].filter(e=>e.open).map(e=>e.dataset.n3Section);
  target.innerHTML = `<div class="pipe-span-shell no-calculator-rail"><section class="pipe-span-main">
    <header class="pipe-span-header">
      <div><h3>3D Stress &amp; Network</h3><p>Topology class: <strong>${esc(appCheck.topologyClass)}</strong> · Eligible solvers: ${esc(appCheck.eligibleSolvers.join(', ') || 'none')}</p></div>
      <div class="pipe-span-header-actions"><span class="chip">Method: ${esc(res?.methodId || solverId)}</span><span class="chip">Status: ${esc(res?.status || 'ERROR')}</span></div>
    </header>
    <div class="pipe-span-scroll">
      ${customEditor}${n3.sourceMode==='editableRoute'?renderRouteEditor(n3):''}${error?'<p class="muted">'+esc(error)+'</p>':''}
      ${renderNetworkInputs(n3,geom,componentRows,networkCatalogState(state))}
      ${caseIds.length>1?`<label>Displayed static load case <select data-display-case>${caseIds.map(id=>`<option ${id===selectedCase?'selected':''}>${esc(id)}</option>`).join('')}</select></label>`:''}
      ${renderStaticLoads(n3,geom,frames)}
      ${renderAdvancedInputs(n3,geom,caseSpec.cases)}
      ${renderDynamicInputs(n3)}
      <div style="background:#020617;border:1px solid var(--line);border-radius:10px;height:310px;overflow:hidden">${svg}</div>
      ${warningRows?'<div class="sd-alert-banner"><ul>'+warningRows+'</ul></div>':''}
      ${diagRows ? `<div class="sd-alert-banner"><ul>${diagRows}</ul></div>` : ''}
      <section class="bundle-card"><h4>Calculated Stress / Reaction Output</h4><div class="bundle-table-scroll">${elRows}</div>${renderSupportResults(displayRes?.results)}${renderBoundaryResults(displayRes?.results)}${renderAdvancedResults(displayRes?.results)}${renderDynamicResults(displayRes?.results)}${solverId==='contact-history'?renderAdvancedResults(res?.results):''}</section>
    </div>
  </section></div>`;

  target.querySelectorAll('details[data-n3-section]').forEach(el=>{el.open=expanded.includes(el.dataset.n3Section)||el.dataset.n3Section==='route-editor';});
  bindRouteEditor(target,n3,actions);
  bindNetworkInputs(target,n3,geom,actions);
  bindStaticLoads(target,n3,actions);target.querySelector('[data-display-case]')?.addEventListener('change',e=>actions.updateNetwork3d?.({displayCaseId:e.target.value}));
  target.querySelector('[data-n3-retry-catalog]')?.addEventListener('click',()=>{retryNetworkCatalog(state);actions.rerender?.();});
  bindAdvancedInputs(target,n3,actions);
  bindDynamicInputs(target,n3,actions);
  target.querySelector('#n3d-json')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ customJson: e.target.value }));
}

function renderNetworkSvg(geom, res, allowPsi) {
  const nodes = geom?.nodes || [];
  const segs = geom?.segments || [];
  if (!nodes.length || !segs.length) return '<div class="sd-empty-canvas">No network nodes/segments available.</div>';
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const pts = nodes.map((n) => proj(n.x, n.y, n.z));
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const spanX = Math.max(1500, Math.max(...xs) - Math.min(...xs));
  const spanY = Math.max(1500, Math.max(...ys) - Math.min(...ys));
  const vb = `${Math.min(...xs) - spanX * 0.14} ${Math.min(...ys) - spanY * 0.18} ${spanX * 1.28} ${spanY * 1.36}`;
  const u = Math.max(60, spanX * 0.015);
  const allowMPa = allowPsi * 0.00689476;
  const feEls = res?.results?.componentResults || res?.results?.elementResults || {};
  const gcLegs = Object.fromEntries((res?.results?.legResults || []).map((l) => [l.segmentId, l]));

  const linesHtml = segs.map((s) => {
    const a = nodeMap.get(s.startNodeId);
    const b = nodeMap.get(s.endNodeId);
    if (!a || !b) return '';
    const [x1, y1] = proj(a.x, a.y, a.z);
    const [x2, y2] = proj(b.x, b.y, b.z);
    const stress=feEls[s.id]?.nominalMaxEquivalentStressMPa;
    const ratio=Number.isFinite(stress)&&Number.isFinite(allowMPa)&&allowMPa>0&&res?.results?.thermalLoadBasis!=='MECHANICAL_ONLY_MISSING_THERMAL'?stress/allowMPa:gcLegs[s.id]?.ratio??null;
    const stroke = ratio===null?'#64748b':ratio >= 1 ? '#ef4444' : ratio >= 0.75 ? '#f59e0b' : '#10b981';
    return `<g><title>${escapeSvgText(`${s.id}: ${ratio===null?'Stress unavailable':'Ratio '+(ratio*100).toFixed(1)+'%'}`)}</title>${svgEl('line', { x1, y1, x2, y2, stroke, 'stroke-width': 2.6, 'vector-effect': 'non-scaling-stroke' })}</g>`;
  }).join('');

  const nodesHtml = nodes.map((n) => {
    const [nx, ny] = proj(n.x, n.y, n.z);
    const fill = n.restraint === 'ANCHOR' ? '#ef4444' : n.type === 'tee' ? '#f59e0b' : '#38bdf8';
    return `${svgEl('circle', { cx: nx, cy: ny, r: u * 0.28, fill })}${svgEl('text', { x: nx + u * 0.4, y: ny - u * 0.3, fill: '#e2e8f0', 'font-size': u * 0.85 }, escapeSvgText(n.id))}`;
  }).join('');

  const svg = `<svg id="n3d-svg" class="sd-section-svg" viewBox="${vb}" role="img" aria-label="3D Network Stress Map">${linesHtml}${nodesHtml}</svg>`;
  return isUnsafeSvg(svg) ? '<div class="sd-empty-canvas">Unsafe SVG blocked.</div>' : svg;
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
