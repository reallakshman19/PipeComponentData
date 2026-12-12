import {displaySourceText} from '../engineeringProperty.js';
import {renderRevisionPanel,bindRevisionPanel} from './revisionView.js';
import {renderGoverningPanel,bindGoverningPanel} from './governingPanel.js';
import {spanAnalysisCache} from './analysisCache.js';
import {renderSourceIntegrity} from './sourceIntegrityView.js';
import {bindGoverningControls} from './governingLocation.js';
import {renderDesignPanel,renderBatchPanel,bindDesignPanels} from './designView.js';
import {physicalSpanTrace,vibrationTrace} from './engineeringTrace.js';
import {effectiveSpanAssets} from './project.js';
import {renderVibrationInputs,renderVibrationResults,bindVibrationInputs} from './vibrationView.js';
import {renderSpanWorkbench,bindSpanWorkbench,renderSpanCaseComparison} from './workbenchView.js';
import {renderSpanLayout,bindSpanLayout,spanViewState,captureSpanFocus} from './workstationLayout.js';
import {MATERIAL_MODULUS} from '../../../src/engine/props/materialCurves.js';
import {catalogSpanRows} from './engineeringBasis.js';
import {
  calculatePipeSpan, calculatePipeSpanDetailRows, getPipeSpanSchedules,
  listPipeSpanRows, normalizePipeSpanInput,
} from './calculate.js';
import { PIPE_SPAN_CONSTANT_FIELDS } from './catalog.js';
import { renderPipeSpanDetailTable } from './detailedTable.js';
import { bindContinuousSpanEvents, renderContinuousSpanRegions } from './continuousView.js';

const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (ch) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const fmt = (value, unit = '') => value == null || (typeof value==='number'&&!Number.isFinite(value)) ? '—' : `${esc(value)}${unit ? ` ${esc(unit)}` : ''}`;
const kv = (label, value) => `<div class="kv"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`;

export function renderPipeSpanInputs(host) {
  host.innerHTML = '';
}

export function renderPipeSpanMain(state, actionOrSvg, maybeSvg) {
  const actions = typeof actionOrSvg === 'object' && actionOrSvg ? actionOrSvg : {};
  const pipeSpanSvg = typeof maybeSvg === 'function' ? maybeSvg : typeof actionOrSvg === 'function' ? actionOrSvg : () => '';
  const input = normalizePipeSpanInput(state.spanInput);
  const assets=effectiveSpanAssets(state);
  const view=spanViewState(state);view.cancelStudies?.();
  const cached=spanAnalysisCache(state).get(state.spanInput,assets),{result,analysis}=cached;
  const detailRows=input.showDetailed?cached.getDetails():[];
  const stage = document.getElementById('module-stage');
  const target = stage && typeof stage.querySelector === 'function'
    ? stage
    : document.getElementById('table-frame');
  const titleEl = document.getElementById('table-title');
  const kickerEl = document.getElementById('table-kicker');
  const countEl = document.getElementById('table-count');
  const inspectorEl = document.getElementById('inspector-body');
  if (titleEl) titleEl.textContent = 'Pipe Support Span';
  if (kickerEl) kickerEl.textContent = 'Engineering workstation';
  if (countEl) countEl.textContent = `NPS ${result.input.nps} · ${result.input.schedule}`;
  if (inspectorEl) inspectorEl.innerHTML = '<p>Formula trace is available in Calculation Report.</p>';
  if (!target) return;
  const theme = state.settings?.theme ?? 'dark';
  const viewState={...state,pipeCatalogRows:assets.pipeRows,spanComponentRows:assets.componentRows,livePipeCatalogRows:state.pipeCatalogRows??[]};
  const regions=renderContinuousSpanRegions(viewState,result,analysis);
  const getCases=cached.getCases;
  captureSpanFocus(target,view);
  target.innerHTML=renderSpanLayout({view,state,input,result,analysis,regions,vibrationInputs:renderVibrationInputs(input),toolbar:renderSpanWorkbench(state),pipe:inputPanel(input,result.row,viewState.pipeCatalogRows??[]),advanced:advancedPanel(input)+renderSourceIntegrity(input,assets),sizingCards:resultCards(result),sizingResults:resultTable(result),sketch:result.status==='CALCULATED'?pipeSpanSvg(result,{theme}):'<p class="span-empty">Check geometry.</p>',detail:input.showDetailed?(detailRows.length?renderPipeSpanDetailTable(detailRows):'<p class="span-empty" data-span-detail-empty>No matching catalogue rows in the selected source.</p>'):'',trace:traceTable(result.formulaTrace),physicalTrace:traceTable(physicalSpanTrace(analysis)),handoff:handoffBanner(input),designPanel:renderDesignPanel(analysis.model,view),batchPanel:renderBatchPanel(view),revisionPanel:renderRevisionPanel(view),governingPanel:renderGoverningPanel(analysis,input.gravityCase??'OPERATING')});
  target.querySelector('#span-adopt-material')?.addEventListener('click',()=>actions.useCurrentMaterialCurves?.());
  bindPipeSpanInputs(target,actions,input,result.row,assets);
  bindContinuousSpanEvents(target,viewState,actions,analysis);
  bindVibrationInputs(target,input,actions);
  bindSpanWorkbench(target,state,actions,analysis,assets,getCases);
  target.querySelector('#span-validation-library')?.addEventListener('click',async e=>{
    const button=e.currentTarget, root=target.querySelector('[data-span-workstation]');button.setAttribute('aria-busy','true');
    try{const {openSpanBenchmarks}=await import('./benchmarkLibrary.js');
      if(root?.isConnected)openSpanBenchmarks(root,view.mode,{openProject:(project,mode)=>{view.mode=mode;view.editor='pipe';view.result=mode==='sizing'?'formula':'reactions';view.inputCollapsed=false;view.mobileInputs=true;view.focus=null;actions.replaceSpanProject(project);}});
    }catch(error){const message=target.querySelector('#span-project-message');if(message)message.textContent=error.message;}
    finally{if(button.isConnected)button.removeAttribute('aria-busy');}
  });
  bindDesignPanels(target,state,view,analysis,assets,actions);
  bindSpanLayout(target,view,analysis,()=>renderSpanCaseComparison(state,analysis,assets,getCases()),()=>renderVibrationResults(getCases().find(c=>c.name===(input.gravityCase??'OPERATING')).vibration),()=>traceTable(vibrationTrace(getCases())));
  const activeVibration=()=>getCases().find(c=>c.name===(input.gravityCase??'OPERATING'))?.vibration;
  bindGoverningControls(target,analysis,view,activeVibration);
  bindGoverningPanel(target,analysis,view,activeVibration);
  bindRevisionPanel(target,state,view,assets);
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
  const limits=PIPE_SPAN_CONSTANT_FIELDS.filter(f=>['allowableStressNmm2','allowableDeflectionMm'].includes(f.key)).map(f=>inputNumber(f,input[f.key])).join('');
  return `<section class="span-pipe-inputs">
    <div class="span-region-head"><h4>Geometry</h4><button id="span-calc" type="button">Recalculate</button></div>
    <div class="span-fields pipe-span-inputs">
      <label>Geometry source<select id="span-geometrySource" data-catalog-count="${pipeRows.length}">${options(['LEGACY','DB'],input.geometrySource??'LEGACY')}</select></label>
      <label>NPS<select id="span-nps">${options(uniqueNps, input.nps, Number)}</select></label>
      <label>Schedule<select id="span-schedule">${options(schedules, input.schedule)}</select></label>
      ${input.customRow?'<span class="span-small span-field-heading">Manual / transferred geometry</span>':''}
      <label>OD (mm)<input id="span-odMm" type="number" step="any" value="${esc(row.odMm)}"></label>
      <label>Wall (mm)<input id="span-thicknessMm" type="number" step="any" value="${esc(row.thicknessMm)}"></label>
      <label>Corrosion allowance (mm)<input id="span-corrosionMm" type="number" step="any" value="${esc(Object.hasOwn(input,'corrosionMm')?input.corrosionMm:0)}"></label>
      <label>Mill tolerance (%)<input id="span-millTolerancePct" type="number" step="any" value="${esc(Object.hasOwn(input,'millTolerancePct')?input.millTolerancePct:0)}"></label>
      <h4 class="span-field-heading">Service</h4><label>Insulation thickness (mm)<input id="span-insulationThicknessMm" type="number" step="any" placeholder="${esc(row.insulationMm??'Enter thickness')}" value="${esc(input.insulationThicknessMm??'')}"></label>
      <label>Service<select id="span-service">${options(['VAPOUR', 'WATER','CUSTOM'], input.service)}</select></label>
      <label ${input.service==='CUSTOM'?'':'hidden'}>Fluid name<input id="span-fluidName" value="${esc(input.fluidName??'')}"></label>
      <label ${input.service==='CUSTOM'?'':'hidden'}>Operating density (kg/m³)<input id="span-customFluidDensityKgM3" type="number" min="0" step="any" value="${esc(input.customFluidDensityKgM3??'')}"></label>
      <label ${input.service==='WATER'?'':'hidden'}>Operating water density (kg/m³)<input id="span-waterDensityKgM3" type="number" min="0" step="any" value="${esc(input.waterDensityKgM3)}"></label>
      <label ${input.service==='VAPOUR'?'':'hidden'}>Operating gas density (kg/m³)<input id="span-vapourDensityKgM3" type="number" min="0" step="any" value="${esc(input.vapourDensityKgM3)}"></label>
      <label>Insulation<select id="span-insulation">${options(['BARE', 'INSULATED'], input.insulation)}</select></label>
      <label>QMS reference family<select id="span-material">${options(['CS', 'SS'], input.material)}</select></label>
      <label>Material grade / specification<input id="span-materialGrade" value="${esc(input.materialGrade??'')}" placeholder="Enter grade"></label>
      <label>Material curve<select id="span-materialCurveKey">${options(['FAMILY',...new Set([...(input.materialCurveKey&&input.materialCurveKey!=='FAMILY'?[input.materialCurveKey]:[]),...Object.keys(MATERIAL_MODULUS.values).filter(k=>MATERIAL_MODULUS.values[k].some(Number.isFinite))])],input.materialCurveKey??'FAMILY')}</select></label>
      <label>Property source / reference<input id="span-materialPropertySource" value="${esc(input.materialPropertySource??'')}" placeholder="Density / allowable source"></label>
      <label>Operating temperature (°C)<input id="span-temperatureC" type="number" step="any" value="${esc(input.temperatureC??'')}"></label>
      <label>Elastic modulus basis<select id="span-modulusBasis">${options(['AUTO','MATERIAL_TABLE','USER_ENTERED'],input.modulusBasis??'AUTO')}</select></label>
      <details class="span-optional span-field-heading"><summary>Hydrotest / empty case properties</summary><div class="span-fields">
      <label>Hydrotest fluid density (kg/m³)<input id="span-testFluidDensityKgM3" type="number" step="any" value="${esc(Object.hasOwn(input,'testFluidDensityKgM3')?input.testFluidDensityKgM3:1000)}"></label>
      <label>Hydrotest temperature (°C)<input id="span-hydrotestTemperatureC" type="number" step="any" value="${esc(input.hydrotestTemperatureC??'')}" placeholder="Enter temperature"></label>
      <label>Empty temperature (°C)<input id="span-emptyTemperatureC" type="number" step="any" value="${esc(input.emptyTemperatureC??'')}" placeholder="Enter temperature"></label>
      <label>Hydrotest manual E (MPa)<input id="span-hydrotestModulusNmm2" type="number" step="any" value="${esc(input.hydrotestModulusNmm2??'')}" placeholder="Case basis"></label>
      <label>Empty manual E (MPa)<input id="span-emptyModulusNmm2" type="number" step="any" value="${esc(input.emptyModulusNmm2??'')}" placeholder="Case basis"></label>
      <label>Hydrotest allowable (MPa)<input id="span-hydrotestAllowableStressNmm2" type="number" step="any" value="${esc(input.hydrotestAllowableStressNmm2??'')}" placeholder="Inherit OPE"></label>
      <label>Empty allowable (MPa)<input id="span-emptyAllowableStressNmm2" type="number" step="any" value="${esc(input.emptyAllowableStressNmm2??'')}" placeholder="Inherit OPE"></label>
      </div></details>
      <h4 class="span-field-heading">Design limits</h4>${limits}
      <label>Spacing method<select id="span-beamMethod">${options(['CONTINUOUS', 'AVERAGE', 'FIXED', 'SIMPLY'], input.beamMethod)}</select></label><p class="muted" data-span-method-basis>Simply/fixed: uniform prismatic beam. Continuous: two equal uniformly loaded spans. Average and indentation: legacy screening correlations, source applicability not established. See formula trace; use physical support analysis for actual layouts.</p>
    </div>
  </section>`;
}
function advancedPanel(input){
  const constants=PIPE_SPAN_CONSTANT_FIELDS.filter(f=>!['allowableStressNmm2','allowableDeflectionMm','waterDensityKgM3','vapourDensityKgM3'].includes(f.key)).map(f=>inputNumber(f,input[f.key])).join('');
  return `<section class="span-pipe-inputs"><h4>Material and load properties</h4><div class="span-fields pipe-span-inputs">
      <h4 class="span-field-heading" data-span-scope="physical">Axial thermal expansion</h4>
      <label data-span-scope="physical">Axial thermal mode<select id="span-thermalAxialMode">${options(['OFF','FREE','RESTRAINTS'],input.thermalAxialMode??'OFF')}</select></label>
      <label data-span-scope="physical">Installation temperature (°C)<input id="span-installationTemperatureC" type="number" step="any" value="${esc(input.installationTemperatureC??'')}"></label>
      <label data-span-scope="physical">Manual expansion (µm/m/°C)<input id="span-thermalExpansionMicroPerC" type="number" step="any" value="${esc(input.thermalExpansionMicroPerC??'')}" placeholder="Material curve"></label>
      <label data-span-scope="physical">Combined normal stress limit (MPa)<input id="span-combinedNormalStressLimitMPa" type="number" step="any" value="${esc(input.combinedNormalStressLimitMPa??'')}" placeholder="Optional"></label>
      <p class="span-small span-field-heading" data-span-scope="physical">Select axial fixity independently in Supports. Elastic axial estimate; no buckling or beam-column coupling.</p>
      <h4 class="span-field-heading">Other properties</h4>
      <label>Additional distributed weight (N/m)<input id="span-additionalWeightNPerM" type="number" step="any" value="${esc(Object.hasOwn(input,'additionalWeightNPerM')?input.additionalWeightNPerM:0)}"></label>
      ${constants}
    </div></section>`;
}

function inputNumber(field, value) {
  return `<label>${esc(field.label)}<small>${esc(field.unit)}</small><input id="span-${esc(field.key)}" type="number" step="${esc(field.step)}" value="${esc(value)}"></label>`;
}

function resultCards(result) {
  return `<section class="pipe-span-cards"><div>${kv('Selected method limit', fmt(result.selectedMethodSpanM, 'm'))}</div><div>${kv('Minimum across methods', fmt(result.leastAllowableSpanM, 'm'))}</div><div>${kv('Allowable support spacing', fmt(result.governingSpanM, 'm'))}</div><div>${kv('Reference spacing', fmt(result.qmsReferenceM, 'm'))}</div></section>`;
}

function resultTable(result) {
  const rows = [
    ['Pipe weight', result.pipeWeightNPerM, 'N/m'], ['Active insulation weight', result.activeInsulationWeightNPerM, 'N/m'],
    ['Active fluid weight', result.fluidWeightNPerM, 'N/m'],['Active fluid density',result.engineering?.fluidDensityKgM3,'kg/m³'],['Case temperature',result.engineering?.temperatureC,'°C'],['Case allowable bending stress',result.constants.allowableStressNmm2,'MPa'], ['Total weight', result.totalWeightNPerM, 'N/m'],
    ['Effective structural wall',result.engineering?.effectiveWallMm,'mm'],['Applied modulus',result.engineering?.E,'MPa'],['Moment of inertia', result.momentOfInertiaCm4, 'cm4'], ['Continuous span', result.continuousDeflectionM, 'm'],
    ['Average span', result.averageDeflectionM, 'm'], ['Fixed span', result.fixedDeflectionM, 'm'],
    ['Simply supported span', result.simplyDeflectionM, 'm'], ['Indentation span', result.indentationSpanM, 'm'],
    ['Allowable support spacing', result.governingSpanM, 'm', true],
  ];
  return `<section class="pipe-span-card"><h4>Results</h4><p class="muted">Geometry: ${esc(result.engineering?.geometryBasis??'—')} · ${esc(displaySourceText(result.row.source??result.row.sourceId??''))} · Modulus: ${esc(result.engineering?.modulusSource??'—')}</p><table class="pipe-span-table"><thead><tr><th>Output</th><th>Value</th><th>Unit</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r[3] ? 'pipe-span-row-governing' : ''}"><td>${esc(r[0])}</td><td>${fmt(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></section>`;
}

function traceTable(trace) {
  return `<table class="pipe-span-trace"><thead><tr><th>Step</th><th>Formula</th><th>Inputs</th><th>Result</th></tr></thead><tbody>${trace.map((step) => `<tr><td>${esc(step.label)}</td><td>${esc(step.formula)}</td><td>${esc(JSON.stringify(step.inputs))}</td><td>${fmt(step.result, step.unit)}</td></tr>`).join('')}</tbody></table>`;
}

function bindPipeSpanInputs(host, actions, input,row,assets) {
  if (!host?.querySelector || typeof actions.updateSpanInput !== 'function') return;
  host.querySelector('#span-calc')?.addEventListener('click', () => actions.updateSpanInput(readSpanInputs(host, input, false,'',row,assets)));
  host.querySelector('#span-detail-toggle')?.addEventListener('click', () => actions.updateSpanInput({ showDetailed: !input.showDetailed }));
  host.querySelector('#span-clear-handoff')?.addEventListener('click', () => actions.clearSpanHandoff?.());
  host.querySelectorAll('.pipe-span-inputs select, .pipe-span-inputs input, #span-gravityCase').forEach((control) => control.addEventListener('change', () => {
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
    ...input, ...constants,customRow,geometrySource,materialGrade:value('materialGrade'),materialCurveKey:value('materialCurveKey'),materialPropertySource:value('materialPropertySource'),modulusBasis:value('modulusBasis'),temperatureC:numeric('temperatureC'),fluidName:value('fluidName'),thermalAxialMode:value('thermalAxialMode'),installationTemperatureC:numeric('installationTemperatureC'),thermalExpansionMicroPerC:numeric('thermalExpansionMicroPerC'),combinedNormalStressLimitMPa:numeric('combinedNormalStressLimitMPa'),customFluidDensityKgM3:numeric('customFluidDensityKgM3'),hydrotestTemperatureC:numeric('hydrotestTemperatureC'),emptyTemperatureC:numeric('emptyTemperatureC'),hydrotestModulusNmm2:numeric('hydrotestModulusNmm2'),emptyModulusNmm2:numeric('emptyModulusNmm2'),hydrotestAllowableStressNmm2:numeric('hydrotestAllowableStressNmm2'),emptyAllowableStressNmm2:numeric('emptyAllowableStressNmm2'),corrosionMm:numeric('corrosionMm'),millTolerancePct:numeric('millTolerancePct'),gravityCase:value('gravityCase'),testFluidDensityKgM3:numeric('testFluidDensityKgM3'),additionalWeightNPerM:numeric('additionalWeightNPerM'),
    handoffSource: resetCustom||geometryChanged?null:input.handoffSource,
    insulationThicknessMm:resetCustom?null:numeric('insulationThicknessMm'),
    nps, schedule, service: value('service'),
    insulation: value('insulation'), material: value('material'), beamMethod: value('beamMethod'),
  });
}

function options(values, selected, mapper = String) {
  return values.map((value) => `<option ${mapper(value) === mapper(selected) ? 'selected' : ''}>${esc(value)}</option>`).join('');
}
