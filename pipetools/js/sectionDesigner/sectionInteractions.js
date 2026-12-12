import { rackPairSpacing } from '../../../src/engine/rack/spacing.js';
import { escapeSvgText, svgEl } from '../svg/safe.js';
import { numeric } from './units.js';
import { tierElevationMm } from '../../../src/engine/rack/tierElevation.js';
import { rackPipeBearing } from '../../../src/engine/rack/pipeBearing.js';
import { solveRackLayout } from './layoutSolver.js';

export function createSectionViewportState() {
  return { scale: 1, panX: 0, panY: 0, measurePts: [] };
}

export function bindSectionCanvasInteractions(root, context) {
  const { state, layoutResult, viewport, onDispatch, assets } = context;
  bindPlanSplitter(root, state.ui, onDispatch);
  const stage = root.querySelector('#sd-canvas-stage');
  const svg = root.querySelector('#sd-section-svg');
  if (!stage || !svg) return;

  const baseVb = parseViewBox(svg.getAttribute('viewBox'));
  applyViewBox(svg, baseVb, viewport);

  bindToolbarButtons(root, svg, baseVb, viewport, onDispatch);
  bindTierTagClicks(root, state, onDispatch);
  bindCanvasPointer(stage, svg, baseVb, viewport, state, layoutResult, onDispatch, assets);
}

function parseViewBox(raw = '') {
  const [x = -3500, y = -15000, w = 7000, h = 16000] = String(raw).trim().split(/\s+/).map(Number);
  return { x, y, w, h };
}

function applyViewBox(svg, base, vp) {
  const scale = Math.max(0.35, Math.min(6, vp.scale || 1));
  const w = base.w / scale;
  const h = base.h / scale;
  const cx = base.x + base.w / 2 + (vp.panX || 0);
  const cy = base.y + base.h / 2 + (vp.panY || 0);
  svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
}

function clientToWorld(svg, clientX, clientY) {
  const ctm = svg.getScreenCTM?.();
  if (!ctm) return { x_mm: 0, y_mm: 4600 };
  const inv = ctm.inverse();
  const x_mm = clientX * inv.a + clientY * inv.c + inv.e;
  const svgY = clientX * inv.b + clientY * inv.d + inv.f;
  return { x_mm, y_mm: -svgY };
}

function bindToolbarButtons(root, svg, baseVb, vp, onDispatch) {
  root.querySelectorAll('[data-sd-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.sdZoom;
      if (mode === 'in') vp.scale = Math.min(6, vp.scale * 1.25);
      else if (mode === 'out') vp.scale = Math.max(0.35, vp.scale / 1.25);
      else { vp.scale = 1; vp.panX = 0; vp.panY = 0; }
      applyViewBox(svg, baseVb, vp);
    });
  });
  root.querySelector('[data-sd-action="toggle-measure"]')?.addEventListener('click', () => {
    vp.measurePts = [];
    onDispatch({ type: 'UPDATE_UI', patch: { measureMode: !root.dataset.measureModeActive } });
  });
}

function bindTierTagClicks(root, state, onDispatch) {
  root.querySelectorAll('[data-tier-tag]').forEach((node) => {
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      const tier = Number(node.dataset.tierTag);
      const curMm = tierElevationMm(state.structuralSettings, tier);
      const input = typeof window !== 'undefined' && typeof window.prompt === 'function'
        ? window.prompt(`Tier ${tier} Elevation (m):`, (curMm / 1000).toFixed(3)) : null;
      if (input == null) return;
      const meters = Number(input);
      if (input.trim() !== '' && Number.isFinite(meters)) {
        onDispatch({ type: 'UPDATE_TIER_ELEVATION', tier, elev_mm: Math.round(meters * 1000) });
      }
    });
  });
}

function bindPlanSplitter(root, ui, onDispatch) {
  const handle = root.querySelector('#sd-plan-resizer');
  if (!handle) return;
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = ui.planViewWidth || 360;
    const move = (ev) => {
      const nextW = Math.max(240, Math.min(720, startW - (ev.clientX - startX)));
      const aside = root.querySelector('#sd-plan-dock');
      if (aside) aside.style.width = `${nextW}px`;
    };
    const up = (ev) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      const finalW = Math.max(240, Math.min(720, startW - (ev.clientX - startX)));
      onDispatch({ type: 'UPDATE_UI', patch: { planViewWidth: finalW } });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  });
}

function bindCanvasPointer(stage, svg, baseVb, vp, state, layoutResult, onDispatch, assets) {
  const u = Math.max(95, Math.min(240, Math.round((Number(svg.dataset.vbW) || 7000) * 0.0155)));
  let drag = null;

  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    vp.scale = Math.max(0.35, Math.min(6, vp.scale * (e.deltaY < 0 ? 1.12 : 0.89)));
    applyViewBox(svg, baseVb, vp);
  }, { passive: false });

  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target.closest?.('[data-tier-tag], [data-section-route-line]')) return;
    if (state.ui?.measureMode) {
      const pt = clientToWorld(svg, e.clientX, e.clientY);
      const pts = vp.measurePts.length >= 2 ? [pt] : [...vp.measurePts, pt];
      vp.measurePts = pts;
      renderMeasureLive(svg, pts, u);
      return;
    }
    const pipeNode = e.target.closest?.('[data-pipe-drag-id]');
    if (pipeNode) {
      const id = pipeNode.dataset.pipeDragId;
      const pipe = (layoutResult?.layout || []).find((l) => l.id === id);
      if (!pipe) return;
      const { x_mm: startWorldX } = clientToWorld(svg, e.clientX, e.clientY);
      drag = { kind: 'pipe', id, pipe, snappedX: pipe.x_mm, startClientX: e.clientX, startWorldX, moved: false };
      stage.setPointerCapture?.(e.pointerId);
      return;
    }
    drag = { kind: 'pan', startX: e.clientX, startY: e.clientY, panX: vp.panX, panY: vp.panY };
    stage.setPointerCapture?.(e.pointerId);
  });

  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.kind === 'pan') {
      const rect = stage.getBoundingClientRect();
      const scale = Math.max(0.35, vp.scale || 1);
      const mmPerPx = Math.max(baseVb.w / Math.max(1, rect.width), baseVb.h / Math.max(1, rect.height)) / scale;
      vp.panX = drag.panX - (e.clientX - drag.startX) * mmPerPx;
      vp.panY = drag.panY - (e.clientY - drag.startY) * mmPerPx;
      applyViewBox(svg, baseVb, vp);
      return;
    }
    if (Math.abs(e.clientX - drag.startClientX) > 3) drag.moved = true;
    if (!drag.moved) return;
    const world = clientToWorld(svg, e.clientX, e.clientY);
    const snappedX = Math.round((drag.pipe.x_mm + world.x_mm - drag.startWorldX) / 50) * 50;
    if (drag.ghost && snappedX === drag.snappedX) return;
    drag.snappedX = snappedX;
    const lines = state.lines.map(l => l.id === drag.id ? { ...l, spacing_override: snappedX } : l);
    const placement = solveRackLayout(lines, { ...state.globalSettings, anchorDistanceFt: layoutResult.runLengthFt }, state.structuralSettings, assets);
    const ghost = computeDragGhost(drag.pipe, snappedX, placement);
    drag.ghost = ghost;
    renderDragGhost(svg, drag.pipe, ghost, u);
  });

  stage.addEventListener('pointerup', () => {
    if (!drag) return;
    const current = drag;
    drag = null;
    if (current.kind === 'pipe') {
      const overlay = svg.querySelector('#sd-drag-overlay');
      if (overlay) overlay.innerHTML = '';
      if (!current.moved) {
        onDispatch({ type: 'SELECT_LINE', id: current.id });
        return;
      }
      const log = buildDragLog(current.pipe, current.snappedX, current.ghost);
      onDispatch({ type: 'SET_PIPE_MANUAL_POSITION', id: current.id, x_mm: current.snappedX, log });
    }
  });
  stage.addEventListener('pointercancel', () => {
    drag = null;
    svg.querySelector('#sd-drag-overlay')?.replaceChildren();
  });
}

function computeDragGhost(pipe, snappedX, layoutResult) {
  const sameTier = (layoutResult?.layout || []).filter((l) => l.tier === pipe.tier && l.id !== pipe.id && !l.isFutureSlot);
  let neighbor = null;
  let distanceMm = null, requiredMm = null;
  for (const other of sameTier) {
    const distance = Math.abs(snappedX - other.x_mm);
    const required = rackPairSpacing(other, pipe, layoutResult.spacingRules).spacing;
    if (!neighbor || distance - required < distanceMm - requiredMm) {
      neighbor = other;
      distanceMm = distance;
      requiredMm = required;
    }
  }
  return { x_mm: snappedX, neighbor, distance_mm: distanceMm, s_required: requiredMm, widthMm: layoutResult.width_mm };
}

function buildDragLog(pipe, snappedX, ghost) {
  if (ghost?.neighbor && ghost.distance_mm < ghost.s_required) {
    return `[WARN] ${pipe.id} placed at Y=${snappedX}mm — spacing violation with ${ghost.neighbor.id}: ${ghost.distance_mm.toFixed(0)}mm < Req ${ghost.s_required.toFixed(0)}mm`;
  }
  const gapTxt = ghost?.neighbor ? `, gap to ${ghost.neighbor.id}=${ghost.distance_mm.toFixed(0)}mm` : '';
  return `[DRAG] ${pipe.id} placed at Y=${snappedX}mm${gapTxt}`;
}

function renderDragGhost(svg, pipe, ghost, u) {
  const overlay = svg.querySelector('#sd-drag-overlay');
  if (!overlay) return;
  const { centerMm, outsideRadiusMm: radius } = rackPipeBearing(numeric(pipe.y_mm, 4600), pipe.odMm ?? numeric(pipe.OD_in, 8) * 25.4, pipe.insulationThk);
  const cy = -centerMm;
  const parts = [svgEl('circle', { cx: ghost.x_mm, cy, r: radius, fill: 'rgba(250,204,21,0.18)', stroke: '#facc15', 'stroke-width': 2, 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke' })];
  parts.push(svgEl('text', { x: ghost.x_mm, y: cy + radius + u * 1.5, fill: '#fcd34d', 'font-size': Math.round(u * 0.78), 'text-anchor': 'middle', 'data-drag-width-mm': ghost.widthMm }, escapeSvgText(`Y ${ghost.x_mm} mm · Width ${Math.round(ghost.widthMm)} mm`)));
  if (ghost.neighbor) {
    const bad = ghost.distance_mm < ghost.s_required;
    const color = bad ? '#ef4444' : '#0ea5e9';
    const dimY = cy - radius - 420;
    const midX = (ghost.x_mm + ghost.neighbor.x_mm) / 2;
    parts.push(svgEl('line', { x1: ghost.x_mm, y1: dimY, x2: ghost.neighbor.x_mm, y2: dimY, stroke: color, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'marker-start': bad ? 'url(#sdWarnStart)' : 'url(#sdArrStart)', 'marker-end': bad ? 'url(#sdWarnEnd)' : 'url(#sdArrEnd)' }));
    parts.push(svgEl('rect', { x: midX - u * 3.4, y: dimY - u * 1.8, width: u * 6.8, height: u * 1.4, rx: Math.round(u * 0.25), fill: '#0f172a', stroke: color, 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' }));
    parts.push(svgEl('text', { x: midX, y: dimY - u * 0.85, fill: color, 'font-size': Math.round(u * 0.82), 'font-weight': 700, 'text-anchor': 'middle', 'data-drag-spacing': '' }, escapeSvgText(`${ghost.distance_mm.toFixed(0)}mm (req ${ghost.s_required.toFixed(0)})`)));
  }
  overlay.innerHTML = parts.join('');
}

function renderMeasureLive(svg, pts, u) {
  const overlay = svg.querySelector('#sd-measure-overlay');
  if (!overlay) return;
  if (pts.length === 1) {
    overlay.innerHTML = svgEl('circle', { cx: pts[0].x_mm, cy: -pts[0].y_mm, r: Math.round(u * 0.45), fill: '#f59e0b' });
    return;
  }
  const [a, b] = pts;
  const y = -a.y_mm;
  const midX = (a.x_mm + b.x_mm) / 2;
  overlay.innerHTML = [
    svgEl('line', { x1: a.x_mm, y1: y, x2: b.x_mm, y2: y, stroke: '#f59e0b', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'marker-start': 'url(#sdMsrStart)', 'marker-end': 'url(#sdMsrEnd)' }),
    svgEl('rect', { x: midX - u * 2.8, y: y - u * 1.9, width: u * 5.6, height: u * 1.4, rx: Math.round(u * 0.25), fill: '#f59e0b' }),
    svgEl('text', { x: midX, y: y - u * 0.9, fill: '#020617', 'font-size': Math.round(u * 0.85), 'font-weight': 800, 'text-anchor': 'middle' }, `${Math.abs(b.x_mm - a.x_mm).toFixed(0)} mm`),
  ].join('');
}
