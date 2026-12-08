import {effectiveSpanAssets} from './project.js';
import {analyzeSpan} from './spanAnalysis.js';
import {renderSpanWorkbench,bindSpanWorkbench} from './workbenchView.js';
import {catalogSpanRows} from './engineeringBasis.js';
import {
  calculatePipeSpan, calculatePipeSpanDetailRows, getPipeSpanSchedules,
  listPipeSpanRows, normalizePipeSpanInput,
} from './calculate.js';
import { PIPE_SPAN_CONSTANT_FIELDS } from './catalog.js';
import { renderPipeSpanDetailTable } from './detailedTable.js';
import { bindContinuousSpanEvents, renderContinuousSpanSection } from './continuousView.js';

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const fmt = (value, unit = '') => value == null || (typeof value==='number'&&!Number.isFinite(value)) ? '—' : `${esc(value)}${unit ? ` ${esc(unit)}` : ''}`;
const kv = (label, value) => `<div class="kv"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;

export function renderPipeSpanInputs(host) {
  host.innerHTML = `<section class="strip pipe-span-source-strip"><div class="strip-title">Pipe Span</div><div class="segment-row">
    <span class="chip">Source style: CRF-4-1 / Misc Calc</span>
    <span class="chip">Header + engineering sketch + formula console</span>
    <span class="chip">Detailed workbook view</span>
  </div></section>`;
}

export function renderPipeSpanMain(state, actionOrSvg, maybeSvg) {
  const actions = typeof actionOrSvg === 'object' && actionOrSvg ? actionOrSvg : {};
  const pipeSpanSvg = typeof maybeSvg === 'function' ? maybeSvg : typeof actionOrSvg === 'function' ? actionOrSvg : () => '';
  const input = normalizePipeSpanInput(state.spanInput);
  const assets=effectiveSpanAssets(state);
  const result = calculatePipeSpan(input,undefined,assets);
  const detailRows = input.showDetailed ? calculatePipeSpanDetailRows(input,assets) : [];
  const analysis=analyzeSpan(state.spanInput,assets,result);
  const stage = document.getElementById('module-stage');
  const target = stage && typeof stage.querySelector === 'function'
    ? stage
    : document.getElementById('table-frame');
  const titleEl = document.getElementById('table-title');
  const kickerEl = document.getElementById('table-kicker');
  const countEl = document.getElementById('table-count');
  const inspectorEl = document.getElementById('inspector-body');
  if (titleEl) titleEl.textContent = 'Pipe Span';
  if (kickerEl) kickerEl.textContent = 'CRF-style Misc Calc layout with native Excel-derived calculation trace';
  if (countEl) countEl.textContent = `NPS ${result.input.nps} · ${result.input.schedule}`;
  if (inspectorEl) inspectorEl.innerHTML = '<p>Formula trace moved to the Pipe Span Formula Console.</p>';
  if (!target) return;
  const theme = state.settings?.theme ?? 'dark';
  const viewState={...state,pipeCatalogRows:assets.pipeRows,spanComponentRows:assets.componentRows};
  target.innerHTML = layout(viewState, input, result, detailRows, pipeSpanSvg, theme,analysis,assets);
  bindPipeSpanInputs(target, actions, input, result.row,assets);
  bindContinuousSpanEvents(target, viewState, actions);
  bindSpanWorkbench(target,state,actions,analysis,assets);
}

function layout(state, input, result, detailRows, pipeSpanSvg, theme,analysis,assets) {
  const banner = handoffBanner(input);
  const badge = `NPS ${result.input.nps} · ${result.input.schedule} · OD ${fmt(result.row.odMm,'mm')}`;
  return `<div class="pipe-span-shell no-calculator-rail">
    <section class="pipe-span-main">
      <header class="pipe-span-header">
        <div><h3>Pipe Span</h3><p>CRF-4-1 / Misc Calc layout · native calculation with method comparison and trace console.</p></div>
        <div class="pipe-span-header-actions">
          <span class="chip">${esc(badge)}</span>
          <label>Unit Mode<select id="span-unit-mode"><option selected>Native</option><option disabled>SI</option><option disabled>Imperial</option></select></label>
          <button class="icon-btn" id="span-detail-toggle" type="button" aria-pressed="${input.showDetailed}">&#9638; Detailed View</button>
        </div>
      </header>
      <div class="pipe-span-scroll">
        ${renderSpanWorkbench(state,analysis,assets)}
        ${banner}
        ${(result.warnings??[]).map(w=>`<p class="warn">${esc(w)}</p>`).join('')}
        ${resultCards(result)}
        <div class="pipe-span-body">
          <div class="pipe-span-center">${inputPanel(input,result.row,state.pipeCatalogRows??[])}${resultTable(result)}</div>
          <aside class="pipe-span-sketch"><h4>Engineering Sketch</h4>${result.status==='CALCULATED'?pipeSpanSvg(result, { theme }):'<p class="muted">Engineering sketch awaits usable dimensions and inputs.</p>'}</aside>
        </div>
        ${detailRows.length ? renderPipeSpanDetailTable(detailRows) : ''}
        ${renderContinuousSpanSection(state, result,analysis)}
        <footer class="pipe-span-console"><h4>Formula Console</h4>${traceTable(result.formulaTrace)}</footer>
      </div>
    </section>
  </div>`;
}

function handoffBanner(input) {
  const src = input.handoffSource;
  if (!src) return '';
  const modeNote = `PipeSpec geometry (OD ${src.odMm} mm · Wall ${src.wallMm} mm)`;
  return `<div class="handoff-banner"><span><strong>From PipeSpec DB:</strong> ${esc(src.id)} · ${esc(modeNote)}</span>
    <button class="detail-icon-btn" type="button" id="span-clear-handoff">Reset to Catalog</button></div>`;
}

function inputPanel(input,row,pipeRows) {
  const available=input.geometrySource==='DB'?catalogSpanRows(pipeRows):listPipeSpanRows();
  const uniqueNps=[...new Set([...available.map(r=>r.nps),...(Number.isFinite(input.nps)?[input.nps]:[])])].sort((a,b)=>a-b);
  const baseScheds=available.filter(r=>r.nps===input.nps).map(r=>r.schedule);
  const schedules = baseScheds.includes(input.schedule) ? baseScheds : [...baseScheds, input.schedule];
  const constantInputs = PIPE_SPAN_CONSTANT_FIELDS.map((field) => inputNumber(field, input[field.key])).join('');
  return `<section class="pipe-span-card">
    <div class="pipe-span-detail-head"><h4>Inputs</h4><button class="primary" id="span-calc" type="button">Calculate Span</button></div>
    <div class="input-grid pipe-span-inputs">
      <label>Geometry source<select id="span-geometrySource" data-catalog-count="${pipeRows.length}">${options(['LEGACY','DB'],input.geometrySource??'LEGACY')}</select></label>
      <label>NPS<select id="span-nps">${options(uniqueNps, input.nps, Number)}</select></label>
      <label>Schedule<select id="span-schedule">${options(schedules, input.schedule)}</select></label>
      <label>OD (mm)<input id="span-odMm" type="number" step="any" value="${esc(row.odMm)}"></label>
      <label>Wall (mm)<input id="span-thicknessMm" type="number" step="any" value="${esc(row.thicknessMm)}"></label>
      <label>Insulation thickness (mm)<input id="span-insulationThicknessMm" type="number" step="any" placeholder="${esc(row.insulationMm??'Enter thickness')}" value="${esc(input.insulationThicknessMm??'')}"></label>
      <label>Service<select id="span-service">${options(['VAPOUR', 'WATER'], input.service)}</select></label>
      <label>Insulation<select id="span-insulation">${options(['BARE', 'INSULATED'], input.insulation)}</select></label>
      <label>Reference material<select id="span-material">${options(['CS', 'SS'], input.material)}</select></label>
      <label>Elastic modulus basis<select id="span-modulusBasis">${options(['USER_ENTERED','MATERIAL_TABLE'],input.modulusBasis??'USER_ENTERED')}</select></label>
      <label>Operating temperature (°C)<input id="span-temperatureC" type="number" step="any" value="${esc(input.temperatureC??'')}"></label>
      <label>Corrosion allowance (mm)<input id="span-corrosionMm" type="number" step="any" value="${esc(Object.hasOwn(input,'corrosionMm')?input.corrosionMm:0)}"></label>
      <label>Mill tolerance (%)<input id="span-millTolerancePct" type="number" step="any" value="${esc(Object.hasOwn(input,'millTolerancePct')?input.millTolerancePct:0)}"></label>
      <label>Gravity case<select id="span-gravityCase">${options(['OPERATING','HYDROTEST','EMPTY'],input.gravityCase??'OPERATING')}</select></label>
      <label>Hydrotest fluid density (kg/m³)<input id="span-testFluidDensityKgM3" type="number" step="any" value="${esc(Object.hasOwn(input,'testFluidDensityKgM3')?input.testFluidDensityKgM3:1000)}"></label>
      <label>Additional distributed weight (N/m)<input id="span-additionalWeightNPerM" type="number" step="any" value="${esc(Object.hasOwn(input,'additionalWeightNPerM')?input.additionalWeightNPerM:0)}"></label>
      <label>Method<select id="span-beamMethod">${options(['CONTINUOUS', 'AVERAGE', 'FIXED', 'SIMPLY'], input.beamMethod)}</select></label>
      ${constantInputs}
    </div>
  </section>`;
}

function inputNumber(field, value) {
  return `<label>${esc(field.label)}<small>${esc(field.unit)}</small><input id="span-${esc(field.key)}" type="number" step="${esc(field.step)}" value="${esc(value)}"></label>`;
}

function resultCards(result) {
  return `<section class="pipe-span-cards"><div>${kv('Selected method span', fmt(result.selectedMethodSpanM, 'm'))}</div><div>${kv('Least allowable span', fmt(result.leastAllowableSpanM, 'm'))}</div><div>${kv('Governing span', fmt(result.governingSpanM, 'm'))}</div><div>${kv('Ref. span', fmt(result.qmsReferenceM, 'm'))}</div></section>`;
}

function resultTable(result) {
  const rows = [
    ['Pipe weight', result.pipeWeightNPerM, 'N/m'], ['Insulation weight', result.insulationWeightNPerM, 'N/m'],
    ['Active fluid weight', result.fluidWeightNPerM, 'N/m'], ['Total weight', result.totalWeightNPerM, 'N/m'],
    ['Effective structural wall',result.engineering?.effectiveWallMm,'mm'],['Applied modulus',result.engineering?.E,'MPa'],['Moment of inertia', result.momentOfInertiaCm4, 'cm4'], ['Continuous span', result.continuousDeflectionM, 'm'],
    ['Average span', result.averageDeflectionM, 'm'], ['Fixed span', result.fixedDeflectionM, 'm'],
    ['Simply supported span', result.simplyDeflectionM, 'm'], ['Indentation span', result.indentationSpanM, 'm'],
    ['Governing span', result.governingSpanM, 'm', true],
  ];
  return `<section class="pipe-span-card"><h4>Results</h4><p class="muted">Geometry: ${esc(result.engineering?.geometryBasis??'—')} · ${esc(result.row.source??result.row.sourceId??'')} · Modulus: ${esc(result.engineering?.modulusSource??'—')}</p><table class="pipe-span-table"><thead><tr><th>Output</th><th>Value</th><th>Unit</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r[3] ? 'pipe-span-row-governing' : ''}"><td>${esc(r[0])}</td><td>${fmt(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></section>`;
}

function traceTable(trace) {
  return `<table class="pipe-span-trace"><thead><tr><th>Step</th><th>Formula</th><th>Result</th></tr></thead><tbody>${trace.map((step) => `<tr><td>${esc(step.label)}</td><td>${esc(step.formula)}</td><td>${fmt(step.result, step.unit)}</td></tr>`).join('')}</tbody></table>`;
}

function bindPipeSpanInputs(host, actions, input,row,assets) {
  if (!host?.querySelector || typeof actions.updateSpanInput !== 'function') return;
  host.querySelector('#span-calc')?.addEventListener('click', () => actions.updateSpanInput(readSpanInputs(host, input, false,'',row,assets)));
  host.querySelector('#span-detail-toggle')?.addEventListener('click', () => actions.updateSpanInput({ showDetailed: !input.showDetailed }));
  host.querySelector('#span-clear-handoff')?.addEventListener('click', () => actions.clearSpanHandoff?.());
  host.querySelectorAll('.pipe-span-inputs select, .pipe-span-inputs input').forEach((control) => control.addEventListener('change', () => {
    const resetCustom = control.id === 'span-nps' || control.id === 'span-schedule' || control.id==='span-geometrySource';
    actions.updateSpanInput(readSpanInputs(host, input, resetCustom,control.id,row,assets));
  }));
}

function readSpanInputs(host, input, resetCustom = false, changedId='',row={},assets={}) {
  const value = id => host.querySelector(`#span-${id}`)?.value;
  const numeric = id => {const v=value(id);return v==null||v.trim()===''?null:Number(v);};
  const constants = Object.fromEntries(PIPE_SPAN_CONSTANT_FIELDS.map(({ key }) => [key,numeric(key)]));
  const nps=numeric('nps');
  let schedule=value('schedule');
  // Only an explicit NPS-change interaction selects a new available schedule.
  // The calculation API itself never silently substitutes another schedule.
  const geometrySource=value('geometrySource');
  const schedules=geometrySource==='DB'?catalogSpanRows(assets.pipeRows??[]).filter(r=>r.nps===nps).map(r=>r.schedule):getPipeSpanSchedules(nps);
  if(changedId==='span-nps'&&!schedules.includes(schedule))schedule=schedules[0]??schedule;
  const geometryChanged=changedId==='span-odMm'||changedId==='span-thicknessMm';
  const customRow=resetCustom?null:geometryChanged?{nps,schedule,odMm:numeric('odMm'),thicknessMm:numeric('thicknessMm'),insulationMm:row.insulationMm??null}:input.customRow;
  return normalizePipeSpanInput({
    ...input, ...constants,customRow,geometrySource,modulusBasis:value('modulusBasis'),temperatureC:numeric('temperatureC'),corrosionMm:numeric('corrosionMm'),millTolerancePct:numeric('millTolerancePct'),gravityCase:value('gravityCase'),testFluidDensityKgM3:numeric('testFluidDensityKgM3'),additionalWeightNPerM:numeric('additionalWeightNPerM'),
    handoffSource: resetCustom||geometryChanged?null:input.handoffSource,
    insulationThicknessMm:resetCustom?null:numeric('insulationThicknessMm'),
    nps, schedule, service: value('service'),
    insulation: value('insulation'), material: value('material'), beamMethod: value('beamMethod'),
  });
}

function options(values, selected, mapper = String) {
  return values.map((value) => `<option ${mapper(value) === mapper(selected) ? 'selected' : ''}>${esc(value)}</option>`).join('');
}
