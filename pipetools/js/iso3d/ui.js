/** Mobile-first dedicated 3D Isometric Draw Tool workbench UI (zero solver links). */

import {syncIsoRangeForSelection} from './isoRangeEditHelper.js';
import {renderIsoGestureSettings,bindIsoGestureSettings} from './isoGestureSettings.js';
import { validateIsoTopology } from '../../../src/iso3d/isoTopology.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { bindIsoCanvasStage } from './isoCanvasHandlers.js';
import { scheduleIsoLivePreview, disposeIso3dWorker, invalidateIsoResults } from './isoSolveJob.js';
import { renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { mountAndBindIsoSpecDrawer, renderIsoSpecDrawerHtml } from './isoSpecPickerDrawer.js';
import { bindIsoEditDrawer, renderIsoEditDrawerHtml } from './isoEditDrawer.js';
import { bindIsoSheets, renderProcessSheetHtml, renderSupportSheetHtml } from './isoSheets.js';
import { bindIsoSolverPanel, renderIsoSolverPanelHtml } from './isoSolverPanel.js';
import { bindIso3dStrip, bindIsoStageControls, renderIso3dStripHtml, renderIsoCanvasHudHtml } from './renderControls.js';
import { renderIsoRangeBarHtml, renderIsoStepperBarHtml } from './isoThumbControls.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function disposeIso3d(state) {
  const canvas=document.getElementById('iso3d-canvas-host');
  canvas?._isoCancelPointer?.(); canvas?._isoDisconnectResize?.(); canvas?._isoDisposePointer?.();
  disposeIso3dWorker(state);
}

export function renderIso3dStrip(host, state, actions) {
  const iso = state.iso3d;
  if (!iso || !host) return;
  const onLoadDoc = (doc, msg) => commitIsoDoc(state, doc, msg, actions);
  const onEditDoc = (doc, msg) => {
    const g = assertIsoEditMode(state.iso3d, 'modify model');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return actions.rerender?.(true); }
    commitIsoDoc(state, doc, msg, actions);
  };
  host.innerHTML = renderIso3dStripHtml(iso, state.sectionDesigner);
  bindIso3dStrip(host, state, onEditDoc, () => { actions.updateIso3dSession?.(); actions.rerender?.(true); }, onLoadDoc);
}

function commitIsoDoc(state, nextDoc, infoBanner, actions) {
  invalidateIsoResults(state);
  const iso = state.iso3d;
  state.iso3d = {
    ...iso,
    doc: nextDoc,
    errorBanner: null,
    infoBanner: infoBanner ?? iso.infoBanner,
    dragPreview: null,
    reroutePreview: null,
    supportProposal:null,
    livePreview: null,
    job: iso.job?.status === 'DONE' ? { ...iso.job, status: 'STALE' } : iso.job,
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
      <div class="iso-canvas-host" id="iso3d-canvas-host" tabindex="0"><div class="iso-hover-tip" data-iso-hover-tip hidden></div><div data-iso-hud-slot></div></div>
      <div data-iso-banner-slot></div>
      <div data-iso-stepper-slot></div>
      <div class="iso-range-bar" data-iso-range-bar></div>
    </div>
    <div class="iso-side-col">
      <div class="iso-drawer-tabs" role="tablist" aria-label="3D Iso Draw drawers" data-iso-drawer-tabs></div>
      <div class="iso-drawer-host" data-iso-drawer-host hidden></div>
    </div>
  </div>`;
}

export function renderIso3dMain(state, actions) {
  const host = document.getElementById('module-stage') ?? document.getElementById('table-frame');
  if (!host || !state.iso3d) return;
  const before=state.iso3d;
  const iso=state.iso3d=syncIsoRangeForSelection(before);
  const rerender = () => { actions.updateIso3dSession?.(); actions.rerender?.(true); };
  const onMutate = (doc, msg) => {
    const g = assertIsoEditMode(state.iso3d, 'modify model');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
    commitIsoDoc(state, doc, msg, actions);
  };

  if (!host.querySelector('[data-iso3d-workbench]')) {
    host.innerHTML = shellSkeletonHtml();
    bindIsoCanvasStage(host.querySelector('#iso3d-canvas-host'), state, onMutate, rerender);
  }

  const focus = before===iso ? rememberIsoInput(host) : null;
  const seg = iso.doc.segments.find((s) => s.id === iso.doc.selectedSegmentId) ?? iso.doc.segments.at(-1);
  const canvasHost = host.querySelector('#iso3d-canvas-host');
  const hudSlot = canvasHost.querySelector('[data-iso-hud-slot]');
  if (hudSlot) hudSlot.innerHTML = renderIsoCanvasHudHtml(iso);
  canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, iso);

  host.querySelector('[data-iso-banner-slot]').innerHTML = iso.errorBanner
    ? `<div class="iso-banner is-err" role="alert"><span>${esc(iso.errorBanner)}</span>${iso.editMode !== true && /View Mode/i.test(iso.errorBanner) ? ` <button type="button" class="iso-mini-btn" data-iso-toggle-edit-mode>Enable Edit Mode</button>` : ''}</div>`
    : iso.infoBanner ? `<div class="iso-banner is-info" role="status">${esc(iso.infoBanner)}</div>` : '';
  if(iso.doc.importWarnings?.length)host.querySelector('[data-iso-banner-slot]').insertAdjacentHTML('beforeend',
    `<details class="iso-banner is-info"><summary>${iso.doc.importWarnings.length} source/engineering warnings</summary><ul>${iso.doc.importWarnings.map(w=>`<li>${esc(w)}</li>`).join('')}</ul></details>`);

  host.querySelector('[data-iso-stepper-slot]').innerHTML = renderIsoStepperBarHtml(iso, seg);
  host.querySelector('[data-iso-range-bar]').innerHTML = renderIsoRangeBarHtml(iso, seg);
  const topo = validateIsoTopology(iso.doc);
  const topoWarn = topo.summary.errorCount > 0 || topo.summary.groupCount > 1;
  host.querySelector('[data-iso-drawer-tabs]').innerHTML = `
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'spec' ? 'active' : ''}" data-iso-open="spec">Properties${seg ? ` (${esc(seg.id)})` : ''}</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'edit' ? 'active' : ''} ${topoWarn ? 'is-warn' : ''}" data-iso-open="edit">Edit${topoWarn ? ` (${topo.issues.length}!)` : ''}</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'process' ? 'active' : ''}" data-iso-open="process">Process</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'support' ? 'active' : ''}" data-iso-open="support">Supports</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'solver' ? 'active' : ''}" data-iso-open="solver" >Check</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer==='settings'?'active':''}" data-iso-open="settings">Settings</button>`;

  const drawerHost = host.querySelector('[data-iso-drawer-host]');
  const prevDrawerScroll = drawerHost.scrollTop;
  drawerHost.hidden = !iso.activeDrawer;
  drawerHost.innerHTML = drawerHtml(iso);

  bindIsoStageControls(host, state, seg, onMutate, rerender);
  if (iso.activeDrawer === 'spec') mountAndBindIsoSpecDrawer(host, state, () => state.iso3d.doc.segments.find((s) => s.id === state.iso3d.doc.selectedSegmentId) ?? state.iso3d.doc.segments.at(-1), onMutate, rerender);
  if (iso.activeDrawer === 'edit') bindIsoEditDrawer(host, state, onMutate, rerender);
  if (iso.activeDrawer === 'process' || iso.activeDrawer === 'support') bindIsoSheets(host, state, onMutate, rerender);
  if (iso.activeDrawer === 'settings') bindIsoGestureSettings(host,state,rerender);
  if (iso.activeDrawer === 'solver') bindIsoSolverPanel(host, state, rerender);
  drawerHost.scrollTop = prevDrawerScroll;
  restoreIsoInput(host, focus);
}

// Keep active draft and keyboard position through worker/catalogue re-renders.
function rememberIsoInput(host) {
  const el=document.activeElement;
  if (!el || !host.contains(el) || !['INPUT','TEXTAREA'].includes(el.tagName)) return null;
  const attr=Array.from(el.attributes).find(a=>a.name.startsWith('data-iso-')||a.name==='data-proc'||a.name==='data-sup');
  if (!attr || el.type==='file'||el.type==='checkbox'||el.type==='radio') return null;
  return {attr:attr.name,attrValue:attr.value,value:el.value,start:el.selectionStart,end:el.selectionEnd};
}
function restoreIsoInput(host, focus) {
  if (!focus) return;
  const el=[...host.querySelectorAll('['+focus.attr+']')].find(x=>x.getAttribute(focus.attr)===focus.attrValue);
  if (!el||el.disabled) return;
  if (!['data-iso-range-len','data-iso-len-slider','data-iso-resize-len'].includes(focus.attr)) el.value=focus.value; el.focus({preventScroll:true});
  if (focus.start!==null) try { el.setSelectionRange(focus.start,focus.end); } catch {}
}
