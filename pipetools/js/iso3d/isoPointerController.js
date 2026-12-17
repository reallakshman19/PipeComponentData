/** Disambiguated touch & pointer controller for 3D Iso Canvas (Tap/Drag/Orbit/LongPress/DoubleTap). */

import { screenDeltaToWorldAxis } from '../../../src/iso3d/isoCamera.js';
import { canDragDrawNode } from '../../../src/iso3d/isoEditGuard.js';
import { bindIsoDesktopActions, hitAtCanvasEvent, viewDims } from './isoDesktopActions.js';

const MOVE_THRESHOLD_PX = 6;
const LONG_PRESS_MS = 450;
const DOUBLE_TAP_MS = 350;
const DOUBLE_TAP_PX = 24;


/** Bind unified mobile touch & desktop mouse/wheel gestures onto #iso3d-svg host. */
export function bindIsoPointerController(canvasHost, getCtx, handlers) {
  if (!canvasHost || canvasHost.dataset.isoPointerBound === 'true') return;
  canvasHost.dataset.isoPointerBound = 'true';

  let activePtr = null, lastTap = { time: 0, x: 0, y: 0 }, lastDoubleTs = 0;
  const activeIds = new Map();
  let multi = null, suppressUntilAllUp = false;
  const cancel = () => {
    clearTimer(); activePtr = null; multi = null;
    activeIds.clear(); suppressUntilAllUp = false;
    lastTap = { time: 0, x: 0, y: 0 };
    handlers.onDragPreview(null);
  };
  canvasHost._isoCancelPointer = cancel;
  const lifecycle = new AbortController();
  window.addEventListener('blur',cancel,{signal:lifecycle.signal});
  canvasHost._isoDisposePointer=()=>lifecycle.abort();
  const pair = () => {
    const [a,b] = [...activeIds.values()];
    return a && b ? { x:(a.x+b.x)/2, y:(a.y+b.y)/2, d:Math.hypot(a.x-b.x,a.y-b.y) } : null;
  };
  const clearTimer = () => { if (activePtr?.timer) clearTimeout(activePtr.timer); };

  canvasHost.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || e.target?.closest?.('.iso-canvas-hud')) return;
    activeIds.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (activeIds.size > 1) {
      clearTimer(); activePtr = null; handlers.onDragPreview(null);
      suppressUntilAllUp = true;
      multi = { ...pair(), camera:{...getCtx().iso.camera} };
      try { canvasHost.setPointerCapture?.(e.pointerId); } catch {}
      return;
    }
    if (suppressUntilAllUp) return;
    const h = hitAtCanvasEvent(canvasHost, getCtx, e);
    if (!h) return;
    const { ctx: { iso }, hit } = h;

    clearTimer();
    handlers.onDragPreview(null);
    const startCamera = structuredClone(iso.camera);
    const isActiveNode = canDragDrawNode(iso, hit);

    activePtr = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      hit,
      dragMode: isActiveNode ? 'draw' : 'orbit',
      moved: false,
      longPressed: false,
      startCamera, docNodes:iso.doc.nodes, docSegments:iso.doc.segments, preview:null,
      timer: setTimeout(() => {
        if (!activePtr || activePtr.moved) return;
        activePtr.longPressed = true;
        if (hit.kind === 'segment') handlers.onLongPressSegment(hit.seg.id);
        else if (hit.kind === 'node') handlers.onDoubleTapSupportNode(hit.node.id);
        else if (iso.doc.selectedSegmentId) handlers.onLongPressSegment(iso.doc.selectedSegmentId);
        else if (iso.doc.segments.length) handlers.onLongPressSegment(iso.doc.segments.at(-1).id);
      }, LONG_PRESS_MS),
    };
    canvasHost.setPointerCapture?.(e.pointerId);
  });

  canvasHost.addEventListener('pointermove', (e) => {
    if (activeIds.has(e.pointerId)) activeIds.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if (multi && activeIds.size >= 2) {
      const p=pair(), camera=multi.camera, rect=canvasHost.getBoundingClientRect();
      if (multi.d>0 && p.d>0) {
        const zoom=Math.max(0.01,Math.min(2.5,camera.zoom*p.d/multi.d)), ratio=zoom/camera.zoom;
        const cx=rect.left+rect.width/2, cy=rect.top+rect.height/2;
        handlers.onOrbitCamera({zoom,panX:p.x-cx-(multi.x-cx-(camera.panX||0))*ratio,
          panY:p.y-cy-(multi.y-cy-(camera.panY||0))*ratio});
      }
      return;
    }
    if (!activePtr || e.pointerId !== activePtr.id) return;
    const dx = e.clientX - activePtr.startX;
    const dy = e.clientY - activePtr.startY;
    if (!activePtr.moved && Math.hypot(dx, dy) >= MOVE_THRESHOLD_PX) {
      activePtr.moved = true;
      clearTimer();
    }
    if (!activePtr.moved || activePtr.longPressed) return;

    const { iso, proj } = getCtx();
    if (activePtr.dragMode === 'draw') {
      const startNode = activePtr.hit.node;
      const svg = canvasHost.querySelector('#iso3d-svg');
      const rect = svg?.getBoundingClientRect();
      const [vw, vh] = viewDims(svg, proj);
      const viewScale = rect?.width && rect?.height ? 1 / (Math.min(rect.width / vw, rect.height / vh) || 1) : 1;
      const res = screenDeltaToWorldAxis(dx * viewScale, dy * viewScale, iso.camera, {
        lockedAxis: iso.lockedAxis,
        stepMm: 100,
        minScreenPx: 6,
      });
      if (res) {
        activePtr.preview = {
          fromNodeId: startNode.id,
          from: [startNode.x, startNode.y, startNode.z],
          to: [startNode.x + res.delta3d[0], startNode.y + res.delta3d[1], startNode.z + res.delta3d[2]],
          axis: res.axis,
          lengthMm: res.lengthMm,
        };
        handlers.onDragPreview(activePtr.preview);
      } else { activePtr.preview = null; handlers.onDragPreview(null);
      }
      return;
    }

    const baseCam = activePtr.startCamera;
    handlers.onOrbitCamera({
      yawDeg: baseCam.yawDeg - dx * 0.45,
      pitchDeg: Math.max(-89, Math.min(89, baseCam.pitchDeg + dy * 0.45)),
    });
  });

  const finishPointer = (e) => {
    activeIds.delete(e.pointerId);
    if (suppressUntilAllUp) { if (!activeIds.size) { multi=null; suppressUntilAllUp=false; } return; }
    if (!activePtr || e.pointerId !== activePtr.id) return;
    clearTimer();
    const cur = activePtr;
    activePtr = null;
    try { canvasHost.releasePointerCapture?.(e.pointerId); } catch {}

    if (cur.longPressed) return;
    const { iso } = getCtx();
    if (cur.moved) {
      if (cur.dragMode === 'draw' && cur.preview && iso.editMode && iso.doc.nodes===cur.docNodes && iso.doc.segments===cur.docSegments) handlers.onCommitDragLeg(cur.preview);
      else handlers.onDragPreview(null);
      return;
    }

    const now = Date.now();
    const isDouble = (now - lastTap.time) <= DOUBLE_TAP_MS
      && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) <= DOUBLE_TAP_PX;
    lastTap = isDouble ? { time: 0, x: 0, y: 0 } : { time: now, x: e.clientX, y: e.clientY };

    if (isDouble) {
      lastDoubleTs = now;
      if (cur.hit.kind === 'node') handlers.onDoubleTapSupportNode(cur.hit.node.id);
      else if (cur.hit.kind === 'segment') handlers.onDoubleTapSupportSegment(cur.hit.seg.id, cur.hit.t);
      return;
    }

    if (cur.hit.kind === 'segment') handlers.onSelectSegment(cur.hit.seg.id);
    else if (cur.hit.kind === 'node') handlers.onSelectNode(cur.hit.node.id);
  };

  canvasHost.addEventListener('pointerup', finishPointer);
  canvasHost.addEventListener('pointercancel', cancel);
  canvasHost.addEventListener('lostpointercapture', e => { if (activeIds.has(e.pointerId)) cancel(); });
  canvasHost.addEventListener('keydown', e => { if (e.key==='Escape') cancel(); });
  canvasHost.addEventListener('focusout', e => { if (!canvasHost.contains(e.relatedTarget)) cancel(); });

  canvasHost.addEventListener('dblclick', (e) => {
    if (Date.now() - lastDoubleTs < 450 || e.target?.closest?.('.iso-canvas-hud')) return;
    const hit = hitAtCanvasEvent(canvasHost, getCtx, e)?.hit;
    if (!hit) return;
    if (hit.kind === 'node') handlers.onDoubleTapSupportNode(hit.node.id);
    else if (hit.kind === 'segment') handlers.onDoubleTapSupportSegment(hit.seg.id, hit.t);
  });

  bindIsoDesktopActions(canvasHost, getCtx, handlers);
}
