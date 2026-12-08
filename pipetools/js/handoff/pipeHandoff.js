import { SPL2_DB } from '../../../spl2-bundle/js/spl2/spl2_database.js';
import { getPipeSpanSchedules, listPipeSpanRows } from '../pipeSpan/calculate.js';

const BUNDLE_NPS_BY_VALUE = new Map([
  [0.5, '½'], [0.75, '¾'], [1.25, '1¼'], [1.5, '1½'], [2.5, '2½'], [3.5, '3½'],
]);

const SPAN_SCHED_MAP = new Map([
  ['40', 'Sch 40'], ['40S', 'Sch 40'], ['SCH 40', 'Sch 40'], ['SCH40', 'Sch 40'],
  ['80', 'Sch 80'], ['80S', 'Sch 80'], ['SCH 80', 'Sch 80'], ['SCH80', 'Sch 80'],
  ['STD', 'STD'], ['XS', 'XS'], ['10S', '10S'],
]);

export function parsePipeNpsValue(raw) {
  const text = String(raw ?? '').replace(/^0\+/, '').replaceAll('+', ' ').replace(/["']/g, '').trim();
  if (!text) return NaN;
  const direct = Number(text);
  if (Number.isFinite(direct)) return direct;
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(text);
  if (mixed && Number(mixed[3])) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(text);
  if (frac && Number(frac[2])) return Number(frac[1]) / Number(frac[2]);
  return NaN;
}

export function normalizePipeHandoff(row) {
  if (!row || typeof row !== 'object') return fail('Select a valid PIPE row before sending.');
  const component = String(row.componentType ?? row.component ?? '').trim().toUpperCase();
  if (component !== 'PIPE') return fail(`Only PIPE rows can be sent to calculators (got ${component || 'UNKNOWN'}).`);

  const npsNum = parsePipeNpsValue(row.nps);
  const odMm = numericDim(row.odMm ?? row.dimensions?.odMm);
  const wallMm = numericDim(row.wallMm ?? row.thicknessMm ?? row.dimensions?.wallMm ?? row.dimensions?.thicknessMm);
  if (!Number.isFinite(npsNum) || npsNum <= 0) return fail('Selected PIPE row has missing or invalid NPS.');
  if (!Number.isFinite(odMm) || odMm <= 0) return fail('Selected PIPE row has unavailable OD (null is never coerced to 0).');
  if (!Number.isFinite(wallMm) || wallMm <= 0) return fail('Selected PIPE row has unavailable wall thickness.');
  if (wallMm * 2 >= odMm) return fail('Selected PIPE row wall thickness exceeds pipe radius.');

  const scheduleRaw = String(row.schedule ?? row.scheduleOrRating ?? '').trim();
  const materialRaw = String(row.materialFamily ?? row.material ?? 'CS').trim().toUpperCase();
  const material = materialRaw.includes('SS') ? 'SS' : 'CS';

  return {
    ok: true,
    sourceId: String(row.id ?? `PIPE|NPS${npsNum}|${scheduleRaw || 'STD'}`),
    npsRaw: String(row.nps ?? npsNum),
    npsNum,
    dn: numericDim(row.dn),
    scheduleRaw: scheduleRaw || 'STD',
    odMm,
    wallMm,
    material,
  };
}

export function toPipeSpanHandoff(row) {
  const base = normalizePipeHandoff(row);
  if (!base.ok) return base;

  const spanSched = mapScheduleToPipeSpan(base.scheduleRaw);
  const catalogRows = listPipeSpanRows();
  const exactRow = catalogRows.find((item) => Number(item.nps) === base.npsNum && item.schedule === spanSched) || null;
  const fallbackNps = closestCatalogNps(catalogRows, base.npsNum);
  const fallbackSched = getPipeSpanSchedules(fallbackNps)[0] || 'Sch 40';

  return {
    ok: true,
    target: 'Pipe Span',
    sourceId: base.sourceId,
    exactCatalogMatch: Boolean(exactRow),
    spanPatch: {
      nps: exactRow ? exactRow.nps : fallbackNps,
      schedule: exactRow ? exactRow.schedule : fallbackSched,
      material: base.material,
      customRow: exactRow ? null : {
        nps: base.npsNum,
        schedule: base.scheduleRaw,
        odMm: base.odMm,
        thicknessMm: base.wallMm,
        insulationMm: defaultInsulationMm(base.npsNum),
        sourceId: base.sourceId,
      },
      handoffSource: {
        id: base.sourceId,
        nps: base.npsNum,
        schedule: base.scheduleRaw,
        odMm: base.odMm,
        wallMm: base.wallMm,
        exactMatch: Boolean(exactRow),
      },
    },
  };
}

export function toBundleHandoff(row) {
  const base = normalizePipeHandoff(row);
  if (!base.ok) return base;

  const npsKey = BUNDLE_NPS_BY_VALUE.get(base.npsNum) ?? String(base.npsNum);
  const entry = SPL2_DB.pipe_schedules[npsKey];
  if (!entry) return fail(`NPS ${base.npsRaw} is outside the 2D Bundle Calc schedule table.`);

  const schKey = matchBundleSchedule(entry.schedules, base.scheduleRaw);
  if (!schKey) return fail(`Schedule ${base.scheduleRaw} is not available for NPS ${npsKey} in 2D Bundle Calc.`);

  const matKeys = Object.keys(SPL2_DB.modulus.values);
  const matKey = base.material === 'SS'
    ? matKeys.find((k) => k.includes('Austenitic')) ?? matKeys[0]
    : matKeys.find((k) => k.includes('Carbon steels, C ≤')) ?? matKeys[0];

  return {
    ok: true,
    target: '2D Bundle Calc',
    sourceId: base.sourceId,
    bundlePatch: {
      nps: npsKey,
      schedule: schKey,
      material: matKey,
      odMm: base.odMm,
      wallMm: base.wallMm,
    },
  };
}

function mapScheduleToPipeSpan(raw) {
  const upper = String(raw ?? '').trim().toUpperCase();
  return SPAN_SCHED_MAP.get(upper) || String(raw ?? '').trim() || 'Sch 40';
}

function matchBundleSchedule(schedules = {}, raw) {
  const keys = Object.keys(schedules);
  if (!keys.length) return null;
  const upper = String(raw ?? '').trim().toUpperCase().replace(/^SCH\s*/, '');
  const candidates = [upper, `${upper}.0`, upper.replace(/S$/, 'S'), upper === '40' ? 'STD' : '', upper === '80' ? 'XS' : ''].filter(Boolean);
  for (const candidate of candidates) {
    const found = keys.find((k) => k.toUpperCase() === candidate);
    if (found) return found;
  }
  return keys.includes('STD') ? 'STD' : keys[0];
}

function closestCatalogNps(rows, target) {
  const unique = [...new Set(rows.map((r) => Number(r.nps)))].sort((a, b) => a - b);
  return unique.reduce((best, curr) => Math.abs(curr - target) < Math.abs(best - target) ? curr : best, unique[0]);
}

function defaultInsulationMm(nps) {
  if (nps <= 1) return 40;
  if (nps <= 2.5) return 50;
  if (nps <= 6) return 100;
  if (nps <= 18) return 120;
  return 140;
}

function numericDim(value) {
  if (value === null || value === undefined || value === '') return NaN;
  const raw = typeof value === 'object' && 'value' in value ? value.value : value;
  if (raw === null || raw === undefined || raw === '') return NaN;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

function fail(reason) {
  return { ok: false, reason };
}
