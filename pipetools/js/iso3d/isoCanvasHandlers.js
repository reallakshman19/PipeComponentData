/** Canvas ResizeObserver, rAF-coalesced redraw & Edit-Mode-guarded gesture callbacks for 3D Iso Draw. */

import { extricateRouteFromNode } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { planIsoNodeMove } from '../../../src/iso3d/isoGestureEdits.js';
import { getIsoCanvasViewport, renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { bindIsoKeyboardShortcuts } from './isoDesktopActions.js';
import { bindIsoPointerController } from './isoPointerController.js';
import { finalizeRouteWithAutoFittings } from './state.js';
import { beginIsoRouteComponent, cameraForPlacedComponent, dispatchIsoCanvasCommand } from './isoPlacementControls.js';
import { isoBottomTarget } from './isoRangeEditHelper.js';
import { clearIsoCanvasAction, deleteIsoAction, primaryIsoAction, secondaryIsoAction } from './isoCanvasGestureActions.js';
import { updateIsoHudDrag } from './isoBottomHud.js';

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
  const desktop=window.matchMedia?.('(min-width: 960px)');
  desktop?.addEventListener('change',rerender);
  canvasHost._isoDisposeBreakpoint=()=>desktop?.removeEventListener('change',rerender);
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

  const hud=canvasHost.parentElement.querySelector('[data-iso-bottom-hud]');
  const dispatch = (hit, action) => dispatchIsoCanvasCommand(state,hit,action,getIsoCanvasViewport(canvasHost),rerender);
  bindIsoPointerController(canvasHost, () => ({ iso: state.iso3d, proj: canvasHost._isoProj }), {
    onDragPreview: (preview) => {
      if (preview?.kind === 'move') {
        const result = planIsoNodeMove(state.iso3d.doc,preview.fromNodeId,preview.to);
        preview = { ...preview, result, error:result.error };
      }
      updateIsoHudDrag(hud,state.iso3d,preview);
      const existing=state.iso3d.dragPreview;
      const draft=preview ?? (['move','extend'].includes(existing?.kind) ? null : existing);
      if (draft===existing && !state.iso3d.gestureHighlight) return null;
      state.iso3d = { ...state.iso3d, dragPreview:draft, gestureHighlight:null };
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
      return preview;
    },
    onCommitDrag: (preview) => {
      updateIsoHudDrag(hud,state.iso3d,null);
      if (preview.kind === 'move') {
        if (preview.result?.ok) {
          state.iso3d = clearIsoCanvasAction(state.iso3d);
          onMutate(preview.result.doc, `Moved ${preview.fromNodeId} · ${preview.result.movedCount} node(s)`);
        } else {
          state.iso3d = { ...state.iso3d, dragPreview:null, errorBanner:preview.error };
          rerender();
        }
        return;
      }
      const g = assertIsoEditMode(state.iso3d, 'drag-draw pipe');
      if (!g.ok) { state.iso3d = { ...state.iso3d, dragPreview: null, errorBanner: g.error }; return rerender(); }
      const iso = state.iso3d;
      const type = preview.continuous ? 'PIPE' : isoBottomTarget(iso).tool;
      if (beginIsoRouteComponent(state, { nodeId:preview.fromNodeId, axis:preview.axis, length:preview.lengthMm, type }, rerender)) return;
      try {
        const routed = extricateRouteFromNode(iso.doc, { fromNodeId:preview.fromNodeId, axis:preview.axis, lengthMm:preview.lengthMm, type });
        const { doc: next, msg } = finalizeRouteWithAutoFittings({ ...iso,drawType:type },routed,preview.fromNodeId,`Routed ${preview.axis} ${preview.lengthMm} mm ${type}`);
        const camera = cameraForPlacedComponent(iso,next,next.selectedSegmentId ?? routed.selectedSegmentId,canvasHost);
        state.iso3d = { ...iso,camera };
        onMutate(next, msg, { addedComponent:true,keepRouting:true });
      } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message, dragPreview: null }; rerender(); }
    },
    onOrbitCamera: (camPatch) => {
      state.iso3d = { ...state.iso3d, camera: { ...state.iso3d.camera, ...camPatch } };
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
    },
    onHighlight: hit => {
      state.iso3d = { ...state.iso3d, gestureHighlight:hit };
      scheduleIsoCanvasRedraw(canvasHost, () => state.iso3d);
    },
    onSingle: hit => dispatch(hit,primaryIsoAction(state.iso3d,hit)),
    onDouble: hit => dispatch(hit,secondaryIsoAction(state.iso3d,hit)),
    onContext: hit => dispatch(hit,'context'),
  });

  bindIsoKeyboardShortcuts(canvasHost, () => state.iso3d, onMutate, () => {
    const close=hud.querySelector('[data-iso-gesture-close], [data-iso-placement-cancel], [data-iso-hud-close]');
    if (close) { close.click(); return; }
    state.iso3d = { ...clearIsoCanvasAction(state.iso3d), activeDrawer: null, doc: { ...state.iso3d.doc, selectedSegmentId: null, selectedNodeId: null } };
    rerender();
  }, () => {
    const nextEdit = state.iso3d.editMode !== true;
    state.iso3d = { ...clearIsoCanvasAction(state.iso3d), editMode: nextEdit, errorBanner: null, infoBanner: nextEdit ? 'Edit Mode ON' : 'View Mode ON (read-only)' };
    rerender();
  }, () => {
    const next = deleteIsoAction(state.iso3d);
    canvasHost._isoCancelPointer?.();
    state.iso3d = next;
    rerender();
  });
}
