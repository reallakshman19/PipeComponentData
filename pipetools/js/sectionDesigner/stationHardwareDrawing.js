import { escapeSvgText as esc, svgEl } from '../svg/safe.js';
import { projectView } from '../network3d/routeView.js';

const style = shape => ({
  fill: shape.kind === 'flange' ? 'rgba(245,158,11,.19)' : 'rgba(94,234,212,.18)',
  stroke: shape.kind === 'flange' ? '#fbbf24' : '#5eead4', 'stroke-width': 1.5,
  'vector-effect': 'non-scaling-stroke', 'data-rack-hardware-kind': shape.kind, 'data-rack-hardware-id': shape.id,
  'data-rack-hardware-line': shape.lineId, 'data-rack-hardware-station-mm': shape.stationMm,
});
const title = (shape) => svgEl('title', {}, esc(`${shape.lineId} · ${shape.kind} ${shape.id} · X ${shape.stationMm} mm`));
const footprints = hardware => (hardware ?? []).flatMap(line => line.footprints);

export function planHardware(hardware, view) {
  return footprints(hardware).map(shape => {
    const [,y,z] = shape.center, [lo,hi] = shape.x;
    const halfY = shape.radius ?? shape.halfY, halfZ = shape.radius ?? shape.halfZ;
    const section = view === 'XZ'
      ? [[lo,y,z-halfZ],[hi,y,z-halfZ],[hi,y,z+halfZ],[lo,y,z+halfZ]]
      : [[lo,y-halfY,z],[hi,y-halfY,z],[hi,y+halfY,z],[lo,y+halfY,z]];
    const points = section.map(point => projectView(point, view));
    return { shape, points };
  });
}

export function renderPlanHardware(plan) {
  return plan.map(({ shape, points }) => svgEl('polygon', { ...style(shape), points: points.map(point => point.join(',')).join(' ') }, title(shape))).join('');
}

export function renderSectionHardware(hardware, station) {
  if (!Number.isFinite(station)) return '';
  return footprints(hardware).filter(shape => station >= shape.x[0] - 1e-6 && station <= shape.x[1] + 1e-6).map(shape => {
    const [,y,z] = shape.center;
    return shape.radius != null
      ? svgEl('circle', { ...style(shape), cx: y, cy: -z, r: shape.radius }, title(shape))
      : svgEl('rect', { ...style(shape), x: y - shape.halfY, y: -z - shape.halfZ, width: 2 * shape.halfY, height: 2 * shape.halfZ }, title(shape));
  }).join('');
}
