import {renderDesignNavigation,bindDesignNavigation} from '../common/designNavigation.js';
import {basicSectionLayout,basicSectionLoops} from '../common/basicCalculationCache.js';
import {rackOwnerMethod} from '../../../src/engine/project/analysisMethod.js';
import {staticMethodOptions} from '../common/analysisMethodView.js';
import {advancedVisible,visibleSectionTab} from '../settings/analysisVisibility.js';
import {switchRouteSource} from '../network3d/geometryEditor.js';
import {runWorkspace,rackJobInput,releaseWorkspace,executionControls,bindExecutionControls} from '../common/workspaceExecution.js';
import {renderRackCaseInputs} from './rackCaseInputs.js';
import {rackCatalogAssets} from '../project/rackCatalogAssets.js';
import {sharedProjectReview,bindSharedProjectReview} from '../project/sharedProjectReview.js';
import { loadComponentRows } from '../loaders/componentLoader.js';
import { RACK_PRESETS } from './defaults.js';
import { solvePipeRack } from './loopOrder.js';
import { solveRackLayout } from './layoutSolver.js';
import { renderSectionSvg } from './sectionSvg.js';
import { renderLoopPlanSvg } from './loopPlanSvg.js';
import { bindLoopPlanInteractions, createLoopPlanViewportState, renderLoopPlanBar } from './loopPlanView.js';
import { bindStructural3dInteractions, renderStructural3dStage, renderStructural3dToolbar } from './structuralFrameView.js';
import { renderLeftDock } from './dockHtml.js';
import { renderBottomSplit, renderPlanViewDock } from './bottomHtml.js';
import { buildRackJsonSnapshot, buildRackMarkdownReport, triggerFileDownload } from './exports.js';
import { bindSectionCanvasInteractions, createSectionViewportState } from './sectionInteractions.js';
import { reduceSectionDesignerState } from './state.js';
import { displayNumber, esc, getUnitLabel, numeric, toEngineUnit } from './units.js';

const viewport = createSectionViewportState();
const loopViewport = createLoopPlanViewportState();

export function renderSectionDesignerStrip(host, state, actions) {
  const sd = state.sectionDesigner;
  const unit = sd.globalSettings.unitSystem || 'metric';
  const lenU = getUnitLabel(unit, 'length');
  const pressU = getUnitLabel(unit, 'pressure');
  const dbCount = `${state.pipeCatalogRows?.length ?? 0} pipes · ${state.flangeCatalogRows?.length ?? 0} flanges`;

  host.innerHTML = `<section class="strip sd-top-strip">
    <div class="strip-title">Rack Basis</div>
    <div class="segment-row sd-strip-controls">
      <label class="sd-inline-lbl">Preset
        <select class="seg-select" data-sd-preset>
          ${Object.entries(RACK_PRESETS).map(([k, p]) => `<option value="${esc(k)}" ${sd.presetKey === k ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
        </select>
      </label>
      <label class="sd-inline-lbl">Units
        <select class="seg-select" data-sd-global="unitSystem" data-type="string">
          <option value="metric" ${unit === 'metric' ? 'selected' : ''}>Metric (m/mm/°C)</option>
          <option value="imperial" ${unit === 'imperial' ? 'selected' : ''}>Imperial (ft/in/°F)</option>
        </select>
      </label>
      <label class="sd-inline-lbl">Method
        <select class="seg-select" data-sd-global="methodology" data-type="string">
          <option value="GUIDED_CANTILEVER" ${sd.globalSettings.methodology === 'GUIDED_CANTILEVER' ? 'selected' : ''}>Guided Cantilever (legacy estimate)</option>
          <option value="2D_BUNDLE" ${sd.globalSettings.methodology === '2D_BUNDLE' ? 'selected' : ''}>2D Bundle (legacy estimate)</option>
          <option value="FRAME_GEOMETRY" ${sd.globalSettings.methodology === 'FRAME_GEOMETRY' ? 'selected' : ''}>Frame Geometry (nominal)</option>
        </select>
      </label>
      <label class="sd-inline-lbl">Static solver<select class="seg-select" data-sd-global="staticAnalysisMethod" data-type="string">${staticMethodOptions(rackOwnerMethod(sd.globalSettings))}</select></label>
      <label class="sd-inline-lbl">Anchor (${esc(lenU)})<input type="number" class="sd-strip-num" data-sd-global="anchorDistanceFt" data-type="unit-length" value="${esc(displayNumber(unit, 'length', sd.globalSettings.anchorDistanceFt, 1))}" /></label>
      ${sd.globalSettings.methodology==='FRAME_GEOMETRY'? `<label class="sd-inline-lbl">Max depth (${esc(lenU)})<input type="number" min="0.1" data-sd-global="maxLoopHeightFt" data-type="unit-length" value="${esc(displayNumber(unit,'length',sd.globalSettings.maxLoopHeightFt??sd.globalSettings.anchorDistanceFt,1))}" /></label>`:''}
      <label class="sd-inline-lbl">Step (${esc(lenU)})<input type="number" step="0.1" class="sd-strip-num" data-sd-global="defaultSpacingFt" data-type="unit-length" value="${esc(displayNumber(unit, 'length', sd.globalSettings.defaultSpacingFt, 2))}" /></label>
      <label class="sd-inline-lbl">S<sub>allow</sub> (${esc(pressU)})<input type="number" class="sd-strip-num" data-sd-global="allowableStressPsi" data-type="unit-pressure" value="${esc(displayNumber(unit, 'pressure', sd.globalSettings.allowableStressPsi, 1))}" /></label>
      <label class="sd-inline-lbl">Factor
        <select class="seg-select" data-sd-global="expansionLengthFactor" data-type="number">
          <option value="0.5" ${Number(sd.globalSettings.expansionLengthFactor) !== 2 / 3 ? 'selected' : ''}>0.50 (L/2)</option>
          <option value="${2 / 3}" ${Math.abs(Number(sd.globalSettings.expansionLengthFactor) - 2 / 3) < 1e-4 ? 'selected' : ''}>0.67 (2L/3)</option>
        </select>
      </label>
      <button type="button" class="detail-icon-btn primary-tool" data-sd-action="run-loops">Run Loop Nesting</button>
      <button type="button" class="detail-icon-btn" data-sd-action="clear-pos-all">Reset Drag X</button>
      <button type="button" class="detail-icon-btn" data-sd-action="export-json">JSON</button>
      <button type="button" class="detail-icon-btn" data-sd-action="export-md">MD</button>
      <button type="button" class="detail-icon-btn" data-sd-action="export-svg">SVG</button>
      <label class="detail-icon-btn sd-import-btn">Import<input type="file" accept=".json,application/json" data-sd-import hidden /></label>
      <span class="chip">${esc(dbCount)}</span>
    </div>
  </section>`;

  bindStripEvents(host, state, actions);
}

export function renderSectionDesignerMain(state, actions) {
  const sd = state.sectionDesigner;
  const stage = document.getElementById('module-stage');
  const target = stage && typeof stage.querySelector === 'function' ? stage : document.getElementById('table-frame');
  if (!state.sectionCatalogLoaded && !state.pipeCatalogRows?.length) {
    if (target) target.innerHTML = '<div class="sd-empty-canvas">Loading normalized PIPE &amp; FLANGE DB catalogs…</div>';
    return;
  }
  const dbOptions = rackCatalogAssets(state,actions.rerender);
  let layoutResult = null,layoutCalc=null;
  let layoutError = null;
  try {
    layoutCalc=basicSectionLayout(state,sd,dbOptions);layoutResult=layoutCalc.result;
  } catch (err) {
    layoutError = err?.message || 'Invalid rack spacing configuration.';
  }

  const titleEl = document.getElementById('table-title');
  const kickerEl = document.getElementById('table-kicker');
  const countEl = document.getElementById('table-count');
  if (titleEl) titleEl.textContent = 'Pipe Rack Section Designer';
  if (kickerEl) kickerEl.textContent = layoutResult
    ? `${layoutResult.status} · Width ${Math.round(layoutResult.width_mm)} mm · ${layoutResult.summary.lineCount} line(s)`
    : 'Configuration error';
  if (countEl) countEl.textContent = `${sd.lines.length} lines`;
  if (!target) return;
  const validTabs = new Set(['section', 'loopPlan', 'structural3d','sharedProject']);
  const showAdvanced=advancedVisible(state.settings);
  const centerTab = validTabs.has(sd.ui?.centerTab)&&visibleSectionTab(sd.ui.centerTab,state.settings) ? sd.ui.centerTab : 'section';
  const loopCalc=safeLoopCalculation(state,sd,dbOptions),effectiveLoops=loopCalc?.result??null;
  const viewState={...sd,loopResults:effectiveLoops};
  const review=centerTab==='sharedProject'?sharedProjectReview(state,actions,'RACK_SHARED_PROJECT'):null;
  if(centerTab!=='structural3d')releaseWorkspace(state,'rack');
  const structRun=centerTab==='structural3d'?runWorkspace(state,'rack',rackJobInput(sd,dbOptions),sd.globalSettings,actions.rerender):null,structRes=structRun?.result??null;
  const measureActive = centerTab === 'section' && Boolean(sd.ui?.measureMode);
  const canvasSvg = review?review.html:centerTab === 'loopPlan'
    ? renderLoopPlanSvg(effectiveLoops, layoutResult, sd)
    : centerTab === 'structural3d'
      ? (structRun?.pending?'<div role="status" class="sd-empty-canvas">Calculating current rack in background…</div>'+renderRackCaseInputs(sd):renderStructural3dStage(sd, structRes))
      : (layoutResult ? renderSectionSvg(layoutResult, sd.structuralSettings, { selectedLineId: sd.selectedLineId, measurePts: viewport.measurePts }) : `<div class="sd-alert-banner">${esc(layoutError)}</div>`);
  const activeDiags = centerTab === 'loopPlan'
    ? [...(effectiveLoops?.diagnostics || []), ...(layoutResult?.diagnostics || [])]
    : (layoutResult?.diagnostics || []);
  const diagStatus = centerTab === 'loopPlan' ? (effectiveLoops?.status ?? layoutResult?.status ?? 'ERROR') : centerTab === 'structural3d' ? (structRun?.pending?'CALCULATING':structRes?.status ?? 'ERROR') : (layoutResult?.status ?? 'ERROR');
  const diagBanner = activeDiags.length
    ? `<div class="sd-alert-banner" role="alert"><strong>${esc(diagStatus)}</strong><ul>${activeDiags.map((d) => `<li>${esc(d.message)}</li>`).join('')}</ul></div>`
    : '';
  const selectedFact = selectedLineFactBar(sd.selectedLineId, layoutResult);
  const actualLine=sd.lines.find(l=>l.id===sd.selectedLineId&&l.physicalRoute);
  const actualBanner=actualLine?'<div class="sd-alert-banner"><strong>Actual physical route: '+esc(actualLine.id)+'</strong> · '+esc(actualLine.physicalRoute.geometry?.nodes?.length??0)+' nodes / '+esc(actualLine.physicalRoute.geometry?.segments?.length??0)+' members. Structural and linked analysis use captured global route and BASE state; section/loop layout remains schematic. '+(showAdvanced?'<button type="button" data-sd-edit-physical>Edit actual route / engineering inputs</button>':'<span>Advanced route editor hidden in Settings.</span>')+' <button type="button" data-sd-clear-physical>Return to schematic route</button></div>':'';
  const subBar = centerTab === 'loopPlan'
    ? renderLoopPlanBar(sd, effectiveLoops, layoutResult)
    : centerTab === 'structural3d'
      ? renderStructural3dToolbar(sd, structRes)+executionControls(sd.globalSettings,structRun)
      : '';
  const zoomBtns = centerTab === 'section' || centerTab === 'loopPlan'
    ? `<button type="button" class="detail-icon-btn" data-sd-zoom="fit">Fit</button><button type="button" class="detail-icon-btn" data-sd-zoom="out">−</button><button type="button" class="detail-icon-btn" data-sd-zoom="in">+</button>`
    : '';
  const measureBtn = centerTab === 'section'
    ? `<button type="button" class="detail-icon-btn ${measureActive ? 'primary-tool' : ''}" data-sd-action="toggle-measure">${measureActive ? 'Exit Measure' : 'Measure'}</button>`
    : '';

  target.innerHTML = `<div class="sd-workbench" data-measure-mode-active="${measureActive || ''}" data-section-layout-solves="${layoutCalc?.solves??''}" data-section-loop-solves="${loopCalc?.solves??''}">
    ${renderLeftDock(sd, dbOptions.pipeRows)}
    <div class="sd-center-pane">
      <div class="sd-toolbar">
        <div class="sd-center-tabs" role="tablist" aria-label="Rack canvas views">
          <button type="button" role="tab" aria-selected="${centerTab === 'section'}" class="sd-center-tab ${centerTab === 'section' ? 'active' : ''}" data-sd-center-tab="section">Section View (Y-Z Plane)</button>
          <button type="button" role="tab" aria-selected="${centerTab === 'loopPlan'}" class="sd-center-tab ${centerTab === 'loopPlan' ? 'active' : ''}" data-sd-center-tab="loopPlan">Loop (Plan View)</button>
          ${showAdvanced?`<button type="button" role="tab" aria-selected="${centerTab === 'structural3d'}" class="sd-center-tab ${centerTab === 'structural3d' ? 'active' : ''}" data-sd-center-tab="structural3d">Rack analysis (legacy view)</button><button type="button" class="sd-center-tab" data-sd-open-network>Open 3D Stress &amp; Network</button>
          <button type="button" role="tab" aria-selected="${centerTab==='sharedProject'}" class="sd-center-tab ${centerTab==='sharedProject'?'active':''}" data-sd-center-tab="sharedProject">Shared Project</button>`:''}
        </div>
        <span class="chip">${esc(diagStatus)}</span>
        ${selectedFact}
        <div class="sd-toolbar-tools">${measureBtn}${zoomBtns}</div>
      </div>
      ${subBar}
      <details class="sd-struct-card"><summary>Design workflow — source line / case</summary>${renderDesignNavigation(state,sd.selectedLineId,'BASE')}</details>
      ${diagBanner}${actualBanner}
      <div id="sd-canvas-stage" class="sd-canvas-stage ${measureActive ? 'measure-cursor' : ''}">${canvasSvg}</div>
      ${renderBottomSplit(viewState, layoutResult)}
    </div>
    ${renderPlanViewDock(viewState, layoutResult)}
  </div>`;

  const workbench = target.querySelector?.('.sd-workbench');
  if (workbench) {
    bindDockEvents(workbench, sd, dbOptions, actions, layoutResult);
    bindDesignNavigation(workbench,state,actions);
    workbench.querySelector('[data-sd-open-network]')?.addEventListener('click',()=>{actions.updateNetwork3d(switchRouteSource(state.network3d??{},'sectionLine',{rackInputMode:'linked',sourceRackCaseId:'BASE',displayCaseId:'BASE',solverId:'inherit-rack-static',flexibilityTab:'Results'}));actions.setModule?.('3D Stress & Network');});
    workbench.querySelector('[data-sd-edit-physical]')?.addEventListener('click',()=>{actions.updateNetwork3d({sourceMode:'sectionLine',rackInputMode:'physical',sourceRackCaseId:'BASE',displayCaseId:'BASE'});actions.setModule?.('3D Stress & Network');});
    workbench.querySelector('[data-sd-clear-physical]')?.addEventListener('click',()=>actions.updateSectionDesigner({type:'UPDATE_LINE',id:sd.selectedLineId,key:'physicalRoute',value:null}));
    bindSectionCanvasInteractions(workbench, {
      state: sd, layoutResult, viewport,
      onDispatch: (action) => actions.updateSectionDesigner(action),
    });
    if(review){bindSharedProjectReview(workbench,review,actions);} else if (centerTab === 'loopPlan') {
      bindLoopPlanInteractions(workbench, { state: sd, viewport: loopViewport, onDispatch: (a) => actions.updateSectionDesigner(a) });
    } else if (centerTab === 'structural3d') {
      bindStructural3dInteractions(workbench, sd, (a) => actions.updateSectionDesigner(a),structRes,actions);
      bindExecutionControls(workbench,sd.globalSettings,patch=>{for(const [key,value] of Object.entries(patch))actions.updateSectionDesigner({type:'UPDATE_GLOBAL',key,value});});
    }
  }
}

function selectedLineFactBar(selectedId, layoutResult) {
  const item = (layoutResult?.layout || []).find((l) => l.id === selectedId && !l.isFutureSlot);
  if (!item) return '';
  return `<span class="sd-fact-chip">${esc(item.id)}: OD ${Math.round(numeric(item.odMm, 0))}mm · Flg ${item.flangeOdMmResolved != null ? `${Math.round(item.flangeOdMmResolved)}mm` : 'Missing'} (${esc(item.flangeDataSource??'unknown')}) · X=${Math.round(item.x_mm)}mm (${esc(item.pipeDataSource)})</span>`;
}

function bindStripEvents(host, state, actions) {
  const sd = state.sectionDesigner;
  const dbOptions = { pipeRows: state.pipeCatalogRows || [], flangeRows: state.flangeCatalogRows || [] };
  const dispatch = (action) => actions.updateSectionDesigner(action);
  host.querySelector('[data-sd-preset]')?.addEventListener('change', (e) => dispatch({ type: 'LOAD_PRESET', presetKey: e.target.value }));
  host.querySelectorAll('[data-sd-global]').forEach((el) => el.addEventListener('change', () => {
    const key = el.dataset.sdGlobal;
    const type = el.dataset.type;
    const unit = sd.globalSettings.unitSystem || 'metric';
    let value = el.value;
    if (type === 'bool') value = el.checked;
    else if (type === 'number') value = Number(el.value);
    else if (type === 'unit-length') value = toEngineUnit(unit, 'length', el.value);
    else if (type === 'unit-pressure') value = toEngineUnit(unit, 'pressure', el.value);
    dispatch({ type: 'UPDATE_GLOBAL', key, value });
  }));
  host.querySelector('[data-sd-action="run-loops"]')?.addEventListener('click', () => dispatch({ type: 'RUN_LOOP_NESTING' }));
  host.querySelector('[data-sd-action="clear-pos-all"]')?.addEventListener('click', () => dispatch({ type: 'CLEAR_MANUAL_POSITIONS' }));
  host.querySelector('[data-sd-action="export-json"]')?.addEventListener('click', () => {
    const layout = safeLayout(state,sd,dbOptions);
    const expState = {...sd,loopResults:safeLoopCalculation(state,sd,dbOptions)?.result??null};
    triggerFileDownload('pipe-rack-section.json', JSON.stringify(buildRackJsonSnapshot(expState, layout), null, 2), 'application/json');
  });
  host.querySelector('[data-sd-action="export-md"]')?.addEventListener('click', () => {
    const layout = safeLayout(state,sd,dbOptions);
    const expState = {...sd,loopResults:safeLoopCalculation(state,sd,dbOptions)?.result??null};
    triggerFileDownload('pipe-rack-report.md', buildRackMarkdownReport(expState, layout), 'text/markdown');
  });
  host.querySelector('[data-sd-action="export-svg"]')?.addEventListener('click', () => {
    const el = document.getElementById('sd-structural-svg') || document.getElementById('sd-loop-plan-svg') || document.getElementById('sd-section-svg');
    if (el?.outerHTML) triggerFileDownload(`${el.id}.svg`, el.outerHTML, 'image/svg+xml');
  });
  host.querySelector('[data-sd-import]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      dispatch({ type: 'IMPORT_SNAPSHOT', snapshot: JSON.parse(await file.text()) });
    } catch {
      dispatch({ type: 'PUSH_LOG', message: '[IMPORT] Failed to parse JSON file.' });
    }
  });
}

function bindDockEvents(root, sd, dbOptions, actions) {
  const dispatch = (action) => actions.updateSectionDesigner(action);
  const unit = sd.globalSettings.unitSystem || 'metric';
  root.querySelectorAll('[data-sd-toggle]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'TOGGLE_SECTION', section: b.dataset.sdToggle })));
  root.querySelectorAll('[data-sd-ui]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'UPDATE_UI', patch: { [b.dataset.sdUi]: sd.ui?.[b.dataset.sdUi] === false } })));
  root.querySelectorAll('[data-sd-center-tab]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'UPDATE_UI', patch: { centerTab: b.dataset.sdCenterTab } })));
  root.querySelectorAll('[data-sd-bottom-tab]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'UPDATE_UI', patch: { bottomTab: b.dataset.sdBottomTab, summaryOpen: true } })));
  root.querySelector('[data-sd-action="add-line"]')?.addEventListener('click', () => dispatch({ type: 'ADD_LINE' }));
  root.querySelector('[data-sd-action="smart-tier-fix"]')?.addEventListener('click', () => dispatch({ type: 'APPLY_SMART_TIER_FIX' }));
  root.querySelector('[data-sd-action="clear-logs"]')?.addEventListener('click', () => dispatch({ type: 'CLEAR_LOGS' }));
  root.querySelectorAll('[data-sd-select]').forEach((el) => el.addEventListener('click', () => dispatch({ type: 'SELECT_LINE', id: el.dataset.sdSelect })));
  root.querySelectorAll('[data-sd-span-study]').forEach(b=>b.addEventListener('click',()=>{const result=actions.openRackSpanStudy(b.dataset.sdSpanStudy);if(result&&!result.ok){const msg=root.ownerDocument.createElement('p');msg.setAttribute('role','status');msg.textContent=result.message;b.after(msg);}}));
  root.querySelectorAll('[data-sd-edit-toggle]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'SELECT_LINE', id: b.dataset.sdEditToggle, toggleEdit: true })));
  root.querySelectorAll('[data-sd-tier-move]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'MOVE_PIPE_TIER', id: b.dataset.sdTierMove, direction: Number(b.dataset.dir) })));
  root.querySelectorAll('[data-sd-clear-pos]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'UPDATE_LINE', id: b.dataset.sdClearPos, key: 'spacing_override', value: null })));
  root.querySelectorAll('[data-sd-remove-line]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'REMOVE_LINE', id: b.dataset.sdRemoveLine })));
  root.querySelectorAll('[data-sd-tier-elev]').forEach((inp) => inp.addEventListener('change', () => dispatch({ type: 'UPDATE_TIER_ELEVATION', tier: Number(inp.dataset.sdTierElev), elev_mm: Number(inp.value) })));
  root.querySelectorAll('[data-sd-struct]').forEach((el) => el.addEventListener('change', () => dispatch({ type: 'UPDATE_STRUCTURAL', key: el.dataset.sdStruct, value: el.dataset.type === 'string' ? el.value : Number(el.value) })));
  root.querySelectorAll('[data-sd-global]').forEach((el) => el.addEventListener('change', () => dispatch({ type: 'UPDATE_GLOBAL', key: el.dataset.sdGlobal, value: el.dataset.type === 'bool' ? el.checked : el.value })));
  root.querySelectorAll('[data-sd-line-field]').forEach((el) => el.addEventListener('change', () => {
    const id = el.dataset.sdLineField;
    const key = el.dataset.field;
    const type = el.dataset.type;
    let value = el.value;
    if (type === 'bool') value = el.checked;
    else if (type === 'number') value = Number(el.value);
    else if (type === 'nullable-number') value = el.value === '' ? null : Number(el.value);
    else if (type === 'unit-temp') value = el.value===''?null:toEngineUnit(unit, 'temp', el.value);
    dispatch({ type: 'UPDATE_LINE', id, key, value });
  }));
}

function safeLayout(owner,sd,dbOptions={}){try{return basicSectionLayout(owner,sd,dbOptions).result;}catch{return null;}}
function safeLoopCalculation(owner,sd,dbOptions={}){try{return basicSectionLoops(owner,sd,dbOptions);}catch{return null;}}

export async function ensureSectionCatalogLoaded(state, dataRoot, onLoaded) {
  if (state.sectionCatalogLoaded) return;
  state.sectionCatalogLoaded = true;
  const [pipeRes, flangeRes] = await Promise.all([
    loadComponentRows('PIPE', { root: dataRoot, dbIndex: state.dbIndex }),
    loadComponentRows('FLANGE', { root: dataRoot, dbIndex: state.dbIndex }),
  ]);
  state.pipeCatalogRows = pipeRes.rows ?? [];
  state.flangeCatalogRows = flangeRes.rows ?? [];
  onLoaded?.();
}

export function applySectionDesignerAction(state, action) {
  if(action?.type==='LOAD_PRESET')action={...action,staticAnalysisMethod:state.settings?.defaultStaticMethod};
  if (action?.type === 'RUN_LOOP_NESTING') {
    const dbOptions = { pipeRows: state.pipeCatalogRows, flangeRows: state.flangeCatalogRows };
    const results = basicSectionLoops(state,state.sectionDesigner,dbOptions).result;
    return reduceSectionDesignerState(state.sectionDesigner, { type: 'SET_LOOP_RESULTS', results });
  }
  return reduceSectionDesignerState(state.sectionDesigner, action);
}

export function computeSectionLoopResults(sd, dbOptions) {
  return solvePipeRack(sd.lines, sd.globalSettings, sd.globalSettings.methodology, { frictionFactor: sd.globalSettings.frictionFactor }, dbOptions);
}
