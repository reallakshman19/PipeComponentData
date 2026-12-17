/** Pure SVG CAD symbol generators for 3D Isometric components, 3-way junctions & supports. */

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const normLen = (a) => Math.hypot(a[0], a[1], a[2]);
const f = (n) => n.toFixed(1);

function sampleArcScreenPts(seg, n1, n2, projectPt, steps = 8) {
  const arc = seg.meta?.arc;
  if (!arc || !n1 || !n2) return null;
  const nLen = normLen(arc.normal);
  if (!(nLen > 1e-8) || !Number.isFinite(arc.sweepRad)) return null;
  const n = scale(arc.normal, 1 / nLen);
  const u = sub([n1.x, n1.y, n1.z], arc.centerMm);
  const v = cross(n, u);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const th = (arc.sweepRad * i) / steps;
    pts.push(projectPt(add(arc.centerMm, add(scale(u, Math.cos(th)), scale(v, Math.sin(th))))));
  }
  return pts;
}

/** Draw pipe centerline or true curved 3D Elbow arc + crisp CAD inline component symbols. */
export function segmentBodyAndGlyphSvg(seg, a, b, w, color, { isSelected, selectionColor = '#facc15', hasSpecs, isNts, rn1, rn2, projectPt }) {
  const selCol = /^#[0-9a-fA-F]{6}$/.test(String(selectionColor ?? '')) ? selectionColor : '#facc15';
  const t = String(seg.type ?? 'PIPE').toUpperCase();
  const dash = hasSpecs ? '' : 'stroke-dasharray="7 4"';
  let bodySvg = '';

  if (t === 'ELBOW' && seg.meta?.arc && rn1 && rn2) {
    const arcPts = sampleArcScreenPts(seg, rn1, rn2, projectPt, 8);
    if (arcPts?.length >= 2) {
      let d;
      if (!isNts) {
        d = arcPts.map((p, i) => `${i === 0 ? 'M' : 'L'}${f(p.x)},${f(p.y)}`).join(' ');
      } else {
        const ra = arcPts[0], rb = arcPts.at(-1), rm = arcPts[Math.floor(arcPts.length / 2)];
        const qx = (a.x + b.x) / 2 + (rm.x - (ra.x + rb.x) / 2) * 1.4;
        const qy = (a.y + b.y) / 2 + (rm.y - (ra.y + rb.y) / 2) * 1.4;
        d = `M${f(a.x)},${f(a.y)} Q${f(qx)},${f(qy)} ${f(b.x)},${f(b.y)}`;
      }
      bodySvg = `${isSelected ? `<path d="${d}" fill="none" stroke="${selCol}" stroke-width="${f(w + 7)}" stroke-opacity="0.88" stroke-linecap="round"/>` : ''}
        <path class="iso-elbow-arc" d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" ${dash}/>
        <circle cx="${f(a.x)}" cy="${f(a.y)}" r="3.4" fill="${color}" stroke="#0f172a" stroke-width="1.3"/>
        <circle cx="${f(b.x)}" cy="${f(b.y)}" r="3.4" fill="${color}" stroke="#0f172a" stroke-width="1.3"/>`;
      return bodySvg;
    }
  }

  bodySvg = `${isSelected ? `<line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" stroke="${selCol}" stroke-width="${f(w + 7)}" stroke-opacity="0.88" stroke-linecap="round"/>` : ''}
    <line x1="${f(a.x)}" y1="${f(a.y)}" x2="${f(b.x)}" y2="${f(b.y)}" stroke="${color}" stroke-width="${f(w)}" ${dash} stroke-linecap="round"/>`;

  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;

  if (t === 'VALVE') {
    const s = Math.max(8, w * 0.92), hl = Math.min(L * 0.34, Math.max(11, w * 1.15)), st = s * 1.45;
    const tx = mx + nx * st, ty = my + ny * st;
    return `${bodySvg}<g class="iso-cad-valve">
      <line x1="${f(mx - ux * hl + nx * s * 0.85)}" y1="${f(my - uy * hl + ny * s * 0.85)}" x2="${f(mx - ux * hl - nx * s * 0.85)}" y2="${f(my - uy * hl - ny * s * 0.85)}" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="${f(mx + ux * hl + nx * s * 0.85)}" y1="${f(my + uy * hl + ny * s * 0.85)}" x2="${f(mx + ux * hl - nx * s * 0.85)}" y2="${f(my + uy * hl - ny * s * 0.85)}" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>
      <polygon points="${f(mx - ux * hl + nx * s)},${f(my - uy * hl + ny * s)} ${f(mx - ux * hl - nx * s)},${f(my - uy * hl - ny * s)} ${f(mx)},${f(my)}" fill="var(--canvas-bg)" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
      <polygon points="${f(mx + ux * hl + nx * s)},${f(my + uy * hl + ny * s)} ${f(mx + ux * hl - nx * s)},${f(my + uy * hl - ny * s)} ${f(mx)},${f(my)}" fill="var(--canvas-bg)" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>
      <line x1="${f(mx)}" y1="${f(my)}" x2="${f(tx)}" y2="${f(ty)}" stroke="${color}" stroke-width="2"/>
      <line x1="${f(tx - ux * 6.5)}" y1="${f(ty - uy * 6.5)}" x2="${f(tx + ux * 6.5)}" y2="${f(ty + uy * 6.5)}" stroke="${color}" stroke-width="2.6" stroke-linecap="round"/>
    </g>`;
  }
  if (t === 'FLANGE') {
    const fl = Math.max(8, w * 0.95);
    return `${bodySvg}<g class="iso-cad-flange">
      <line x1="${f(mx - ux * 3.5 + nx * fl)}" y1="${f(my - uy * 3.5 + ny * fl)}" x2="${f(mx - ux * 3.5 - nx * fl)}" y2="${f(my - uy * 3.5 - ny * fl)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
      <line x1="${f(mx + ux * 3.5 + nx * fl)}" y1="${f(my + uy * 3.5 + ny * fl)}" x2="${f(mx + ux * 3.5 - nx * fl)}" y2="${f(my + uy * 3.5 - ny * fl)}" stroke="${color}" stroke-width="3" stroke-linecap="round"/>
      <line x1="${f(mx + nx * (fl * 0.72))}" y1="${f(my + ny * (fl * 0.72))}" x2="${f(mx - nx * (fl * 0.72))}" y2="${f(my - ny * (fl * 0.72))}" stroke="#0f172a" stroke-width="1.8"/>
    </g>`;
  }
  if (t === 'GASKET') {
    const gl = Math.max(7, w * 0.85);
    return `${bodySvg}<g class="iso-cad-gasket"><line x1="${f(mx + nx * gl)}" y1="${f(my + ny * gl)}" x2="${f(mx - nx * gl)}" y2="${f(my - ny * gl)}" stroke="#f97316" stroke-width="2.6" stroke-dasharray="3 2"/></g>`;
  }
  if (t === 'REDUCER') {
    const r1 = w * 0.7, r2 = Math.max(3, w * (seg.meta?.outletOdMm && seg.diameter ? (seg.meta.outletOdMm / seg.diameter) * 0.7 : 0.36));
    return `${bodySvg}<polygon class="iso-cad-reducer" points="${f(a.x + nx * r1)},${f(a.y + ny * r1)} ${f(a.x - nx * r1)},${f(a.y - ny * r1)} ${f(b.x - nx * r2)},${f(b.y - ny * r2)} ${f(b.x + nx * r2)},${f(b.y + ny * r2)}" fill="${color}" fill-opacity="0.35" stroke="${color}" stroke-width="2"/>`;
  }
  if (t === 'ELBOW' || t === 'TEE' || t === 'OLET') {
    return `${bodySvg}<circle cx="${f(mx)}" cy="${f(my)}" r="${f(Math.max(4.5, w * 0.55))}" fill="var(--canvas-bg)" stroke="${color}" stroke-width="2"/>`;
  }
  return bodySvg;
}

/** Render Welding Tee crotch/weld dots or Weldolet reinforcing saddle at 3-way junctions. */
export function junctionSymbolSvg(node, pt, incSegs, nodeProj, showLabels) {
  const fk = String(node.meta?.fittingKind ?? '').toUpperCase();
  const branchKind = String(node.meta?.branchFitting?.kind ?? '').toUpperCase();
  const isOlet = fk === 'OLET' || branchKind === 'WELDOLET';
  const isTee = fk === 'TEE' || fk === 'WELDING_TEE' || branchKind === 'WELDING_TEE' || (incSegs.length >= 3 && !isOlet);
  if (!isTee && !isOlet) return '';

  const dirs = incSegs.map((s) => {
    const o = nodeProj.get(s.startNodeId === node.id ? s.endNodeId : s.startNodeId);
    const L = o ? Math.hypot(o.x - pt.x, o.y - pt.y) : 0;
    return L > 1 ? { seg: s, ux: (o.x - pt.x) / L, uy: (o.y - pt.y) / L } : null;
  }).filter(Boolean);
  if (dirs.length < 2) return '';

  const br = dirs.find((d) => d.seg.id === node.meta?.branchFitting?.branchSegmentId) ?? dirs.at(-1);
  const run = dirs.find((d) => d.seg.id !== br.seg.id) ?? dirs[0];
  const col = 'var(--iso-warn, #f59e0b)';
  const d = 10;

  if (isOlet) {
    const p1x = pt.x - run.ux * 9, p1y = pt.y - run.uy * 9, p2x = pt.x + run.ux * 9, p2y = pt.y + run.uy * 9;
    const b1x = pt.x + br.ux * 9 - run.ux * 4.5, b1y = pt.y + br.uy * 9 - run.uy * 4.5;
    const b2x = pt.x + br.ux * 9 + run.ux * 4.5, b2y = pt.y + br.uy * 9 + run.uy * 4.5;
    return `<g class="iso-cad-olet">
      <polygon points="${f(p1x)},${f(p1y)} ${f(p2x)},${f(p2y)} ${f(b2x)},${f(b2y)} ${f(b1x)},${f(b1y)}" fill="${col}" fill-opacity="0.28" stroke="${col}" stroke-width="1.8" stroke-linejoin="round"/>
      ${showLabels ? `<text class="iso-svg-label" x="${f(pt.x + br.ux * 16)}" y="${f(pt.y + br.uy * 16)}" fill="${col}" font-size="11" font-weight="800" text-anchor="middle">WOL</text>` : ''}
    </g>`;
  }

  return `<g class="iso-cad-tee">
    <line x1="${f(pt.x - run.ux * d)}" y1="${f(pt.y - run.uy * d)}" x2="${f(pt.x + run.ux * d)}" y2="${f(pt.y + run.uy * d)}" stroke="${col}" stroke-width="4.2" stroke-linecap="round"/>
    <line x1="${f(pt.x)}" y1="${f(pt.y)}" x2="${f(pt.x + br.ux * d)}" y2="${f(pt.y + br.uy * d)}" stroke="${col}" stroke-width="4.2" stroke-linecap="round"/>
    <circle cx="${f(pt.x - run.ux * d)}" cy="${f(pt.y - run.uy * d)}" r="2.8" fill="${col}"/>
    <circle cx="${f(pt.x + run.ux * d)}" cy="${f(pt.y + run.uy * d)}" r="2.8" fill="${col}"/>
    <circle cx="${f(pt.x + br.ux * d)}" cy="${f(pt.y + br.uy * d)}" r="2.8" fill="${col}"/>
  </g>`;
}

/** Render directional isometric CAD support glyphs (Guide wings, axial Line Stop, hatched Shoe/Anchor). */
export function supportGlyphSvg(node, pt, tangent = [1, 0]) {
  const r = String(node.restraint ?? 'FREE').toUpperCase();
  const preset = node.meta?.isoSupport?.preset ?? (r !== 'FREE' ? r : null);
  if (!preset || preset === 'FREE') return '';
  const x = pt.x, y = pt.y, tag = node.meta?.isoSupport?.tag ?? r;
  const [ux, uy] = tangent, nx = -uy, ny = ux;
  const hatch = (cx, by, col) => [-7, 0, 7].map((dx) => `<line x1="${f(cx + dx)}" y1="${f(by)}" x2="${f(cx + dx - 4)}" y2="${f(by + 5)}" stroke="${col}" stroke-width="1.4"/>`).join('');
  const supCol = 'var(--iso-warn, #f59e0b)';
  let mark = '';

  if (preset === 'ANCHOR' || preset === 'PIN') {
    mark = `<polygon points="${f(x)},${f(y + 4)} ${f(x - 9)},${f(y + 18)} ${f(x + 9)},${f(y + 18)}" fill="${supCol}" fill-opacity="0.35" stroke="${supCol}" stroke-width="2"/><line x1="${f(x - 11)}" y1="${f(y + 20)}" x2="${f(x + 11)}" y2="${f(y + 20)}" stroke="${supCol}" stroke-width="2"/>${hatch(x, y + 20, supCol)}`;
  } else if (preset === 'FRICTION_SHOE' || preset === 'VERTICAL') {
    const col = preset === 'FRICTION_SHOE' ? '#f43f5e' : '#10b981';
    mark = `<rect x="${f(x - 3.5)}" y="${f(y + 3)}" width="7" height="9" fill="${col}" fill-opacity="0.55" stroke="${col}" stroke-width="1.6"/>
      <line x1="${f(x - 12)}" y1="${f(y + 13)}" x2="${f(x + 12)}" y2="${f(y + 13)}" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>
      ${hatch(x, y + 13, col)}`;
  } else if (preset.startsWith('GUIDE')) {
    const c = '#38bdf8', o = 9, h = 5;
    mark = `<polyline points="${f(x + nx * (o + 5) - ux * h)},${f(y + ny * (o + 5) - uy * h)} ${f(x + nx * o)},${f(y + ny * o)} ${f(x + nx * (o + 5) + ux * h)},${f(y + ny * (o + 5) + uy * h)}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <polyline points="${f(x - nx * (o + 5) - ux * h)},${f(y - ny * (o + 5) - uy * h)} ${f(x - nx * o)},${f(y - ny * o)} ${f(x - nx * (o + 5) + ux * h)},${f(y - ny * (o + 5) + uy * h)}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else if (preset.startsWith('STOP')) {
    const c = '#a855f7', o = 8.5, h = 6.5;
    mark = `<line x1="${f(x - ux * o + nx * h)}" y1="${f(y - uy * o + ny * h)}" x2="${f(x - ux * o - nx * h)}" y2="${f(y - uy * o - ny * h)}" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>
      <line x1="${f(x + ux * o + nx * h)}" y1="${f(y + uy * o + ny * h)}" x2="${f(x + ux * o - nx * h)}" y2="${f(y + uy * o - ny * h)}" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/>`;
  } else if (preset === 'SPRING') {
    const c = '#22d3ee';
    mark = `<polyline points="${f(x)},${f(y + 4)} ${f(x - 5)},${f(y + 7)} ${f(x + 5)},${f(y + 11)} ${f(x - 5)},${f(y + 15)} ${f(x + 5)},${f(y + 19)} ${f(x)},${f(y + 22)}" fill="none" stroke="${c}" stroke-width="1.8" stroke-linejoin="round"/>
      <line x1="${f(x - 9)}" y1="${f(y + 23)}" x2="${f(x + 9)}" y2="${f(y + 23)}" stroke="${c}" stroke-width="2"/>`;
  }
  return `<g class="iso-support-glyph" data-node-support="${esc(node.id)}">${mark}<text class="iso-svg-label" x="${f(x)}" y="${f(y + 36)}" fill="${supCol}" font-size="12" font-weight="700" text-anchor="middle">${esc(tag)}</text></g>`;
}
