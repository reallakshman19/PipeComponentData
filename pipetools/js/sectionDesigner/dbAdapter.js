import { readFiniteNumber } from './units.js';

const FLANGE_OD_NPS_RATIO = Object.freeze({ 150: 1.5, 300: 1.75, 400: 1.85, 600: 2.0, 900: 2.0, 1500: 2.0, 2500: 2.25 });

export function parseNpsValue(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const clean = String(raw ?? '').replace(/["'\s]+/g, ' ').replace(/^0\+/, '').trim();
  if (!clean) return null;
  const direct = Number(clean);
  if (Number.isFinite(direct)) return direct;
  const plusMatch = /^(\d+)\+(\d+)\/(\d+)$/.exec(clean);
  if (plusMatch && Number(plusMatch[3])) return Number(plusMatch[1]) + Number(plusMatch[2]) / Number(plusMatch[3]);
  const spaceMatch = /^(\d+)\s+(\d+)\/(\d+)$/.exec(clean);
  if (spaceMatch && Number(spaceMatch[3])) return Number(spaceMatch[1]) + Number(spaceMatch[2]) / Number(spaceMatch[3]);
  const fracMatch = /^(\d+)\/(\d+)$/.exec(clean);
  if (fracMatch && Number(fracMatch[2])) return Number(fracMatch[1]) / Number(fracMatch[2]);
  return null;
}

export function formatNpsText(raw) {
  const text = String(raw ?? '').trim().replace(/^0\+/, '').replaceAll('+', ' ');
  return text || '—';
}

export function normalizeScheduleToken(raw = '40') {
  return String(raw ?? '40').trim().toUpperCase().replace(/^SCH(?:EDULE)?\s*/i, '');
}

export function normalizeClassRating(raw = '150#') {
  const match = /(\d+)/.exec(String(raw ?? ''));
  return match ? match[1] : '';
}

export function circularSection({ od, wall, corrosion = 0, millTolerance = 0 } = {}) {
  if (![od, wall, corrosion, millTolerance].every(Number.isFinite) || corrosion < 0 || millTolerance < 0 || millTolerance >= 100) {
    return null;
  }
  const effectiveWall = wall * (1 - millTolerance / 100) - corrosion;
  const id = od - 2 * effectiveWall;
  if (!(od > 0 && effectiveWall > 0 && id >= 0)) return null;
  const area = (Math.PI / 4) * (od ** 2 - id ** 2);
  const inertia = (Math.PI / 64) * (od ** 4 - id ** 4);
  return {
    od, id, effectiveWall, area, inertia,
    sectionModulus: (2 * inertia) / od,
    polarInertia: 2 * inertia,
    radiusOfGyration: Math.sqrt(inertia / area),
  };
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
  const rows = Array.isArray(options.pipeRows) ? options.pipeRows : [];
  const exact = npsNum === null ? null : rows.find((row) => {
    const rowNps = parseNpsValue(row.nps);
    const rowSch = normalizeScheduleToken(row.schedule);
    return rowNps !== null && Math.abs(rowNps - npsNum) < 1e-6 && rowSch === schToken
      && readFiniteNumber(row.odMm) > 0 && readFiniteNumber(row.wallMm) > 0;
  });

  if (!exact) {
    return {
      nominal_size: npsNum ?? 0, schedule: schToken, OD: null, t: null, Am: null, I: null,
      odMm: null, wallMm: null, sourceId: null, source: null, dataSource: 'missing',
      missing: true, warnings: [`Pipe NPS ${formatNpsText(sizeNps)} Sch ${schToken} not found in normalized PIPE DB.`],
    };
  }

  const odIn = Number(exact.odMm) / 25.4;
  const wallIn = Number(exact.wallMm) / 25.4;
  const section = circularSection({ od: odIn, wall: wallIn });
  return {
    nominal_size: npsNum, schedule: exact.schedule, OD: odIn, t: wallIn,
    Am: section?.area ?? null, I: section?.inertia ?? null,
    odMm: Number(exact.odMm), wallMm: Number(exact.wallMm),
    weightKgPerM: readFiniteNumber(exact.weightKgPerM),
    sourceId: exact.id ?? null, source: exact.source ?? 'data/normalized/pipes',
    dataSource: 'pipedata-db', missing: !section, warnings: [],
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
  const npsNum = parseNpsValue(line.sizeNps);
  const cls = normalizeClassRating(line.flange || '150#');
  const rows = Array.isArray(options.flangeRows) ? options.flangeRows : [];
  const matches = npsNum === null || !cls ? [] : rows.filter((row) => {
    const rowNps = parseNpsValue(row.nps);
    return rowNps !== null && Math.abs(rowNps - npsNum) < 1e-6 && normalizeClassRating(row.classRating) === cls
      && readFiniteNumber(row.flangeOdMm) > 0;
  });
  const preferred = matches.find((row) => String(row.subtype || '').toUpperCase() === 'WN') ?? matches[0] ?? null;
  if (preferred) {
    const odMm = Number(preferred.flangeOdMm);
    return {
      flangeOdMm: odMm, flgRadIn: odMm / 50.8, sourceId: preferred.id ?? null,
      source: preferred.source ?? 'data/normalized/flanges', dataSource: 'pipedata-db',
      missing: false, warnings: [],
    };
  }
  if (options.allowFlangeRatioEstimate) {
    const radIn = estimateFlangeRadiusIn(line.sizeNps, line.flange);
    const odMm = radIn * 50.8;
    return {
      flangeOdMm: odMm, flgRadIn: radIn, dataSource: 'ratio-estimate', missing: false,
      warnings: [`Flange NPS ${formatNpsText(line.sizeNps)} CL ${cls || '?'} missing in FLANGE DB; screening ratio estimate used.`],
    };
  }
  return {
    flangeOdMm: null, flgRadIn: null, dataSource: 'missing', missing: true,
    warnings: [`Flange NPS ${formatNpsText(line.sizeNps)} CL ${cls || '?'} has no source-backed OD in FLANGE DB.`],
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
