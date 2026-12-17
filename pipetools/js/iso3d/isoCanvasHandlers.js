/** Canvas ResizeObserver, rAF-coalesced redraw & Edit-Mode-guarded gesture callbacks for 3D Iso Draw. */

import { fitCameraToPoints } from '../../../src/iso3d/isoCamera.js';
import { extricateRouteFromNode, splitSegmentAtFraction } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode, nextDrawerAfterSelection } from '../../../src/iso3d/isoEditGuard.js';
import { dbFamilyForIsoType, ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { bindIsoKeyboardShortcuts } from './isoDesktopActions.js';
import { bindIsoPointerController } from './isoPointerController.js';
import { finalizeRouteWithAutoFittings } from './state.js';

export function scheduleIsoCanvasRedraw(canvasHost, getIso) {
  if (!canvasHost || canvasHost.dataset.isoRafQueued === 'true') return;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
  canvasHost.dataset.isoRafQueued = 'true';
  raf(() => {
    canvasHost.dataset.isoRafQueued = 'false';
    const iso = getIso?.();
    if (iso) canvasHost._isoProj = renderIsoCanvasSvg(canvasHost, iso);
  });
}

export function bindIsoCanvasStage(canvasHost, state, onMutate, rerender) {
  if (typeof ResizeObserver === 'function' && canvasHost.dataset.roBound !== 'true') {
    canvasHost.dataset.roBound = 'true';
    let lastKey = '', lastH = 0;
    const observer = new ResizeObserver(() => {
      if (!state.iso3d) return;
      const v = getIsoCanvasViewport(canvasHost);
      const key = `${v.width}x${v.height}`;
      if (key === lastKey) return;
      if (lastKey) canvasHost._isoCancelPointer?.();
      if (lastH > 40 && Math.abs(v.height - lastH) > 15 && state.iso3d.doc.segments.length) {
        const z = state.iso3d.camera.zoom * (v.height / lastH);
        state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, zoom: Math.max(0.01, Math.min(2.5, z)) } };
      }
      lastKey = key;
      lastH = v.height;
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
    });
    observer.observe(canvasHost);
    canvasHost._isoDisconnectResize = () => observer.disconnect();
  }

  bindIsoPointerController(canvasHost, () => ({ iso: state.iso3d, proj: canvasHost._isoProj }), {
    onDragPreview: (preview) => {
      state.iso3d = { ...state.iso3d, dragPreview: preview };
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
    },
    onCommitDragLeg: (preview) => {
      const g = assertIsoEditMode(state.iso3d, 'drag-draw pipe');
      if (!g.ok) { state.iso3d = { ...state.iso3d, dragPreview: null, errorBanner: g.error }; return rerender(); }
      try {
        const routed = extricateRouteFromNode(state.iso3d.doc, { fromNodeId: preview.fromNodeId, axis: preview.axis, lengthMm: preview.lengthMm, type: state.iso3d.drawType });
        const { doc: next, msg } = finalizeRouteWithAutoFittings(state.iso3d, routed, preview.fromNodeId, `Routed ${preview.axis} ${preview.lengthMm} mm ${state.iso3d.drawType}`);
        state.iso3d.camera = fitCameraToPoints(next.nodes.map((n) => [n.x, n.y, n.z]), state.iso3d.camera, getIsoCanvasViewport(canvasHost));
        onMutate(next, msg);
      } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message, dragPreview: null }; rerender(); }
    },
    onOrbitCamera: (camPatch) => {
      state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, ...camPatch } };
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
    },
    onZoomCamera: (zoom) => {
      state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, zoom } };
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
    },
    onSelectSegment: (segId) => {
      const target = state.iso3d.doc.segments.find((s) => s.id === segId);
      if (!target) return;
      const nextDrawer = nextDrawerAfterSelection(state.iso3d);
      state.iso3d = {
        ...state.iso3d,
        doc: { ...state.iso3d.doc, selectedSegmentId: segId, selectedNodeId: null },
        processTargetSegId: segId,
        activeDrawer: nextDrawer,
        lastDrawerTab: nextDrawer,
        drawExpanded: false,
        errorBanner: null,
      };
      if (nextDrawer === 'spec' && state.iso3d.catalog.family !== dbFamilyForIsoType(target.type)) {
        void ensureIsoCatalogForSegment(state, target.type, rerender);
      }
      rerender();
    },
    onSelectNode: (nodeId) => {
      const nextDrawer = nextDrawerAfterSelection(state.iso3d);
      state.iso3d = {
        ...state.iso3d,
        doc: { ...state.iso3d.doc, activeNodeId: nodeId, selectedNodeId: nodeId },
        supportTargetNodeId: nodeId,
        activeDrawer: nextDrawer,
        lastDrawerTab: nextDrawer,
        errorBanner: null,
      };
      rerender();
    },
    onLongPressSegment: (segId) => {
      state.iso3d = { ...state.iso3d, processTargetSegId: segId, activeDrawer: 'process', lastDrawerTab: 'process', drawExpanded: false, doc: { ...state.iso3d.doc, selectedSegmentId: segId } };
      rerender();
    },
    onDoubleTapSupportNode: (nodeId) => {
      state.iso3d = { ...state.iso3d, supportTargetNodeId: nodeId, activeDrawer: 'support', lastDrawerTab: 'support', drawExpanded: false, doc: { ...state.iso3d.doc, selectedNodeId: nodeId } };
      if (!state.iso3d.catalog.supportRows?.length) {
        const curSeg = state.iso3d.doc.segments.find((s) => s.id === state.iso3d.doc.selectedSegmentId) ?? state.iso3d.doc.segments.at(-1);
        void ensureIsoCatalogForSegment(state, curSeg?.type ?? 'PIPE', rerender);
      }
      rerender();
    },
    onDoubleTapSupportSegment: (segId, fraction) => {
      const g = assertIsoEditMode(state.iso3d, 'split segment for support');
      if (!g.ok) { state.iso3d = { ...state.iso3d, doc: { ...state.iso3d.doc, selectedSegmentId: segId }, errorBanner: g.error }; return rerender(); }
      try {
        const res = splitSegmentAtFraction(state.iso3d.doc, segId, Math.max(0.1, Math.min(0.9, fraction)));
        state.iso3d = { ...state.iso3d, supportTargetNodeId: res.splitNodeId, activeDrawer: 'support', lastDrawerTab: 'support', drawExpanded: false };
        onMutate(res.doc, `Split ${segId} at ${res.splitNodeId} for support`);
      } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message }; rerender(); }
    },
  });

  bindIsoKeyboardShortcuts(canvasHost, () => state.iso3d, onMutate, () => {
    state.iso3d = { ...state.iso3d, activeDrawer: null, dragPreview: null, doc: { ...state.iso3d.doc, selectedSegmentId: null, selectedNodeId: null } };
    rerender();
  }, () => {
    const nextEdit = state.iso3d.editMode !== true;
    state.iso3d = { ...state.iso3d, editMode: nextEdit, dragPreview: null, errorBanner: null, infoBanner: nextEdit ? 'Edit Mode ON' : 'View Mode ON (read-only)' };
    rerender();
  });
}
