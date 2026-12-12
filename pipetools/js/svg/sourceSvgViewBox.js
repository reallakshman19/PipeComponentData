import { computeVisibleSvgBBox } from './svgGeometryInventory.js';

export function tightenViewBox(svg) {
  const box = sourceContentBox(svg);
  if (!box) return;
  const pad = Math.max(box.width, box.height) * 0.055;
  const r = (v) => Math.round(Number(v) * 1000) / 1000;
  svg.setAttribute('viewBox', `${r(box.x - pad)} ${r(box.y - pad)} ${r(box.width + pad * 2)} ${r(box.height + pad * 2)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
  svg.dataset.pipetoolsTightViewBox = 'source-geometry';
}

function sourceContentBox(svg) {
  const inv = normalizeBox(computeVisibleSvgBBox(svg));
  if (inv && inv.width > 1 && inv.height > 1) return inv;
  if (typeof svg?.getBBox !== 'function') return null;
  try {
    const measured = normalizeBox(svg.getBBox());
    return measured && measured.width > 1 && measured.height > 1 ? measured : null;
  } catch {
    return null;
  }
}

function normalizeBox(box) {
  if (!box) return null;
  const [x, y, width, height] = [Number(box.x), Number(box.y), Number(box.width), Number(box.height)];
  return [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0 ? { x, y, width, height } : null;
}
