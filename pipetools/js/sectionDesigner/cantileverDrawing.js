import { projectView } from '../network3d/routeView.js';
import { escapeSvgText, svgEl } from '../svg/safe.js';

const amber = '#fbbf24';
const onStation = (a, b) => Math.abs(a - b) <= 1e-5;
const dimension = number => Math.round(number).toLocaleString('en-US');

export function sectionCantilevers(brackets = [], station) {
  if (Number.isFinite(station)) return brackets.filter(row => onStation(row.stationMm, station));
  const unique = new Map(brackets.map(row => [[row.tier, row.rootYmm, row.tipYmm, row.beamTopMm].join('/'), row]));
  return [...unique.values()];
}

export function drawSectionCantilevers(brackets, exact, font, thickness) {
  return brackets.map(row => {
    const left = Math.min(row.rootYmm, row.tipYmm), width = Math.abs(row.tipYmm - row.rootYmm);
    const title = `${row.id} · X ${dimension(row.stationMm)} mm · ${dimension(width)} mm reach${exact ? '' : ' · projected from its support station'}`;
    const box = svgEl('rect', { x: left, y: -row.beamTopMm, width, height: thickness,
      fill: exact ? '#784919' : 'none', stroke: amber, 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke',
      ...(exact ? {} : { 'stroke-dasharray': '6 4', opacity: 0.55 }) });
    const label = exact ? svgEl('text', { x: left + width / 2, y: -row.beamTopMm + thickness + font * 1.1, fill: amber,
      'font-size': font, 'text-anchor': 'middle' }, escapeSvgText(`${row.id} · Reach ${dimension(width)} mm`)) : '';
    return svgEl('g', { 'data-section-cantilever-id': row.id, 'data-station-x-mm': row.stationMm,
      'data-root-y-mm': row.rootYmm, 'data-tip-y-mm': row.tipYmm, 'data-steel-z-mm': row.beamTopMm, 'data-exact-support': String(exact) },
    svgEl('title', {}, escapeSvgText(title)) + box + label);
  }).join('');
}

export function planCantilevers(brackets = [], tier, view) {
  return brackets.filter(row => tier === 'all' || String(row.tier) === tier).map(row => ({ row,
    points: [row.rootYmm, row.tipYmm].map(y => projectView([row.stationMm, y, row.beamTopMm], view)) }));
}

export function drawPlanCantilevers(brackets, font) {
  return brackets.map(({ row, points }) => {
    const [[x1, y1], [x2, y2]] = points;
    const title = `Cantilever ${row.id}, tier ${row.tier}, X ${dimension(row.stationMm)} mm, reach ${dimension(row.reachMm)} mm`;
    const line = { x1, y1, x2, y2, 'vector-effect': 'non-scaling-stroke' };
    const hit = svgEl('line', { ...line, stroke: 'transparent', 'stroke-width': 15 });
    const draw = svgEl('line', { ...line, stroke: amber, 'stroke-width': 2.1 });
    const tip = svgEl('circle', { cx: x2, cy: y2, r: font * 0.18, fill: amber });
    return svgEl('g', { 'data-plan-cantilever-id': row.id, 'data-root-y-mm': row.rootYmm, 'data-tip-y-mm': row.tipYmm,
      'data-station-x-mm': row.stationMm, role: 'button', tabindex: 0, style: 'cursor:pointer', 'aria-label': `Show section at ${title}` },
    svgEl('title', {}, escapeSvgText(title)) + hit + draw + tip);
  }).join('');
}
