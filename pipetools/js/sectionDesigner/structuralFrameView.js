import {rackExportData} from '../common/rackResultsView.js';
import {formatKnownValue} from '../../../src/engine/frame/resultMeaning.js';
import {staticMethodOptions,staticMethodDescription} from '../common/analysisMethodView.js';
import {rackLineCaseSpec} from '../../../src/engine/rack/caseSelection.js';
import {SUPPORT_PRESETS} from '../../../src/engine/frame/supportPresets.js';
import {rackScheduleRows,rackScheduleCsv} from '../../../src/engine/frame/staticResults.js';
import {renderRackCaseInputs,bindRackCaseInputs} from './rackCaseInputs.js';
import {supportExtremaCsv} from '../../../src/engine/frame/supportExtrema.js';
import {engineeringOutput,renderEngineeringOutput,bindEngineeringOutput} from '../network3d/engineeringOutput.js';
import { createDefaultEngine } from '../../../src/engine/index.js';
import { verifyEquilibrium } from '../../../src/validation/index.js';
import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { esc } from './units.js';

const engine = createDefaultEngine();
const ISO_COS = 0.866;
const ISO_SIN = 0.5;
const proj = (x, y, z) => [(x - y) * ISO_COS, (x + y) * ISO_SIN * 0.52 - z * 0.85];

export function solveSectionStructural3d(sd, dbOptions) {
  return engine.runSolver('rack-project-loads', {
    lines: sd.lines,
    globalSettings: sd.globalSettings,
    structuralSettings: sd.structuralSettings,
  }, { assets: dbOptions });
}

export function renderStructural3dToolbar(sd, structRes) {
  const bays = Array.isArray(sd.globalSettings?.bays) && sd.globalSettings.bays.length
    ? sd.globalSettings.bays
    : [{ id: 'B1', spanFt: sd.globalSettings?.anchorDistanceFt ?? 200, centerFraction: 0.5 }];
  const r = structRes?.results || {};
  const bayChips = bays.map((b, idx) => `<label class="sd-inline-lbl">${esc(b.id)} Span(ft)<input type="number" min="10" step="10" class="sd-in-xs" data-sd-bay-span="${idx}" value="${esc(b.spanFt)}" /></label>${bays.length > 1 ? `<button type="button" class="sd-mini-btn" data-sd-bay-del="${idx}" title="Remove bay">×</button>` : ''}`).join('');
  const meaning=r.resultMeaning;
  const massTxt=formatKnownValue(meaning?.mass.knownMassKg??r.totalMassKg,meaning?.mass.state,'kg');
  const fzTxt=formatKnownValue(meaning?.support.knownForceN?.[2]??r.totalSupportForceN?.[2],meaning?.support.state,'N');
  const resMax=meaning?.residual.value??structRes?.residualMetrics?.freeResidualMax;
  const residualTxt=Number.isFinite(resMax)?resMax.toExponential(2)+(meaning?.residual.state==='COMPLETE'?'':' (available lines only)'):'Unavailable';
  return `<div class="sd-loop-bar">
    <label>Analysis method <select data-rack-static-method>${staticMethodOptions(sd.globalSettings?.frameSettings?.staticAnalysisMethod)}</select></label><p class="muted">${staticMethodDescription(sd.globalSettings?.frameSettings?.staticAnalysisMethod)}${Object.keys(r.frameResults??{}).length?' · Solved lines: '+esc([...new Set(Object.values(r.frameResults).map(f=>f.methodId))].join(' / ')):''}</p>
    <span class="chip">Flange envelope: ${Number.isFinite(r.envelope?.requiredCenteredWidthMm)?r.envelope.requiredCenteredWidthMm.toFixed(0)+' mm':'—'}</span>
    ${bayChips}
    ${bays.map((b,i)=>['start','end'].map(end=>`<label>${esc(b.id)} ${end} <select data-rack-end="${end}" data-rack-end-index="${i}"><option value="">Legacy anchor</option>${SUPPORT_PRESETS.map(p=>`<option ${b[end+'Preset']===p?'selected':''}>${p}</option>`).join('')}</select></label>`).join('')).join('')}<span class="muted">Adjacent bays share one node; explicit end restraints replace legacy assumptions.</span>
    ${bays.map((b,i)=>`<label class="sd-inline-lbl">${esc(b.id)} support stations (ft from bay start)<input data-rack-stations="${i}" value="${esc(Array.isArray(b.supportStationsFt)?(b.supportStationsFt.length?b.supportStationsFt.join(', '):'none'):'')}" placeholder="Legacy generated" title="Comma-separated offsets; type none for no interior supports" /></label>`).join('')}<span class="muted">Use actual support offsets; blank retains legacy generation, none removes interior supports.</span>
    <button type="button" class="sd-mini-btn" data-sd-action="add-bay">+ Bay</button>
    <div class="sd-loop-editor">
      <span class="sd-loop-meta">Physical mass: <strong>${esc(massTxt)}</strong> · Mapped vertical reaction ΣR<sub>z</sub>: <strong>${esc(fzTxt)}</strong> · Max Free Residual: <strong>${esc(residualTxt)}</strong></span>
    </div>
  </div>`;
}

function selectedEngineering(sd,structRes){const r=structRes?.results??{},id=sd.lines?.find(l=>l.id===sd.selectedLineId)?.id??sd.lines?.[0]?.id,geometry=r.geometries?.[id],calculation=r.caseSet?.lineCalculations?.[id];const frames=calculation?Object.fromEntries(Object.entries(calculation.results.cases).filter(([,c])=>c.frame).map(([id,c])=>[id,c.frame])):r.frameResults?.[id]?{BASE:r.frameResults[id]}:{};return {id,geometry,calculation,frame:r.frameResults?.[id],output:engineeringOutput(geometry,frames,(r.baseSettings?.nozzleDefinitions??[]).filter(d=>d.lineId==null||d.lineId===id),calculation)};}
export function renderStructural3dStage(sd, structRes) {
  const r = structRes?.results || {};
  const geoms = r.geometries || {};
  const frames = r.frameResults || {};
  const selId = sd.selectedLineId;
  const pts2d = [];

  for (const model of Object.values(geoms)) {
    for (const n of (model.nodes || [])) pts2d.push(proj(n.x, n.y, n.z));
  }
  if (!pts2d.length) return '<div class="sd-empty-canvas">No valid 3D bay geometry to solve.</div>';

  const xs = pts2d.map((p) => p[0]);
  const ys = pts2d.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(2000, maxX - minX);
  const spanY = Math.max(2000, maxY - minY);
  const padX = spanX * 0.12;
  const padY = spanY * 0.18;
  const vb = `${minX - padX} ${minY - padY} ${spanX + padX * 2} ${spanY + padY * 2}`;
  const u = Math.max(80, spanX * 0.014);

  const stressAllow = Number(sd.globalSettings?.allowableStressPsi) * 0.00689476;
  const segParts = [];
  const nodeParts = [];

  for (const [lineId, model] of Object.entries(geoms)) {
    const fRes = frames[lineId];
    const elRes = fRes?.results?.elementResults || fRes?.results?.memberResults || {};
    const nodeMap = new Map((model.nodes || []).map((n) => [n.id, n]));
    const isSel = lineId === selId;
    const eq = verifyEquilibrium({ globalEquilibrium: fRes?.results?.globalEquilibrium, freeResidualMax: fRes?.results?.freeResidualMax, totalLoadScale: fRes?.loadScale });
    for (const seg of (model.segments || [])) {
      const a = nodeMap.get(seg.startNodeId);
      const b = nodeMap.get(seg.endNodeId);
      if (!a || !b) continue;
      const [x1, y1] = proj(a.x, a.y, a.z);
      const [x2, y2] = proj(b.x, b.y, b.z);
      const st=elRes[seg.id]?.nominalMaxEquivalentStressMPa??elRes[seg.id]?.sampledNominalVMMPa??null;
      const ratio=Number.isFinite(st)&&stressAllow>0&&fRes?.results?.thermalLoadBasis!=='MECHANICAL_ONLY_MISSING_THERMAL'?st/stressAllow:null;
      const color = ratio===null?'#64748b':ratio >= 1 ? '#ef4444' : ratio >= 0.75 ? '#f59e0b' : isSel ? '#38bdf8' : '#10b981';
      segParts.push(`<g data-struct-line="${escapeSvgText(lineId)}" style="cursor:pointer"><title>${escapeSvgText(`${lineId} ${seg.id} | Nominal VM Stress: ${st===null?'unavailable':st.toFixed(1)+' MPa'+(ratio===null?' (utilization unavailable)':' ('+(ratio*100).toFixed(0)+'%)')} | Eq OK: ${eq.passed}`)}</title>${svgEl('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': isSel ? 3.2 : 2, 'vector-effect': 'non-scaling-stroke' })}</g>`);
    }
    for (const n of (model.nodes || [])) {
      if (n.restraint === 'FREE') continue;
      const [nx, ny] = proj(n.x, n.y, n.z);
      const fill = n.restraint === 'ANCHOR' ? '#ef4444' : '#f59e0b';
      nodeParts.push(svgEl('circle', { cx: nx, cy: ny, r: u * 0.25, fill, stroke: '#020617', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
    }
  }

  const svg = `<svg id="sd-structural-svg" class="sd-section-svg" viewBox="${vb}" role="img" aria-label="3D Structural Frame Stress Map">${segParts.join('')}${nodeParts.join('')}</svg>`;
  if (isUnsafeSvg(svg)) return '<div class="sd-empty-canvas">Unsafe SVG blocked.</div>';

  const supRows = Object.values(r.supportGroups || {}).map((g) => `<tr>
    <td class="mono sky">${esc(g.id)}</td><td class="mono">${Math.round(g.stationMm)}</td><td class="mono">${Math.round(g.elevationMm)}</td>
    <td class="mono">${(g.pipeOnRackForceN??g.forceN.map(v=>-v)).map((v) => v.toFixed(0)).join(' / ')}</td>
    <td class="mono">${(g.pipeOnRackMomentNmm??g.momentNmm.map(v=>-v)).map((v) => (v / 1000).toFixed(0)).join(' / ')}</td>
  </tr>`).join('');

  const caseRows=Object.values(r.caseSet?.cases??{}).flatMap(c=>Object.entries(c.lineSummary).map(([id,l])=>`<tr><td>${esc(c.id)}</td><td>${esc(id)}</td><td>${esc(l.status)}</td><td>${esc(formatKnownValue(l.massCoverage?.knownMassKg??l.massKg,l.massCoverage?.state,'kg',1))}</td><td>${Number.isFinite(l.peakNominalStressMPa)?l.peakNominalStressMPa.toFixed(2):'—'}</td><td>${Number.isFinite(l.firstFrequencyHz)?l.firstFrequencyHz.toFixed(3):'—'}</td></tr>`)).join('');
  const envelopeRows=Object.values(r.caseSet?.supportEnvelope??{}).map(g=>`<tr><td>${esc(g.id)}</td><td>${g.force.map(v=>v?esc(v.value.toFixed(1)+' ('+v.caseId+')'):'—').join(' / ')}</td><td>${g.moment.map(v=>v?esc((v.value/1000).toFixed(1)+' ('+v.caseId+')'):'—').join(' / ')}</td></tr>`).join('');
  const signedRows=(r.signedSupportExtrema??[]).flatMap(g=>Object.entries(g.axes).flatMap(([axis,v])=>['min','max'].flatMap(k=>{const e=v[k];return e?[`<tr><td>${esc(g.id)}</td><td>${axis} ${k}</td><td>${e.value.toFixed(3)}</td><td>${esc(e.case.caseId)}</td><td>${e.case.forceN.map(x=>x.toFixed(2)).join(' / ')}</td><td>${e.case.momentNmm.map(x=>x.toFixed(2)).join(' / ')}</td></tr>`]:[];}))).join('');
  const caseClearanceRows=(r.caseSet?.clearanceEnvelope??[]).map(p=>`<tr><td>${esc(p.a)} / ${esc(p.b)}</td><td>${esc(p.caseId)}</td><td>${p.minimumClearanceMm.toFixed(2)}</td></tr>`).join('');
  const clrRows = (r.clearancePairs || []).map((c) => {
    const low=Number.isFinite(c.minimumClearanceMm)&&c.minimumClearanceMm<c.requestedClearanceMm;
    return `<tr><td class="mono">${esc(c.a)} ↔ ${esc(c.b)}</td><td class="mono ${low ? 'fail' : 'ok'}">${Number.isFinite(c.minimumClearanceMm)?c.minimumClearanceMm.toFixed(1)+' mm':'—'}</td><td>${esc(c.governingState??'—')}</td><td class="mono">${c.requestedClearanceMm} mm</td></tr>`;
  }).join('');

  return `<div class="sd-struct-split">
    <div class="sd-struct-canvas">${svg}</div>
    <div class="sd-struct-tables">${renderRackCaseInputs(sd)}${renderEngineeringOutput(selectedEngineering(sd,structRes).output)}
      <div class="sd-struct-card"><h5>Pipe-on-rack loads (moments about each bent centreline)</h5><button type="button" data-rack-download-schedule>Export signed load schedule CSV</button><table class="sd-table"><thead><tr><th>Group</th><th>Sta(mm)</th><th>El(mm)</th><th>Fx / Fy / Fz (N)</th><th>Mx / My / Mz (N·m)</th></tr></thead><tbody>${supRows}</tbody></table></div>
      ${caseRows?`<div class="sd-struct-card"><h5>Rack load cases</h5><table class="sd-table"><thead><tr><th>Case</th><th>Line</th><th>Status</th><th>Mass kg</th><th>Nominal MPa</th><th>First Hz</th></tr></thead><tbody>${caseRows}</tbody></table></div><div class="sd-struct-card"><h5>Component-wise governing support loads (case)</h5><table class="sd-table"><thead><tr><th>Group</th><th>Fx/Fy/Fz N</th><th>Mx/My/Mz Nm</th></tr></thead><tbody>${envelopeRows}</tbody></table></div>`:''}
      ${signedRows?`<details class="sd-struct-card"><summary>Signed rack extrema — actual simultaneous case vectors</summary><button type="button" data-rack-extrema-export>Export extrema CSV</button><div class="bundle-table-scroll"><table class="sd-table"><thead><tr><th>Group</th><th>Axis</th><th>Value N/Nmm</th><th>Case</th><th>Force N</th><th>Moment Nmm</th></tr></thead><tbody>${signedRows}</tbody></table></div></details>`:''}
      ${caseClearanceRows?`<div class="sd-struct-card"><h5>Governing case clearance</h5><table class="sd-table"><thead><tr><th>Pair</th><th>Case</th><th>Gap mm</th></tr></thead><tbody>${caseClearanceRows}</tbody></table></div>`:''}
      <div class="sd-struct-card"><h5>Static / displaced pipe clearance</h5><table class="sd-table"><thead><tr><th>Pair</th><th>Min Clear</th><th>State</th><th>Req Clear</th></tr></thead><tbody>${clrRows}</tbody></table></div>
    </div>
  </div>`;
}

export function bindStructural3dInteractions(root, sd, onDispatch,structRes,actions) {
  root.querySelector('[data-rack-static-method]')?.addEventListener('change',e=>onDispatch({type:'UPDATE_GLOBAL',key:'frameSettings',value:{...sd.globalSettings?.frameSettings,staticAnalysisMethod:e.target.value}}));
  root.querySelectorAll('[data-rack-end]').forEach(el=>el.addEventListener('change',()=>{const g=sd.globalSettings??{},bays=g.bays?.length?g.bays:[{id:'B1',spanFt:g.anchorDistanceFt??200,centerFraction:.5}],i=Number(el.dataset.rackEndIndex),key=el.dataset.rackEnd+'Preset';onDispatch({type:'UPDATE_GLOBAL',key:'bays',value:bays.map((b,j)=>{if(j!==i)return b;const v={...b};if(el.value)v[key]=el.value;else delete v[key];return v;})});}));
  root.querySelectorAll('[data-rack-stations]').forEach(el=>el.addEventListener('change',()=>{const g=sd.globalSettings??{},bays=g.bays?.length?g.bays:[{id:'B1',spanFt:g.anchorDistanceFt??200,centerFraction:.5}],i=Number(el.dataset.rackStations),raw=el.value.trim();const next=bays.map((b,j)=>{if(j!==i)return b;const v={...b};if(!raw)delete v.supportStationsFt;else v.supportStationsFt=raw.toLowerCase()==='none'?[]:raw.split(/[,\s]+/).map(x=>x.trim()===''?NaN:Number(x));return v;});onDispatch({type:'UPDATE_GLOBAL',key:'bays',value:next});}));
  root.querySelector('[data-rack-download-schedule]')?.addEventListener('click',()=>{const csv=rackExportData(structRes,'schedule').content;const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='rack-support-loads.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  root.querySelector('[data-rack-extrema-export]')?.addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([rackExportData(structRes,'extrema').content],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='rack-support-extrema.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  bindEngineeringOutput(root,()=>{const {id,geometry,output,calculation,frame}=selectedEngineering(sd,structRes);return {details:{workspace:'PIPE_RACK',sourceId:id,selectedCaseId:'BASE',geometry,inputs:{project:sd,baseSettings:structRes?.results?.baseSettings},result:calculation??frame,warnings:structRes?.warnings??[]},output,projectSpec:rackLineCaseSpec({...sd,globalSettings:{...sd.globalSettings,frameSettings:structRes?.results?.baseSettings}},id,geometry)};},actions);
  bindRackCaseInputs(root,sd,onDispatch);
  root.querySelector('[data-sd-action="add-bay"]')?.addEventListener('click', () => onDispatch({ type: 'ADD_BAY' }));
  root.querySelectorAll('[data-sd-bay-span]').forEach((inp) => inp.addEventListener('change', () => {
    onDispatch({ type: 'UPDATE_BAY', index: Number(inp.dataset.sdBaySpan), spanFt: Number(inp.value) });
  }));
  root.querySelectorAll('[data-sd-bay-del]').forEach((btn) => btn.addEventListener('click', () => {
    onDispatch({ type: 'REMOVE_BAY', index: Number(btn.dataset.sdBayDel) });
  }));
  root.querySelectorAll('[data-struct-line]').forEach((el) => el.addEventListener('click', () => {
    onDispatch({ type: 'SELECT_LINE', id: el.dataset.structLine });
  }));
}
