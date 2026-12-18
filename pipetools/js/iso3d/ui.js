/** Mobile-first dedicated 3D Isometric Draw Tool workbench UI (zero solver links). */

import {syncIsoRangeForSelection} from './isoRangeEditHelper.js';
import {renderIsoGestureSettings,bindIsoGestureSettings} from './isoGestureSettings.js';
import { validateIsoTopology } from '../../../src/iso3d/isoTopology.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { bindIsoCanvasStage, scheduleIsoCanvasRedraw } from './isoCanvasHandlers.js';
import { scheduleIsoLivePreview, disposeIso3dWorker, invalidateIsoResults } from './isoSolveJob.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { mountAndBindIsoSpecDrawer, renderIsoSpecDrawerHtml } from './isoSpecPickerDrawer.js';
import { bindIsoEditDrawer, renderIsoEditDrawerHtml } from './isoEditDrawer.js';
import { bindIsoSheets, renderProcessSheetHtml, renderSupportSheetHtml } from './isoSheets.js';
import { bindIsoSolverPanel, renderIsoSolverPanelHtml } from './isoSolverPanel.js';
import { bindIso3dStrip, bindIsoStageControls, renderIso3dStripHtml, renderIsoCanvasHudHtml } from './renderControls.js';
import { visibleIsoDrawer } from './isoPresentation.js';
import { clearIsoCanvasAction } from './isoCanvasGestureActions.js';
import { bindIsoBottomHud, isoBottomHudContext, renderIsoBottomHud, renderIsoHudNotice } from './isoBottomHud.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function disposeIso3d(state) {
  const canvas=document.getElementById('iso3d-canvas-host');
  canvas?._isoCancelPointer?.(); canvas?._isoDisconnectResize?.(); canvas?._isoDisposePointer?.(); canvas?._isoDisposeBreakpoint?.();
  disposeIso3dWorker(state);
}

export function renderIso3dStrip(host, state, actions) {
  const iso = state.iso3d;
  if (!iso || !host) return;
  const markup=renderIso3dStripHtml(iso,state.sectionDesigner);
  const strip=host.querySelector('[data-iso-strip]');
  if (strip && host._isoStripMarkup===markup) return;
  const scroll=strip?.querySelector('.iso-strip-row')?.scrollLeft ?? 0;
  const onLoadDoc = (doc, msg) => commitIsoDoc(state, doc, msg, actions);
  const onEditDoc = (doc, msg) => {
    const g = assertIsoEditMode(state.iso3d, 'modify model');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return actions.rerender?.(true); }
    commitIsoDoc(state, doc, msg, actions);
  };
  host.innerHTML = markup;
  host._isoStripMarkup=markup;
  host.querySelector('.iso-strip-row').scrollLeft=scroll;
  bindIso3dStrip(host, state, onEditDoc, () => { actions.updateIso3dSession?.(); actions.rerender?.(true); }, onLoadDoc);
}

function commitIsoDoc(state, nextDoc, infoBanner, actions, { addedComponent = false, keepRouting = false } = {}) {
  invalidateIsoResults(state);
  const iso = state.iso3d;
  state.iso3d = {
    ...clearIsoCanvasAction(iso),
    doc: nextDoc,
    errorBanner: null,
    infoBanner: infoBanner ?? iso.infoBanner,
    gestureSupport:iso.gestureSupport?.id === nextDoc.selectedNodeId ? iso.gestureSupport : null,
    reroutePreview: null,
    livePreview: null,
    job: iso.job?.status === 'DONE' ? { ...iso.job, status: 'STALE' } : iso.job,
    ...(addedComponent ? { activeDrawer: 'spec', lastDrawerTab: 'spec' } : {}),
    ...(keepRouting ? { drawToolArmed:true,drawType:'PIPE',extendNodeId:iso.extendNodeId ? nextDoc.activeNodeId : null } : {}),
  };
  state.iso3d=syncIsoRangeForSelection(state.iso3d,true);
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
      <div class="iso-focus-bar"><span>Preview only</span><button type="button" class="iso-mini-btn" data-iso-show-header>Show header</button></div>
      <div class="iso-drawing-stage">
        <div class="iso-canvas-host" id="iso3d-canvas-host" tabindex="0"><div class="iso-hover-tip" data-iso-hover-tip hidden></div><div data-iso-hud-slot></div></div>
        <section class="iso-bottom-hud" data-iso-bottom-hud aria-label="Drawing actions">
          <div class="iso-hud-body" data-iso-hud-body></div>
          <output class="iso-hud-drag" data-iso-hud-drag hidden></output>
          <div class="iso-hud-notices" data-iso-hud-notices></div>
        </section>
      </div>
    </div>
    <div class="iso-side-col">
      <div class="iso-panel-controls" data-iso-panel-controls></div>
      <div class="iso-drawer-tabs" role="tablist" aria-label="3D Iso Draw drawers" data-iso-drawer-tabs></div>
      <div class="iso-drawer-host" id="iso-inspector-panel" data-iso-drawer-host hidden></div>
    </div>
  </div>`;
}

export function renderIso3dMain(state, actions) {
  const host = document.getElementById('module-stage') ?? document.getElementById('table-frame');
  if (!host || !state.iso3d) return;
  const before=state.iso3d;
  const iso=state.iso3d=syncIsoRangeForSelection(before);
  const rerender = () => { actions.updateIso3dSession?.(); actions.rerender?.(true); };
  const onMutate = (doc, msg, options) => {
    const g = assertIsoEditMode(state.iso3d, 'modify model');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
    commitIsoDoc(state, doc, msg, actions, options);
  };

  if (!host.querySelector('[data-iso3d-workbench]')) {
    host.innerHTML = shellSkeletonHtml();
    bindIsoCanvasStage(host.querySelector('#iso3d-canvas-host'), state, onMutate, rerender);
    host.querySelector('[data-iso-bottom-hud]').addEventListener('keydown',event=>{
      if (event.key!=='Escape') return;
      const close=event.currentTarget.querySelector('[data-iso-gesture-close], [data-iso-placement-cancel], [data-iso-hud-close]')
        ?? event.currentTarget.querySelector('[data-iso-hud-more][aria-expanded="true"]');
      if (close) { event.preventDefault(); close.click(); }
    });
  }

  const focus = before===iso ? rememberIsoInput(host) : null;
  const drawer=visibleIsoDrawer(iso);
  const viewIso={...iso,activeDrawer:drawer};
  const workbench=host.querySelector('[data-iso3d-workbench]');
  workbench.dataset.isoSideHidden=String(iso.sidePanelHidden === true);
  const shell=workbench.closest('.app-shell');
  if (shell) shell.dataset.isoCanvasFocus=String(iso.canvasFocus === true);
  const seg = iso.doc.segments.find((s) => s.id === iso.doc.selectedSegmentId) ?? iso.doc.segments.at(-1);
  const canvasHost = host.querySelector('#iso3d-canvas-host');
  const hudSlot = canvasHost.querySelector('[data-iso-hud-slot]');
  if (hudSlot) hudSlot.innerHTML = renderIsoCanvasHudHtml(iso);
  canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, iso);

  const hud=host.querySelector('[data-iso-bottom-hud]'), body=hud.querySelector('[data-iso-hud-body]');
  const context=isoBottomHudContext(iso), markup=renderIsoBottomHud(iso,context);
  const revealEditor=body.dataset.isoHudKey!==context.key && ['editor','placement','resize'].includes(context.mode);
  hud.dataset.isoHudState=context.mode;
  if (body._isoMarkup!==markup) {
    body._isoMarkup=markup;
    const scroll=body.dataset.isoHudKey===context.key ? body.scrollTop : 0;
    body.dataset.isoHudKey=context.key;
    body.innerHTML=markup;
    body.scrollTop=scroll;
    bindIsoBottomHud(host,body,state,onMutate,rerender,()=>scheduleIsoCanvasRedraw(canvasHost,()=>state.iso3d),()=>getIsoCanvasViewport(canvasHost));
  }
  const notice=hud.querySelector('[data-iso-hud-notices]'), noticeMarkup=renderIsoHudNotice(iso);
  if (notice._isoMarkup!==noticeMarkup) { notice._isoMarkup=noticeMarkup; notice.innerHTML=noticeMarkup; }
  const topo = validateIsoTopology(iso.doc);
  const topoWarn = topo.issues.length > 0;
  const panelLabel=iso.sidePanelHidden?'Show right panel':'Hide right panel';
  host.querySelector('[data-iso-panel-controls]').innerHTML = `<button type="button" class="iso-mini-btn" data-iso-side-toggle aria-label="${panelLabel}" aria-controls="iso-inspector-panel" aria-expanded="${!iso.sidePanelHidden}" title="${panelLabel}"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M15 5v14${iso.sidePanelHidden?'M8 9l3 3-3 3':'M11 9l-3 3 3 3'}"/></svg></button>`;
  host.querySelector('[data-iso-drawer-tabs]').innerHTML = `
    <button type="button" class="iso-dtab ${drawer === 'spec' ? 'active' : ''}" data-iso-open="spec">Properties${seg ? ` (${esc(seg.id)})` : ''}</button>
    <button type="button" class="iso-dtab ${drawer === 'edit' ? 'active' : ''} ${topoWarn ? 'is-warn' : ''}" data-iso-open="edit">Edit${topoWarn ? ` (${topo.issues.length}!)` : ''}</button>
    <button type="button" class="iso-dtab ${drawer === 'process' ? 'active' : ''}" data-iso-open="process">Process</button>
    <button type="button" class="iso-dtab ${drawer === 'support' ? 'active' : ''}" data-iso-open="support">Supports</button>
    <button type="button" class="iso-dtab ${drawer === 'solver' ? 'active' : ''}" data-iso-open="solver" >Check</button>
    <button type="button" class="iso-dtab ${drawer==='settings'?'active':''}" data-iso-open="settings">Settings</button>`;

  const drawerHost = host.querySelector('[data-iso-drawer-host]');
  const prevDrawerScroll = drawerHost.scrollTop;
  drawerHost.hidden = !drawer;
  drawerHost.innerHTML = drawerHtml(viewIso);

  bindIsoStageControls(host, state, seg, rerender);
  if (drawer === 'spec') mountAndBindIsoSpecDrawer(host, state, () => state.iso3d.doc.segments.find((s) => s.id === state.iso3d.doc.selectedSegmentId) ?? state.iso3d.doc.segments.at(-1), onMutate, rerender);
  if (drawer === 'edit') bindIsoEditDrawer(host, state, onMutate, rerender);
  if (drawer === 'process' || drawer === 'support') bindIsoSheets(drawerHost, state, onMutate, rerender);
  if (drawer === 'settings') bindIsoGestureSettings(host,state,rerender);
  if (drawer === 'solver') bindIsoSolverPanel(host, state, rerender);
  drawerHost.scrollTop = prevDrawerScroll;
  restoreIsoInput(host, focus);
  if (revealEditor) body.scrollIntoView({block:'nearest',inline:'nearest'});
}

// Keep active draft and keyboard position through worker/catalogue re-renders.
function rememberIsoInput(host) {
  const el=document.activeElement;
  if (!el || !host.contains(el) || !['INPUT','TEXTAREA'].includes(el.tagName)) return null;
  const attr=Array.from(el.attributes).find(a=>a.name.startsWith('data-iso-')||a.name==='data-proc'||a.name==='data-sup');
  if (!attr || el.type==='file'||el.type==='checkbox'||el.type==='radio') return null;
  return {el,attr:attr.name,attrValue:attr.value,value:el.value,start:el.selectionStart,end:el.selectionEnd,
    hudKey:el.closest('[data-iso-hud-body]')?.dataset.isoHudKey};
}
function restoreIsoInput(host, focus) {
  if (!focus || focus.el.isConnected) return;
  const scope=focus.hudKey ? host.querySelector('[data-iso-hud-body]') : host;
  if (focus.hudKey && scope.dataset.isoHudKey!==focus.hudKey) return;
  const el=[...scope.querySelectorAll('['+focus.attr+']')].find(x=>x.getAttribute(focus.attr)===focus.attrValue);
  if (!el||el.disabled) return;
  if (!['data-iso-range-len','data-iso-len-slider','data-iso-resize-len'].includes(focus.attr)) el.value=focus.value; el.focus({preventScroll:true});
  if (focus.start!==null) try { el.setSelectionRange(focus.start,focus.end); } catch {}
}
