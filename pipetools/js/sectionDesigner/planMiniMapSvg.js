import { projectView } from '../network3d/routeView.js';
import { escapeSvgText, isUnsafeSvg, svgEl } from '../svg/safe.js';
import { rackLinePaths } from './rackPlanDrawing.js';
import { readFiniteNumber } from './units.js';

const PADDING = 12;
const PLOT_TOP = 26;
const PLOT_HEIGHT = 55;
const LABEL_HEIGHT = 23;
const finite = Number.isFinite;
const text = (x, y, value, attributes = {}) => svgEl('text', {
  x, y, fill: '#cbd5e1', 'font-size': 11, ...attributes,
}, escapeSvgText(value));

function miniMapTracks(tierLayout, lines, loopResults, preview) {
  const owners = new Map(lines.map(line => [line.id, line]));
  const results = new Map((loopResults?.lines ?? []).map(line => [line.id, line.dimensions]));
  return tierLayout.filter(item => !item.isFutureSlot).map(item => {
    const line = owners.get(item.id) ?? item;
    const paths = rackLinePaths(preview.geometries?.[item.id])
      .filter(path => path.length > 1 && path.every(point => point.every(finite)));
    const elevation = paths[0]?.[0][2];
    const isSpatial = paths.some(path => path.some(point => Math.abs(point[2] - elevation) > 1));
    const selected = preview.selectedLineId === item.id;
    const dimensions = results.get(item.id);
    const length = value => finite(value) ? value.toFixed(1) + ' ft' : 'unavailable';
    const tooltip = [
      item.id,
      line.sizeNps == null ? '' : 'NPS ' + line.sizeNps,
      line.service,
      dimensions ? 'W ' + length(dimensions.W_ft) + ' · H ' + length(dimensions.H_ft) : '',
      isSpatial ? '3D route shown in plan' : '',
      paths.length ? '' : 'Route unavailable',
    ].filter(Boolean).join(' · ');
    return {
      item, paths: paths.map(path => path.map(point => projectView(point, 'XY'))),
      color: line.color || '#38bdf8', selected, tooltip,
      status: !paths.length ? ' · unavailable' : isSpatial ? ' · 3D' : '',
    };
  });
}

function miniMapProjection(tracks, reserves, rackWidth, bayEnd, wideBay, svgWidth) {
  let minX = 0, maxX = Math.max(0, bayEnd ?? 0, wideBay?.endMm ?? 0);
  const width = Math.max(rackWidth, wideBay?.widthMm ?? 0);
  let minY = -width / 2, maxY = width / 2;
  for (const track of tracks) {
    for (const path of track.paths) {
      for (const [x, y] of path) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
  }
  for (const reserve of reserves) {
    minY = Math.min(minY, -reserve.center - reserve.width / 2);
    maxY = Math.max(maxY, -reserve.center + reserve.width / 2);
  }
  const scale = Math.min((svgWidth - 2 * PADDING) / Math.max(1, maxX - minX), PLOT_HEIGHT / Math.max(1, maxY - minY));
  const x = value => (svgWidth / 2 + (value - (minX + maxX) / 2) * scale).toFixed(3);
  const y = value => (PLOT_TOP + PLOT_HEIGHT / 2 + (value - (minY + maxY) / 2) * scale).toFixed(3);
  return { x, y, end: bayEnd > 0 ? bayEnd : maxX };
}

function rackBackdrop({ x, y, end }, rackWidth, reserves, bay) {
  if (!(end > 0)) return '';
  const start = x(0), finish = x(end);
  const footprint = (center, width, attributes) => svgEl('rect', {
    x: start, y: y(-center - width / 2), width: finish - start,
    height: y(-center + width / 2) - y(-center - width / 2),
    'vector-effect': 'non-scaling-stroke', ...attributes,
  });
  const edges = rackWidth > 0 ? footprint(0, rackWidth, { fill: '#101e31', stroke: '#475569' }) : '';
  const widened = bay ? footprint(0, bay.widthMm, { x: x(bay.startMm), width: x(bay.endMm) - x(bay.startMm), fill: '#1f2742', stroke: '#a5b4fc', 'data-minimap-loop-bay': bay.widthMm }) : '';
  const centerline = rackWidth > 0 ? svgEl('line', {
    x1: start, x2: finish, y1: y(0), y2: y(0), stroke: '#64748b',
    'stroke-dasharray': '3 4', 'vector-effect': 'non-scaling-stroke',
  }) : '';
  return edges + widened + reserves.map(reserve => footprint(reserve.center, reserve.width, {
    fill: '#173554', stroke: '#60a5fa', 'stroke-dasharray': '4 3', 'data-minimap-reserve-area': reserve.tier,
  })).join('') + centerline;
}

function miniMapTrack(track, label, { x, y }) {
  const { item, paths, color, selected, tooltip, status } = track;
  const routes = paths.map(path => {
    const points = path.map(([px, py]) => x(px) + ',' + y(py)).join(' ');
    const style = { points, fill: 'none', 'vector-effect': 'non-scaling-stroke', 'stroke-linecap': 'round' };
    return svgEl('polyline', { ...style, stroke: 'transparent', 'stroke-width': 12, 'aria-hidden': 'true' })
      + svgEl('polyline', {
        ...style, stroke: color, 'stroke-width': selected ? 3.5 : 1.8,
        'stroke-linejoin': 'round', 'data-minimap-route': item.id,
      });
  }).join('');
  const chip = svgEl('g', { 'data-minimap-chip': item.id },
    svgEl('rect', {
      x: label.x, y: label.y, width: label.width, height: 20, rx: 4,
      fill: selected ? '#1e3547' : '#111e30', stroke: selected ? '#94a3b8' : '#334155',
    })
    + svgEl('circle', { cx: label.x + 8, cy: label.y + 10, r: 2.5, fill: color })
    + text(label.x + 15, label.y + 14, label.name, { 'font-weight': selected ? 700 : 500 }));
  return svgEl('g', {
    'data-minimap-line': item.id, 'data-minimap-tier': item.tier,
    role: 'button', tabindex: 0, 'aria-label': 'Show ' + item.id + ' in plan' + status,
    'aria-pressed': String(selected),
  }, svgEl('title', {}, escapeSvgText(tooltip)) + routes + chip);
}

export function renderPlanMiniMapSvg(tierLayout = [], widthMm, lines = [], loopResults = null, svgW = 340, preview = {}) {
  if (!tierLayout.length) return '<div class="sd-minimap-empty">No lines on this tier.</div>';
  const width = Math.max(180, svgW);
  const tracks = miniMapTracks(tierLayout, lines, loopResults, preview);
  const drawn = tracks.some(track => track.paths.length);
  const reserves = tierLayout.flatMap(item => {
    const gap = readFiniteNumber(item.gapWidth_mm), center = readFiniteNumber(item.x_mm);
    return item.isFutureSlot && gap > 0 && center !== null ? [{ width: gap, center, tier: item.tier }] : [];
  });
  const reserveLabels = reserves.map((reserve, index) => text(
    PADDING, PLOT_TOP + PLOT_HEIGHT + 9 + index * 15,
    reserve.width.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' mm future space',
    { fill: '#93c5fd', 'data-minimap-reserve': reserve.tier },
  )).join('');
  const rackWidth = Math.max(0, readFiniteNumber(widthMm) ?? 0);
  const bay = Number.isFinite(preview.loopBay?.widthMm) ? preview.loopBay : null;
  const projection = miniMapProjection(tracks, reserves, rackWidth, readFiniteNumber(preview.bayResults?.at(-1)?.endMm), bay, width);
  let labelX = PADDING, labelY = PLOT_TOP + (drawn || reserves.length ? PLOT_HEIGHT + 10 : 4) + reserves.length * 15;
  const labels = tracks.map(track => {
    const id = String(track.item.id);
    const idLimit = Math.max(2, Math.floor((width - 2 * PADDING - 22) / 6.3) - track.status.length);
    const name = (id.length > idLimit ? id.slice(0, idLimit - 1) + '…' : id) + track.status;
    const labelWidth = Math.max(35, 22 + name.length * 6.3);
    if (labelX + labelWidth > width - PADDING) {
      labelX = PADDING;
      labelY += LABEL_HEIGHT;
    }
    const label = { x: labelX, y: labelY, width: labelWidth, name };
    labelX += labelWidth + 5;
    return { track, label };
  });
  const height = labelY + (tracks.length ? LABEL_HEIGHT : 0) + 5;
  const shape = labels.sort((a, b) => Number(a.track.selected) - Number(b.track.selected))
    .map(({ track, label }) => miniMapTrack(track, label, projection)).join('');
  const title = text(PADDING, 16, drawn ? 'Plan · X along rack' : reserves.length ? 'Plan · reserved tier' : 'Route geometry unavailable');
  const backdrop = drawn || reserves.length ? rackBackdrop(projection, rackWidth, reserves, bay) : '';
  const svg = svgEl('svg', {
    class: 'sd-minimap-svg', viewBox: '0 0 ' + width + ' ' + height, width, height,
    role: 'group', 'aria-label': 'Tier plan view minimap',
  }, title + backdrop + reserveLabels + shape);
  return isUnsafeSvg(svg) ? '<div class="sd-minimap-empty">Drawing unavailable.</div>' : svg;
}
