import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { numeric } from './units.js';
import { renderRackSectionCuts } from './rackRouteSection.js';
import { tierElevationMm } from '../../../src/engine/rack/tierElevation.js';
import { rackPipeBearing } from '../../../src/engine/rack/pipeBearing.js';
import { blankSpacingValue } from '../../../src/engine/rack/spacingRules.js';
import { renderPipeSectionProfile } from './pipeSectionProfile.js';
import { renderSectionHardware } from './stationHardwareDrawing.js';
import { drawSectionCantilevers, sectionCantilevers } from './cantileverDrawing.js';
import { outboardLine } from '../../../src/engine/rack/rackColumnWidth.js';

export function computeSectionBounds(sectionLayout = {}, structuralSettings = {}) {
  const tiers = sectionLayout.tiers || {};
  const tierNums = Object.keys(tiers).map(Number).filter(Number.isFinite);
  const maxTier = Math.max(1, ...tierNums, Number(structuralSettings.numTiers || 1));
  const tierDiff = numeric(structuralSettings.tierDiff_mm, 3000);
  const elevs = [];
  for (let t = 1; t <= maxTier; t += 1) {
    elevs.push(tierElevationMm(structuralSettings, t));
  }
  const maxTierY = Math.max(4600, ...elevs);
  const widthMm = Math.max(1, numeric(sectionLayout.width_mm ?? 5000, 5000));
  const cantileverMm = Math.max(widthMm, numeric(sectionLayout.cantilever_mm, widthMm));
  const topY = maxTierY + Math.max(2200, tierDiff * 0.75);
  const bottomY = Math.min(-1150, ...elevs.map(elevation => elevation - 800));
  const approxSpan = Math.max(cantileverMm, topY - bottomY);
  const padLeft = Math.max(1800, cantileverMm * 0.28, approxSpan * 0.16);
  const padRight = Math.max(900, cantileverMm * 0.16, approxSpan * 0.08);
  const minX = -cantileverMm / 2 - padLeft;
  const maxX = cantileverMm / 2 + padRight;
  return {
    minX, maxX, topY, bottomY,
    vbX: minX, vbY: -topY, vbW: maxX - minX, vbH: topY - bottomY,
    widthMm, cantileverMm, maxTier, maxTierY, tierDiff, elevs,
  };
}

export function renderSectionSvg(sectionLayout, structuralSettings = {}, options = {}) {
  if (!sectionLayout) {
    return '<div class="sd-empty-canvas">Set finite rack spacing margin (&ge; 0 mm) to render Section View.</div>';
  }
  const bay = options.loopBay;
  const b = computeSectionBounds(bay ? { ...sectionLayout, width_mm: bay.widthMm, cantilever_mm: bay.widthMm } : sectionLayout, structuralSettings);
  const route = Array.isArray(options.routeCuts), layout = sectionLayout.layout || [];
  const arms = sectionCantilevers(options.cantileverSupports?.brackets, route ? options.stationMm : null);
  for (const row of arms) {
    b.minX = Math.min(b.minX, row.tipYmm - 1100);
    b.maxX = Math.max(b.maxX, row.tipYmm + 1100);
    b.topY = Math.max(b.topY, row.beamTopMm + 1400);
  }
  if (!route) for (const pipe of layout.filter(outboardLine)) {
    b.minX = Math.min(b.minX, pipe.x_mm - 1100);
    b.maxX = Math.max(b.maxX, pipe.x_mm + 1100);
  }
  if (bay) b.topY = Math.max(b.topY, bay.topElevationMm + 700);
  for (const cut of options.routeCuts ?? []) {
    for (const [y, z] of cut.points.concat(cut.spans.flat())) {
      b.minX = Math.min(b.minX, y - 3000);
      b.maxX = Math.max(b.maxX, y + 1000);
      b.topY = Math.max(b.topY, z + 1000);
      b.bottomY = Math.min(b.bottomY, z - 800);
    }
  }
  Object.assign(b, { vbX: b.minX, vbY: -b.topY, vbW: b.maxX - b.minX, vbH: b.topY - b.bottomY });
  const u = Math.max(110, Math.min(260, Math.round(Math.max(b.vbW * 0.016, b.vbH * 0.018))));
  const selectedId = options.selectedLineId ?? null;
  const defs = buildDefs();
  const grid = buildGrid(b, u);
  const frame = buildSteelFrame(b, u, route, route && !options.routeSupport);
  const steel = drawSectionCantilevers(arms, route, u, 200);
  const bayTop = bay ? svgEl('line', { x1: -bay.widthMm / 2, x2: bay.widthMm / 2, y1: -bay.topElevationMm, y2: -bay.topElevationMm, stroke: '#a5b4fc', 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke', 'data-sd-loop-bay-top-mm': bay.topElevationMm }, svgEl('title', {}, 'Loop bay top clearance limit')) : '';
  const bearings = new Map((options.cantileverSupports?.connections ?? []).map(item => [item.lineId, item]));
  const items = layout.map(item => item.isFutureSlot ? buildFutureSlot(item, u) : route ? '' : buildPipeCrossSection(item, selectedId, u, bearings.get(item.id))).join('')
    + (route ? renderSectionHardware(options.hardware, options.stationMm) + renderRackSectionCuts(options.routeCuts, selectedId, Math.max(u, b.vbH * 0.028)) : '');
  const measure = buildMeasureOverlay(options.measurePts, u);
  const overlays = `<g id="sd-drag-overlay"></g><g id="sd-measure-overlay">${measure}</g>`;
  const svg = `<svg id="sd-section-svg" class="sd-section-svg" viewBox="${b.vbX} ${b.vbY} ${b.vbW} ${b.vbH}" preserveAspectRatio="xMidYMid meet" data-vb-w="${b.vbW}" data-section-width-mm="${b.widthMm}" role="group" aria-label="${route ? 'Centerlines at the rack Y-Z route section' : 'Pipe Rack Y-Z Section View'}">${defs}${grid}${frame}${bayTop}${steel}${items}${overlays}</svg>`;
  if (isUnsafeSvg(svg)) return '<div class="sd-empty-canvas">Unsafe SVG content blocked.</div>';
  return svg;
}

function buildDefs() {
  return `<defs>
    <marker id="sdArrEnd" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8"/></marker>
    <marker id="sdArrStart" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="0" refY="3" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8"/></marker>
    <marker id="sdWarnEnd" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#ef4444"/></marker>
    <marker id="sdWarnStart" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="0" refY="3" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 Z" fill="#ef4444"/></marker>
    <marker id="sdMsrEnd" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 Z" fill="#f59e0b"/></marker>
    <marker id="sdMsrStart" markerUnits="strokeWidth" markerWidth="6" markerHeight="6" refX="0" refY="3" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 Z" fill="#f59e0b"/></marker>
  </defs>`;
}

function buildGrid(b, u) {
  const step = Math.max(1000, Math.ceil(Math.max(b.vbW, b.vbH) / 80000) * 1000);
  const lines = [];
  const startX = Math.floor(b.minX / step) * step;
  for (let x = startX; x <= b.maxX; x += step) {
    lines.push(svgEl('line', { x1: x, y1: -b.topY, x2: x, y2: -b.bottomY, stroke: x === 0 ? '#1e3a5f' : '#0f1d32', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', ...(x === 0 ? { 'stroke-dasharray': '8 6' } : {}) }));
  }
  for (let y = Math.ceil(b.bottomY / step) * step; y <= b.topY; y += step) {
    lines.push(svgEl('line', { x1: b.minX, y1: -y, x2: b.maxX, y2: -y, stroke: '#0f1d32', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }));
  }
  const cl = svgEl('text', { x: 0, y: -(b.topY - u * 0.9), fill: '#64748b', 'font-size': Math.round(u * 0.75), 'font-weight': 700, 'text-anchor': 'middle' }, 'CL (Y=0)');
  return `<g class="sd-grid">${lines.join('')}${cl}</g>`;
}

function buildSteelFrame(b, u, route, reference) {
  const colW = 180;
  const beamH = 180;
  const halfW = b.widthMm / 2;
  const halfCant = b.cantileverMm / 2;
  const footer = svgEl('rect', { x: -halfCant - 250, y: 0, width: b.cantileverMm + 500, height: 220, rx: 16, fill: '#1e293b', stroke: '#334155', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' });
  const gradeLbl = svgEl('text', { x: halfCant + 220, y: -u * 0.5, fill: '#64748b', 'font-size': Math.round(u * 0.78), 'text-anchor': 'end' }, 'EL +0.000 m');
  const colLeft = svgEl('rect', { x: -halfW - colW / 2, y: -b.maxTierY - 220, width: colW, height: b.maxTierY + 220, fill: '#334155', stroke: '#64748b', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke', 'data-column-center-y-mm': -halfW });
  const colRight = svgEl('rect', { x: halfW - colW / 2, y: -b.maxTierY - 220, width: colW, height: b.maxTierY + 220, fill: '#334155', stroke: '#64748b', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke', 'data-column-center-y-mm': halfW });

  const tierBeams = [], tierTags = [];
  for (let t = 1; t <= b.maxTier; t += 1) {
    const yMm = b.elevs[t - 1];
    const sy = -yMm;
    tierBeams.push(svgEl('rect', { x: -halfCant - 120, y: sy, width: b.cantileverMm + 240, height: beamH, fill: '#475569', stroke: '#94a3b8', 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke', 'data-tier-beam-top-mm': yMm }));
    const tagW = u * 8.2;
    const tagH = u * 1.9;
    const tagX = route ? b.minX + u * 0.2 : -halfW - colW / 2 - tagW - u * 0.9;
    tierTags.push(
      `<g class="sd-tier-tag" data-tier-tag="${t}" style="cursor:pointer">` +
      svgEl('rect', { x: tagX, y: sy - tagH / 2, width: tagW, height: tagH, rx: Math.round(u * 0.35), fill: '#0f172a', stroke: '#334155', 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' }) +
      svgEl('text', { x: tagX + tagW / 2, y: sy + u * 0.32, fill: '#38bdf8', 'font-size': Math.round(u * 0.9), 'font-weight': 700, 'text-anchor': 'middle' }, `T${t} ${yMm >= 0 ? '+' : ''}${(yMm / 1000).toFixed(3)} m`) +
      '</g>',
    );
  }

  const dimY = 620;
  const widthDim = [
    svgEl('line', { x1: -halfW, y1: 220, x2: -halfW, y2: dimY + 140, stroke: '#38bdf8', 'stroke-width': 1, 'stroke-dasharray': '4 4', 'vector-effect': 'non-scaling-stroke' }),
    svgEl('line', { x1: halfW, y1: 220, x2: halfW, y2: dimY + 140, stroke: '#38bdf8', 'stroke-width': 1, 'stroke-dasharray': '4 4', 'vector-effect': 'non-scaling-stroke' }),
    svgEl('line', { x1: -halfW, y1: dimY, x2: halfW, y2: dimY, stroke: '#38bdf8', 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke', 'marker-start': 'url(#sdArrStart)', 'marker-end': 'url(#sdArrEnd)' }),
    svgEl('text', { x: 0, y: dimY + u * 1.45, fill: '#93c5fd', 'font-size': Math.round(u * 0.95), 'font-weight': 700, 'text-anchor': 'middle' }, `Column C/C Width: ${Math.round(b.widthMm)} mm`),
  ].join('');

  const frame = svgEl('g', { 'data-sd-section-reference': String(reference), ...(reference ? { 'stroke-dasharray': '5 4', 'fill-opacity': 0.12 } : {}) }, footer + colLeft + colRight + tierBeams.join(''));
  return `<g class="sd-steel-frame">${frame}${gradeLbl}${tierTags.join('')}${widthDim}</g>`;
}

function buildFutureSlot(slot, u) {
  const w = Math.max(150, numeric(slot.gapWidth_mm, 400));
  const h = 620;
  const x = numeric(slot.x_mm, 0) - w / 2;
  const y = -numeric(slot.y_mm, 4600) - h;
  const fs = Math.max(55, Math.min(Math.round(u * 0.65), Math.round(w * 0.22)));
  return `<g class="sd-future-slot">` +
    svgEl('rect', { x, y, width: w, height: h, fill: 'rgba(59,130,246,0.12)', stroke: '#3b82f6', 'stroke-width': 1.5, 'stroke-dasharray': '6 5', 'vector-effect': 'non-scaling-stroke' }) +
    svgEl('text', { x: numeric(slot.x_mm, 0), y: y + h / 2 - fs * 0.25, fill: '#60a5fa', 'font-size': fs, 'font-weight': 700, 'text-anchor': 'middle' }, 'FUTURE') +
    svgEl('text', { x: numeric(slot.x_mm, 0), y: y + h / 2 + fs * 1.1, fill: '#93c5fd', 'font-size': fs, 'text-anchor': 'middle' }, `${Math.round(w)}mm`) +
    '</g>';
}

function buildPipeCrossSection(line, selectedId, u, support) {
  const x = numeric(line.x_mm, 0);
  const beamTopY = support?.beamTopMm ?? numeric(line.y_mm, 4600);
  const od = numeric(line.odMm ?? numeric(line.OD_in, 8) * 25.4);
  const r = od / 2;
  const bearing = rackPipeBearing(beamTopY, od, line.insulationThk);
  const { insulationMm: ins, outsideRadiusMm: totalR, centerMm: centerY } = bearing;
  const flgR = line.hasFlange !== false ? Math.max(0, numeric(line.flgRad_in, 0) * 25.4) : 0;
  const cy = -centerY;
  const color = line.color || '#38bdf8';
  const isSel = selectedId === line.id;
  const envR = Math.max(totalR, flgR);
  const parts = [renderPipeSectionProfile({ y: x, centerMm: centerY, beamTopMm: outboardLine(line) && !support ? null : beamTopY,
    odMm: od, wallMm: line.wallMm ?? od * 0.1, insulationMm: ins, color, selected: isSel })];
  if (flgR > totalR) {
    const y = cy - totalR - u * 0.28;
    parts.push(svgEl('line', { x1: x - flgR, x2: x + flgR, y1: y, y2: y, stroke: '#cbd5e1', 'stroke-width': 1.2, 'stroke-dasharray': '5 4', 'vector-effect': 'non-scaling-stroke', 'data-section-flange-od-mm': 2 * flgR }, svgEl('title', {}, `Flange OD ${(2 * flgR).toFixed(1)} mm`)));
  }
  const badgeY = cy - envR - u * 0.45;
  const badgeFs = Math.min(150, Math.round(u * 0.72));
  const badgeW = Math.max(150, String(line.id).length * badgeFs * 0.85 + 60);
  const badgeH = badgeFs * 1.45;
  parts.push(svgEl('rect', { x: x - badgeW / 2, y: badgeY - badgeH, width: badgeW, height: badgeH, rx: 32, fill: isSel ? '#1e3a5f' : 'rgba(15,23,42,0.88)', stroke: isSel ? '#facc15' : color, 'stroke-width': 1.2, 'vector-effect': 'non-scaling-stroke' }));
  parts.push(svgEl('text', { x, y: badgeY - badgeFs * 0.32, fill: isSel ? '#fef08a' : '#e2e8f0', 'font-size': badgeFs, 'font-weight': 700, 'text-anchor': 'middle' }, escapeSvgText(line.id)));
  const guide = blankSpacingValue(line.guide_mm) ? 'inherited' : line.guide_mm + ' mm';
  const title = `${line.id} · ${line.sizeNps}" ${line.service || ''} · OD ${Math.round(od)} mm · Insulation ${line.insulationThk === null ? 'unavailable' : ins + ' mm'} · Guide clearance ${guide} · Y ${Math.round(x)} mm`;
  const drag = line.physicalRoute ? '' : `data-pipe-drag-id="${escapeSvgText(line.id)}" style="cursor:ew-resize"`;
  return `<g class="sd-pipe-node" ${drag} data-pipe-tier="${line.tier}" data-pipe-x="${x}" data-pipe-y="${centerY}" data-pipe-r="${r}"><title>${escapeSvgText(title)}</title>${parts.join('')}</g>`;
}

function buildMeasureOverlay(pts, u) {
  if (!Array.isArray(pts) || pts.length === 0) return '';
  if (pts.length === 1) {
    return svgEl('circle', { cx: pts[0].x_mm, cy: -pts[0].y_mm, r: Math.round(u * 0.45), fill: '#f59e0b' });
  }
  const [a, b] = pts;
  const y = -a.y_mm;
  const dist = Math.abs(b.x_mm - a.x_mm);
  const midX = (a.x_mm + b.x_mm) / 2;
  return [
    svgEl('line', { x1: a.x_mm, y1: y, x2: b.x_mm, y2: y, stroke: '#f59e0b', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', 'marker-start': 'url(#sdMsrStart)', 'marker-end': 'url(#sdMsrEnd)' }),
    svgEl('line', { x1: a.x_mm, y1: y - 160, x2: a.x_mm, y2: y + 160, stroke: '#f59e0b', 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke' }),
    svgEl('line', { x1: b.x_mm, y1: y - 160, x2: b.x_mm, y2: y + 160, stroke: '#f59e0b', 'stroke-width': 1.4, 'vector-effect': 'non-scaling-stroke' }),
    svgEl('rect', { x: midX - u * 2.8, y: y - u * 1.9, width: u * 5.6, height: u * 1.4, rx: Math.round(u * 0.25), fill: '#f59e0b' }),
    svgEl('text', { x: midX, y: y - u * 0.9, fill: '#020617', 'font-size': Math.round(u * 0.85), 'font-weight': 800, 'text-anchor': 'middle' }, `${dist.toFixed(0)} mm`),
  ].join('');
}
