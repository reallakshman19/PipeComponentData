/** Mobile-first dedicated 3D Isometric Draw Tool workbench UI (zero solver links). */

import { extricateRouteFromNode, splitSegmentAtFraction } from '../../../src/iso3d/isoRouteModel.js';
import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { validateIsoTopology } from '../../../src/iso3d/isoTopology.js';
import { ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { scheduleIsoLivePreview, disposeIso3dWorker } from './isoSolveJob.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { bindIsoKeyboardShortcuts } from './isoDesktopActions.js';
import { bindIsoPointerController } from './isoPointerController.js';
import { mountAndBindIsoSpecDrawer, renderIsoSpecDrawerHtml } from './isoSpecPickerDrawer.js';
import { bindIsoEditDrawer, renderIsoEditDrawerHtml } from './isoEditDrawer.js';
import { bindIsoSheets, renderProcessSheetHtml, renderSupportSheetHtml } from './isoSheets.js';
import { bindIsoSolverPanel, renderIsoSolverPanelHtml } from './isoSolverPanel.js';
import { bindIso3dStrip, bindIsoStageControls, renderIso3dStripHtml, renderIsoCanvasHudHtml } from './renderControls.js';
import { renderIsoRangeBarHtml, renderIsoStepperBarHtml } from './isoThumbControls.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function disposeIso3d(state) { disposeIso3dWorker(state); }

export function renderIso3dStrip(host, state, actions) {
  const iso = state.iso3d;
  if (!iso || !host) return;
  host.innerHTML = renderIso3dStripHtml(iso);
  bindIso3dStrip(host, state, (doc, msg) => commitIsoDoc(state, doc, msg, actions), () => actions.rerender?.(true));
}

function commitIsoDoc(state, nextDoc, infoBanner, actions) {
  const iso = state.iso3d;
  state.iso3d = {
    ...iso,
    doc: nextDoc,
    errorBanner: null,
    infoBanner: infoBanner ?? iso.infoBanner,
    dragPreview: null,
    reroutePreview: null,
    livePreview: null,
    job: iso.job?.status === 'DONE' ? { ...iso.job, status: 'STALE' } : iso.job,
  };
  actions.updateIso3dSession?.();
  actions.rerender?.(true);
  scheduleIsoLivePreview(state, nextDoc, () => actions.rerender?.(true));
}

function drawerHtml(iso) {
  if (iso.activeDrawer === 'spec') return renderIsoSpecDrawerHtml(iso);
  if (iso.activeDrawer === 'edit') return renderIsoEditDrawerHtml(iso);
  if (iso.activeDrawer === 'process') return renderProcessSheetHtml(iso);
  if (iso.activeDrawer === 'support') return renderSupportSheetHtml(iso);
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
  const iso = state.iso3d;
  if (!host || !iso) return;
  const rerender = () => actions.rerender?.(true);
  const onMutate = (doc, msg) => commitIsoDoc(state, doc, msg, actions);

  if (!host.querySelector('[data-iso3d-workbench]')) {
    host.innerHTML = shellSkeletonHtml();
    const canvasHost = host.querySelector('#iso3d-canvas-host');
    if (typeof ResizeObserver === 'function' && canvasHost.dataset.roBound !== 'true') {
      canvasHost.dataset.roBound = 'true';
      let lastKey = '';
      let lastH = 0;
      new ResizeObserver(() => {
        if (!state.iso3d) return;
        const v = getIsoCanvasViewport(canvasHost);
        const key = `${v.width}x${v.height}`;
        if (key === lastKey) return;
        if (lastH > 40 && Math.abs(v.height - lastH) > 15 && state.iso3d.doc.segments.length) {
          const z = state.iso3d.camera.zoom * (v.height / lastH);
          state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, zoom: Math.max(0.01, Math.min(2.5, z)) } };
        }
        lastKey = key;
        lastH = v.height;
        canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, state.iso3d);
      }).observe(canvasHost);
    }
    bindIsoPointerController(canvasHost, () => ({ iso: state.iso3d, proj: canvasHost._isoProj }), {
      onDragPreview: (preview) => {
        state.iso3d = { ...state.iso3d, dragPreview: preview };
        canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, state.iso3d);
      },
      onCommitDragLeg: (preview) => {
        try {
          const next = extricateRouteFromNode(state.iso3d.doc, { fromNodeId: preview.fromNodeId, axis: preview.axis, lengthMm: preview.lengthMm, type: state.iso3d.drawType });
          state.iso3d.camera = fitCameraToPoints(next.nodes.map((n) => [n.x, n.y, n.z]), state.iso3d.camera, getIsoCanvasViewport(canvasHost));
          onMutate(next, `Routed ${preview.axis} ${preview.lengthMm} mm ${state.iso3d.drawType}`);
        } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message, dragPreview: null }; rerender(); }
      },
      onOrbitCamera: (camPatch) => {
        state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, ...camPatch } };
        canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, state.iso3d);
      },
      onZoomCamera: (zoom) => {
        state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, zoom } };
        canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, state.iso3d);
      },
      onSelectSegment: (segId) => {
        const target = state.iso3d.doc.segments.find((s) => s.id === segId);
        if (!target) return;
        state.iso3d = { ...state.iso3d, doc: { ...state.iso3d.doc, selectedSegmentId: segId, selectedNodeId: null }, processTargetSegId: segId, activeDrawer: 'spec', drawExpanded: false, errorBanner: null };
        void ensureIsoCatalogForSegment(state, target.type, rerender);
        rerender();
      },
      onSelectNode: (nodeId) => { state.iso3d = { ...state.iso3d, doc: { ...state.iso3d.doc, activeNodeId: nodeId, selectedNodeId: nodeId } }; rerender(); },
      onLongPressSegment: (segId) => { state.iso3d = { ...state.iso3d, processTargetSegId: segId, activeDrawer: 'process', drawExpanded: false, doc: { ...state.iso3d.doc, selectedSegmentId: segId } }; rerender(); },
      onDoubleTapSupportNode: (nodeId) => {
        state.iso3d = { ...state.iso3d, supportTargetNodeId: nodeId, activeDrawer: 'support', drawExpanded: false, doc: { ...state.iso3d.doc, selectedNodeId: nodeId } };
        if (!state.iso3d.catalog.supportRows?.length) {
          const curSeg = state.iso3d.doc.segments.find((s) => s.id === state.iso3d.doc.selectedSegmentId) ?? state.iso3d.doc.segments.at(-1);
          void ensureIsoCatalogForSegment(state, curSeg?.type ?? 'PIPE', rerender);
        }
        rerender();
      },
      onDoubleTapSupportSegment: (segId, fraction) => {
        try {
          const res = splitSegmentAtFraction(state.iso3d.doc, segId, Math.max(0.1, Math.min(0.9, fraction)));
          state.iso3d = { ...state.iso3d, supportTargetNodeId: res.splitNodeId, activeDrawer: 'support', drawExpanded: false };
          onMutate(res.doc, `Split ${segId} at ${res.splitNodeId} for support`);
        } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message }; rerender(); }
      },
    });
    bindIsoKeyboardShortcuts(canvasHost, () => state.iso3d, onMutate, () => {
      state.iso3d = { ...state.iso3d, activeDrawer: null, dragPreview: null, doc: { ...state.iso3d.doc, selectedSegmentId: null, selectedNodeId: null } };
      rerender();
    });
  }

  const seg = iso.doc.segments.find((s) => s.id === iso.doc.selectedSegmentId) ?? iso.doc.segments.at(-1);
  const canvasHost = host.querySelector('#iso3d-canvas-host');
  const hudSlot = canvasHost.querySelector('[data-iso-hud-slot]');
  if (hudSlot) hudSlot.innerHTML = renderIsoCanvasHudHtml(iso);
  canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, iso);

  host.querySelector('[data-iso-banner-slot]').innerHTML = iso.errorBanner
    ? `<div class="iso-banner is-err" role="alert">${esc(iso.errorBanner)}</div>`
    : iso.infoBanner ? `<div class="iso-banner is-info" role="status">${esc(iso.infoBanner)}</div>` : '';

  host.querySelector('[data-iso-stepper-slot]').innerHTML = renderIsoStepperBarHtml(iso, seg);
  host.querySelector('[data-iso-range-bar]').innerHTML = renderIsoRangeBarHtml(iso, seg);
  const topo = validateIsoTopology(iso.doc);
  const topoWarn = topo.summary.errorCount > 0 || topo.summary.groupCount > 1;
  host.querySelector('[data-iso-drawer-tabs]').innerHTML = `
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'spec' ? 'active' : ''}" data-iso-open="spec">Spec${seg ? ` (${esc(seg.id)})` : ''}</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'edit' ? 'active' : ''} ${topoWarn ? 'is-warn' : ''}" data-iso-open="edit">Edit${topoWarn ? ` (${topo.issues.length}!)` : ''}</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'process' ? 'active' : ''}" data-iso-open="process">Process</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'support' ? 'active' : ''}" data-iso-open="support">Supports</button>
    <button type="button" class="iso-dtab ${iso.activeDrawer === 'solver' ? 'active' : ''}" data-iso-open="solver">Solve</button>`;

  const drawerHost = host.querySelector('[data-iso-drawer-host]');
  drawerHost.hidden = !iso.activeDrawer;
  drawerHost.innerHTML = drawerHtml(iso);

  bindIsoStageControls(host, state, seg, onMutate, rerender);
  if (iso.activeDrawer === 'spec') mountAndBindIsoSpecDrawer(host, state, () => state.iso3d.doc.segments.find((s) => s.id === state.iso3d.doc.selectedSegmentId) ?? state.iso3d.doc.segments.at(-1), onMutate, rerender);
  if (iso.activeDrawer === 'edit') bindIsoEditDrawer(host, state, onMutate, rerender);
  if (iso.activeDrawer === 'process' || iso.activeDrawer === 'support') bindIsoSheets(host, state, onMutate, rerender);
  if (iso.activeDrawer === 'solver') bindIsoSolverPanel(host, state, rerender);
}
