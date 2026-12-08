import { renderConstraintEditors, bindConstraintEditors } from './constraintEditors.js';
import { renderProjectPanel, bindProjectPanel } from './projectUI.js';
import { renderStressProjectPanel, bindStressProjectPanel } from './stressProjectUI.js';
import { getNetworkEngineeringEdits, applyNetworkMemberEdits, renderNetworkEngineeringEditors, bindNetworkEngineeringEditors, renderContactResults } from './engineeringEditors.js';
import { createDefaultEngine, graphToCanonicalGeometry, projectRackLineToCanonical } from '../../../src/engine/index.js';
import { classifyGeometryApplicability } from '../../../src/validation/index.js';
import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { SAMPLE_BRANCH_TEE, SAMPLE_ORTHO_3D } from './samples.js';

const engine = createDefaultEngine();
let lastPreview=null;
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const proj = (x, y, z) => [(x - y) * 0.866, (x + y) * 0.43 - z * 0.85];

export function resolveNetwork3dGeometry(state) {
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  if(n3.sourceMode==='engineeringProject')return {geom:n3.project?.geometry??{unit:'mm',nodes:[],segments:[]},error:n3.project?null:'Create or open an engineering project.'};
  if (n3.sourceMode === 'orthogonal3d') return { geom: SAMPLE_ORTHO_3D, error: null };
  if (n3.sourceMode === 'branchTee') return { geom: SAMPLE_BRANCH_TEE, error: null };
  if (n3.sourceMode === 'customJson') {
    try {
      const parsed = JSON.parse(n3.customJson || JSON.stringify(SAMPLE_ORTHO_3D));
      return { geom: graphToCanonicalGeometry(parsed,{assets:{pipeRows:state.pipeCatalogRows||[],flangeRows:state.flangeCatalogRows||[]},arcMaxAngleDeg:n3.arcMaxAngleDeg??10,reducerSubdivisions:n3.reducerSubdivisions??8,deferFittingExpansion:true}), error: null };
    } catch (e) {
      return { geom: { unit: 'mm', nodes: [], segments: [] }, error: `Invalid JSON: ${e.message}` };
    }
  }
  const sd = state.sectionDesigner;
  const line = sd?.lines?.find((l) => l.id === sd.selectedLineId) || sd?.lines?.[0];
  const assets = { pipeRows: state.pipeCatalogRows || [], flangeRows: state.flangeCatalogRows || [] };
  const loops = line ? engine.runSolver('rack-loop-order', { lines: [line], globalSettings: sd.globalSettings }, { assets }) : null;
  const dim = loops?.results?.lines?.[0]?.dimensions;
  const geom = line && Number.isFinite(dim?.W_ft) && Number.isFinite(dim?.H_ft) ? projectRackLineToCanonical(line, {
    globalSettings: sd.globalSettings,
    widthMm: dim.W_ft * 304.8,
    heightMm: dim.H_ft * 304.8,
    assets,
  }) : null;
  return { geom: geom || { unit: 'mm', nodes: [], segments: [] }, error: !line?'Add or select a line in Section Designer.':!geom?'Selected line has unresolved geometry or material. Edit its design basis; no loop dimensions substituted.':null };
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
      <option value="engineeringProject" ${n3.sourceMode==='engineeringProject'?'selected':''}>Editable engineering project</option>
      <option value="customJson" ${n3.sourceMode === 'customJson' ? 'selected' : ''}>Import JSON / AdapterGraph</option>
    </select></label>
    <label>Solver Kernel <select class="seg-select" id="n3d-solver">
      <option value="spatial-frame-3d" ${n3.solverId === 'spatial-frame-3d' ? 'selected' : ''}>6-DOF Spatial Frame FEA</option>
      <option value="gc3d-cantilever" ${n3.solverId === 'gc3d-cantilever' ? 'selected' : ''}>3D Guided Cantilever + SIF</option>
      <option value="branch-screening" ${n3.solverId === 'branch-screening' ? 'selected' : ''}>Branch / Tee Screening</option>
      <option value="simplified-2d" ${n3.solverId === 'simplified-2d' ? 'selected' : ''}>2D Planar Screening</option>
    </select></label>
    <label>Load case <select class="seg-select" id="n3d-load-case">${['OPERATING','THERMAL_ONLY','MECHANICAL_ONLY'].map(k=>`<option value="${k}" ${(n3.loadCase??'OPERATING')===k?'selected':''}>${k.replaceAll('_',' ')}</option>`).join('')}</select></label>
    <label>Arc increment (°) <input id="n3d-arc-angle" type="number" min="0.25" max="90" step="1" value="${esc(n3.arcMaxAngleDeg??10)}" style="width:75px"></label>
    <label>Reducer divisions <input id="n3d-reducer-count" type="number" min="1" max="256" step="1" value="${esc(n3.reducerSubdivisions??8)}" style="width:75px"></label>
    <label>Bend factors <select id="n3d-bend-basis"><option value="EXPLICIT_ONLY" ${(n3.bendFlexibilityModel??'EXPLICIT_ONLY')==='EXPLICIT_ONLY'?'selected':''}>Explicit / nominal</option><option value="CLASSICAL_SCREENING" ${n3.bendFlexibilityModel==='CLASSICAL_SCREENING'?'selected':''}>Legacy unflanged screening</option></select></label>
    <label>Contact path <select id="n3d-contact-path"><option value="MECHANICAL_THEN_THERMAL" ${(n3.contactLoadPath??'MECHANICAL_THEN_THERMAL')==='MECHANICAL_THEN_THERMAL'?'selected':''}>Mechanical then thermal</option><option value="PROPORTIONAL" ${n3.contactLoadPath==='PROPORTIONAL'?'selected':''}>Proportional</option></select></label>
    <label>Steps / phase <input id="n3d-contact-steps" type="number" min="1" max="1000" value="${esc(n3.contactLoadSteps??12)}" style="width:65px"></label>
    <label>Max iterations <input id="n3d-contact-iterations" type="number" min="1" max="1000" value="${esc(n3.contactMaxIterations??100)}" style="width:65px"></label>
    <label>Force tolerance (N) <input id="n3d-contact-ftol" type="number" min="0" step="any" value="${esc(n3.contactForceToleranceN??1e-5)}"></label>
    <label>Displacement tolerance (mm) <input id="n3d-contact-dtol" type="number" min="0" step="any" value="${esc(n3.contactDisplacementToleranceMm??1e-7)}"></label>
    <label>Relaxation <input id="n3d-contact-relax" type="number" min="0" max="1" step="any" value="${esc(n3.contactRelaxation??.5)}"></label>
    <label>Factor cache entries <input id="n3d-factor-cache" type="number" min="0" max="256" step="1" value="${esc(n3.factorizationCacheSize??16)}" title="0 disables reuse"></label>
    <label>Max step cuts <input id="n3d-contact-cuts" type="number" min="0" max="12" step="1" value="${esc(n3.contactMaxStepCuts??6)}"></label>
  </div></section>`;
  host.querySelector('#n3d-source')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ sourceMode: e.target.value }));
  host.querySelector('#n3d-solver')?.addEventListener('change', (e) => actions.updateNetwork3d?.({ solverId: e.target.value }));
  host.querySelector('#n3d-load-case')?.addEventListener('change',e=>actions.updateNetwork3d?.({loadCase:e.target.value}));
  host.querySelector('#n3d-arc-angle')?.addEventListener('change',e=>actions.updateNetwork3d?.({arcMaxAngleDeg:Number(e.target.value)}));
  host.querySelector('#n3d-reducer-count')?.addEventListener('change',e=>actions.updateNetwork3d?.({reducerSubdivisions:Number(e.target.value)}));
  for(const [id,key] of [['bend-basis','bendFlexibilityModel'],['contact-path','contactLoadPath'],['contact-steps','contactLoadSteps'],['contact-iterations','contactMaxIterations'],['contact-ftol','contactForceToleranceN'],['contact-dtol','contactDisplacementToleranceMm'],['contact-relax','contactRelaxation'],['contact-cuts','contactMaxStepCuts'],['factor-cache','factorizationCacheSize']])host.querySelector('#n3d-'+id)?.addEventListener('change',e=>actions.updateNetwork3d?.({[key]:e.target.tagName==='SELECT'?e.target.value:Number(e.target.value)}));
}

export function renderNetwork3dMain(state, actions, target = document.getElementById('module-stage') || document.getElementById('table-frame')) {
  if (!target) return;
  const n3 = state.network3d || { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' };
  const {geom:sourceGeom,error:sourceError}=resolveNetwork3dGeometry(state);
  const {edits}=getNetworkEngineeringEdits(state);
  const settings={loadCase:n3.loadCase??'OPERATING',arcMaxAngleDeg:n3.arcMaxAngleDeg??10,reducerSubdivisions:n3.reducerSubdivisions??8,bendFlexibilityModel:n3.bendFlexibilityModel,contactLoadPath:n3.contactLoadPath,contactLoadSteps:n3.contactLoadSteps,contactMaxIterations:n3.contactMaxIterations,contactForceToleranceN:n3.contactForceToleranceN,contactDisplacementToleranceMm:n3.contactDisplacementToleranceMm,contactRelaxation:n3.contactRelaxation,contactMaxStepCuts:n3.contactMaxStepCuts,factorizationCacheSize:n3.factorizationCacheSize,nodeOverrides:edits.nodeOverrides,rigidLinks:edits.rigidLinks??sourceGeom.rigidLinks};
  let geom=sourceGeom,error=sourceError;
  if(!error)try{geom=graphToCanonicalGeometry(applyNetworkMemberEdits(sourceGeom,edits),settings);}catch(e){error=e.message;}
  const appCheck = classifyGeometryApplicability(geom);
  const solverId = n3.solverId || 'spatial-frame-3d';
  const previewSignature=JSON.stringify([solverId,geom,settings,(state.sectionDesigner?.lines?.find(l=>l.id===state.sectionDesigner?.selectedLineId)??state.sectionDesigner?.lines?.[0])?.tOperate]);
  const res = !error ? lastPreview?.signature===previewSignature?lastPreview.result:engine.runSolver(solverId, {
    geometry: geom,
    unit: 'mm',
    nodes: geom.nodes,
    segments: geom.segments,
    settings,
    params: { tOperate: (state.sectionDesigner?.lines?.find((l) => l.id === state.sectionDesigner?.selectedLineId) ?? state.sectionDesigner?.lines?.[0])?.tOperate ?? 300 },
  }) : null;
  if(!error)lastPreview={signature:previewSignature,result:res};

  const customEditor = n3.sourceMode === 'customJson'
    ? `<section class="bundle-card"><h4>Canonical / AdapterGraph JSON Input</h4><textarea id="n3d-json" style="width:100%;height:110px;font-family:monospace;background:var(--input-bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px">${esc(n3.customJson || JSON.stringify(SAMPLE_ORTHO_3D, null, 2))}</textarea></section>`
    : '';

  const svg = renderNetworkSvg(geom, res, state.sectionDesigner?.globalSettings?.allowableStressPsi ?? 20000);
  const preDiags = [...(geom.diagnostics||[]),...(error?[{severity:'WARNING',code:'GEOMETRY_INPUT',message:error}]:[]),...(res?.warnings||[]).map(message=>({severity:'WARNING',code:'MODEL_BASIS',message})),...(appCheck.diagnostics || []), ...(res?.validation?.pre?.diagnostics || []), ...(res?.validation?.post?.diagnostics || []), ...(res?.diagnostics || [])];
  const diagRows = preDiags.map((d) => `<li><strong>[${esc(d.severity)}] ${esc(d.code)}</strong>: ${esc(d.message)}</li>`).join('');
  const elRows = renderResultRows(res);

  target.innerHTML = `<div class="pipe-span-shell no-calculator-rail"><section class="pipe-span-main">
    <header class="pipe-span-header">
      <div><h3>3D Stress &amp; Network</h3><p>Topology class: <strong>${esc(appCheck.topologyClass)}</strong> · Eligible solvers: ${esc(appCheck.eligibleSolvers.join(', ') || 'none')}</p></div>
      <div class="pipe-span-header-actions"><span class="chip">Method: ${esc(res?.methodId || solverId)}</span><span class="chip">Status: ${esc(res?.status || 'ERROR')}</span></div>
    </header>
    <div class="pipe-span-scroll">
      ${renderProjectPanel(state,sourceGeom)}
      ${customEditor}
      ${solverId==='spatial-frame-3d'?renderNetworkEngineeringEditors(sourceGeom,edits):''}
      ${solverId==='spatial-frame-3d'?renderConstraintEditors(sourceGeom,edits,res):''}
      <div style="background:#020617;border:1px solid var(--line);border-radius:10px;height:310px;overflow:hidden">${svg}</div>
      ${diagRows ? `<div class="sd-alert-banner"><ul>${diagRows}</ul></div>` : ''}
      <section class="bundle-card"><h4>Calculated Stress / Reaction Output — nominal structural comparison</h4><div class="bundle-table-scroll">${elRows}</div></section>
      ${renderContactResults(res)}
      ${solverId==='spatial-frame-3d'?renderStressProjectPanel(state,applyNetworkMemberEdits(sourceGeom,edits),settings):''}
      ${renderNodeResults(res)}
    </div>
  </section></div>`;

  bindProjectPanel(target,state,sourceGeom,actions);
  bindNetworkEngineeringEditors(target,state,sourceGeom,actions);
  bindConstraintEditors(target,state,sourceGeom,actions);
  if(solverId==='spatial-frame-3d')bindStressProjectPanel(target,state,applyNetworkMemberEdits(sourceGeom,edits),settings,actions);
  target.querySelector('#n3d-json')?.addEventListener('change',e=>actions.updateNetwork3d?.({customJson:e.target.value,engineeringEdits:{...n3.engineeringEdits,customJson:{}}}));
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
  const feEls = res?.results?.elementResults || {};
  const gcLegs = Object.fromEntries((res?.results?.legResults || []).map((l) => [l.segmentId, l]));

  const linesHtml = segs.map((s) => {
    const a = nodeMap.get(s.startNodeId);
    const b = nodeMap.get(s.endNodeId);
    if (!a || !b) return '';
    const [x1, y1] = proj(a.x, a.y, a.z);
    const [x2, y2] = proj(b.x, b.y, b.z);
    const ratio = feEls[s.id] ? (Number.isFinite(allowMPa)&&allowMPa>0?feEls[s.id].nominalMaxEquivalentStressMPa/allowMPa:null) : gcLegs[s.id]?.ratio ?? null;
    const stroke = !Number.isFinite(ratio) ? '#94a3b8' : ratio >= 1 ? '#ef4444' : ratio >= 0.75 ? '#f59e0b' : '#10b981';
    return `<g><title>${escapeSvgText(`${s.id}: ${Number.isFinite(ratio) ? `Nominal utilization ${(ratio * 100).toFixed(1)}%` : 'Not calculated'}`)}</title>${svgEl('line', { x1, y1, x2, y2, stroke, 'stroke-width': 2.6, 'vector-effect': 'non-scaling-stroke' })}</g>`;
  }).join('');

  const nodesHtml = nodes.map((n) => {
    const [nx, ny] = proj(n.x, n.y, n.z);
    const contact=res?.results?.nodeResults?.[n.id]?.contact??res?.results?.contactResults?.[n.id];
    const fill=contact?(contact.state==='OPEN'?'#f59e0b':contact.state==='SLIDE'?'#a78bfa':'#10b981'):n.restraint==='ANCHOR'?'#ef4444':n.type==='tee'?'#f59e0b':'#38bdf8';
    return `${svgEl('circle', { cx: nx, cy: ny, r: u * 0.28, fill })}${svgEl('text', { x: nx + u * 0.4, y: ny - u * 0.3, fill: '#e2e8f0', 'font-size': u * 0.85 }, escapeSvgText(n.id))}`;
  }).join('');

  const svg = `<svg id="n3d-svg" class="sd-section-svg" viewBox="${vb}" role="img" aria-label="3D Network Stress Map">${linesHtml}${nodesHtml}</svg>`;
  return isUnsafeSvg(svg) ? '<div class="sd-empty-canvas">Unsafe SVG blocked.</div>' : svg;
}

function renderResultRows(res) {
  const r = res?.results || {};
  if (r.elementResults) {
    const rows = Object.entries(r.elementResults).map(([id, e]) => `<tr><td class="mono sky">${esc(id)}</td><td class="mono">${e.nominalMaxEquivalentStressMPa.toFixed(2)} MPa</td><td class="mono">${Number.isFinite(e.intensifiedMaxEquivalentStressMPa)?e.intensifiedMaxEquivalentStressMPa.toFixed(2):'—'} MPa</td><td>${esc(e.fittingProperties?.basis??'')}</td><td class="mono">${e.governingPositionMm.toFixed(0)} mm</td><td class="mono">${(e.lengthMm / 1000).toFixed(2)} m</td></tr>`).join('');
    return `<table class="bundle-table"><thead><tr><th>Segment</th><th>Nominal VM Stress</th><th>Intensified comparison</th><th>Fitting basis</th><th>Critical Pos</th><th>Length</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  if (r.legResults?.length) {
    const rows = r.legResults.map((l) => `<tr><td class="mono sky">${esc(l.segmentId)}</td><td class="mono">${l.axis}</td><td class="mono">${l.forceLbf.toFixed(1)} lbf</td><td class="mono">${l.SE_psi.toFixed(0)} psi</td><td class="mono">${Number.isFinite(l.ratio)?(l.ratio*100).toFixed(1)+'%':'—'}</td></tr>`).join('');
    return `<table class="bundle-table"><thead><tr><th>Segment</th><th>Axis</th><th>Force</th><th>SE</th><th>Ratio</th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  if (r.stats) {
    return `<p class="mono">Geometry: ${esc(r.geometryType)} | L_req=${Number(r.stats.Lreq || 0).toFixed(2)} ft | Ratio=${Number(r.stats.ratio || 0).toFixed(3)}</p>`;
  }
  return '<p class="muted">Select a compatible solver for this topology.</p>';
}

function renderNodeResults(res){
  const r=res?.results;
  if(!r?.nodeResults)return '';
  const fmt=v=>Number.isFinite(v)?v.toFixed(3):'—';
  const rows=Object.entries(r.nodeResults).filter(([,n])=>n.fixed?.length||n.springs?.some(v=>v>0)||n.contact).map(([id,n])=>`<tr><td>${esc(id)}</td>${n.reaction.slice(0,3).map(v=>`<td>${fmt(v)}</td>`).join('')}${n.reaction.slice(3).map(v=>`<td>${fmt(v/1000)}</td>`).join('')}</tr>`).join('');
  const displacements=Object.entries(r.nodeResults).map(([id,n])=>`<tr><td>${esc(id)}</td>${n.displacement.slice(0,3).map(v=>`<td>${fmt(v)}</td>`).join('')}${n.displacement.slice(3).map(v=>`<td>${fmt(v)}</td>`).join('')}</tr>`).join('');
  return `<section class="bundle-card"><h4>Support reactions</h4><p>Case: ${esc(r.loadCase)} · FE strain energy: ${fmt(r.strainEnergyNmm)} N·mm</p><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>Fx (N)</th><th>Fy (N)</th><th>Fz (N)</th><th>Mx (N·m)</th><th>My (N·m)</th><th>Mz (N·m)</th></tr></thead><tbody>${rows}</tbody></table></div></section>
  <section class="bundle-card"><h4>Node displacements and rotations</h4><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Node</th><th>Ux (mm)</th><th>Uy (mm)</th><th>Uz (mm)</th><th>Rx (rad)</th><th>Ry (rad)</th><th>Rz (rad)</th></tr></thead><tbody>${displacements}</tbody></table></div></section>`;
}
