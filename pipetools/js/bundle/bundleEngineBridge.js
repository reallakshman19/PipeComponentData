import { fieldset, kv, metrics } from './bundleForm.js';
import {rackLineMethod} from '../../../src/engine/project/analysisMethod.js';
import {staticMethodOptions,staticMethodLabel} from '../common/analysisMethodView.js';
import {renderSolverDiagnostics} from '../common/solverDiagnostics.js';
import {materialList,materialProblems} from './bundleProperties.js';
import {fieldIssue} from './bundlePropertyOptions.js';
import {renderLinkedRackStatic} from './linkedRackStatic.js';
import {screeningMethodOptions} from './screeningMethodOptions.js';
import { resolveRackLineSection } from '../../../src/engine/props/catalogBridge.js';
import { toBundleHandoff } from '../handoff/pipeHandoff.js';
import { circularSection } from '../../../src/engine/props/sectionProps.js';
import { resolveMaterialProperties } from '../../../src/engine/props/materialProps.js';
import { createDefaultEngine } from '../../../src/engine/index.js';
import { MM_PER_IN, MM_PER_FT, N_PER_LBF, NMM_PER_INLBF, PSI_TO_MPA } from '../../../src/engine/units.js';
import { scheduleListForNps } from './bundleMath.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const num = (v, d = 2) => (v!=null&&v!==''&&Number.isFinite(Number(v)) ? Number(v).toFixed(d) : '—');

export function buildLoopSyncFromSectionLine(line = {}, sdState = {}, isSI = true, assets={}) {
  const gs = sdState.globalSettings || {};
  const lenConv=ft=>Number.isFinite(ft)?(isSI?ft*0.3048:ft):null;
  const npsStr = String(line.sizeNps ?? '');
  const schOpts = scheduleListForNps(npsStr);
  const rawSch = String(line.schedule ?? '');
  const sch = schOpts.includes(rawSch) ? rawSch : schOpts.includes(`${rawSch}.0`) ? `${rawSch}.0` : rawSch;
  const pipe=resolveRackLineSection(line,assets);
  const transfer=!pipe.missing?toBundleHandoff({componentType:'PIPE',id:pipe.sourceId,nps:line.sizeNps,schedule:line.schedule,odMm:pipe.odMm,wallMm:pipe.wallMm,material:line.material,source:pipe.source}):null;
  const materialLink={material:line.material??null,tOperateF:line.tOperate??null,tInstallF:line.tInstall??gs.tInstall??null,options:{modulusPsi:line.modulusPsi??line.materialProps?.modulusPsi,expansionInPer100ft:line.expansionInPer100ft??line.materialProps?.expansionInPer100ft,materialCurves:line.materialCurves??gs.materialCurves?.[line.material],rangePolicy:line.materialRangePolicy??gs.materialRangePolicy,allowFamilyScreening:line.allowFamilyScreening??gs.allowFamilyScreening}};
  const materialProps=materialLink.material&&Number.isFinite(materialLink.tOperateF)&&Number.isFinite(materialLink.tInstallF)?resolveMaterialProperties(materialLink.material,materialLink.tOperateF,materialLink.tInstallF,materialLink.options):null;
  const tOpF=materialLink.tOperateF,saPsi=line.allowableStressPsi??gs.allowableStressPsi??null,anchorFt=gs.anchorDistanceFt??null;
  const dims=(sdState.loopResults?.lineResults??sdState.loopResults?.lines??[]).find(x=>(x.lineId??x.id)===line.id)?.dimensions;
  const wFt=line.loopOverrides?.W_ft??dims?.W_ft??null,hFt=line.loopOverrides?.H_ft??dims?.H_ft??null;
  const temperature=v=>Number.isFinite(v)?(isSI?(v-32)*5/9:v):null;
  return {
    linkedLineId: line.id,
    shape:'U',model:'FRAME_GEOMETRY',
    leftRun:lenConv(line.loopOverrides?.leftRunFt),elbowRadius:line.loopOverrides?.elbowRadiusFt==null?null:line.loopOverrides.elbowRadiusFt*(isSI?304.8:12),guideLeft:lenConv(line.loopOverrides?.guideLeftFt),guideRight:lenConv(line.loopOverrides?.guideRightFt),bendFactorMethod:line.loopOverrides?.bendFactorMethod??'NOMINAL',endRestraint:line.loopOverrides?.endRestraint??'ANCHOR',
    ...(rackLineMethod(gs,line)!=null?{staticAnalysisMethod:rackLineMethod(gs,line)}:{}),
    temp:temperature(tOpF),
    installTemp:temperature(materialLink.tInstallF),
    nps: transfer?.bundlePatch?.nps??npsStr,
    sch:transfer?.bundlePatch?.schedule??sch,
    mat:line.material??transfer?.bundlePatch?.material??'',
    sectionRef:transfer?.ok?{...transfer.bundlePatch,id:pipe.sourceId,sectionBasis:pipe.sectionBasis,dryWeightKgPerM:pipe.weightKgPerM??null}: {nps:npsStr,schedule:sch,odMm:null,wallMm:null,id:null,sectionBasis:'UNAVAILABLE'},
    materialProps,materialLink,
    stress:Number.isFinite(saPsi)&&saPsi>0?(isSI?saPsi*0.006894757293168:saPsi):null,
    sourceAllowablePsi:Number.isFinite(saPsi)&&saPsi>0?saPsi:null,
    s: lenConv(anchorFt),
    g: null,
    h: lenConv(hFt),
    w: lenConv(wFt),
  };
}

// Transfer only known source quantities; rack spacing and SG are not inferred from service names.
export function buildRackSyncFromSectionLine(line,sdState,isSI,assets={}){
 const l=buildLoopSyncFromSectionLine(line,sdState,isSI,assets),gs=sdState.globalSettings??{},ov=line.loopOverrides??{},dims=(sdState.loopResults?.lineResults??sdState.loopResults?.lines??[]).find(x=>(x.lineId??x.id)===line.id)?.dimensions;
 const length=ft=>Number.isFinite(ft)?ft*(isSI?.3048:1):null,small=mm=>Number.isFinite(mm)?mm/(isSI?1:25.4):null;
 const pipe=resolveRackLineSection(line,assets);
 return {...l,allowablePsi:l.sourceAllowablePsi,sectionRef:{...l.sectionRef,dryWeightKgPerM:pipe.weightKgPerM??l.sectionRef?.dryWeightKgPerM??null},startAnch:length(line.startAnchorFt??0),endAnch:length(line.endAnchorFt??gs.anchorDistanceFt),spacing:length(line.supportSpacingFt??gs.supportSpacingFt),loopWidth:length(ov.W_ft??dims?.W_ft),loopDepth:length(ov.H_ft??dims?.H_ft),guideDist:null,insul:small(line.insulationThk),corrosion:small(line.corrosionMm),millTolerance:line.millTolerance??null,sg:Number.isFinite(line.sg)?line.sg:null};
}

const screeningUnits = {
  ft: ['m', MM_PER_FT / 1000], in: ['mm', MM_PER_IN], psi: ['MPa', PSI_TO_MPA],
  lbf: ['N', N_PER_LBF], 'in-lbf': ['N·m', NMM_PER_INLBF / 1000],
  'lbf/ft': ['N/m', N_PER_LBF / (MM_PER_FT / 1000)],
  'in/100ft': ['mm/m', MM_PER_IN / (MM_PER_FT / 10)], '°F': ['°C', 5 / 9, -32 * 5 / 9],
};
const screeningInputUnits = {
  legA_ft: 'ft', legB_ft: 'ft', load_lbf: 'lbf', w_lbf_ft: 'lbf/ft',
  odIn: 'in', wtIn: 'in', tInstallF: '°F', tOperateF: '°F', modulusPsi: 'psi',
  allowablePsi: 'psi', expansionInPer100ft: 'in/100ft',
};
const beamValueUnits = { moment: 'in-lbf', stress: 'psi', delta: 'in', Sa: 'psi' };
const screeningLabels = {
  moment: 'Bending moment', stress: 'Bending stress', delta: 'Deflection',
  Lreq: 'Required absorbing leg', Scalc: 'Screening stress', Sa: 'Allowable stress', ratio: 'Stress utilization',
  genLeg: 'Expansion-generating leg', absLeg: 'Absorbing leg', dx: 'Thermal growth',
};

function displayUnit(unit, units) {
  return (units === 'SI' && screeningUnits[unit]) || [unit, 1];
}

export function readScreening2dValue(field, text, units) {
  if (text.trim() === '') return null;
  const value = Number(text);
  const [, factor, offset = 0] = displayUnit(screeningInputUnits[field], units);
  return Number.isFinite(value) ? (value - offset) / factor : null;
}

export function renderScreening2dSubView(bState, sdState = {},assets={},linked=null) {
  const scr = {
    mode: 'L_SHAPE', legA_ft: 20, legB_ft: 40, load_lbf: 500,
    w_lbf_ft: 40, tOperateF: 300, odIn: 8.625, wtIn: 0.322, material: 'Carbon Steel', allowablePsi: null,includeGravity:false,restraintPolicy:'ASSUME_ENDPOINT_ANCHORS',tInstallF:70, ...(bState.screening2d||{}),
  };
  const units = bState.units ?? 'SI';
  const mode = scr.mode || 'L_SHAPE';
  if(mode==='RACK_LINKED_STATIC')return renderLinkedRackStatic(scr,sdState,assets,linked,units);
  const knownMode=['L_SHAPE','Z_SHAPE','CANTILEVER_END_LOAD','SIMPLE_SPAN_DISTRIBUTED'].includes(mode);
  const beam = mode === 'CANTILEVER_END_LOAD' || mode === 'SIMPLE_SPAN_DISTRIBUTED';
  const sec=circularSection({od:scr.odIn,wall:scr.wtIn});
  const materialFor = name => resolveMaterialProperties(name,scr.tOperateF,scr.tInstallF,{
    modulusPsi:scr.modulusPsi,expansionInPer100ft:scr.expansionInPer100ft,allowFamilyScreening:scr.allowFamilyScreening,
  });
  const mat=materialFor(scr.material);
  const E=mat?.E_psi,I=sec?.inertia,Z=sec?.sectionModulus;
  let res = null;
  if(!knownMode) {
    res = { status: 'MISSING_DATA', diagnostics: [{ severity: 'ERROR', message: 'Choose an available 2D calculation method.' }] };
  } else if (beam) {
    const load = mode === 'CANTILEVER_END_LOAD' ? { P: scr.load_lbf } : { w: scr.w_lbf_ft == null ? null : scr.w_lbf_ft / 12 };
    const L = scr.legB_ft == null ? null : scr.legB_ft * 12;
    res = engine.runSolver('math-2d', { calculationType: mode, allowablePsi: scr.allowablePsi, inputs: { ...load, L, E, I, Z } });
  } else if (![scr.legA_ft, scr.legB_ft].every((leg) => Number.isFinite(leg) && leg > 0)) {
    res = { status: 'MISSING_DATA', diagnostics: [{ severity: 'ERROR', message: 'Enter a positive length for both thermal legs.' }] };
  } else {
    const A = Number(scr.legA_ft);
    const B = Number(scr.legB_ft);
    const nodes = mode === 'Z_SHAPE'
      ? { N1: { pos: [0, 0, 0] }, N2: { pos: [A, 0, 0] }, N3: { pos: [A, B, 0] }, N4: { pos: [A * 2, B, 0] } }
      : { N1: { pos: [0, 0, 0] }, N2: { pos: [A, 0, 0] }, N3: { pos: [A, B, 0] } };
    const segments = mode === 'Z_SHAPE'
      ? [{ id: 'S1', startNode: 'N1', endNode: 'N2' }, { id: 'S2', startNode: 'N2', endNode: 'N3' }, { id: 'S3', startNode: 'N3', endNode: 'N4' }]
      : [{ id: 'S1', startNode: 'N1', endNode: 'N2' }, { id: 'S2', startNode: 'N2', endNode: 'N3' }];
    res = engine.runSolver('simplified-2d', {
      geometry: { unit: 'ft', nodes, segments },settings:{staticAnalysisMethod:scr.staticAnalysisMethod,accelerationMmS2:scr.includeGravity?[0,0,-9806.65]:[0,0,0]},
      params: { tOperate: scr.tOperateF,tInstall:scr.tInstallF,restraintPolicy:scr.restraintPolicy, material: scr.material,E_psi:scr.modulusPsi,expansionInPer100ft:scr.expansionInPer100ft,allowFamilyScreening:scr.allowFamilyScreening, od_in: scr.odIn, wt_in:scr.wtIn, Sa_psi: scr.allowablePsi },
    });
  }
  const calculated = beam ? res.meta?.calculationStatus === 'CALCULATED' : Number.isFinite(res.results?.stats?.Scalc);
  const stats = beam && calculated
    ? { ...res.results.outputs, Sa: res.meta.allowablePsi, ratio: res.meta.ratio }
    : res.results?.stats ?? {};
  const valueUnits = beam ? beamValueUnits : res.meta?.valueUnits ?? {};
  const readout = ([key, value]) => {
    const [unit, factor] = displayUnit(valueUnits[key], units);
    return [screeningLabels[key] ?? key, Number.isFinite(value) ? `${num(value * factor, 3)}${unit ? ` ${unit}` : ''}` : '—'];
  };
  const principal = new Set(beam ? ['stress', 'delta', 'moment'] : ['Scalc', 'Lreq', 'ratio']);
  const output = Object.entries(stats);
  const traceHtml = (res.formulaTrace ?? []).map(t => `<tr><td>${esc(t.name)}</td><td class="mono">${esc(t.expression)}</td><td class="mono">${esc(JSON.stringify(t.values || {}))}</td></tr>`).join('');
  const status = calculated && !Number.isFinite(stats.ratio) && !(scr.allowablePsi > 0) ? 'UNASSESSED' : res.status;
  const assessment = stats.ratio == null ? 'Unassessed' : stats.ratio > 1 ? 'Exceeds allowable' : 'Within allowable';
  const materialIssues=materialProblems(mat,scr.tOperateF,scr.tInstallF,!beam);
  const materialIssue=materialIssues.find(issue=>issue.field==='mat')?.message;
  const materialSuggestions=materialList().filter(name=>!materialProblems(materialFor(name),scr.tOperateF,scr.tInstallF,!beam).length);
  const methods=calculated?(beam?'Closed-form beam':staticMethodLabel(res.results?.physical?.frame?.analysisMethod?.actual)):null;
  const numberField = (field, label, placeholder = '') => {
    const [unit, factor, offset = 0] = displayUnit(screeningInputUnits[field], units);
    const scaled = scr[field] * factor + offset;
    const value = Number.isFinite(scr[field]) ? Number(unit === '°C' && Math.abs(scaled) >= .01 ? scaled.toFixed(2) : scaled.toPrecision(10)) : '';
    return `<label>${label} (${unit})<input id="screening-${field}" type="number" step="any" data-scr-field="${field}" value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
  };
  const loadField = mode === 'CANTILEVER_END_LOAD' ? numberField('load_lbf', 'Point load') : numberField('w_lbf_ft', 'Distributed load');
  return `<div class="solver-split">
    <section class="bundle-card" id="solver-inputs" tabindex="-1">
      <div class="bundle-card-head"><h3>Screening inputs</h3></div>
      <div class="bundle-form-grid"><label>Calculation method<select data-scr-field="mode">${screeningMethodOptions(mode,sdState.lines?.length)}</select></label></div>
      ${fieldset(beam ? 'Span and loading' : 'Geometry and temperatures', `${beam ? '' : numberField('legA_ft', 'Leg A')}${numberField('legB_ft', beam ? 'Span' : 'Leg B')}
        ${beam ? loadField : numberField('tInstallF', 'Installation temperature') + numberField('tOperateF', 'Operating temperature')}
        ${beam ? '' : `<label>End condition<select data-scr-field="restraintPolicy"><option value="ASSUME_ENDPOINT_ANCHORS" ${scr.restraintPolicy==='ASSUME_ENDPOINT_ANCHORS'?'selected':''}>Both ends anchored</option><option value="FREE_EXPANSION" ${scr.restraintPolicy==='FREE_EXPANSION'?'selected':''}>Free thermal expansion</option></select></label>`}`)}
      ${fieldset('Pipe and allowable', `<label>Material<input data-scr-field="material" type="text" id="screening-material" list="screening-materials" value="${esc(scr.material)}" ${materialIssue?'aria-invalid="true" aria-describedby="screening-material-issue"':''}>${fieldIssue('screening-material-issue',materialIssue)}</label>
        <datalist id="screening-materials">${materialSuggestions.map(name=>`<option value="${esc(name)}"></option>`).join('')}</datalist>
        ${numberField('odIn', 'Pipe outside diameter')}${numberField('wtIn', 'Wall thickness')}${numberField('allowablePsi', 'Allowable stress', 'Unassessed if blank')}`)}
      <details class="solver-disclosure" data-n3-section="screening2d-basis"><summary>Material basis and solver options</summary>
        <div class="bundle-form-grid">
          ${numberField('modulusPsi', 'Elastic modulus override')}
          ${beam ? numberField('tOperateF', 'Material evaluation temperature') + numberField('tInstallF', 'Installation reference temperature') : numberField('expansionInPer100ft', 'Expansion override')}
          ${beam ? '' : `<label>Static method<select data-scr-field="staticAnalysisMethod">${staticMethodOptions(scr.staticAnalysisMethod,bState.advancedMethods)}</select></label><label class="solver-check"><input type="checkbox" data-scr-field="includeGravity" ${scr.includeGravity?'checked':''}> Include pipe self-weight</label>`}
          <label class="solver-check"><input type="checkbox" data-scr-field="allowFamilyScreening" ${scr.allowFamilyScreening!==false?'checked':''}> Allow material-family screening values</label>
        </div>
      </details>
    </section>
    <div class="solver-stack">
      <section class="bundle-card solver-result" id="solver-results" tabindex="-1">
        <div class="bundle-card-head"><h3>Screening results</h3><span role="status" class="bundle-status-pill ${status === 'PASSED' ? 'pass' : status === 'FAILED' || !calculated ? 'fail' : ''}">${esc(status)}</span></div>
        ${calculated ? `<p class="solver-result-basis">Method used · ${esc(methods)}</p><p class="solver-result-basis">Stress assessment · ${assessment}</p>${metrics(output.filter(([key]) => principal.has(key)).map(readout))}` : ''}
        ${output.filter(([key]) => !principal.has(key)).map(item => kv(...readout(item))).join('')}
        ${renderSolverDiagnostics({errors:calculated?[]:materialIssues,diagnostics:res.diagnostics,warnings:[...(res.warnings??[]),...(beam?mat.warnings:[])],assumptions:res.assumptions},{targets:{mat:'screening-material',temp:'screening-tOperateF',installTemp:'screening-tInstallF'}})}
      </section>
      ${traceHtml ? `<details class="bundle-card solver-disclosure" data-n3-section="screening-formula"><summary>Formula trace (solver units)</summary><div class="formula-trace-frame" data-formula-trace-frame><div class="bundle-table-scroll" tabindex="0" aria-label="Formula trace"><table class="bundle-table"><thead><tr><th>Step</th><th>Expression</th><th>Values</th></tr></thead><tbody>${traceHtml}</tbody></table></div><div class="formula-trace-watermark" aria-hidden="true">Preview only</div></div></details>` : ''}
    </div>
  </div>`;
}
