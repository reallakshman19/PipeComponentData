import {renderRackScene,bindRackScene} from '../common/rackScene.js';
import {bindRackOwnerInputs} from '../common/rackOwnerControls.js';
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

export {renderRackOwnerToolbar as renderStructural3dToolbar} from '../common/rackOwnerControls.js';

function selectedEngineering(sd,structRes){const r=structRes?.results??{},id=sd.lines?.find(l=>l.id===sd.selectedLineId)?.id??sd.lines?.[0]?.id,geometry=r.geometries?.[id],calculation=r.caseSet?.lineCalculations?.[id];const frames=calculation?Object.fromEntries(Object.entries(calculation.results.cases).filter(([,c])=>c.frame).map(([id,c])=>[id,c.frame])):r.frameResults?.[id]?{BASE:r.frameResults[id]}:{};return {id,geometry,calculation,frame:r.frameResults?.[id],output:engineeringOutput(geometry,frames,(r.baseSettings?.nozzleDefinitions??[]).filter(d=>d.lineId==null||d.lineId===id),calculation)};}
export function renderStructural3dStage(sd, structRes) {
  const r=structRes?.results??{},svg=renderRackScene(sd,structRes);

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
  bindRackOwnerInputs(root,sd,onDispatch);
  root.querySelector('[data-rack-download-schedule]')?.addEventListener('click',()=>{const csv=rackExportData(structRes,'schedule').content;const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='rack-support-loads.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  root.querySelector('[data-rack-extrema-export]')?.addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([rackExportData(structRes,'extrema').content],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='rack-support-extrema.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  bindEngineeringOutput(root,()=>{const {id,geometry,output,calculation,frame}=selectedEngineering(sd,structRes);return {details:{workspace:'PIPE_RACK',sourceId:id,selectedCaseId:'BASE',geometry,inputs:{project:sd,baseSettings:structRes?.results?.baseSettings},result:calculation??frame,warnings:structRes?.warnings??[]},output,projectSpec:rackLineCaseSpec({...sd,globalSettings:{...sd.globalSettings,frameSettings:structRes?.results?.baseSettings}},id,geometry)};},actions);
  bindRackScene(root,onDispatch);
}
