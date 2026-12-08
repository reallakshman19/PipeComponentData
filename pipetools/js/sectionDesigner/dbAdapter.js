import { circularSection as sharedCircularSection } from '../../../src/engine/props/sectionProps.js';
import { parseNps, normalizeSchedule, resolveCatalogPipe, resolveCatalogFlange } from '../../../src/engine/props/catalogBridge.js';
import { readFiniteNumber } from './units.js';

const FLANGE_OD_NPS_RATIO = Object.freeze({ 150: 1.5, 300: 1.75, 400: 1.85, 600: 2.0, 900: 2.0, 1500: 2.0, 2500: 2.25 });

export const parseNpsValue=parseNps;
export function formatNpsText(raw) {
  const text = String(raw ?? '').trim().replace(/^0\+/, '').replaceAll('+', ' ');
  return text || '—';
}

export const normalizeScheduleToken=normalizeSchedule;
export function normalizeClassRating(raw = '150#') {
  const match = /(\d+)/.exec(String(raw ?? ''));
  return match ? match[1] : '';
}

export function circularSection(input={}){
  const sec=sharedCircularSection(input);
  return sec?{...sec,radiusOfGyration:Math.sqrt(sec.inertia/sec.area)}:null;
}
export function estimateFlangeRadiusIn(nps, rating) {
  const size = Math.max(parseNpsValue(nps) ?? 0, 0);
  const cls = Number(normalizeClassRating(rating) || 150);
  const ratio = FLANGE_OD_NPS_RATIO[cls] ?? 1.5;
  return (size * ratio) / 2;
}

export function resolveRackPipeProps(sizeNps, schedule = '40', options = {}) {
  const explicit = options.explicit || {};
  if (explicit.OD != null && explicit.t != null && Number(explicit.OD) > 0 && Number(explicit.t) > 0) {
    const sec = circularSection({ od: Number(explicit.OD), wall: Number(explicit.t) });
    const inertia = explicit.I != null && Number(explicit.I) > 0 ? Number(explicit.I) : sec?.inertia;
    if (sec && Number.isFinite(inertia) && inertia > 0) {
      return {
        nominal_size: parseNpsValue(sizeNps) ?? Number(explicit.nominal_size || 0),
        schedule: normalizeScheduleToken(schedule || explicit.schedule || 'explicit'),
        OD: Number(explicit.OD), t: Number(explicit.t), Am: Number(explicit.Am || sec.area),
        I: inertia, odMm: Number(explicit.OD) * 25.4, wallMm: Number(explicit.t) * 25.4,
        sourceId: null, source: 'explicit-override', dataSource: 'explicit', missing: false, warnings: [],
      };
    }
  }

  const resolved=resolveCatalogPipe(sizeNps,schedule,options);
  const npsNum=parseNpsValue(sizeNps),schToken=normalizeScheduleToken(schedule);
  return {...resolved,nominal_size:npsNum??0,schedule:resolved.schedule??schToken,
    t:resolved.wallIn,Am:resolved.A??null,
    dataSource:resolved.missing?'missing':resolved.dataSource,
    warnings:resolved.missing?[`Pipe NPS ${formatNpsText(sizeNps)} Sch ${schToken} has no usable exact section.`]:[]};
}

export function resolveRackFlangeProps(line={},options={}){
  const r=resolveCatalogFlange({...line,allowFlangeRatioEstimate:options.allowFlangeRatioEstimate??line.allowFlangeRatioEstimate},options);
  const estimated=r.dataSource==='ESTIMATE_B16_5_RATIO';
  return {...r,dataSource:estimated?'ratio-estimate':r.missing?'missing':r.dataSource,
    warnings:r.missing?[`Flange NPS ${formatNpsText(line.sizeNps)} CL ${normalizeClassRating(line.flange)} has no source-backed OD.`]:estimated?['Screening flange ratio estimate used.']:[]};
}

export function listAvailablePipeNps(pipeRows = []) {
  const seen = new Map();
  for (const row of pipeRows) {
    const num = parseNpsValue(row.nps);
    if (num !== null && !seen.has(num)) seen.set(num, formatNpsText(row.nps));
  }
  return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([num, label]) => ({ value: num, label }));
}

export function listSchedulesForNps(pipeRows = [], sizeNps) {
  const npsNum = parseNpsValue(sizeNps);
  if (npsNum === null) return [];
  const schs = new Set();
  for (const row of pipeRows) {
    const rowNps = parseNpsValue(row.nps);
    if (rowNps !== null && Math.abs(rowNps - npsNum) < 1e-6 && row.schedule) schs.add(String(row.schedule));
  }
  return [...schs];
}
