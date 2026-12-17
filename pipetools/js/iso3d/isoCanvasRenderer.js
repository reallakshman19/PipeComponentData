/** Pure-math 3D isometric SVG canvas renderer (#iso3d-svg). */

import { createCameraBasis, projectIsoPoint } from '../../../src/iso3d/isoCamera.js';
import { computeNtsLegMm, computeNtsNodePositions } from '../../../src/iso3d/isoNtsLayout.js';
import { renderIsoOverlayDefs, renderIsoResultsOverlaySvgs } from './isoOverlaySvg.js';

const DEFAULT_VIEW = { width: 640, height: 520 };
const AXIS_COLORS = { X: '#e11d48', Y: '#059669', Z: '#0284c7' };

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function getIsoCanvasViewport(svgHost) {
  const rect = svgHost?.getBoundingClientRect?.();
  if (!rect || rect.width < 40 || rect.height < 40) return DEFAULT_VIEW;
  return { width: Math.max(300, Math.round(rect.width)), height: Math.max(220, Math.round(rect.height)) };
}

function stressColor(ratio, stressMPa, hasSpecs, heatmapOn) {
  if (!hasSpecs) return 'var(--iso-warn, #f59e0b)';
  if (!heatmapOn || (ratio == null && stressMPa == null)) return 'var(--iso-pipe, #38bdf8)';
  const r = ratio ?? (stressMPa / 137.9);
  if (r > 1) return '#f43f5e';
  if (r > 0.75) return 'var(--iso-warn, #f59e0b)';
  if (r > 0.4) return '#10b981';
  return '#0ea5e9';
}

function renderGrid(camera, basis, view, nodes) {
  let minX = -1000, maxX = 4000, minY = -1000, maxY = 4000;
  for (const n of nodes) {
    minX = Math.min(minX, Math.floor((n.x - 1500) / 1000) * 1000);
    maxX = Math.max(maxX, Math.ceil((n.x + 1500) / 1000) * 1000);
    minY = Math.min(minY, Math.floor((n.y - 1500) / 1000) * 1000);
    maxY = Math.max(maxY, Math.ceil((n.y + 1500) / 1000) * 1000);
  }
  const step = Math.max(maxX - minX, maxY - minY) > 14000 ? 2000 : 1000;
  const line = (p1, p2) => {
    const a = projectIsoPoint(p1, { ...camera, basis }, view), b = projectIsoPoint(p2, { ...camera, basis }, view);
    return `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="var(--iso-grid-line, rgba(148,163,184,0.16))" stroke-width="1"/>`;
  };
  const lines = [];
  for (let x = minX; x <= maxX; x += step) lines.push(line([x, minY, 0], [x, maxY, 0]));
  for (let y = minY; y <= maxY; y += step) lines.push(line([minX, y, 0], [maxX, y, 0]));
  return `<g class="iso-grid">${lines.join('')}</g>`;
}

function renderTriad(basis, view) {
  const narrow = view.width < 600;
  const ox = narrow ? 28 : 36;
  const oy = view.height - (narrow ? 62 : 34);
  const len = narrow ? 18 : 22;
  const axes = [['X', [1, 0, 0]], ['Y', [0, 1, 0]], ['Z', [0, 0, 1]]];
  return `<g class="iso-triad" aria-hidden="true">${axes.map(([label, v]) => {
    const dx = (v[0] * basis.right[0] + v[1] * basis.right[1] + v[2] * basis.right[2]) * len;
    const dy = -(v[0] * basis.up[0] + v[1] * basis.up[1] + v[2] * basis.up[2]) * len;
    const ex = (ox + dx).toFixed(1), ey = (oy + dy).toFixed(1);
    const col = AXIS_COLORS[label];
    return `<line x1="${ox}" y1="${oy}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="2.5" stroke-linecap="round"/><text class="iso-svg-label" x="${(ox + dx * 1.45).toFixed(1)}" y="${(oy + dy * 1.45).toFixed(1)}" fill="${col}" font-size="12" font-weight="800" text-anchor="middle" dominant-baseline="central">${label}</text>`;
  }).join('')}</g>`;
}

function componentGlyphSvg(seg, p1, p2, w, color) {
  const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
  const dx = p2.x - p1.x, dy = p2.y - p1.y;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const t = String(seg.type ?? 'PIPE').toUpperCase();

  if (t === 'VALVE') {
    const s = Math.max(8, w * 0.9);
    return `<polygon points="${mx - ux * s + nx * s},${my - uy * s + ny * s} ${mx - ux * s - nx * s},${my - uy * s - ny * s} ${mx + ux * s + nx * s},${my + uy * s + ny * s} ${mx + ux * s - nx * s},${my + uy * s - ny * s}" fill="var(--canvas-bg)" stroke="${color}" stroke-width="2"/><line x1="${mx}" y1="${my}" x2="${mx + nx * s * 1.4}" y2="${my + ny * s * 1.4}" stroke="${color}" stroke-width="2"/><line x1="${mx + nx * s * 1.4 - ux * 6}" y1="${my + ny * s * 1.4 - uy * 6}" x2="${mx + nx * s * 1.4 + ux * 6}" y2="${my + ny * s * 1.4 + uy * 6}" stroke="${color}" stroke-width="2.5"/>`;
  }
  if (t === 'FLANGE') {
    const f = Math.max(7, w * 0.85);
    return `<line x1="${mx - ux * 3 + nx * f}" y1="${my - uy * 3 + ny * f}" x2="${mx - ux * 3 - nx * f}" y2="${my - uy * 3 - ny * f}" stroke="${color}" stroke-width="2.5"/><line x1="${mx + ux * 3 + nx * f}" y1="${my + uy * 3 + ny * f}" x2="${mx + ux * 3 - nx * f}" y2="${my + uy * 3 - ny * f}" stroke="${color}" stroke-width="2.5"/>`;
  }
  if (t === 'REDUCER') {
    const r1 = w * 0.65, r2 = Math.max(3, w * (seg.meta?.outletOdMm && seg.diameter ? (seg.meta.outletOdMm / seg.diameter) * 0.65 : 0.35));
    return `<polygon points="${p1.x + nx * r1},${p1.y + ny * r1} ${p1.x - nx * r1},${p1.y - ny * r1} ${p2.x - nx * r2},${p2.y - ny * r2} ${p2.x + nx * r2},${p2.y + ny * r2}" fill="${color}" fill-opacity="0.35" stroke="${color}" stroke-width="2"/>`;
  }
  if (t === 'TEE' || t === 'OLET' || t === 'ELBOW') {
    return `<circle cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${Math.max(5, w * 0.65).toFixed(1)}" fill="none" stroke="${color}" stroke-width="2"/>`;
  }
  return '';
}

function supportGlyphSvg(node, pt) {
  const r = String(node.restraint ?? 'FREE').toUpperCase();
  const preset = node.meta?.isoSupport?.preset ?? (r !== 'FREE' ? r : null);
  if (!preset || preset === 'FREE') return '';
  const x = pt.x, y = pt.y;
  const tag = node.meta?.isoSupport?.tag ?? r;
  let mark = '';
  const supCol = 'var(--iso-warn, #f59e0b)';
  if (preset === 'ANCHOR' || preset === 'PIN') {
    mark = `<polygon points="${x},${y + 4} ${x - 9},${y + 19} ${x + 9},${y + 19}" fill="${supCol}" fill-opacity="0.35" stroke="${supCol}" stroke-width="2"/><line x1="${x - 11}" y1="${y + 21}" x2="${x + 11}" y2="${y + 21}" stroke="${supCol}" stroke-width="2"/>`;
  } else if (preset === 'FRICTION_SHOE' || preset === 'VERTICAL') {
    const col = preset === 'FRICTION_SHOE' ? '#f43f5e' : '#059669';
    mark = `<rect x="${x - 8}" y="${y + 4}" width="16" height="7" rx="1" fill="${col}" fill-opacity="0.3" stroke="${col}" stroke-width="1.8"/><line x1="${x - 10}" y1="${y + 13}" x2="${x + 10}" y2="${y + 13}" stroke="${col}" stroke-width="2"/>`;
  } else if (preset.startsWith('GUIDE') || preset.startsWith('STOP') || preset === 'SPRING') {
    mark = `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" rx="3" fill="none" stroke="var(--blue)" stroke-width="1.8" stroke-dasharray="3 2"/>`;
  }
  return `<g class="iso-support-glyph" data-node-support="${esc(node.id)}">${mark}<text class="iso-svg-label" x="${x.toFixed(1)}" y="${(y + 34).toFixed(1)}" fill="${supCol}" font-size="12" font-weight="700" text-anchor="middle">${esc(tag)}</text></g>`;
}

/** Render interactive 3D Isometric SVG canvas and return projected screen geometry for hit testing. */
export function renderIsoCanvasSvg(svgHost, isoState) {
  if (!svgHost || !isoState?.doc) return { nodeProj: new Map(), segProj: [], view: DEFAULT_VIEW };
  const view = getIsoCanvasViewport(svgHost);
  const { doc, camera, overlay, job, livePreview, dragPreview } = isoState;
  const basis = createCameraBasis(camera);
  const cam = { ...camera, basis };
  const renderNodes = overlay.nts ? computeNtsNodePositions(doc) : doc.nodes;
  svgHost._isoRenderNodes = renderNodes;
  const realMap = new Map(doc.nodes.map((n) => [n.id, n]));
  const rMap = new Map(renderNodes.map((n) => [n.id, n]));
  const deg = new Map();
  for (const s of doc.segments) { deg.set(s.startNodeId, (deg.get(s.startNodeId) ?? 0) + 1); deg.set(s.endNodeId, (deg.get(s.endNodeId) ?? 0) + 1); }

  const nodeProj = new Map();
  for (const n of renderNodes) nodeProj.set(n.id, projectIsoPoint([n.x, n.y, n.z], cam, view));

  const solveRes = job?.result?.ok ? job.result : livePreview;
  const segDrawables = [];
  const segProj = [];

  const segLabels = [];
  for (const seg of doc.segments) {
    const a = nodeProj.get(seg.startNodeId), b = nodeProj.get(seg.endNodeId);
    if (!a || !b) continue;
    const rn1 = realMap.get(seg.startNodeId), rn2 = realMap.get(seg.endNodeId);
    const realLen = rn1 && rn2 ? Math.hypot(rn2.x - rn1.x, rn2.y - rn1.y, rn2.z - rn1.z) : 0;
    const lenTag = overlay.nts && realLen > 1 ? `·${realLen >= 1000 ? `${+(realLen / 1000).toFixed(1)}m` : `${Math.round(realLen)}`}` : '';
    const st = solveRes?.elementStresses?.[seg.id];
    const hasSpecs = seg.diameter > 0 && seg.thickness > 0;
    const color = stressColor(st?.ratio, st?.stressMPa, hasSpecs, overlay.heatmap);
    const widthPx = hasSpecs ? Math.max(5, Math.min(18, seg.diameter / 22)) : 5;
    const isSel = doc.selectedSegmentId === seg.id;
    const depth = (a.depth + b.depth) / 2;

    segProj.push({ id: seg.id, a, b, seg });
    segDrawables.push({
      depth,
      svg: `<g class="iso-seg ${isSel ? 'is-selected' : ''}" data-seg-id="${esc(seg.id)}">
        ${isSel ? `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="var(--text)" stroke-width="${(widthPx + 6).toFixed(1)}" stroke-opacity="0.35" stroke-linecap="round"/>` : ''}
        <line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${color}" stroke-width="${widthPx.toFixed(1)}" ${hasSpecs ? '' : 'stroke-dasharray="7 4"'} stroke-linecap="round"/>
        ${componentGlyphSvg(seg, a, b, widthPx, color)}
      </g>`,
    });
    if (overlay.labels) segLabels.push(`<text class="iso-svg-label" x="${((a.x + b.x) / 2).toFixed(1)}" y="${((a.y + b.y) / 2 - widthPx / 2 - 8).toFixed(1)}" fill="currentColor" font-size="12" font-weight="700" text-anchor="middle">${esc(seg.id)}${lenTag}${hasSpecs ? '' : ' ⚠'}</text>`);
  }
  segDrawables.sort((x, y) => x.depth - y.depth);

  const baseOpacity = overlay.displaced && solveRes?.ok && Object.keys(solveRes.nodeDisplacements ?? {}).length ? '0.32' : '1';
  const { worldOverlaySvg, hudOverlaySvg } = renderIsoResultsOverlaySvgs(doc, nodeProj, cam, view, overlay, solveRes, renderNodes);

  const nodesSvg = [...renderNodes]
    .sort((x, y) => (nodeProj.get(x.id)?.depth ?? 0) - (nodeProj.get(y.id)?.depth ?? 0))
    .map((n) => {
      const p = nodeProj.get(n.id), active = doc.activeNodeId === n.id, selected = doc.selectedNodeId === n.id, isTee = (deg.get(n.id) ?? 0) >= 3;
      return `<g class="iso-node" data-node-id="${esc(n.id)}">
        ${supportGlyphSvg(n, p)}
        ${isTee ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="10.5" fill="none" stroke="var(--iso-warn, #f59e0b)" stroke-width="1.6" stroke-dasharray="3 2"/>` : ''}
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${active ? 7 : 5.5}" fill="${active ? '#38bdf8' : selected ? '#f59e0b' : '#cbd5e1'}" stroke="#0f172a" stroke-width="2"/>
        ${overlay.labels ? `<text class="iso-svg-label" x="${(p.x + 10).toFixed(1)}" y="${(p.y - 9).toFixed(1)}" fill="currentColor" font-size="12" font-weight="700">${esc(n.id)}${isTee ? ' (T)' : ''}</text>` : ''}
      </g>`;
    }).join('');

  let rubberSvg = '';
  if (dragPreview?.from && dragPreview?.to) {
    const rnFrom = rMap.get(dragPreview.fromNodeId);
    const dx = dragPreview.to[0] - dragPreview.from[0], dy = dragPreview.to[1] - dragPreview.from[1], dz = dragPreview.to[2] - dragPreview.from[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    const visL = overlay.nts ? computeNtsLegMm(L) : L;
    const fPt = rnFrom ? [rnFrom.x, rnFrom.y, rnFrom.z] : dragPreview.from;
    const tPt = [fPt[0] + (dx / L) * visL, fPt[1] + (dy / L) * visL, fPt[2] + (dz / L) * visL];
    const p1 = projectIsoPoint(fPt, cam, view), p2 = projectIsoPoint(tPt, cam, view);
    const axCol = AXIS_COLORS[String(dragPreview.axis).slice(-1)] ?? '#38bdf8';
    rubberSvg = `<g class="iso-rubber"><line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${axCol}" stroke-width="3.5" stroke-dasharray="6 4"/><rect x="${p2.x - 48}" y="${p2.y - 30}" width="96" height="22" rx="11" fill="#0f172a" stroke="${axCol}" stroke-width="1.5"/><text x="${p2.x}" y="${p2.y - 19}" fill="#fff" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="central">${esc(dragPreview.axis)} · ${Math.round(dragPreview.lengthMm)}mm</text></g>`;
  }
  if (isoState.reroutePreview?.ok && isoState.reroutePreview.points?.length >= 4) {
    const pts = isoState.reroutePreview.points.map((pt) => projectIsoPoint(pt, cam, view));
    const poly = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    rubberSvg += `<g class="iso-reroute-preview"><polyline points="${poly}" fill="none" stroke="#f59e0b" stroke-width="3.5" stroke-dasharray="6 4"/>${pts.slice(1, -1).map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="#f59e0b" stroke="#0f172a" stroke-width="1.5"/>`).join('')}</g>`;
  }

  let svg = svgHost.querySelector('#iso3d-svg');
  if (!svg) {
    svgHost.insertAdjacentHTML('afterbegin', `<svg id="iso3d-svg" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Interactive 3D Isometric Pipe Canvas"></svg>`);
    svg = svgHost.querySelector('#iso3d-svg');
  }
  svg.setAttribute('viewBox', `0 0 ${view.width} ${view.height}`);
  svg.innerHTML = `${renderIsoOverlayDefs()}${renderGrid(cam, basis, view, renderNodes)}<g class="iso-base-pipes" opacity="${baseOpacity}">${segDrawables.map((d) => d.svg).join('')}</g>${worldOverlaySvg}${segLabels.length ? `<g class="iso-seg-labels">${segLabels.join('')}</g>` : ''}${nodesSvg}${rubberSvg}${hudOverlaySvg}${renderTriad(basis, view)}`;
  return { nodeProj, segProj, view };
}
