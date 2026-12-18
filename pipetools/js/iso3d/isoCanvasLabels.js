const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Keep the active item and engineering annotations readable on a small canvas.
export function renderIsoCanvasLabels(candidates, view, legendBounds) {
  const top = view.width <= 480 ? 73 : 44;
  const bottom = view.height - 44;
  const occupied = legendBounds ? [legendBounds] : [];
  return candidates.sort((a, b) => b.priority - a.priority).map(({ id, x, y, anchorY = y, text, priority, hit }) => {
    if (x < 0 || x > view.width || anchorY < 0 || anchorY > view.height) return '';
    const width = Math.min(view.width - 12, text.length * 6.5 + 8);
    const center = Math.max(width / 2 + 6, Math.min(view.width - width / 2 - 6, x));
    const left = center - width / 2;
    const overlapsAt = (r, baseline) => left < r.right && left + width > r.left && baseline - 13 < r.bottom && baseline + 5 > r.top;
    const fits = baseline => baseline >= top && baseline <= bottom && !occupied.some(r => overlapsAt(r, baseline));
    const desired = Math.max(top, Math.min(bottom, y));
    const clearLegend = legendBounds && overlapsAt(legendBounds, desired) ? legendBounds.bottom + 15 : desired;
    const positions = [desired, desired - 18, desired + 23, desired + 41, clearLegend, clearLegend + 20, clearLegend + 40];
    if (priority >= 4) positions.push(clearLegend + 60, bottom, top);
    const baseline = positions.find(fits);
    if (baseline === undefined) return '';
    occupied.push({ left, right: left + width, top: baseline - 13, bottom: baseline + 5 });
    const target = hit ? `<rect data-iso-hit="${hit}" data-iso-hit-id="${escape(id)}" x="${left.toFixed(1)}" y="${(baseline-13).toFixed(1)}" width="${width.toFixed(1)}" height="18" fill="transparent" pointer-events="all"/>` : '';
    return `${target}<text class="iso-svg-label" data-iso-label-for="${escape(id)}" x="${center.toFixed(1)}" y="${baseline.toFixed(1)}" fill="currentColor" font-size="12" font-weight="700" text-anchor="middle">${escape(text)}</text>`;
  }).join('');
}
