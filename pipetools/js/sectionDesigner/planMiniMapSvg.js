import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { numeric } from './units.js';

export function renderPlanMiniMapSvg(tierLayout = [], widthMm = 5000, lines = [], loopResults = null, svgW = 340) {
  if (!tierLayout.length) {
    return '<div class="sd-minimap-empty">No lines on this tier.</div>';
  }
  const svgH = 148;
  const pad = 16;
  const drawW = Math.max(180, svgW - pad * 2);
  const maxRealW = Math.max(1000, numeric(widthMm, 5000));
  const scale = drawW / maxRealW;
  const sorted = [...tierLayout].sort((a, b) => numeric(a.x_mm, 0) - numeric(b.x_mm, 0));
  const toSvgX = (xMm) => pad + drawW / 2 + numeric(xMm, 0) * scale;
  const parts = [];

  parts.push(svgEl('rect', { x: pad - 2, y: 4, width: 4, height: svgH - 8, fill: '#334155' }));
  parts.push(svgEl('rect', { x: pad + drawW - 2, y: 4, width: 4, height: svgH - 8, fill: '#334155' }));
  parts.push(svgEl('line', { x1: pad + drawW / 2, y1: 18, x2: pad + drawW / 2, y2: svgH - 28, stroke: '#1e293b', 'stroke-dasharray': '4 4' }));
  parts.push(svgEl('text', { x: pad + drawW / 2, y: 14, fill: '#64748b', 'font-size': 9, 'font-weight': 700, 'text-anchor': 'middle' }, 'Centerline'));

  const dimY = svgH - 22;
  sorted.forEach((item, idx) => {
    const curReal = numeric(item.x_mm, 0) + maxRealW / 2;
    const prevReal = idx === 0 ? 0 : numeric(sorted[idx - 1].x_mm, 0) + maxRealW / 2;
    const distMm = Math.round(curReal - prevReal);
    const x1 = idx === 0 ? pad : toSvgX(sorted[idx - 1].x_mm);
    const x2 = toSvgX(item.x_mm);
    if (x2 - x1 > 10) {
      parts.push(svgEl('line', { x1: x1 + 2, y1: dimY, x2: x2 - 2, y2: dimY, stroke: '#475569', 'stroke-width': 1, 'stroke-dasharray': '2 2' }));
      parts.push(svgEl('text', { x: (x1 + x2) / 2, y: dimY - 4, fill: '#94a3b8', 'font-size': 8, 'text-anchor': 'middle' }, `${distMm}`));
    }
  });

  const last = sorted[sorted.length - 1];
  const rightDist = Math.round(maxRealW - (numeric(last.x_mm, 0) + maxRealW / 2));
  const xLast = toSvgX(last.x_mm);
  const xEnd = pad + drawW;
  if (xEnd - xLast > 10) {
    parts.push(svgEl('line', { x1: xLast + 2, y1: dimY, x2: xEnd - 2, y2: dimY, stroke: '#475569', 'stroke-width': 1, 'stroke-dasharray': '2 2' }));
    parts.push(svgEl('text', { x: (xLast + xEnd) / 2, y: dimY - 4, fill: '#94a3b8', 'font-size': 8, 'text-anchor': 'middle' }, `${rightDist}`));
  }

  sorted.forEach((item) => {
    const sx = toSvgX(item.x_mm);
    if (item.isFutureSlot) {
      const rw = Math.max(8, numeric(item.gapWidth_mm, 0) * scale);
      parts.push(svgEl('rect', { x: sx - rw / 2, y: 22, width: rw, height: svgH - 54, fill: 'rgba(59,130,246,0.12)', stroke: '#3b82f6', 'stroke-dasharray': '4 3', 'stroke-width': 1 }));
      parts.push(svgEl('text', { x: sx, y: svgH / 2 - 4, fill: '#60a5fa', 'font-size': 8, 'font-weight': 700, 'text-anchor': 'middle' }, 'FUTURE'));
      parts.push(svgEl('text', { x: sx, y: svgH - 8, fill: '#60a5fa', 'font-size': 8.5, 'text-anchor': 'middle' }, `${Math.round(numeric(item.gapWidth_mm, 0))}mm`));
      return;
    }

    const line = lines.find((l) => l.id === item.id) || item;
    const color = line.color || '#38bdf8';
    const strokeW = Math.max(2.5, Math.min(12, numeric(item.OD_in, 4) * 25.4 * scale));
    const startY = 22;
    const endY = svgH - 34;
    const loopRes = loopResults?.lines?.find((r) => r.id === item.id);
    const tip = `${item.id}: NPS ${line.sizeNps}" ${line.service || ''}${loopRes?.dimensions ? ` | W=${loopRes.dimensions.W_ft.toFixed(1)}ft H=${loopRes.dimensions.H_ft.toFixed(1)}ft` : ''}`;

    let shape = '';
    if (line.is3DLoop) {
      const len = endY - startY;
      const loopW = Math.max(22, strokeW + 14);
      const dir = line.loopDir === 'South' ? 0.6 : 0.22;
      const yA = startY + len * dir;
      const yB = startY + len * (dir + 0.25);
      const xOut = line.loopDir === 'South' ? sx + loopW : sx - loopW;
      const d = `M ${sx} ${endY} L ${sx} ${yB} L ${xOut} ${yB} L ${xOut} ${yA} L ${sx} ${yA} L ${sx} ${startY}`;
      shape = svgEl('path', { d, fill: 'none', stroke: color, 'stroke-width': strokeW, 'stroke-linejoin': 'round', opacity: 0.9 });
    } else {
      shape = svgEl('line', { x1: sx, y1: startY, x2: sx, y2: endY, stroke: color, 'stroke-width': strokeW, opacity: 0.9 });
    }
    const label = svgEl('text', { x: sx, y: svgH - 7, fill: '#cbd5e1', 'font-size': 9.5, 'font-weight': 700, 'text-anchor': 'middle' }, escapeSvgText(item.id));
    parts.push(`<g><title>${escapeSvgText(tip)}</title>${shape}${label}</g>`);
  });

  const svg = `<svg class="sd-minimap-svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}" role="img" aria-label="Tier plan view minimap">${parts.join('')}</svg>`;
  return isUnsafeSvg(svg) ? '<div class="sd-minimap-empty">Unsafe SVG blocked.</div>' : svg;
}
