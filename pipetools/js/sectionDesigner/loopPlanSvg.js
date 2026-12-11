import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { displayNumber, getUnitLabel, numeric } from './units.js';
import { tierElevationMm } from '../../../src/engine/rack/tierElevation.js';

export function buildLoopPlanScene(loopResults, sectionLayout = null, sdState = {}) {
  const gs = sdState.globalSettings || {};
  const struct = sdState.structuralSettings || {};
  const ui = sdState.ui || {};
  const unit = gs.unitSystem || 'metric';
  const linked = ui.linkSectionToLoop !== false;
  const tierFilter = String(ui.loopPlanTierFilter || 'all');
  const anchorDistanceFt = Math.max(20, numeric(gs.anchorDistanceFt, 200));
  const halfAnchor = anchorDistanceFt / 2;
  const sectionWidthMm = Math.max(1200, numeric(sectionLayout?.width_mm, 5000));
  const sectionHalfMm = sectionWidthMm / 2;
  const layoutItems = (sectionLayout?.layout || []).filter((i) => !i.isFutureSlot);
  const numTiers = Math.max(1, parseInt(struct.numTiers || 3, 10));

  const rawLines = (loopResults?.lines || []).filter((res) => {
    const src = (sdState.lines || []).find((l) => l.id === res.id) || res;
    const layoutLine = layoutItems.find((l) => l.id === res.id);
    const tier = Number(layoutLine?.tier ?? src.tier ?? 1);
    return tierFilter === 'all' || String(tier) === tierFilter;
  });

  const corridorHalfY = Math.max(10, Math.min(22, (sectionWidthMm / 304.8) * 1.15));
  const n = Math.max(1, rawLines.length);
  const unlinkedStep = 4.2;

  const tracks = rawLines.map((res, idx) => {
    const src = (sdState.lines || []).find((l) => l.id === res.id) || res;
    const layoutLine = layoutItems.find((l) => l.id === res.id);
    const tier = Number(layoutLine?.tier ?? src.tier ?? 1);
    const elevMm = tierElevationMm(struct, tier);
    const xMm = layoutLine ? numeric(layoutLine.x_mm, 0) : 0;
    const tierOffset = (tier - (numTiers + 1) / 2) * 0.55;
    const linkedY = (xMm / Math.max(600, sectionHalfMm)) * (corridorHalfY * 0.88) + (tierFilter === 'all' ? tierOffset : 0);
    const unlinkedY = (((n - 1) - idx) - (n - 1) / 2) * unlinkedStep;
    const baseY = linked ? linkedY : unlinkedY;
    const dim = res.dimensions || {};
    const W_ft = Math.max(0.5, numeric(dim.W_ft, 2.5));
    const H_ft = Math.max(0, numeric(dim.H_ft, 0));
    const L_req_ft = Number.isFinite(dim.L_req_ft)?Math.max(0,dim.L_req_ft):null;
    const G1_ft = Math.max(0, numeric(dim.G1_ft, 0));
    const G2_ft = Math.max(0, numeric(dim.G2_ft, 0));
    const dirSign = src.loopDir === 'South' ? 1 : -1;
    const apexY = baseY + dirSign * H_ft;
    return {
      id: res.id,
      color: src.color || '#38bdf8',
      sizeNps: src.sizeNps ?? res.NPS,
      service: src.service || '',
      tier,
      elevMm,
      xMm,
      dirSign,
      baseY,
      apexY,
      nestingPosition: res.nestingPosition ?? idx + 1,
      W_ft,
      H_ft,
      geometryUnresolved:!Number.isFinite(dim.H_ft),L_req_ft,
      G1_ft,
      G2_ft,
      isOverridden: Boolean(dim.isOverridden),
      isUnderRequired: Boolean(dim.isUnderRequired),
      status: res.status || 'PASSED',
    };
  });

  const minLoopY = Math.min(-corridorHalfY - 6, ...tracks.flatMap((t) => [t.baseY, t.apexY]));
  const maxLoopY = Math.max(corridorHalfY + 6, ...tracks.flatMap((t) => [t.baseY, t.apexY]));
  const maxHalfW = Math.max(halfAnchor, ...tracks.map((t) => t.W_ft / 2 + t.G1_ft + 4));
  const rawSpanY = Math.max(14, maxLoopY - minLoopY);
  const yScale = Math.max(2.0, Math.min(4.2, (maxHalfW * 0.56) / rawSpanY));
  const padLeft = Math.max(38, maxHalfW * 0.34);
  const padRight = Math.max(24, maxHalfW * 0.18);
  const padTop = Math.max(16, rawSpanY * yScale * 0.18);
  const padBottom = Math.max(15, rawSpanY * yScale * 0.16);
  const minX = -maxHalfW - padLeft;
  const maxX = maxHalfW + padRight;
  const minY = minLoopY * yScale - padTop;
  const maxY = maxLoopY * yScale + padBottom;

  return {
    unit,
    linked,
    tierFilter,
    anchorDistanceFt,
    halfAnchor,
    sectionWidthMm,
    corridorHalfY,
    yScale,
    tracks,
    bounds: {
      minX, maxX, minY, maxY,
      vbX: minX, vbY: minY,
      vbW: maxX - minX, vbH: maxY - minY,
    },
  };
}

export function renderLoopPlanSvg(loopResults, sectionLayout = null, sdState = {}) {
  if (!loopResults?.lines?.length) {
    return '<div class="sd-empty-canvas">No active lines to plot in Loop (Plan View).</div>';
  }
  const scene = buildLoopPlanScene(loopResults, sectionLayout, sdState);
  const b = scene.bounds;
  const u = Math.max(2.0, Math.min(5.2, Math.max(b.vbW * 0.011, b.vbH * 0.024)));
  const selectedId = sdState.selectedLineId ?? null;
  const defs = buildDefs();
  const backdrop = buildBackdrop(scene, u);
  const anchors = buildAnchors(scene, u);
  const byBaseY = [...scene.tracks].sort((a, c) => a.baseY - c.baseY);
  const idSlotY = new Map();
  let lastTagY = -Infinity;
  for (const tr of byBaseY) {
    let ty = tr.baseY * scene.yScale;
    if (ty - lastTagY < u * 1.55) ty = lastTagY + u * 1.55;
    idSlotY.set(tr.id, ty);
    lastTagY = ty;
  }
  const ordered = [...scene.tracks].sort((a, c) => (a.id === selectedId ? 1 : c.id === selectedId ? -1 : c.W_ft - a.W_ft));
  const placedApex = [];
  const placedLegs = [];
  const loopsHtml = ordered.map((t) => buildTrackSvg(t, scene, selectedId, u, placedApex, placedLegs, idSlotY.get(t.id))).join('');
  const aria = `Pipe Rack Loop Plan View (${scene.linked ? 'Linked to Section Y-Z' : 'Unlinked Nesting Stack'})`;
  const svg = `<svg id="sd-loop-plan-svg" class="sd-section-svg" viewBox="${b.vbX} ${b.vbY} ${b.vbW} ${b.vbH}" data-vb-w="${b.vbW}" data-linked="${scene.linked}" role="img" aria-label="${escapeSvgText(aria)}">${defs}${backdrop}${anchors}${loopsHtml}</svg>`;
  if (isUnsafeSvg(svg)) return '<div class="sd-empty-canvas">Unsafe SVG content blocked.</div>';
  return svg;
}

function buildDefs() {
  return `<defs>
    <marker id="sdLpArrEnd" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8"/></marker>
    <marker id="sdLpArrStart" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="0" refY="3" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8"/></marker>
  </defs>`;
}

function buildBackdrop(scene, u) {
  const { bounds: b, halfAnchor, linked, corridorHalfY, yScale, sectionWidthMm, unit } = scene;
  const parts = [];
  const step = scene.anchorDistanceFt > 260 ? 50 : 25;
  for (let gx = Math.ceil(-halfAnchor / step) * step; gx <= halfAnchor; gx += step) {
    const attrs = { x1: gx, y1: b.minY, x2: gx, y2: b.maxY, stroke: gx === 0 ? '#1e293b' : '#0f172a', 'stroke-width': gx === 0 ? 1.4 : 0.8, 'vector-effect': 'non-scaling-stroke' };
    if (gx === 0) attrs['stroke-dasharray'] = '5 4';
    parts.push(svgEl('line', attrs));
  }
  if (linked) {
    const corrScaled = corridorHalfY * yScale;
    const ch = corrScaled * 2;
    parts.push(svgEl('rect', { x: -halfAnchor, y: -corrScaled, width: scene.anchorDistanceFt, height: ch, fill: 'rgba(56,189,248,0.06)', stroke: 'rgba(56,189,248,0.28)', 'stroke-dasharray': '4 3', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
    parts.push(svgEl('line', { x1: -halfAnchor, y1: 0, x2: halfAnchor, y2: 0, stroke: '#1e3a5f', 'stroke-width': 1, 'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke' }));
    parts.push(svgEl('text', { x: -halfAnchor + u * 0.8, y: -corrScaled + u * 1.15, fill: '#38bdf8', 'font-size': u * 0.68, 'font-weight': 700, opacity: 0.85 }, `LINKED SECTION CORRIDOR · WIDTH ${Math.round(sectionWidthMm)} mm`));
  } else {
    parts.push(svgEl('text', { x: -halfAnchor + u * 0.8, y: b.minY + u * 2.4, fill: '#94a3b8', 'font-size': u * 0.68, 'font-weight': 700 }, 'UNLINKED NESTING STACK (ORDERED BY LOOP WEIGHT)'));
  }
  const lenU = getUnitLabel(unit, 'length');
  const spanStr = `Anchor Span = ${displayNumber(unit, 'length', scene.anchorDistanceFt, 1)} ${lenU}`;
  const spanBoxW = Math.max(u * 8, spanStr.length * u * 0.42 + u * 1.2);
  const dimY = b.maxY - u * 1.4;
  parts.push(svgEl('line', { x1: -halfAnchor, y1: dimY, x2: halfAnchor, y2: dimY, stroke: '#38bdf8', 'stroke-width': 1.3, 'vector-effect': 'non-scaling-stroke', 'marker-start': 'url(#sdLpArrStart)', 'marker-end': 'url(#sdLpArrEnd)' }));
  parts.push(svgEl('rect', { x: -spanBoxW / 2, y: dimY - u * 0.85, width: spanBoxW, height: u * 1.35, rx: u * 0.25, fill: '#020617', stroke: '#1e3a5f', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
  parts.push(svgEl('text', { x: 0, y: dimY + u * 0.14, fill: '#38bdf8', 'font-size': u * 0.72, 'font-weight': 700, 'text-anchor': 'middle' }, escapeSvgText(spanStr)));
  parts.push(svgEl('text', { x: 0, y: b.minY + u * 1.15, fill: '#64748b', 'font-size': u * 0.64, 'font-weight': 700, 'text-anchor': 'middle' }, 'NORTH (−Y)  |  CENTERLINE CL (X = 0)  |  SOUTH (+Y)'));
  return parts.join('');
}

function buildAnchors(scene, u) {
  const { halfAnchor, bounds: b } = scene;
  const top = b.minY + u * 1.8;
  const bot = b.maxY - u * 2.2;
  const parts = [];
  [-halfAnchor, halfAnchor].forEach((ax, idx) => {
    const lbl = idx === 0 ? 'ANCHOR A1' : 'ANCHOR A2';
    parts.push(svgEl('line', { x1: ax, y1: top, x2: ax, y2: bot, stroke: '#ef4444', 'stroke-width': 1.8, 'stroke-dasharray': '5 3', opacity: 0.75, 'vector-effect': 'non-scaling-stroke' }));
    parts.push(svgEl('rect', { x: ax - u * 2.4, y: top - u * 0.6, width: u * 4.8, height: u * 1.15, rx: u * 0.2, fill: '#7f1d1d', stroke: '#ef4444', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
    parts.push(svgEl('text', { x: ax, y: top + u * 0.22, fill: '#fecaca', 'font-size': u * 0.66, 'font-weight': 700, 'text-anchor': 'middle' }, lbl));
  });
  return parts.join('');
}

function buildTrackSvg(t, scene, selectedId, u, placedApex, placedLegs, tagY) {
  const { halfAnchor, linked, unit, yScale } = scene;
  const isSel = t.id === selectedId;
  const halfW = t.W_ft / 2;
  const overWide = halfW >= halfAnchor;
  const drawHalfW = Math.min(halfW, halfAnchor);
  const sy = t.baseY * yScale;
  const ay = t.apexY * yScale;
  const tagSlotY = tagY ?? sy;
  const strokeColor = t.geometryUnresolved?'#f59e0b':t.isUnderRequired || overWide ? '#ef4444' : t.color;
  const path = `M ${-halfAnchor} ${sy} L ${-drawHalfW} ${sy} L ${-drawHalfW} ${ay} L ${drawHalfW} ${ay} L ${drawHalfW} ${sy} L ${halfAnchor} ${sy}`;
  const parts = [];

  if (isSel) {
    parts.push(svgEl('path', { d: path, fill: 'none', stroke: '#facc15', 'stroke-width': 7, opacity: 0.28, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  }
  const pathAttrs = {
    d: path,
    fill: 'none',
    stroke: strokeColor,
    'stroke-width': isSel ? 3.2 : 2.1,
    'stroke-linejoin': 'round',
    'vector-effect': 'non-scaling-stroke',
  };
  if (t.isUnderRequired||t.geometryUnresolved) pathAttrs['stroke-dasharray'] = '6 3';
  parts.push(svgEl('path', pathAttrs));

  [-halfAnchor, halfAnchor].forEach((ax) => {
    parts.push(svgEl('circle', { cx: ax, cy: sy, r: u * 0.34, fill: '#ef4444', stroke: '#020617', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
  });

  [-1, 1].forEach((side) => {
    const gx = side * (halfW + t.G1_ft);
    if (Math.abs(gx) <= halfAnchor) {
      parts.push(svgEl('line', { x1: gx, y1: sy - u * 0.65, x2: gx, y2: sy + u * 0.65, stroke: '#f59e0b', 'stroke-width': 1.8, 'vector-effect': 'non-scaling-stroke' }));
      parts.push(svgEl('rect', { x: gx - u * 0.35, y: sy - u * 0.35, width: u * 0.7, height: u * 0.7, fill: '#f59e0b', opacity: 0.25, stroke: '#f59e0b', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
      if (side === -1) {
        parts.push(svgEl('text', { x: gx, y: sy - u * 0.85, fill: '#fbbf24', 'font-size': u * 0.56, 'font-weight': 700, 'text-anchor': 'middle' }, 'G1'));
      }
    }
  });

  const tagParts = [t.id, `${t.sizeNps}"`];
  tagParts.push(linked ? `T${t.tier} X=${Math.round(t.xMm)}` : `#${t.nestingPosition}`);
  const idLabel = tagParts.join(' · ');
  const idW = Math.max(u * 5.6, idLabel.length * u * 0.4 + u * 0.9);
  const tagLeft = -halfAnchor - idW - u * 1.4;
  parts.push(svgEl('path', { d: `M ${-halfAnchor} ${sy} L ${-halfAnchor - u * 0.7} ${sy} L ${-halfAnchor - u * 1.4} ${tagSlotY}`, fill: 'none', stroke: strokeColor, 'stroke-width': 1, opacity: 0.55, 'vector-effect': 'non-scaling-stroke' }));
  parts.push(svgEl('rect', { x: tagLeft, y: tagSlotY - u * 0.66, width: idW, height: u * 1.3, rx: u * 0.24, fill: isSel ? '#1e3a5f' : '#0f172a', stroke: isSel ? '#facc15' : strokeColor, 'stroke-width': 1.1, 'vector-effect': 'non-scaling-stroke' }));
  parts.push(svgEl('text', { x: tagLeft + idW / 2, y: tagSlotY + u * 0.2, fill: isSel ? '#fef08a' : '#e2e8f0', 'font-size': u * 0.6, 'font-weight': 700, 'text-anchor': 'middle' }, escapeSvgText(idLabel)));

  const lenU = getUnitLabel(unit, 'length');
  const wStr = `${t.id} ${t.geometryUnresolved?'Loop leg unavailable · ':''}W=${displayNumber(unit, 'length', t.W_ft, 2)}${lenU}${t.isOverridden ? '*' : ''}`;
  let wY = ay + t.dirSign * u * 1.1;
  while (placedApex.some((p) => Math.abs(p - wY) < u * 1.45)) wY += t.dirSign * u * 1.48;
  placedApex.push(wY);
  const wBoxW = Math.max(u * 5.4, wStr.length * u * 0.4 + u * 0.9);
  parts.push(`<g class="sd-loop-dim-pill" data-loop-edit-id="${escapeSvgText(t.id)}" data-loop-edit-dim="W_ft" style="cursor:pointer">
    ${svgEl('rect', { x: -wBoxW / 2, y: wY - u * 0.68, width: wBoxW, height: u * 1.3, rx: u * 0.24, fill: t.isUnderRequired ? '#7f1d1d' : (isSel ? '#1e3a5f' : '#0b1526'), stroke: t.isUnderRequired ? '#ef4444' : strokeColor, 'stroke-width': 1.1, 'vector-effect': 'non-scaling-stroke' })}
    ${svgEl('text', { x: 0, y: wY + u * 0.2, fill: t.isUnderRequired ? '#fecaca' : '#e2e8f0', 'font-size': u * 0.6, 'font-weight': 700, 'text-anchor': 'middle' }, escapeSvgText(wStr))}
  </g>`);

  if (t.H_ft > 0.1) {
    const hStr = `Y leg ${displayNumber(unit, 'length', t.H_ft, 2)}${lenU}${t.isUnderRequired ? '!' : ''}`;
    let hY = (sy + ay) / 2;
    let hX = drawHalfW + u * 3.1;
    while (placedLegs.some((p) => Math.abs(p.y - hY) < u * 1.45 && Math.abs(p.x - hX) < u * 5.0)) {
      hX += u * 3.8;
    }
    placedLegs.push({ x: hX, y: hY });
    const hBoxW = Math.max(u * 4.4, hStr.length * u * 0.4 + u * 0.8);
    parts.push(`<g class="sd-loop-dim-pill" data-loop-edit-id="${escapeSvgText(t.id)}" data-loop-edit-dim="H_ft" style="cursor:pointer">
      ${svgEl('rect', { x: hX - hBoxW / 2, y: hY - u * 0.65, width: hBoxW, height: u * 1.26, rx: u * 0.24, fill: t.isUnderRequired ? '#7f1d1d' : '#0f172a', stroke: t.isUnderRequired ? '#ef4444' : '#334155', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' })}
      ${svgEl('text', { x: hX, y: hY + u * 0.2, fill: t.isUnderRequired ? '#fecaca' : '#cbd5e1', 'font-size': u * 0.58, 'font-weight': 700, 'text-anchor': 'middle' }, escapeSvgText(hStr))}
    </g>`);
  }

  const tip = `${t.id}: ${t.sizeNps}" ${t.service} | Tier ${t.tier} (+${(t.elevMm / 1000).toFixed(2)}m) | X=${Math.round(t.xMm)}mm | W=${displayNumber(unit, 'length', t.W_ft, 2)}${lenU} · Loop leg (Y) ${t.geometryUnresolved?'unavailable':displayNumber(unit, 'length', t.H_ft, 2)+lenU} Lreq=${displayNumber(unit, 'length', t.L_req_ft, 2)}${lenU} G1=${displayNumber(unit, 'length', t.G1_ft, 2)}${lenU} G2=${displayNumber(unit, 'length', t.G2_ft, 2)}${lenU}`;
  return `<g class="sd-loop-track" data-loop-line-id="${escapeSvgText(t.id)}" style="cursor:pointer"><title>${escapeSvgText(tip)}</title>${parts.join('')}</g>`;
}
