import {renderDesignNavigation,bindDesignNavigation,navigateDesignSource} from '../common/designNavigation.js';
import {bindSolverLinks,focusSolverTarget,renderSolverLinks} from '../common/solverNavigation.js';
import {renderSolverDiagnostics} from '../common/solverDiagnostics.js';
import {applySectionRackProposal} from './sectionProposals.js';
import {bindTierPlanNavigation,sectionReadouts} from './sectionReadouts.js';
import {rackPlanStatus,renderRackPlanSvg} from './rackPlanDrawing.js';
import {rackOwnerMethod} from '../../../src/engine/project/analysisMethod.js';
import {staticMethodOptions} from '../common/analysisMethodView.js';
import {advancedVisible,visibleSectionTab} from '../settings/analysisVisibility.js';
import {switchRouteSource} from '../network3d/geometryEditor.js';
import {runWorkspace,rackJobInput,releaseWorkspace,retryWorkspace,executionControls,bindExecutionControls} from '../common/workspaceExecution.js';
import {renderRackCaseInputs} from './rackCaseInputs.js';
import {sharedProjectReview,bindSharedProjectReview} from '../project/sharedProjectReview.js';
import {renderSectionCatalogStatus,bindSectionCatalogRetry} from './sectionCatalog.js';
import { RACK_PRESETS } from './defaults.js';
import { solvePipeRack } from './loopOrder.js';
import { renderSectionSvg } from './sectionSvg.js';
import { bindRackSectionBar, isRackSupportCut, rackSectionBay, rackSectionCuts, renderRackSectionBar, sectionStationMm } from './rackRouteSection.js';
import { renderLoopPlanSvg } from './loopPlanSvg.js';
import { bindLoopPlanInteractions, createLoopPlanViewportState, renderLoopPlanBar } from './loopPlanView.js';
import { bindStructural3dInteractions, renderStructural3dStage, renderStructural3dToolbar } from './structuralFrameView.js';
import { bindCantileverControls, bindSmartTierControls, bindSpacingRules, bindStationHardware, renderLeftDock } from './dockHtml.js';
import { renderBottomSplit, renderPlanViewDock } from './bottomHtml.js';
import { bindLoopSummary } from './loopSummary.js';
import { buildRackJsonSnapshot, buildRackMarkdownReport, triggerFileDownload } from './exports.js';
import { bindSectionCanvasInteractions, createSectionViewportState } from './sectionInteractions.js';
import { reduceSectionDesignerState } from './state.js';
import { displayNumber, esc, getUnitLabel, numeric, toEngineUnit } from './units.js';

const viewportOwners=new WeakMap();
function drawingViewports(state){
  let owner=viewportOwners.get(state);
  if(!owner){owner={viewport:createSectionViewportState(),loopViewport:createLoopPlanViewportState(),preset:state.sectionDesigner?.presetKey};viewportOwners.set(state,owner);}
  if(owner.preset!==state.sectionDesigner?.presetKey){owner.viewport=createSectionViewportState();owner.loopViewport=createLoopPlanViewportState();owner.preset=state.sectionDesigner?.presetKey;}
  return owner;
}
const displayedSections = new WeakMap();
const renderedStrips = new WeakMap();
export { ensureSectionCatalogLoaded } from './sectionCatalog.js';

export function renderSectionDesignerStrip(host, state, actions) {
  const sd = state.sectionDesigner;
  const unit = sd.globalSettings.unitSystem || 'metric';
  const lenU = getUnitLabel(unit, 'length');
  const pressU = getUnitLabel(unit, 'pressure');
  const basisOpen = host.querySelector('[data-sd-basis]')?.open;
  const filesOpen = host.querySelector('[data-sd-files]')?.open;

  const markup = `<section class="section-workspace-header">
    <div class="section-workspace-title"><h2>Section Designer</h2><p>Arrange pipe tiers, preview clearances and nest expansion loops.</p></div>
    <div class="section-workspace-actions">
      <button type="button" class="solver-primary" data-sd-action="run-loops">Run Loop Nesting</button>
      <details data-sd-files class="solver-disclosure section-file-menu" ${filesOpen ? 'open' : ''}><summary>Files</summary>
        <div class="solver-actions">
          <button type="button" class="detail-icon-btn" data-sd-action="export-json">Export JSON</button>
          <button type="button" class="detail-icon-btn" data-sd-action="export-md">Export Markdown</button>
          <button type="button" class="detail-icon-btn" data-sd-action="export-svg">Export drawing SVG</button>
          <button type="button" class="detail-icon-btn" data-sd-open-import>Import JSON</button><input type="file" accept=".json,application/json" data-sd-import hidden>
        </div>
      </details>
    </div>
    <div class="bundle-form-grid section-quick-controls">
      <label>Pipe arrangement preset<select class="seg-select" data-sd-preset>
        ${Object.entries(RACK_PRESETS).map(([key, preset]) => `<option value="${esc(key)}" ${sd.presetKey === key ? 'selected' : ''}>${esc(preset.label)}</option>`).join('')}
      </select></label>
      <label>Display units<select class="seg-select" data-sd-global="unitSystem" data-type="string">
        <option value="metric" ${unit === 'metric' ? 'selected' : ''}>Metric</option>
        <option value="imperial" ${unit === 'imperial' ? 'selected' : ''}>Imperial</option>
      </select></label>
    </div>
    <details data-sd-basis class="solver-disclosure" ${basisOpen ? 'open' : ''}><summary>Loop design basis</summary>
      <div class="bundle-form-grid">
        <label>Loop sizing method<select class="seg-select" data-sd-global="methodology" data-type="string">
          <option value="GUIDED_CANTILEVER" ${sd.globalSettings.methodology === 'GUIDED_CANTILEVER' ? 'selected' : ''}>Guided cantilever (legacy)</option>
          <option value="2D_BUNDLE" ${sd.globalSettings.methodology === '2D_BUNDLE' ? 'selected' : ''}>2D bundle (legacy)</option>
          <option value="FRAME_GEOMETRY" ${sd.globalSettings.methodology === 'FRAME_GEOMETRY' ? 'selected' : ''}>Physical frame geometry</option>
        </select></label>
        <label>Static solver<select class="seg-select" data-sd-global="staticAnalysisMethod" data-type="string">${staticMethodOptions(rackOwnerMethod(sd.globalSettings),advancedVisible(state.settings))}</select></label>
        <label>Anchor distance (${esc(lenU)})<input type="number" step="any" data-sd-global="anchorDistanceFt" data-type="unit-length" value="${esc(displayNumber(unit, 'length', sd.globalSettings.anchorDistanceFt, 1))}"></label>
        ${sd.globalSettings.methodology === 'FRAME_GEOMETRY' ? `<label>Maximum loop leg (Y) (${esc(lenU)})<input type="number" min="0.1" step="any" data-sd-global="maxLoopHeightFt" data-type="unit-length" value="${esc(displayNumber(unit,'length',sd.globalSettings.maxLoopHeightFt??sd.globalSettings.anchorDistanceFt,1))}"></label>` : ''}
        <label>Nesting step (${esc(lenU)})<input type="number" step="any" data-sd-global="defaultSpacingFt" data-type="unit-length" value="${esc(displayNumber(unit, 'length', sd.globalSettings.defaultSpacingFt, 2))}"></label>
        <label>Allowable stress (${esc(pressU)})<input type="number" step="any" data-sd-global="allowableStressPsi" data-type="unit-pressure" value="${esc(displayNumber(unit, 'pressure', sd.globalSettings.allowableStressPsi, 1))}"></label>
        <label>Expansion length factor<select class="seg-select" data-sd-global="expansionLengthFactor" data-type="number">
          <option value="0.5" ${Number(sd.globalSettings.expansionLengthFactor) !== 2 / 3 ? 'selected' : ''}>0.50 (L/2)</option>
          <option value="${2 / 3}" ${Math.abs(Number(sd.globalSettings.expansionLengthFactor) - 2 / 3) < 1e-4 ? 'selected' : ''}>0.67 (2L/3)</option>
        </select></label>
      </div>
    </details>
    ${renderSolverLinks('Section Designer views', [['sd-inputs', 'Pipes and tiers'], ['sd-preview', 'Preview'], ['sd-results', 'Results']])}
  </section>`;
  // A catalogue-only refresh must not destroy the native selection or focused
  // editor before its input/change event commits. Disclosure state is DOM-owned.
  const signature=markup.replace(/(data-sd-(?:files|basis)[^>]*?) open(?=>)/g,'$1');
  const prior=renderedStrips.get(host);
  if(prior?.signature===signature&&prior.node===host.firstElementChild&&prior.state===state&&prior.actions===actions)return;
  host.innerHTML=markup;
  renderedStrips.set(host,{signature,node:host.firstElementChild,state,actions});
  bindStripEvents(host, state, actions);
  bindSolverLinks(host, document.getElementById('module-stage'));
}

export function renderSectionDesignerMain(state, actions) {
  const sd = state.sectionDesigner;
  const {viewport,loopViewport}=drawingViewports(state);
  const stage = document.getElementById('module-stage');
  const target = stage && typeof stage.querySelector === 'function' ? stage : document.getElementById('table-frame');
  const { dbOptions, layoutResult, layoutCalc, layoutError, loopCalc, viewState, preview } = sectionReadouts(state, actions.rerender);
  const effectiveLoops = viewState.loopResults;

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
  const review=centerTab==='sharedProject'?sharedProjectReview(state,actions,'RACK_SHARED_PROJECT'):null;
  if(centerTab!=='structural3d')releaseWorkspace(state,'rack');
  const structRun=centerTab==='structural3d'?runWorkspace(state,'rack',rackJobInput(sd,dbOptions),sd.globalSettings,actions.rerender):null,structRes=structRun?.result??null;
  const cuts = centerTab === 'section' && sd.ui?.sectionDisplay === 'route' ? rackSectionCuts(sd, preview) : null;
  const measureActive = centerTab === 'section' && !cuts && Boolean(sd.ui?.measureMode);
  const linkedPlan=centerTab==='loopPlan'&&sd.ui?.linkSectionToLoop!==false;
  const planStatus=linkedPlan?rackPlanStatus(preview,sd,layoutResult):'';
  const canvasSvg = review?review.html:centerTab === 'loopPlan'
    ? linkedPlan?renderRackPlanSvg(preview,sd,layoutResult):renderLoopPlanSvg(effectiveLoops, layoutResult, sd)
    : centerTab === 'structural3d'
      ? (structRun?.pending||!structRes&&structRun?.warning?'<div role="status" class="sd-empty-canvas">'+esc(structRun.warning??'Calculating current rack in background…')+'</div>'+renderRackCaseInputs(sd):renderStructural3dStage(sd, structRes))
      : (layoutResult ? renderSectionSvg(layoutResult, sd.structuralSettings, { selectedLineId: sd.selectedLineId, measurePts: measureActive ? viewport.measurePts : [], routeCuts: cuts, routeSupport: cuts && isRackSupportCut(sd, preview, {mainOnly:true}), loopBay: cuts && rackSectionBay(sd, preview), stationMm: cuts && sectionStationMm(sd, preview), hardware: preview?.stationHardware, cantileverSupports: preview?.cantileverSupports }) : `<div class="sd-alert-banner">${esc(layoutError)}</div>`);
  const activeDiags = centerTab === 'loopPlan'
    ? [...(effectiveLoops?.diagnostics || []), ...(layoutResult?.diagnostics || [])]
    : (layoutResult?.diagnostics || []);
  const diagStatus = centerTab === 'loopPlan' ? (effectiveLoops?.status ?? layoutResult?.status ?? 'ERROR') : centerTab === 'structural3d' ? (structRun?.pending?'CALCULATING':structRes?.status ?? 'ERROR') : (layoutResult?.status ?? 'ERROR');
  const diagBanner = renderSolverDiagnostics({diagnostics:[...activeDiags,...(preview?.cantileverSupports?.diagnostics??[])],warnings:[...(structRes?.warnings??[]),...(preview?.loopBay?.warnings??[])]},{scope:'section'});
  const selectedFact = selectedLineFactBar(sd.selectedLineId, layoutResult);
  const actualLine=sd.lines.find(l=>l.id===sd.selectedLineId&&l.physicalRoute);
  const actualBanner=actualLine?'<div class="sd-alert-banner"><strong>Authored route '+esc(actualLine.id)+'</strong> · Plan and Route section use its centerline. <button type="button" data-sd-open-components>Open linked route</button> '+(showAdvanced?'<button type="button" data-sd-edit-physical>Advanced route inputs</button>':'')+' <button type="button" data-sd-clear-physical>Return to schematic route</button></div>':'';
  const subBar = centerTab === 'loopPlan'
    ? renderLoopPlanBar(sd, effectiveLoops, layoutResult)
    : centerTab === 'structural3d'
      ? renderStructural3dToolbar(sd, structRes,showAdvanced)+executionControls(sd.globalSettings,structRun)
      : centerTab === 'section' ? renderRackSectionBar(sd, preview, cuts) : '';
  const zoomBtns = centerTab === 'section' || centerTab === 'loopPlan'
    ? `<button type="button" class="detail-icon-btn" data-sd-zoom="fit">Fit</button><button type="button" class="detail-icon-btn" data-sd-zoom="out">−</button><button type="button" class="detail-icon-btn" data-sd-zoom="in">+</button>`
    : '';
  const measureBtn = centerTab === 'section' && !cuts
    ? `<button type="button" class="detail-icon-btn ${measureActive ? 'primary-tool' : ''}" data-sd-action="toggle-measure">${measureActive ? 'Exit Measure' : 'Measure'}</button>`
    : '';

  target.innerHTML = `${renderSectionCatalogStatus(state)}<div class="sd-workbench" data-measure-mode-active="${measureActive || ''}" data-section-pipe-count="${dbOptions.pipeRows?.length ?? 0}" data-section-layout-solves="${layoutCalc?.solves??''}" data-section-loop-solves="${loopCalc?.solves??''}">
    ${renderLeftDock(sd, dbOptions.pipeRows, layoutResult, preview)}
    <div class="sd-center-pane">
      <div class="sd-toolbar" id="sd-preview" tabindex="-1">
        <div class="sd-center-tabs" role="tablist" aria-label="Rack canvas views">
          <button type="button" role="tab" aria-selected="${centerTab === 'section'}" class="sd-center-tab ${centerTab === 'section' ? 'active' : ''}" data-sd-center-tab="section">Section view</button>
          <button type="button" role="tab" aria-selected="${centerTab === 'loopPlan'}" class="sd-center-tab ${centerTab === 'loopPlan' ? 'active' : ''}" data-sd-center-tab="loopPlan">Plan view</button>
          ${showAdvanced?`<button type="button" role="tab" aria-selected="${centerTab === 'structural3d'}" class="sd-center-tab ${centerTab === 'structural3d' ? 'active' : ''}" data-sd-center-tab="structural3d">Rack analysis (legacy view)</button><button type="button" class="sd-center-tab" data-sd-open-network>Open 3D Stress &amp; Network</button>
          <button type="button" role="tab" aria-selected="${centerTab==='sharedProject'}" class="sd-center-tab ${centerTab==='sharedProject'?'active':''}" data-sd-center-tab="sharedProject">Shared Project</button>`:''}
        </div>
        <span class="chip">${esc(diagStatus)}</span>
        <strong class="section-width">${layoutResult?.width_mm != null ? `${preview?.cantileverSupports?.brackets.length ? 'Column C/C' : 'Rack width'} ${esc(displayNumber(sd.globalSettings.unitSystem, 'length', layoutResult.width_mm / 304.8, 2))} ${esc(getUnitLabel(sd.globalSettings.unitSystem, 'length'))}` : 'Rack width unavailable'}</strong>
        <div class="sd-toolbar-tools">${measureBtn}${zoomBtns}${centerTab==='section'&&!cuts?'<button type="button" class="detail-icon-btn" data-sd-action="clear-pos-all">Reset positions</button>':''}<button type="button" class="detail-icon-btn" data-sd-whole-rack ${sd.lines.length ? '' : 'disabled'}>Whole-rack analysis</button><button type="button" class="solver-primary detail-icon-btn" data-sd-study-alternatives ${sd.lines.length ? '' : 'disabled'}>Study alternatives</button></div>
      </div>
      ${subBar}
      <div id="sd-canvas-stage" class="sd-canvas-stage ${measureActive ? 'measure-cursor' : ''}">${canvasSvg}</div>
      ${planStatus?`<p class="sd-plan-status" role="status">${esc(planStatus)}</p>`:''}
      ${diagBanner}${actualBanner}
      ${renderBottomSplit(viewState, layoutResult)}
      ${selectedFact ? `<div class="section-handoffs">${selectedFact}</div>` : ''}
      <details class="sd-struct-card solver-disclosure" data-n3-section="section-handoff"><summary>Linked studies and design proposals</summary>${renderDesignNavigation(state,sd.selectedLineId,'BASE')}</details>
    </div>
    ${renderPlanViewDock(viewState, layoutResult, preview)}
  </div>`;

  displayedSections.set(state, { owner:sd, viewState, layoutResult, preview });
  bindSectionCatalogRetry(target, actions.retrySectionCatalog);
  const workbench = target.querySelector?.('.sd-workbench');
  if (workbench) {
    bindDockEvents(workbench, sd, dbOptions, actions, layoutResult);
    bindLoopSummary(workbench, sd, actions.updateSectionDesigner, id => navigateDesignSource(state, actions, 'bundle', id, 'BASE'));
    bindDesignNavigation(workbench,state,actions);
    bindTierPlanNavigation(workbench,actions,loopViewport);
    workbench.querySelector('[data-sd-open-components]')?.addEventListener('click',()=>navigateDesignSource(state,actions,'bundle',actualLine.id,'BASE'));
    workbench.querySelector('[data-sd-whole-rack]')?.addEventListener('click',()=>navigateDesignSource(state,actions,'rack',sd.selectedLineId ?? sd.lines[0]?.id,'BASE'));
    workbench.querySelector('[data-sd-study-alternatives]')?.addEventListener('click',()=>{
      if(navigateDesignSource(state,actions,'rack',sd.selectedLineId??sd.lines[0]?.id,'BASE')){
        actions.rerender(true);focusSolverTarget(target,'rack-study');
      }
    });
    workbench.querySelector('[data-sd-action="clear-pos-all"]')?.addEventListener('click',()=>actions.updateSectionDesigner({type:'CLEAR_MANUAL_POSITIONS'}));
    workbench.querySelector('[data-sd-open-network]')?.addEventListener('click',()=>{actions.updateNetwork3d(switchRouteSource(state.network3d??{},'sectionLine',{rackInputMode:'linked',sourceRackCaseId:'BASE',displayCaseId:'BASE',solverId:'inherit-rack-static',flexibilityTab:'Results'}));actions.setModule?.('3D Stress & Network');});
    workbench.querySelector('[data-sd-edit-physical]')?.addEventListener('click',()=>{actions.updateNetwork3d({sourceMode:'sectionLine',rackInputMode:'physical',sourceRackCaseId:'BASE',displayCaseId:'BASE'});actions.setModule?.('3D Stress & Network');});
    workbench.querySelector('[data-sd-clear-physical]')?.addEventListener('click',()=>actions.updateSectionDesigner({type:'UPDATE_LINE',id:sd.selectedLineId,key:'physicalRoute',value:null}));
    const canvasState = cuts ? { ...sd, ui: { ...sd.ui, measureMode: false } } : sd;
    bindSectionCanvasInteractions(workbench, { state: canvasState, layoutResult, viewport, onDispatch: actions.updateSectionDesigner, assets: dbOptions });
    if (centerTab === 'section') bindRackSectionBar(workbench, sd, preview, viewport, actions.updateSectionDesigner);
    if(review){bindSharedProjectReview(workbench,review,actions);} else if (centerTab === 'loopPlan') {
      bindLoopPlanInteractions(workbench, { state: sd, viewport: loopViewport, onDispatch: (a) => actions.updateSectionDesigner(a) });
    } else if (centerTab === 'structural3d') {
      bindStructural3dInteractions(workbench, sd, (a) => actions.updateSectionDesigner(a),structRes,actions);
      bindExecutionControls(workbench,sd.globalSettings,patch=>{for(const [key,value] of Object.entries(patch))actions.updateSectionDesigner({type:'UPDATE_GLOBAL',key,value});},()=>retryWorkspace(state,'rack',actions.rerender));
    }
  }
}

function selectedLineFactBar(selectedId, layoutResult) {
  const item = (layoutResult?.layout || []).find((l) => l.id === selectedId && !l.isFutureSlot);
  if (!item) return '';
  return `<span class="sd-fact-chip">${esc(item.id)} · OD ${Math.round(numeric(item.odMm, 0))} mm · Flange ${item.flangeOdMmResolved != null ? `${Math.round(item.flangeOdMmResolved)} mm` : 'Missing'} (${esc(item.flangeDataSource??'unknown')}) · Y ${Math.round(item.x_mm)} mm</span>`;
}

function bindStripEvents(host, state, actions) {
  const files=host.querySelector('[data-sd-files]');
  if(files){files.addEventListener('keydown',e=>{if(e.key==='Escape'){files.open=false;files.querySelector('summary')?.focus();}});files.addEventListener('click',e=>{if(e.target.closest('button'))files.open=false;});}
  const sd = state.sectionDesigner;
  const exportReadouts = () => {const shown=displayedSections.get(state);return shown?.owner===state.sectionDesigner?shown:sectionReadouts(state,actions.rerender);};
  const notify=message=>{let output=host.querySelector('[data-sd-file-feedback]');if(!output){output=document.createElement('output');output.dataset.sdFileFeedback='true';output.setAttribute('role','status');host.querySelector('.section-workspace-actions')?.append(output);}if(output)output.textContent=message;};
  const dispatch = (action) => actions.updateSectionDesigner(action);
  // Commit the selection at the first native selection event, before an asynchronous
  // catalog refresh can replace the control. Ignore its paired change event.
  const presetSelect=host.querySelector('[data-sd-preset]');
  if(presetSelect){let applied=sd.presetKey;const applyPreset=e=>{const key=e.currentTarget.value;if(key===applied||!Object.hasOwn(RACK_PRESETS,key))return;applied=key;dispatch({type:'LOAD_PRESET',presetKey:key});};presetSelect.addEventListener('input',applyPreset);presetSelect.addEventListener('change',applyPreset);}
  host.querySelectorAll('[data-sd-global]').forEach((el) => el.addEventListener('change', () => {
    const key = el.dataset.sdGlobal;
    const type = el.dataset.type;
    const unit = sd.globalSettings.unitSystem || 'metric';
    let value = el.value;
    if (type === 'bool') value = el.checked;
    else if (type === 'number') value = el.value === '' ? null : Number(el.value);
    else if (type === 'unit-length') value = toEngineUnit(unit, 'length', el.value);
    else if (type === 'unit-pressure') value = toEngineUnit(unit, 'pressure', el.value);
    dispatch({ type: 'UPDATE_GLOBAL', key, value });
  }));
  host.querySelector('[data-sd-action="run-loops"]')?.addEventListener('click', () => {
    dispatch({ type: 'RUN_LOOP_NESTING' });
    requestAnimationFrame(() => focusSolverTarget(document.getElementById('module-stage'), 'sd-preview'));
  });
  host.querySelector('[data-sd-open-import]')?.addEventListener('click', () => host.querySelector('[data-sd-import]').click());
  host.querySelector('[data-sd-action="export-json"]')?.addEventListener('click', () => {
    const { viewState, layoutResult, preview } = exportReadouts();
    triggerFileDownload('pipe-rack-section.json', JSON.stringify(buildRackJsonSnapshot(viewState, layoutResult, preview?.stationHardware, preview?.cantileverSupports), null, 2), 'application/json');
  });
  host.querySelector('[data-sd-action="export-md"]')?.addEventListener('click', () => {
    const { viewState, layoutResult, preview } = exportReadouts();
    triggerFileDownload('pipe-rack-report.md', buildRackMarkdownReport(viewState, layoutResult, preview?.stationHardware, preview?.cantileverSupports), 'text/markdown');
  });
  host.querySelector('[data-sd-action="export-svg"]')?.addEventListener('click', () => {
    const root=document.getElementById('module-stage')?.querySelector('.sd-workbench');
    const active=root?.querySelector('[data-sd-center-tab][aria-selected="true"]')?.dataset.sdCenterTab;
    const ids={section:'sd-section-svg',loopPlan:'sd-loop-plan-svg',structural3d:'sd-structural-svg'};
    const el=ids[active]&&root.querySelector('#sd-canvas-stage #'+ids[active]);
    if(!el||!el.isConnected){notify('No current SVG drawing available for this view.');return;}
    const copy=el.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');copy.querySelector('#sd-drag-overlay')?.replaceChildren();
    if(triggerFileDownload(el.id+'.svg',new XMLSerializer().serializeToString(copy),'image/svg+xml'))notify('Exported '+(active==='loopPlan'?'plan':active==='section'?'section':'structural')+' drawing.');
  });
  host.querySelector('[data-sd-import]')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const snapshot=JSON.parse(await file.text());
      if(host.isConnected&&state.activeModule==='Section Designer'){viewportOwners.delete(state);dispatch({ type: 'IMPORT_SNAPSHOT', snapshot });}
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
  root.querySelectorAll('[data-sd-center-tab]').forEach(b=>b.addEventListener('click',()=>{
    dispatch({type:'UPDATE_UI',patch:{centerTab:b.dataset.sdCenterTab}});
    actions.rerender?.(true);focusSolverTarget(root.ownerDocument.getElementById('module-stage'),'sd-preview');
  }));
  root.querySelectorAll('[data-sd-bottom-tab]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'UPDATE_UI', patch: { bottomTab: b.dataset.sdBottomTab, summaryOpen: true } })));
  root.querySelector('[data-sd-action="add-line"]')?.addEventListener('click', () => dispatch({ type: 'ADD_LINE' }));
  bindSmartTierControls(root, sd, dispatch); bindSpacingRules(root, sd, dispatch); bindStationHardware(root, sd, dispatch); bindCantileverControls(root, sd, dispatch);
  root.querySelector('[data-sd-action="clear-logs"]')?.addEventListener('click', () => dispatch({ type: 'CLEAR_LOGS' }));
  root.querySelectorAll('[data-sd-select]').forEach((el) => el.addEventListener('click', () => dispatch({ type: 'SELECT_LINE', id: el.dataset.sdSelect })));
  root.querySelectorAll('[data-sd-span-study]').forEach(b=>b.addEventListener('click',()=>{const result=actions.openRackSpanStudy(b.dataset.sdSpanStudy);if(result&&!result.ok){const msg=root.ownerDocument.createElement('p');msg.setAttribute('role','status');msg.textContent=result.message;b.after(msg);}}));
  root.querySelectorAll('[data-sd-edit-toggle]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'SELECT_LINE', id: b.dataset.sdEditToggle, toggleEdit: true })));
  root.querySelectorAll('[data-sd-tier-move]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'MOVE_PIPE_TIER', id: b.dataset.sdTierMove, direction: Number(b.dataset.dir) })));
  root.querySelectorAll('[data-sd-clear-pos]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'UPDATE_LINE', id: b.dataset.sdClearPos, key: 'spacing_override', value: null })));
  root.querySelectorAll('[data-sd-remove-line]').forEach((b) => b.addEventListener('click', () => dispatch({ type: 'REMOVE_LINE', id: b.dataset.sdRemoveLine })));
  root.querySelectorAll('[data-sd-tier-elev]').forEach((inp) => inp.addEventListener('change', () => dispatch({ type: 'UPDATE_TIER_ELEVATION', tier: Number(inp.dataset.sdTierElev), elev_mm: Number(inp.value) })));
  root.querySelectorAll('[data-sd-struct]').forEach((el) => el.addEventListener('change', () => {
    const value = el.dataset.type === 'string' ? el.value : el.value === '' ? (el.dataset.sdStruct === 'rackSpacingMargin' ? undefined : null) : Number(el.value);
    const key=el.dataset.sdStruct, field=el.dataset.tierReserve??el.dataset.loopBayField;
    dispatch({ type: 'UPDATE_STRUCTURAL', key, value:field?{...sd.structuralSettings[key],[field]:value}:value });
  }));
  root.querySelectorAll('[data-sd-global]').forEach((el) => el.addEventListener('change', () => dispatch({ type: 'UPDATE_GLOBAL', key: el.dataset.sdGlobal, value: el.dataset.type === 'bool' ? el.checked : el.value })));
  root.querySelectorAll('[data-sd-line-field]').forEach((el) => el.addEventListener('change', () => {
    const id = el.dataset.sdLineField;
    const key = el.dataset.field;
    const type = el.dataset.type;
    let value = el.value;
    if (type === 'bool') value = el.checked;
    else if (type === 'number') value = el.value === '' ? null : Number(el.value);
    else if (type === 'nullable-number') value = el.value === '' ? null : Number(el.value);
    else if (type === 'unit-temp') value = el.value===''?null:toEngineUnit(unit, 'temp', el.value);
    else if (type === 'unit-length') value = el.value===''?null:toEngineUnit(unit, 'length', el.value);
    dispatch({ type: 'UPDATE_LINE', id, key, value });
  }));
}

export function applySectionDesignerAction(state, action, rerender) {
  if(action?.type==='LOAD_PRESET')action={...action,staticAnalysisMethod:state.settings?.defaultStaticMethod};
  if(action?.type==='APPLY_RACK_DESIGN'&&action.proposalId)return applySectionRackProposal(state,action.proposalId,rerender);
  if (action?.type === 'RUN_LOOP_NESTING') {
    const { viewState } = sectionReadouts(state, rerender);
    const next = reduceSectionDesignerState(state.sectionDesigner, { type: 'SET_LOOP_RESULTS', results: viewState.loopResults });
    return reduceSectionDesignerState(next, { type: 'UPDATE_UI', patch: { centerTab: 'loopPlan', bottomTab: 'loops', summaryOpen: true } });
  }
  return reduceSectionDesignerState(state.sectionDesigner, action);
}

export function computeSectionLoopResults(sd, dbOptions) {
  return solvePipeRack(sd.lines, sd.globalSettings, sd.globalSettings.methodology, { frictionFactor: sd.globalSettings.frictionFactor }, dbOptions);
}
