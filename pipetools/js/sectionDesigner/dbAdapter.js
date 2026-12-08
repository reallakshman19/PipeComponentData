import { readFiniteNumber } from './units.js';
import { circularSection as coreSection } from '../../../src/engine/props/sectionProps.js';
import { resolveCatalogPipe, resolveCatalogFlange, normalizeSchedule,parseNps } from '../../../src/engine/props/catalogBridge.js';

const FLANGE_OD_NPS_RATIO = Object.freeze({ 150: 1.5, 300: 1.75, 400: 1.85, 600: 2.0, 900: 2.0, 1500: 2.0, 2500: 2.25 });

export function parseNpsValue(raw) { return parseNps(raw); }

export function formatNpsText(raw) {
  const text = String(raw ?? '').trim().replace(/^0\+/, '').replaceAll('+', ' ');
  return text || '—';
}

export function normalizeScheduleToken(raw = '40') {
  return normalizeSchedule(raw);
}

export function normalizeClassRating(raw = '150#') {
  const match = /(\d+)/.exec(String(raw ?? ''));
  return match ? match[1] : '';
}

export function circularSection(input={}) {
 const sec=coreSection(input);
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

  const npsNum = parseNpsValue(sizeNps);
  const schToken = normalizeScheduleToken(schedule);
  const exact = resolveCatalogPipe(sizeNps, schedule, options);
  if (exact.missing) {
    return {
      nominal_size: npsNum ?? 0, schedule: schToken, OD: null, t: null, Am: null, I: null,
      odMm: null, wallMm: null, sourceId: null, source: null, dataSource: 'missing',
      missing: true, warnings: [`Pipe NPS ${formatNpsText(sizeNps)} Sch ${schToken} not found in normalized PIPE DB.`],
    };
  }
  return {
    nominal_size: npsNum, schedule: exact.schedule, OD: exact.OD, t: exact.wallIn,
    Am: exact.A, I: exact.I, odMm: exact.odMm, wallMm: exact.wallMm,
    weightKgPerM: exact.weightKgPerM, sourceId: exact.sourceId,
    source: exact.source??null,provenance:exact.provenance??null, dataSource: exact.dataSource, missing: false, warnings: [],
  };
}

export function resolveRackFlangeProps(line = {}, options = {}) {
  if (line.hasFlange === false) {
    return { flangeOdMm: 0, flgRadIn: 0, dataSource: 'none', missing: false, warnings: [] };
  }
  const explicitOdMm = readFiniteNumber(line.flangeOdMm);
  if (explicitOdMm !== null && explicitOdMm > 0) {
    return { flangeOdMm: explicitOdMm, flgRadIn: explicitOdMm / 50.8, dataSource: 'explicit', missing: false, warnings: [] };
  }
  const flange = resolveCatalogFlange({ ...line, allowFlangeRatioEstimate: options.allowFlangeRatioEstimate??line.allowFlangeRatioEstimate }, options);
  const cls = normalizeClassRating(line.flange || '150#');
  const label = `Flange NPS ${formatNpsText(line.sizeNps)} CL ${cls || '?'}`;
  return { ...flange,
    dataSource: flange.missing ? 'missing' : flange.dataSource === 'ESTIMATE_B16_5_RATIO' ? 'ratio-estimate' : flange.dataSource,
    warnings: flange.missing ? [`${label} has no source-backed OD in FLANGE DB.`]
      : flange.dataSource === 'ESTIMATE_B16_5_RATIO' ? [`${label}: screening ratio estimate used.`] : [],
  };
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
