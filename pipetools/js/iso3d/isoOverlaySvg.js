/** Pure SVG-in-SVG engineering results overlay & 6-DOF Hermite curve layer for #iso3d-svg. */

import { projectIsoPoint } from '../../../src/iso3d/isoCamera.js';
import { resolveEffectiveDispScale, sampleHermiteSegmentPoints } from '../../../src/iso3d/isoDeflectedShape.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function renderIsoOverlayDefs() {
  return `<defs>
    <marker id="iso-drift-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#06b6d4"/>
    </marker>
    <marker id="iso-react-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
      <path d="M 0 1 L 9 5 L 0 9 z" fill="#10b981"/>
    </marker>
    <marker id="iso-anchor-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
      <path d="M 0 1 L 9 5 L 0 9 z" fill="#f59e0b"/>
    </marker>
  </defs>`;
}

function calloutPill(ax, ay, boxX, boxY, w, text, col, bgTextCol) {
  const cx = boxX + w / 2, cy = boxY + 11;
  return `<line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${col}" stroke-width="1.5"/>
    <rect x="${boxX.toFixed(1)}" y="${boxY.toFixed(1)}" width="${w}" height="22" rx="7" fill="#0f172a" fill-opacity="0.9" stroke="${col}" stroke-width="1.2"/>
    <text class="iso-svg-label" x="${cx.toFixed(1)}" y="${(boxY + 15).toFixed(1)}" fill="${bgTextCol}" font-size="12" font-weight="800" text-anchor="middle">${esc(text)}</text>`;
}

function renderDeflectedLayer(doc, nodeMap, nodeProj, cam, view, solveRes, effScale) {
  const disp = solveRes.nodeDisplacements ?? {};
  const rots = solveRes.nodeRotations ?? {};
  const curves = doc.segments.map((s) => {
    const n1 = nodeMap.get(s.startNodeId), n2 = nodeMap.get(s.endNodeId);
    if (!n1 || !n2) return '';
    const rigid = s.type === 'VALVE' || s.type === 'FLANGE' || s.meta?.rigid === true;
    const pts3d = sampleHermiteSegmentPoints(
      [n1.x, n1.y, n1.z],
      [n2.x, n2.y, n2.z],
      disp[n1.id] ?? [0, 0, 0],
      disp[n2.id] ?? [0, 0, 0],
      rigid ? [0, 0, 0] : (rots[n1.id] ?? [0, 0, 0]),
      rigid ? [0, 0, 0] : (rots[n2.id] ?? [0, 0, 0]),
      effScale,
      rigid ? 1 : 8,
    );
    const dStr = pts3d.map((pt, i) => {
      const p = projectIsoPoint(pt, cam, view);
      return `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');
    return `<path d="${dStr}" fill="none" stroke="var(--canvas-bg)" stroke-opacity="0.58" stroke-width="4.5" stroke-linecap="round"/>
      <path class="iso-hermite-curve" d="${dStr}" fill="none" stroke="#06b6d4" stroke-width="2.4" stroke-dasharray="6 3" stroke-linecap="round"/>`;
  }).join('');

  const drifts = doc.nodes.map((n) => {
    const u = disp[n.id];
    const p0 = nodeProj.get(n.id);
    if (!u || !p0) return '';
    const p1 = projectIsoPoint([n.x + u[0] * effScale, n.y + u[1] * effScale, n.z + u[2] * effScale], cam, view);
    if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < 3) return '';
    return `<line x1="${p0.x.toFixed(1)}" y1="${p0.y.toFixed(1)}" x2="${p1.x.toFixed(1)}" y2="${p1.y.toFixed(1)}" stroke="#06b6d4" stroke-width="1.4" stroke-dasharray="2.5 2" marker-end="url(#iso-drift-arrow)"/>
      <circle cx="${p1.x.toFixed(1)}" cy="${p1.y.toFixed(1)}" r="3.6" fill="var(--canvas-bg)" stroke="#06b6d4" stroke-width="1.8"/>`;
  }).join('');

  return `<g class="iso-displaced">${curves}${drifts}</g>`;
}

function pickReactionLabelPos(doc, nodeMap, nodeProj, nid, p, sx, sy, ux, uy, view) {
  const n = nodeMap.get(nid);
  const segMids = doc.segments
    .filter((s) => s.startNodeId === nid || s.endNodeId === nid)
    .map((s) => { const a = nodeProj.get(s.startNodeId), b = nodeProj.get(s.endNodeId); return a && b ? [(a.x + b.x) / 2, (a.y + b.y) / 2 - 12] : null; })
    .filter(Boolean);
  const hasSup = String(n?.restraint ?? 'FREE').toUpperCase() !== 'FREE' || Boolean(n?.meta?.isoSupport);
  const cands = [
    [sx + (Math.abs(uy) > 0.65 ? (ux >= 0 ? 28 : -28) : ux * 16), sy + (uy > 0.45 ? -4 : uy * 12)],
    [p.x - 36, p.y + 4],
    [p.x + 38, p.y + 4],
    [p.x - 30, p.y - 16],
    [p.x, p.y - 24],
  ];
  const bad = (x, y) => (hasSup && Math.abs(x - p.x) < 38 && y > p.y - 6 && y < p.y + 44)
    || (x > p.x - 4 && x < p.x + 42 && y > p.y - 20 && y < p.y)
    || segMids.some(([mx, my]) => Math.abs(x - mx) < 28 && Math.abs(y - my) < 16);
  const chosen = cands.find(([x, y]) => !bad(x, y)) ?? cands[1];
  return [clamp(chosen[0], 34, view.width - 34), clamp(chosen[1], 56, view.height - 46)];
}

function renderReactionLayer(doc, nodeMap, nodeProj, cam, view, reactions) {
  const entries = Object.entries(reactions ?? {}).map(([nid, r]) => ({
    nid, r, n: nodeMap.get(nid), p: nodeProj.get(nid), mag: Math.hypot(r[0] ?? 0, r[1] ?? 0, r[2] ?? 0),
  })).filter((e) => e.n && e.p && e.mag >= 5);
  if (!entries.length) return '';
  const maxMag = Math.max(...entries.map((e) => e.mag), 1);

  return `<g class="iso-reaction-vectors">${entries.map(({ nid, n, p, r, mag }) => {
    const tipWorld = [n.x - (r[0] / mag) * 800, n.y - (r[1] / mag) * 800, n.z - (r[2] / mag) * 800];
    const tp = projectIsoPoint(tipWorld, cam, view);
    const dx = tp.x - p.x, dy = tp.y - p.y, len2d = Math.hypot(dx, dy) || 1;
    const ux = dx / len2d, uy = dy / len2d, arm = 18 + (mag / maxMag) * 16;
    const sx = p.x + ux * arm, sy = p.y + uy * arm;
    const isAnchor = String(n.restraint ?? '').toUpperCase().includes('ANCHOR') || String(n.restraint ?? '').toUpperCase().includes('PIN');
    const col = isAnchor ? '#f59e0b' : '#10b981';
    const forceTxt = mag >= 1000 ? `${(mag / 1000).toFixed(1)}kN` : `${Math.round(mag)}N`;
    const [tx, ty] = pickReactionLabelPos(doc, nodeMap, nodeProj, nid, p, sx, sy, ux, uy, view);
    return `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${p.x.toFixed(1)}" y2="${p.y.toFixed(1)}" stroke="${col}" stroke-width="2.2" marker-end="url(${isAnchor ? '#iso-anchor-arrow' : '#iso-react-arrow'})"/>
      <text class="iso-svg-label" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" fill="${col}" font-size="12" font-weight="800" text-anchor="middle">${forceTxt}</text>`;
  }).join('')}</g>`;
}

/** Build world-space results overlay & viewport-pinned Legend nested SVGs inside #iso3d-svg. */
export function renderIsoResultsOverlaySvgs(doc, nodeProj, cam, view, overlay, solveRes, renderNodes = doc.nodes) {
  if (!solveRes?.ok) return { worldOverlaySvg: '', hudOverlaySvg: '' };
  const nodeMap = new Map((renderNodes ?? doc.nodes).map((n) => [n.id, n]));
  const hasDisp = Boolean(overlay.displaced && solveRes.nodeDisplacements && Object.keys(solveRes.nodeDisplacements).length);
  const { baseScale, effScale } = resolveEffectiveDispScale(overlay, solveRes.maxDispMm ?? 0, cam.zoom, view);

  const deflSvg = hasDisp ? renderDeflectedLayer(doc, nodeMap, nodeProj, cam, view, solveRes, effScale) : '';
  const reactSvg = overlay.reactions ? renderReactionLayer(doc, nodeMap, nodeProj, cam, view, solveRes.nodeReactions) : '';

  let calloutSvg = '';
  const narrow = view.width < 480;
  const maxBoxY = view.height - (narrow ? 108 : 66);
  const govId = solveRes.governingSegmentId;
  if (overlay.heatmap && govId && solveRes.maxStressMPa > 0) {
    const seg = doc.segments.find((s) => s.id === govId);
    const p1 = seg && nodeProj.get(seg.startNodeId), p2 = seg && nodeProj.get(seg.endNodeId);
    if (p1 && p2) {
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
      const ratioTxt = solveRes.maxRatio != null ? ` (${Math.round(solveRes.maxRatio * 100)}%)` : '';
      const bx = clamp(mx - 68, 8, view.width - 144);
      const by = clamp(my - 40, 48, maxBoxY);
      calloutSvg += calloutPill(mx, my, bx, by, 136, `${govId}: ${solveRes.maxStressMPa.toFixed(1)} MPa${ratioTxt}`, '#f59e0b', '#fde68a');
    }
  }
  if (hasDisp && solveRes.maxDispNodeId && solveRes.maxDispMm > 0.01 && effScale > 0) {
    const dn = nodeMap.get(solveRes.maxDispNodeId), u = solveRes.nodeDisplacements[solveRes.maxDispNodeId];
    if (dn && u) {
      const dp = projectIsoPoint([dn.x + u[0] * effScale, dn.y + u[1] * effScale, dn.z + u[2] * effScale], cam, view);
      const bx = clamp(dp.x - 58, 8, view.width - 124);
      const by = clamp(dp.y + 18, 48, maxBoxY);
      calloutSvg += calloutPill(dp.x, dp.y, bx, by, 118, `δmax ${(solveRes.maxDispMm * (overlay.dispPhase ?? 1)).toFixed(2)} mm`, '#06b6d4', '#67e8f9');
    }
  }

  const worldOverlaySvg = `<svg class="iso-svg-world-overlay" viewBox="0 0 ${view.width} ${view.height}" x="0" y="0" width="${view.width}" height="${view.height}" style="pointer-events:none;overflow:visible">
    ${deflSvg}${reactSvg}<g class="iso-peak-callouts">${calloutSvg}</g>
  </svg>`;

  const ly = view.width <= 480 ? 68 : 46;
  const scaleStr = baseScale >= 10 || Math.abs(baseScale - Math.round(baseScale)) < 0.05 ? String(Math.round(baseScale)) : baseScale.toFixed(1);
  const scaleTag = hasDisp ? `Defl (×${scaleStr} · ${(solveRes.maxDispMm ?? 0).toFixed(1)} mm)` : 'Defl OFF';
  const hudOverlaySvg = `<svg class="iso-svg-hud-overlay" x="8" y="${ly}" width="228" height="44" viewBox="0 0 228 44" style="pointer-events:none">
    <rect x="0.5" y="0.5" width="227" height="43" rx="9" fill="#0f172a" fill-opacity="0.82" stroke="#334155"/>
    <circle cx="12" cy="14" r="3.8" fill="#0ea5e9"/><text x="19" y="18" fill="#cbd5e1" font-size="12" font-weight="700">40</text>
    <circle cx="43" cy="14" r="3.8" fill="#10b981"/><text x="50" y="18" fill="#cbd5e1" font-size="12" font-weight="700">75</text>
    <circle cx="75" cy="14" r="3.8" fill="#f59e0b"/><text x="82" y="18" fill="#fde68a" font-size="12" font-weight="700">100</text>
    <circle cx="114" cy="14" r="3.8" fill="#f43f5e"/><text x="121" y="18" fill="#fda4af" font-size="12" font-weight="700">&gt;100%</text>
    <line x1="10" y1="33" x2="34" y2="33" stroke="#06b6d4" stroke-width="2.4" stroke-dasharray="5 3"/>
    <text x="40" y="37" fill="#67e8f9" font-size="12" font-weight="700">${esc(scaleTag)}</text>
  </svg>`;

  return { worldOverlaySvg, hudOverlaySvg };
}
