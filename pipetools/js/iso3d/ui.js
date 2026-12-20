/** Mobile-first dedicated 3D Isometric Draw Tool workbench UI (zero solver links). */

import { restoreIso3dSession } from './state.js';
import { saveIsoProjectBaseline } from './isoProjectState.js';
import { allowIsoReplacement, bindIsoFormRecovery } from './isoWorkProtection.js';
import { previewRangeInput } from './isoRangeEditHelper.js';
import { rememberIsoInput, restoreIsoInput } from './isoKeyboardViewport.js';
import {renderIsoGestureSettings,bindIsoGestureSettings} from './isoGestureSettings.js';
import { validateIsoTopology } from '../../../src/iso3d/isoTopology.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { bindIsoCanvasStage, scheduleIsoCanvasRedraw } from './isoCanvasHandlers.js';
import { scheduleIsoLivePreview, disposeIso3dWorker, invalidateIsoResults } from './isoSolveJob.js';
import { renderIsoCanvasSvg, getIsoCanvasViewport } from './isoCanvasRenderer.js';
import { mountAndBindIsoSpecDrawer, renderIsoSpecDrawerHtml } from './isoSpecPickerDrawer.js';
import { bindIsoEditDrawer, renderIsoEditDrawerHtml } from './isoEditDrawer.js';
import { bindIsoSheets, renderProcessSheetHtml, renderSupportSheetHtml } from './isoSheets.js';
import { bindIsoSolverPanel, renderIsoSolverPanelHtml } from './isoSolverPanel.js';
import { bindIso3dStrip, bindIsoStageControls, renderIso3dStripHtml, renderIsoCanvasHudHtml } from './renderControls.js';
import { bindDesktopHudBreakpoint, restoreIsoHudDetails, syncIsoHudDetails } from './isoDesktopHud.js';
import { visibleIsoDrawer } from './isoPresentation.js';
import { clearIsoCanvasAction } from './isoCanvasGestureActions.js';
import { bindIsoBottomHud, isoBottomHudContext, renderIsoBottomHud, renderIsoHudNotice } from './isoBottomHud.js';
import { normalizeIsoSelection, selectedIsoSegment } from './isoSelection.js';
import { isoCatalogTarget } from './isoCatalogContext.js';
import { isIsoModelTableOpen, renderIsoModelTable } from './isoModelTable.js';
import { bindIsoOverlayReadouts, renderIsoOverlayReadouts } from './isoOverlayReadouts.js';
import { bindIsoInspectorLayout, isoInspectorShellHtml } from './isoInspectorLayout.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function disposeIso3d(state) {
  const canvas=document.getElementById('iso3d-canvas-host');
  canvas?._isoCancelPointer?.(); canvas?._isoDisconnectResize?.(); canvas?._isoDisposePointer?.(); canvas?._isoDisposeBreakpoint?.();
  canvas?._isoDisposeKeyboardViewport?.();
  disposeIso3dWorker(state);
}

export function renderIso3dStrip(host, state, actions) {
  const iso = state.iso3d;
  if (!iso || !host) return;
  const markup=renderIso3dStripHtml(iso,state.sectionDesigner);
  const strip=host.querySelector('[data-iso-strip]');
  if (strip && host._isoStripMarkup===markup) return;
  const onLoadDoc = (doc, msg, action, patch = {}) => {
    if (!allowIsoReplacement(state.iso3d,action)) return false;
    const iso=state.iso3d;
    const base=patch.schema && patch.doc
      ? restoreIso3dSession({...patch,schema:doc.schema,editMode:iso.editMode},iso)
      : {...iso,...patch,doc};
    state.iso3d=saveIsoProjectBaseline({...base,processDraft:null,tableEditDraft:null,caseProfileDraft:null,
      job:{status:'IDLE',requestId:0,solverId:null,result:null,error:null}});
    commitIsoDoc(state,doc,msg,actions);
    return true;
  };
  const onEditDoc = (doc, msg) => {
    const g = assertIsoEditMode(state.iso3d, 'modify model');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return actions.rerender?.(true); }
    commitIsoDoc(state, doc, msg, actions);
  };
  host.innerHTML = markup;
  host._isoStripMarkup=markup;
  bindIso3dStrip(host, state, onEditDoc, () => { actions.updateIso3dSession?.(); actions.rerender?.(true); }, onLoadDoc);
}

function commitIsoDoc(state, doc, infoBanner, actions, { addedComponent = false, keepRouting = false } = {}) {
  const nextDoc = normalizeIsoSelection(doc);
  invalidateIsoResults(state);
  const iso = state.iso3d;
  state.iso3d = {
    ...clearIsoCanvasAction(iso),
    doc: nextDoc,
    errorBanner: null,
    infoBanner: infoBanner ?? iso.infoBanner,
    gestureSupport:iso.gestureSupport?.id === nextDoc.selectedNodeId ? iso.gestureSupport : null,
    bubbleHandleHidden:iso.activeDrawer==='support' && Boolean(nextDoc.selectedNodeId),
    reroutePreview: null,
    livePreview: null,
    caseProfileDraft:null,
    job: iso.job?.status === 'DONE' ? { ...iso.job, status: 'STALE' } : iso.job,
    ...(addedComponent && !iso.activeDrawer && !iso.sidePanelHidden ? { lastDrawerTab:'spec' } : {}),
    ...(keepRouting ? { toolMode:'DRAW',drawToolArmed:true,drawType:'PIPE',extendNodeId:nextDoc.activeNodeId } : {}),
  };
  if (keepRouting) state.iso3d.dragPreview = previewRangeInput(state.iso3d);
  actions.updateIso3dSession?.();
  actions.rerender?.(true);
  scheduleIsoLivePreview(state, nextDoc, () => actions.rerender?.(true));
}

function drawerHtml(iso) {
  if (iso.activeDrawer === 'spec') return renderIsoSpecDrawerHtml(iso);
  if (iso.activeDrawer === 'edit') return renderIsoEditDrawerHtml(iso);
  if (iso.activeDrawer === 'process') return renderProcessSheetHtml(iso);
  if (iso.activeDrawer === 'support') return renderSupportSheetHtml(iso);
  if (iso.activeDrawer === 'settings') return renderIsoGestureSettings(iso);
  if (iso.activeDrawer === 'solver') return renderIsoSolverPanelHtml(iso);
  return '';
}

function shellSkeletonHtml() {
  return `<div class="iso-workbench" data-iso3d-workbench>
    <div class="iso-main-col">
      <div class="iso-drawing-stage">
        <div data-iso-hud-slot></div>
        <div data-iso-readouts></div>
        <div class="iso-canvas-host" id="iso3d-canvas-host" tabindex="0">
          <div class="iso-view-note" data-iso-view-note><span><strong>View mode</strong> · Properties are read-only</span><button type="button" class="iso-mini-btn" data-iso-toggle-edit-mode>Enter Edit</button></div>
          <div class="iso-hover-tip" data-iso-hover-tip hidden></div><div class="iso-canvas-hud iso-node-bubbles" data-iso-node-bubbles hidden></div>
        </div>
        <section class="iso-bottom-hud" data-iso-bottom-hud aria-label="Drawing actions">
          <div class="iso-hud-body" data-iso-hud-body></div>
          <output class="iso-hud-drag" data-iso-hud-drag hidden></output>
          <div class="iso-hud-notices" data-iso-hud-notices></div>
        </section>
      </div>
    </div>
    ${isoInspectorShellHtml()}
    <aside id="iso-model-table" class="iso-model-table" data-iso-model-table aria-label="Model and inputs table" hidden></aside>
  </div>`;
}

export function renderIso3dMain(state, actions) {
  const host = document.getElementById('module-stage') ?? document.getElementById('table-frame');
  if (!host || !state.iso3d) return;
  const iso = state.iso3d;
  const rerender = () => { actions.updateIso3dSession?.(); actions.rerender?.(true); };
  const onMutate = (doc, msg, options) => {
    const g = assertIsoEditMode(state.iso3d, 'modify model');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
    commitIsoDoc(state, doc, msg, actions, options);
  };

  if (!host.querySelector('[data-iso3d-workbench]')) {
    host.innerHTML = shellSkeletonHtml();
    const canvas = host.querySelector('#iso3d-canvas-host');
    bindIsoCanvasStage(canvas, state, onMutate, rerender);
    bindIsoFormRecovery(host.querySelector('[data-iso3d-workbench]'),state,actions);
    bindDesktopHudBreakpoint(host, rerender, canvas);
    host.querySelector('[data-iso3d-workbench]').addEventListener('keydown',event=>{
      if (!event.target.closest('[data-iso-bottom-hud], [data-iso-detail-panel]')) return;
      if (event.key!=='Escape') return;
      const close=event.currentTarget.querySelector('[data-iso-gesture-close], [data-iso-placement-cancel], [data-iso-hud-close]')
        ?? event.currentTarget.querySelector('[data-iso-hud-more][aria-expanded="true"]');
      if (close) { event.preventDefault(); close.click(); host.querySelector("#iso3d-canvas-host").focus({preventScroll:true}); }
    });
  }

  const focus = rememberIsoInput(host);
  const drawer=visibleIsoDrawer(iso);
  const viewIso={...iso,activeDrawer:drawer};
  const workbench=host.querySelector('[data-iso3d-workbench]');
  workbench.dataset.isoSideHidden=String(iso.sidePanelHidden === true);
  workbench.dataset.isoDrawerOpen=String(Boolean(drawer));
  const seg = selectedIsoSegment(iso.doc);
  const canvasHost = host.querySelector('#iso3d-canvas-host');
  host.querySelector('[data-iso-view-note]').hidden=iso.editMode===true;
  const hudSlot = host.querySelector('[data-iso-hud-slot]');
  hudSlot.innerHTML = renderIsoCanvasHudHtml(iso,isIsoModelTableOpen(host));
  const readouts = host.querySelector('[data-iso-readouts]');
  readouts.innerHTML = renderIsoOverlayReadouts(iso);
  bindIsoOverlayReadouts(readouts,state,rerender,canvasHost);
  canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, iso);

  const hud=host.querySelector('[data-iso-bottom-hud]'), body=hud.querySelector('[data-iso-hud-body]');
  const context=isoBottomHudContext(iso), markup=renderIsoBottomHud(iso,context);
  // Gesture and placement edits already update the live form in their input handlers.
  const typing = focus?.hudKey===context.key && focus.el.matches('[data-iso-gesture-field], [data-iso-placement-length], [data-iso-custom-field], [data-iso-branch-reach], [data-iso-gap-value], [data-iso-gesture-normal], [data-iso-gesture-spring], [data-iso-gesture-friction], [data-iso-gesture-shoe]');
  hud.dataset.isoHudState=context.mode;
  if (body._isoMarkup!==markup && !typing) {
    restoreIsoHudDetails(host);
    body._isoMarkup=markup;
    const scroll=body.dataset.isoHudKey===context.key ? body.scrollTop : 0;
    body.dataset.isoHudKey=context.key;
    body.innerHTML=markup;
    body.scrollTop=scroll;
    bindIsoBottomHud(host,body,state,onMutate,rerender,()=>scheduleIsoCanvasRedraw(canvasHost,()=>state.iso3d),()=>getIsoCanvasViewport(canvasHost));
  }
  syncIsoHudDetails(host);
  const notice=hud.querySelector('[data-iso-hud-notices]'), noticeMarkup=renderIsoHudNotice(iso);
  if (notice._isoMarkup!==noticeMarkup) { notice._isoMarkup=noticeMarkup; notice.innerHTML=noticeMarkup; }
  const topo = validateIsoTopology(iso.doc);
  const topoWarn = topo.issues.length > 0;
  const panelShown=!iso.sidePanelHidden || workbench.dataset.isoDetails==='true';
  const panelLabel=panelShown?'Hide right panel':'Show right panel';
  host.querySelector('[data-iso-panel-controls]').innerHTML = `<button type="button" class="iso-mini-btn" data-iso-side-toggle aria-label="${panelLabel}" aria-controls="iso-inspector-panel" aria-expanded="${panelShown}" title="${panelLabel}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M15 5v14${iso.sidePanelHidden?'M8 9l3 3-3 3':'M11 9l-3 3 3 3'}"/></svg></button>`;
  host.querySelector('[data-iso-drawer-tabs]').innerHTML = `
    <button type="button" class="iso-dtab ${drawer === 'spec' ? 'active' : ''}" data-iso-open="spec" aria-label="Properties${seg ? ` (${esc(seg.id)})` : ''}"><span class="iso-dtab-wide">Properties${seg ? ` (${esc(seg.id)})` : ''}</span><span class="iso-dtab-short">Spec</span></button>
    <button type="button" class="iso-dtab ${drawer === 'edit' ? 'active' : ''} ${topoWarn ? 'is-warn' : ''}" data-iso-open="edit">Edit${topoWarn ? ` (${topo.issues.length}!)` : ''}</button>
    <button type="button" class="iso-dtab ${drawer === 'process' ? 'active' : ''}" data-iso-open="process">Process</button>
    <button type="button" class="iso-dtab ${drawer === 'support' ? 'active' : ''}" data-iso-open="support" aria-label="Supports"><span class="iso-dtab-wide">Supports</span><span class="iso-dtab-short">Support</span></button>
    <button type="button" class="iso-dtab ${drawer === 'solver' ? 'active' : ''}" data-iso-open="solver" >Check</button>
    <button type="button" class="iso-dtab ${drawer==='settings'?'active':''}" data-iso-open="settings">Settings</button>`;

  const drawerHost = host.querySelector('[data-iso-drawer-host]');
  const prevDrawerScroll = drawerHost.scrollTop;
  const prevDrawerMarkup = Boolean(drawerHost.firstElementChild);
  const openedMatches = drawerHost.querySelector('[data-iso-catalog-more][open]')?.dataset.isoCatalogMore;
  const openDetails = new Set([...drawerHost.querySelectorAll('details[open]')].map(el=>el.dataset.isoCaseDetail??(el.hasAttribute('data-iso-stress-list')?'legacy-stress':null)));
  drawerHost.hidden = !drawer;
  drawerHost.innerHTML = drawerHtml(viewIso);
  const matches = drawerHost.querySelector('[data-iso-catalog-more]');
  if (matches && matches.dataset.isoCatalogMore===openedMatches) matches.open = true;
  for (const detail of drawerHost.querySelectorAll('[data-iso-case-detail],[data-iso-stress-list]')) detail.open=openDetails.has(detail.dataset.isoCaseDetail??'legacy-stress') ||
    Boolean(iso.caseProfileDraft && !prevDrawerMarkup && ['case-inputs','OPE2'].includes(detail.dataset.isoCaseDetail));

  bindIsoStageControls(host, state, rerender);
  if (drawer === 'spec') mountAndBindIsoSpecDrawer(host, state, () => isoCatalogTarget(state.iso3d), onMutate, rerender);
  if (drawer === 'edit') bindIsoEditDrawer(host, state, onMutate, rerender);
  if (drawer === 'process' || drawer === 'support') bindIsoSheets(drawerHost, state, onMutate, rerender);
  if (drawer === 'settings') bindIsoGestureSettings(host,state,rerender);
  if (drawer === 'solver') bindIsoSolverPanel(host, state, rerender, onMutate);
  drawerHost.scrollTop = prevDrawerScroll;
  bindIsoInspectorLayout(workbench,drawer);
  renderIsoModelTable(host,state,onMutate,rerender);
  restoreIsoInput(host, focus);
}
