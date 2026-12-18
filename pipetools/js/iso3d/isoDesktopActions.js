/** Desktop mouse/keyboard equivalents, hover telemetry & shared SVG canvas hit-testing. */

import { isoScreenCandidates } from './isoScreenPickIndex.js';
import { projectPointOntoSegment2d } from '../../../src/iso3d/isoCamera.js';
import { undoIsoDoc, redoIsoDoc, deleteSelection } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { resolveSegmentOverlayInfo } from '../../../src/iso3d/isoOverlayModes.js';

export function viewDims(svgEl, proj) {
  const vb = svgEl?.viewBox?.baseVal;
  return [proj?.view?.width || vb?.width || 640, proj?.view?.height || vb?.height || 520];
}

export function clientToViewCoords(svgEl, proj, clientX, clientY) {
  const rect = svgEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: 0, y: 0, viewScale: 1 };
  const [vw, vh] = viewDims(svgEl, proj);
  const s = Math.min(rect.width / vw, rect.height / vh) || 1;
  return {
    x: (clientX - rect.left - (rect.width - vw * s) / 2) / s,
    y: (clientY - rect.top - (rect.height - vh * s) / 2) / s,
    viewScale: 1 / s,
  };
}

export function hitTestIsoCanvas(proj, doc, vx, vy, isTouch = false) {
  const candidates=isoScreenCandidates(proj,doc,vx,vy);
  let hitSeg = null;
  let bestSeg = { distPx: isTouch ? 28 : 18, t: 0.5 };
  for (const s of candidates.segments) {
    const ps=s.line??[s.a,s.b];let res={distPx:Infinity,t:0};
    for(let i=1;i<ps.length;i++){const v=projectPointOntoSegment2d(vx,vy,ps[i-1],ps[i]);
      if(v.distPx<res.distPx)res={...v,t:(i-1+v.t)/(ps.length-1)};}
    if (res.distPx < bestSeg.distPx) {
      bestSeg = res;
      hitSeg = { seg: s.seg, t: res.t, distPx: res.distPx };
    }
  }

  let hitNode = null, bestNodeDist = isTouch ? 24 : 18;
  for (const n of candidates.nodes) {
    const p = proj.nodeProj?.get(n.id);
    if (!p) continue;
    const d = Math.hypot(vx - p.x, vy - p.y);
    if (d < bestNodeDist) { bestNodeDist = d; hitNode = n; }
  }

  // Keep mid-span pipe body tappable on short mobile spans unless directly on a node dot.
  if (hitSeg && hitSeg.t >= 0.2 && hitSeg.t <= 0.8 && (!hitNode || bestNodeDist > 12)) {
    return { kind: 'segment', ...hitSeg };
  }
  if (hitNode) return { kind: 'node', node: hitNode };
  return hitSeg ? { kind: 'segment', ...hitSeg } : { kind: 'canvas' };
}

export function hitAtCanvasEvent(canvasHost, getCtx, e) {
  const svg = canvasHost.querySelector('#iso3d-svg');
  if (!svg) return null;
  const ctx = getCtx();
  const pt = clientToViewCoords(svg, ctx.proj, e.clientX, e.clientY);
  return { svg, ctx, pt, hit: hitTestIsoCanvas(ctx.proj, ctx.iso.doc, pt.x, pt.y, e.pointerType === 'touch') };
}

function formatHoverReadout(iso, hit) {
  const res = iso.job?.status === 'DONE' && iso.job.result?.ok ? iso.job.result : null;
  if (hit.kind === 'segment') {
    const s = hit.seg;
    const mode = iso.overlay?.colorMode ?? 'stress';
    if (mode !== 'stress') {
      const ov = resolveSegmentOverlayInfo(s, iso.doc, res, mode);
      return `${s.id} · ${s.type} · ${ov.readout}`;
    }
    const st = res?.elementStresses?.[s.id];
    if (Number.isFinite(st?.stressMPa)) return `${s.id} · ${st.stressMPa.toFixed(1)} MPa${st.ratio != null ? ` · ${st.peakRatioMemberId?'peak ':''}ratio ${st.ratio.toFixed(3)}` : ''}`;
    return s.diameter > 0 ? `${s.id} · ${s.type} ${s.diameter.toFixed(0)}×${(s.thickness ?? 0).toFixed(1)} mm` : `${s.id} · ${s.type} (Tap Spec)`;
  }
  if (hit.kind === 'node') {
    const n = hit.node;
    const d = res?.nodeDisplacements?.[n.id];
    const sup = n.restraint && n.restraint !== 'FREE' ? ` (${n.restraint})` : '';
    if (d) return `${n.id}${sup} · δ ${Math.hypot(d[0] ?? 0, d[1] ?? 0, d[2] ?? 0).toFixed(2)} mm`;
    return sup ? `${n.id}${sup}` : `${n.id} · ${iso.editMode ? 'Drag draw / 2×Click Sup' : 'Select / 2×Click Inspect'}`;
  }
  return null;
}

/** Attach hover telemetry, right-click Node/Segment shortcuts & mouse-wheel zoom on canvasHost. */
export function bindIsoDesktopActions(canvasHost, getCtx, handlers) {
  const setTip = (text, clientX, clientY) => {
    const tip = canvasHost.querySelector('[data-iso-hover-tip]');
    if (!tip) return;
    if (!text) { tip.hidden = true; return; }
    const rect = canvasHost.getBoundingClientRect();
    tip.textContent = text;
    tip.style.left = `${Math.max(8, Math.min(rect.width - 170, clientX - rect.left + 12))}px`;
    tip.style.top = `${Math.max(38, Math.min(rect.height - 32, clientY - rect.top - 26))}px`;
    tip.hidden = false;
  };

  let hoverRaf = 0;
  let lastEv = null;
  canvasHost.addEventListener('mousemove', (e) => {
    if (e.buttons !== 0 || e.target?.closest?.('.iso-canvas-hud')) { setTip(null); lastEv = null; return; }
    lastEv = { clientX: e.clientX, clientY: e.clientY };
    if (hoverRaf) return;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    hoverRaf = raf(() => {
      hoverRaf = 0;
      if (!lastEv) return;
      const h = hitAtCanvasEvent(canvasHost, getCtx, lastEv);
      if (!h) { setTip(null); return; }
      setTip(formatHoverReadout(h.ctx.iso, h.hit), lastEv.clientX, lastEv.clientY);
    });
  });
  canvasHost.addEventListener('mouseleave', () => { lastEv = null; setTip(null); });

  canvasHost.addEventListener('contextmenu', (e) => {
    if (e.target?.closest?.('.iso-canvas-hud')) return;
    if(canvasHost._isoRightDrag){e.preventDefault();canvasHost._isoRightDrag=false;return;}
    const hit = hitAtCanvasEvent(canvasHost, getCtx, e)?.hit;
    if (!hit || hit.kind === 'canvas') return;
    e.preventDefault();
    if (hit.kind === 'segment') handlers.onLongPressSegment(hit.seg.id);
    else if (hit.kind === 'node') handlers.onDoubleTapSupportNode(hit.node.id);
  });

  canvasHost.addEventListener('wheel', (e) => {
    if (e.target?.closest?.('.iso-hud-select')) return;
    e.preventDefault();
    const { iso } = getCtx();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const zoom = Math.max(0.01, Math.min(2.5, iso.camera.zoom * factor));
    const ratio=zoom/iso.camera.zoom, rect=canvasHost.getBoundingClientRect();
    const x=e.clientX-rect.left-rect.width/2, y=e.clientY-rect.top-rect.height/2;
    handlers.onOrbitCamera({zoom,panX:x-(x-(iso.camera.panX||0))*ratio,panY:y-(y-(iso.camera.panY||0))*ratio});
  }, { passive: false });
}

/** Desktop keyboard shortcuts scoped safely when focus is inside canvasHost. */
export function bindIsoKeyboardShortcuts(canvasHost, getIso, onMutate, clearSelectionOrDrawer, onToggleEditMode) {
  canvasHost.addEventListener('keydown', (e) => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName)) return;
    const iso = getIso();
    if (!iso) return;
    const mod = e.ctrlKey || e.metaKey;
    const reqEdit = (act) => { const g = assertIsoEditMode(iso, act); return g.ok || (onMutate(iso.doc, null), false); };
    if (!mod && e.key.toLowerCase() === 'e' && onToggleEditMode) {
      e.preventDefault();
      onToggleEditMode();
    } else if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (reqEdit('undo')) onMutate(undoIsoDoc(iso.doc), null);
    } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
      e.preventDefault();
      if (reqEdit('redo')) onMutate(redoIsoDoc(iso.doc), null);
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && iso.doc.selectedSegmentId) {
      e.preventDefault();
      if (reqEdit('delete segment')) onMutate(deleteSelection(iso.doc), 'Deleted selected element');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      clearSelectionOrDrawer();
    }
  });
}
