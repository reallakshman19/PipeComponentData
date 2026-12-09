import { splitCsvRows } from '../sourceParsers/csvCells.js';
import { roundDim } from './sourceErrata.js';

const FTSC_MAP = [
  ['Ftsc1_', 'ELBOW_90'],
  ['Ftsc2_', 'TEE_STRAIGHT'],
  ['Ftsc3_', 'CROSS'],
  ['Ftsc4_', 'ELBOW_45'],
  ['Ftsc5_', 'STREET_ELBOW_90'],
  ['Ftsc6_', 'COUPLING'],
  ['Ftsc7_', 'HALF_COUPLING'],
  ['Ftsc8_', 'CAP'],
];

const FTSW_MAP = [
  ['Ftsw1_', 'ELBOW_90'],
  ['Ftsw2_', 'ELBOW_45'],
  ['Ftsw3_', 'TEE_STRAIGHT'],
  ['Ftsw4_', 'CROSS'],
  ['Ftsw5_', 'COUPLING'],
  ['Ftsw6_', 'HALF_COUPLING'],
  ['Ftsw7_', 'CAP'],
];

export function parseFtscCsv(text, source) {
  const file = String(source).split('/').pop() ?? '';
  const found = FTSC_MAP.find(([prefix]) => file.startsWith(prefix));
  if (!found) return [];
  const ratingMatch = /_(2000|3000|6000|9000)_/.exec(file);
  const schedule = ratingMatch?.[1] ?? '3000';
  const rows = splitCsvRows(text);
  const headers = (rows[1] ?? []).map((h) => h.trim());
  return rows.slice(2).map((cells, idx) => {
    const raw = Object.fromEntries(headers.map((h, i) => [h, clean(cells[i])]));
    const nps = raw.NB;
    if (!nps) return null;
    const ce = num(raw.A) ?? num(raw.Length);
    const od = num(raw.H) ?? num(raw.Diameter);
    const wt = num(raw.WT) ?? num(raw.Kg);
    const thk = num(raw.G) ?? num(raw.Thickness);
    const thdLen = num(raw.B);
    const street = found[1] === 'STREET_ELBOW_90';
    const femaleColumn = Object.hasOwn(raw, 'FMCtrToEnd') ? 'FMCtrToEnd' : 'A - FMCtrToEnd';
    const maleColumn = Object.hasOwn(raw, 'MCtrToEnd') ? 'MCtrToEnd' : 'J - MCtrToEnd';
    const female = street ? num(raw[femaleColumn]) : null;
    const male = street ? num(raw[maleColumn]) : null;
    if (ce === null && od === null && wt === null && female === null && male === null) return null;
    return makeForgedFittingRow({
      subtype: found[1],
      endType: 'THREADED',
      nps,
      dn: num(raw.DN),
      schedule,
      source,
      sourceRowNumber: idx + 3,
      dimensions: {
        ...(street ? {
          femaleCenterToEndMm: tagged(female, femaleColumn, 'mm'),
          maleCenterToEndMm: tagged(male, maleColumn, 'mm'),
        } : {
          odMm: tagged(od, raw.H ? 'H' : 'Diameter', 'mm'),
          centerToEndMm: tagged(ce, raw.A ? 'A' : 'Length', 'mm'),
        }),
        ...(thk !== null && { thicknessMm: tagged(thk, raw.G ? 'G' : 'Thickness', 'mm') }),
        ...(thdLen !== null && { threadLengthMm: tagged(thdLen, 'B', 'mm') }),
      },
      weights: { weightKg: tagged(wt, raw.WT ? 'WT' : 'Kg', 'kg') },
    });
  }).filter(Boolean);
}

export function parseFtswCsv(text, source) {
  const file = String(source).split('/').pop() ?? '';
  const found = FTSW_MAP.find(([prefix]) => file.startsWith(prefix));
  if (!found) return [];
  const ratingMatch = /_(2000|3000|6000|9000)_/.exec(file);
  const schedule = ratingMatch?.[1] ?? '3000';
  const rows = splitCsvRows(text);
  const headers = (rows[1] ?? []).map((h) => h.trim());
  return rows.slice(2).map((cells, idx) => {
    const raw = Object.fromEntries(headers.map((h, i) => [h, clean(cells[i])]));
    const nps = raw.NB;
    if (!nps) return null;
    const ceCol = found[1] === 'ELBOW_45' ? '45degEll_CtoE' : (raw['Ctr To End'] ? 'Ctr To End' : 'CtrToEnd');
    const ce = num(raw[ceCol]) ?? num(raw.CplgLen) ?? num(raw['E CplgLen']);
    const od = num(raw.SocketDia);
    const bore = num(raw.Bore);
    const depth = num(raw['Socket Depth']);
    const thk = num(raw['Socket Thk']);
    const wt = num(raw.Kg);
    if (ce === null && od === null && wt === null) return null;
    return makeForgedFittingRow({
      subtype: found[1],
      endType: 'SOCKET_WELD',
      nps,
      dn: num(raw.DN),
      schedule,
      source,
      sourceRowNumber: idx + 3,
      dimensions: {
        odMm: tagged(od, 'SocketDia', 'mm'),
        centerToEndMm: tagged(ce, ceCol, 'mm'),
        ...(bore !== null && { boreMm: tagged(bore, 'Bore', 'mm') }),
        ...(depth !== null && { socketDepthMm: tagged(depth, 'Socket Depth', 'mm') }),
        ...(thk !== null && { thicknessMm: tagged(thk, 'Socket Thk', 'mm') }),
      },
      weights: { weightKg: tagged(wt, 'Kg', 'kg') },
    });
  }).filter(Boolean);
}

export function parseLineBlankCsv(text, source) {
  const file = String(source).split('/').pop() ?? '';
  const isRtj = /^Blnu1a_/i.test(file);
  const clsMatch = /_\d+_(\d+)_/.exec(file);
  const classRating = clsMatch?.[1] ?? '150';
  const rows = splitCsvRows(text);
  const headers = (rows[1] ?? []).map((h) => h.trim());
  const ds = 'pipedata-db/2026.06.dbphase89';

  return rows.slice(2).map((cells, idx) => {
    const raw = Object.fromEntries(headers.map((h, i) => [i === 1 ? 'DN' : h, clean(cells[i])]));
    const nps = raw.NB;
    if (!nps) return null;
    const idMm = num(raw.ID);
    const outerDiaMm = num(raw.OD);
    const c2c = num(raw.CRS);
    const thk = num(raw.THK);
    const wt = num(raw.Kg);
    if (outerDiaMm === null && c2c === null && thk === null) return null;
    const facing = isRtj ? 'RTJ' : 'RF';
    const dataStatus = outerDiaMm !== null && thk !== null && wt !== null ? 'READY' : 'PARTIAL';
    return {
      id: `LINE_BLANK|FIGURE_8_BLANK|NPS${nps}|CL${classRating}|${facing}`,
      componentType: 'LINE_BLANK',
      subtype: 'FIGURE_8_BLANK',
      nps,
      dn: num(raw.DN),
      classRating,
      facing,
      standard: 'ASME B16.48',
      source,
      sourceRowNumber: idx + 3,
      datasetVersion: ds,
      dataStatus,
      dimensions: {
        centerToCenterMm: tagged(c2c, 'CRS', 'mm'),
        outerDiaMm: tagged(outerDiaMm, 'OD', 'mm'),
        innerDiaMm: tagged(idMm, 'ID', 'mm'),
        thicknessMm: tagged(thk, 'THK', 'mm'),
        webWidthMm: tagged(num(raw['WEB WID']), 'WEB WID', 'mm'),
        webThicknessMm: tagged(num(raw.WebThk), 'WebThk', 'mm'),
      },
      weights: { weightKg: tagged(wt, 'Kg', 'kg') },
      provenance: { standard: 'ASME B16.48', source, datasetVersion: ds, dataStatus, sourceRowNumber: idx + 3 },
    };
  }).filter(Boolean);
}

function makeForgedFittingRow(d) {
  const ds = 'pipedata-db/2026.06.dbphase89';
  const lengthComplete = d.subtype === 'STREET_ELBOW_90'
    ? d.dimensions.femaleCenterToEndMm?.value != null && d.dimensions.maleCenterToEndMm?.value != null
    : d.dimensions.centerToEndMm?.value != null;
  const dataStatus = lengthComplete && d.weights.weightKg.value !== null ? 'READY' : 'PARTIAL';
  return {
    id: `FITTING|${d.subtype}|${d.endType}|NPS${d.nps}|CL${d.schedule}|METRIC`,
    componentType: 'FITTING',
    subtype: d.subtype,
    endType: d.endType,
    nps: d.nps,
    dn: d.dn,
    schedule: d.schedule,
    unitSystem: 'METRIC',
    standard: 'ASME B16.11',
    source: d.source,
    sourceRowNumber: d.sourceRowNumber,
    datasetVersion: ds,
    dataStatus,
    dimensions: d.dimensions,
    weights: d.weights,
    provenance: { standard: 'ASME B16.11', source: d.source, datasetVersion: ds, dataStatus, sourceRowNumber: d.sourceRowNumber },
  };
}

const clean = (v) => { const t = String(v ?? '').trim(); return !t || /^(N\/A|N\/N|SPA)$/i.test(t) ? null : t; };
const num = (v) => { const c = clean(v); const n = c !== null ? Number(c) : NaN; return Number.isFinite(n) ? roundDim(n, 3) : null; };
const tagged = (val, col, unit) => val === null ? { value: null, basis: 'UNAVAILABLE', sourceColumn: col } : { value: val, basis: 'SOURCE_VALUE', sourceColumn: col, unit };
