import { circularCenterline } from '../../../src/engine/frame/circularCenterline.js';
import { MM_PER_FT } from '../../../src/engine/units.js';
import { physicalPath } from '../network3d/physicalPath.js';
import { escapeSvgText, svgEl } from '../svg/safe.js';
import { displayNumber, esc, getUnitLabel, toEngineUnit } from './units.js';
import { rackLoopBayAt } from '../../../src/engine/rack/loopBayEnvelope.js';
import { renderPipeSectionProfile } from './pipeSectionProfile.js';
import { outboardLine } from '../../../src/engine/rack/rackColumnWidth.js';

const tolerance = 1e-5;
const xyz = node => [node?.x, node?.y, node?.z];

function arcCrossings(arc, centerX, startX, station) {
  const u = startX - centerX;
  const v = arc.at(Math.PI / (2 * arc.sweepRad))[0] - centerX;
  const radiusX = Math.hypot(u, v);
  if (radiusX <= tolerance) return Math.abs(station - centerX) <= tolerance ? null : [];
  if (Math.abs(station - centerX) > radiusX + tolerance) return [];
  const phase = Math.atan2(v, u);
  const offset = Math.acos(Math.max(-1, Math.min(1, (station - centerX) / radiusX)));
  return [phase - offset, phase + offset].flatMap(angle => [-1, 0, 1]
    .map(turn => (angle + turn * 2 * Math.PI) / arc.sweepRad)
    .filter(t => t >= -1e-10 && t <= 1 + 1e-10)
    .map(t => arc.at(Math.max(0, Math.min(1, t)))));
}

/** Intersect the physical centerline with a YZ plane at the given X (mm). */
export function cutRackRoute(geometry, station) {
  const nodes = new Map((geometry?.nodes ?? []).map(node => [node.id, node]));
  const points = [], spans = [];
  const addPoint = ([, y, z]) => {
    if (!points.some(p => Math.hypot(p[0] - y, p[1] - z) <= tolerance)) points.push([y, z]);
  };
  for (const segment of geometry?.segments ?? []) {
    const a = nodes.get(segment.startNodeId), b = nodes.get(segment.endNodeId);
    const start = xyz(a), end = xyz(b);
    if (![...start, ...end].every(Number.isFinite)) continue;
    const arc = circularCenterline(start, end, segment.meta?.arc);
    if (arc) {
      const hits = arcCrossings(arc, segment.meta.arc.centerMm[0], start[0], station);
      if (hits === null) spans.push(physicalPath(segment, a, b).map(([, y, z]) => [y, z]));
      else hits.forEach(addPoint);
    } else if (Math.abs(end[0] - start[0]) <= tolerance) {
      if (Math.abs(station - start[0]) <= tolerance) spans.push([start.slice(1), end.slice(1)]);
    } else if (station >= Math.min(start[0], end[0]) - tolerance && station <= Math.max(start[0], end[0]) + tolerance) {
      const t = Math.max(0, Math.min(1, (station - start[0]) / (end[0] - start[0])));
      addPoint(start.map((value, i) => value + t * (end[i] - value)));
    }
  }
  return { points, spans };
}

export function rackSupportStationsMm(preview, { mainOnly = false } = {}) {
  const stations = new Set(mainOnly ? [] : (preview?.cantileverSupports?.brackets ?? []).map(row => row.stationMm));
  for (const route of Object.values(preview?.geometries ?? {})) {
    for (const node of route?.nodes ?? []) {
      if (node.meta?.rackGroup && (!mainOnly || !node.meta.rackCantileverId) && Number.isFinite(node.x)) stations.add(node.x);
    }
  }
  return [...stations].sort((a, b) => a - b).filter((x, i, sorted) => !i || x - sorted[i - 1] > tolerance);
}

function midFirstBayStation(preview) {
  const first = preview?.bayResults?.[0];
  if (Number.isFinite(first?.endMm)) return ((first.startMm ?? 0) + first.endMm) / 2;
  let minimum = Infinity, maximum = -Infinity;
  for (const geometry of Object.values(preview?.geometries ?? {})) {
    for (const { x } of geometry?.nodes ?? []) {
      if (!Number.isFinite(x)) continue;
      minimum = Math.min(minimum, x);
      maximum = Math.max(maximum, x);
    }
  }
  return Number.isFinite(minimum) ? (minimum + maximum) / 2 : 0;
}

export function sectionStationMm(sd, preview) {
  if (Number.isFinite(sd.ui?.sectionStationMm)) return sd.ui.sectionStationMm;
  const stations = rackSupportStationsMm(preview);
  const bay = preview?.bayResults?.[0];
  return stations.find(x => x > (bay?.startMm ?? 0) + tolerance && x < (bay?.endMm ?? Infinity) - tolerance)
    ?? stations[0] ?? midFirstBayStation(preview);
}

export function isRackSupportCut(sd, preview, options) {
  const x = sectionStationMm(sd, preview);
  return rackSupportStationsMm(preview, options).some(station => Math.abs(station - x) <= tolerance);
}

export function rackSectionBay(sd, preview) {
  return rackLoopBayAt(preview?.loopBay, sectionStationMm(sd, preview));
}

function supportProfiles(geometry, station, points) {
  const members = new Map(geometry.segments.flatMap(s => [[s.startNodeId, s], [s.endNodeId, s]]));
  return points.map(([y, z]) => {
    const node = geometry.nodes.find(n => n.meta?.rackGroup && Number.isFinite(n.meta.rackBeamTopMm)
      && Math.hypot(n.x - station, n.y - y, n.z - z) <= tolerance);
    const member = members.get(node?.id);
    if (!member || ![member.diameter, member.thickness].every(Number.isFinite)) return null;
    return { y, centerMm: z, beamTopMm: node.meta.rackBeamTopMm, odMm: member.diameter, wallMm: member.thickness,
      insulationMm: member.meta?.insulationMm, cantileverId: node.meta.rackCantileverId };
  });
}

export function rackSectionCuts(sd, preview) {
  const station = sectionStationMm(sd, preview);
  const halfWidth = (rackLoopBayAt(preview?.loopBay, station)?.widthMm ?? preview?.layout?.width_mm) / 2;
  return sd.lines.flatMap(line => {
    const geometry = preview?.geometries?.[line.id];
    const { points, spans } = cutRackRoute(geometry, station);
    const crossings = points.concat(spans.flat());
    if (!crossings.length) return [];
    const outsideMm = Number.isFinite(halfWidth) ? crossings.reduce((max, [y]) => Math.max(max, Math.abs(y) - halfWidth), 0) : null;
    return [{ line, points, spans, outsideMm, profiles: supportProfiles(geometry, station, points) }];
  });
}

export function renderRackSectionCuts(cuts, selectedLineId, size) {
  return [...cuts].sort((a, b) => Number(a.line.id === selectedLineId) - Number(b.line.id === selectedLineId)).map(({ line, points, spans, outsideMm, profiles }) => {
    const selected = line.id === selectedLineId;
    const stroke = line.color ?? '#38bdf8';
    const style = { stroke, 'stroke-width': selected ? 4 : 2.5, 'vector-effect': 'non-scaling-stroke' };
    const paths = spans.map(span => svgEl('polyline', { points: span.map(([y, z]) => `${y},${-z}`).join(' '), fill: 'none', ...style }));
    const marks = points.map(([y, z], i) => {
      const coordinates = { 'data-cut-y-mm': y, 'data-cut-z-mm': z,
        ...(profiles?.[i]?.cantileverId ? { 'data-section-bearing-id': profiles[i].cantileverId } : {}) };
      return profiles?.[i] ? svgEl('g', coordinates, renderPipeSectionProfile({ ...profiles[i], color: stroke, selected }))
        : svgEl('circle', { cx: y, cy: -z, r: size * 0.36, fill: '#0f172a', ...style, ...coordinates });
    });
    const [y, z] = points[0] ?? spans[0][0];
    const title = escapeSvgText(`${line.id} centerline · Y ${y.toFixed(1)} mm · Z ${z.toFixed(1)} mm`);
    return svgEl('g', { 'data-section-route-line': line.id, 'data-cut-outside-column-mm': outsideMm, tabindex: 0, role: 'button', 'aria-label': `${line.id} at the route section`, 'aria-pressed': String(selected), style: 'cursor:pointer' },
      svgEl('title', {}, title) + paths.join('') + marks.join('') + svgEl('text', { x: y + size * 0.56, y: -z - size * 0.46, fill: stroke, 'font-size': size, 'font-weight': 700 }, escapeSvgText(line.id)));
  }).join('');
}

function sectionCutReadout(sd, preview, cuts, unit, station) {
  const length = mm => `${displayNumber(unit, 'length', mm / MM_PER_FT, 4)} ${getUnitLabel(unit, 'length')}`;
  const left = station.stations.filter(x => x < station.x).at(-1), right = station.stations.find(x => x > station.x);
  const status = station.onSupport ? 'Modeled support station.' : Number.isFinite(left) && Number.isFinite(right)
    ? `Between modeled supports at X ${length(left)} and ${length(right)} (${length(right - left)} apart). The dashed outline shows the rack width.`
    : 'No modeled support at this cut. The dashed outline shows the rack width.';
  const brackets = (preview?.cantileverSupports?.brackets ?? []).filter(row => Math.abs(row.stationMm - station.x) <= tolerance);
  const mapped = new Set((preview?.cantileverSupports?.connections ?? []).map(row => row.lineId));
  const outside = cuts.filter(cut => cut.outsideMm > tolerance && (!outboardLine(cut.line) || !mapped.has(cut.line.id))).map(cut => `${cut.line.id} ${length(cut.outsideMm)}`);
  const bracketReadout = brackets.map(row => `${row.id} · ${length(row.reachMm)} reach${row.lineIds.length ? ` · ${row.lineIds.join(', ')}` : ' · No pipe bearing'}`);
  const missing = sd.lines.filter(line => !preview?.geometries?.[line.id]?.segments?.length).map(line => line.id);
  const bay = rackLoopBayAt(preview?.loopBay, station.x);
  const local = bay ? `<span><strong>Loop bay</strong> · ${esc(length(bay.widthMm))} wide · Top elevation ${esc(length(bay.topElevationMm))}</span>` : '';
  const marks = cuts.length ? (station.onSupport ? '' : ' Circular markers show centerline crossings.') : ' No routed centerline intersects this station.';
  return `<div class="sd-section-cut-note" role="status" data-rack-cut-support="${station.onSupport}"><span>${esc(status + marks)}</span>${local}${bracketReadout.length ? `<span><strong>Cantilevers</strong> · ${esc(bracketReadout.join(' / '))}</span>` : ''}${outside.length ? `<span><strong>Centerlines past column lines</strong> · ${esc(outside.join(' · '))}</span>` : ''}${missing.length ? `<span>Route unavailable for ${esc(missing.join(', '))}.</span>` : ''}</div>`;
}

export function renderRackSectionBar(sd, preview, cuts) {
  const unit = sd.globalSettings?.unitSystem ?? 'metric';
  const mode = `<label class="sd-inline-lbl">Section <select class="seg-select" data-rack-section-mode><option value="layout">Rack layout</option><option value="route" ${cuts ? 'selected' : ''}>Route section (YZ)</option></select></label>`;
  if (!cuts) return `<div class="sd-loop-bar">${mode}<span class="sd-loop-meta">Drag pipes to adjust placement. Dashed bars show flanges wider than the pipe and its insulation.${preview?.cantileverSupports?.brackets.length ? ' Amber outlines show the declared cantilevers. Select Route section for steel at one X station.' : ''}</span></div>`;
  const unitLabel = esc(getUnitLabel(unit, 'length'));
  const x = sectionStationMm(sd, preview);
  const stations = rackSupportStationsMm(preview);
  const onSupport = stations.some(value => Math.abs(value - x) <= tolerance);
  const length = mm => esc(displayNumber(unit, 'length', mm / MM_PER_FT, 4));
  const supports = stations.map(value => `<option value="${value}" ${Math.abs(value - x) <= tolerance ? 'selected' : ''}>X ${length(value)} ${unitLabel}</option>`).join('');
  return `<div class="sd-loop-bar">${mode}<label class="sd-inline-lbl">Cut at X (${unitLabel}) <input class="sd-in-sm" type="number" step="any" data-rack-section-station value="${length(x)}"></label>
    ${stations.length ? `<label class="sd-inline-lbl">Support station <select class="seg-select" data-rack-section-support><option value="" disabled ${onSupport ? '' : 'selected'}>Select</option>${supports}</select></label>` : ''}
    <button type="button" class="sd-mini-btn" data-rack-section-midbay>Mid first bay</button>${sectionCutReadout(sd, preview, cuts, unit, {x, stations, onSupport})}</div>`;
}

export function bindRackSectionBar(root, sd, preview, viewport, dispatch) {
  const update = patch => {
    Object.assign(viewport, { scale: 1, panX: 0, panY: 0, measurePts: [] });
    dispatch({ type: 'UPDATE_UI', patch });
  };
  root.querySelector('[data-rack-section-mode]')?.addEventListener('change', event => update({ sectionDisplay: event.target.value }));
  root.querySelector('[data-rack-section-station]')?.addEventListener('change', event => {
    const value = toEngineUnit(sd.globalSettings?.unitSystem ?? 'metric', 'length', event.target.value);
    if (Number.isFinite(value) || event.target.value === '') update({ sectionStationMm: Number.isFinite(value) ? value * MM_PER_FT : null });
  });
  root.querySelector('[data-rack-section-support]')?.addEventListener('change', event => update({ sectionStationMm: Number(event.target.value) }));
  root.querySelector('[data-rack-section-midbay]')?.addEventListener('click', () => update({ sectionStationMm: midFirstBayStation(preview) }));
  root.querySelectorAll('[data-section-route-line]').forEach(mark => {
    const select = () => dispatch({ type: 'SELECT_LINE', id: mark.dataset.sectionRouteLine });
    mark.addEventListener('click', select);
    mark.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); }
    });
  });
}
