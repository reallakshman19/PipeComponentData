import { splitCsvRows } from '../sourceParsers/csvCells.js';
import { roundDim } from './sourceErrata.js';

export function parseButterflyLugCsv(text, options = {}) {
  const rows = splitCsvRows(text);
  const classRating = String(options.classRating ?? '150');
  const source = options.source ?? '';
  const ds = 'pipedata-db/2026.06.dbphase89';
  return rows.slice(3).map((cells, idx) => {
    const nps = clean(cells[0]);
    if (!nps) return null;
    const f2f = num(cells[2]);
    const ht = num(cells[3]);
    const wt = num(cells[15]);
    const dataStatus = f2f !== null && wt !== null ? 'READY' : 'PARTIAL';
    return {
      id: `VALVE|BUTTERFLY_LUG|LUG|NPS${nps}|CL${classRating}|RF`,
      componentType: 'VALVE',
      valveType: 'BUTTERFLY_LUG',
      endType: 'LUG',
      classRating,
      facing: 'RF',
      standard: 'ASME B16.10',
      source,
      datasetVersion: ds,
      nps,
      dn: num(cells[1]),
      sourceRowNumber: idx + 4,
      dataStatus,
      dimensions: {
        faceToFaceMm: tagged(f2f, 'f to f', 'mm'),
        overallHeightMm: tagged(ht, 'oa ht', 'mm'),
        handleLugMm: tagged(num(cells[4]), 'handl lug', 'mm'),
        lugSquareMm: tagged(num(cells[5]), 'lud sq', 'mm'),
        bodyWidthMm: tagged(num(cells[6]), 'width', 'mm'),
        innerDiaMm: tagged(num(cells[7]), 'int dia', 'mm'),
        centreToEndMm: tagged(num(cells[8]), 'ctr to end', 'mm'),
        boltPcdMm: tagged(num(cells[9]), 'pcd', 'mm'),
        boltCount: num(cells[10]),
        boltDiaUnc: clean(cells[11]),
        boltSizeMetric: clean(cells[16]),
        boltLengthMm: tagged(num(cells[17]), 'blt len', 'mm'),
      },
      weights: { waferKg: tagged(wt, 'Weight KG', 'kg') },
      provenance: { standard: 'ASME B16.10', source, datasetVersion: ds, dataStatus, sourceRowNumber: idx + 4 },
    };
  }).filter(Boolean);
}

export function parseB1647SeriesBCsv(text, classRating, source) {
  const rows = splitCsvRows(text);
  const out = [];
  rows.slice(2).forEach((cells, idx) => {
    const nps = clean(cells[0]);
    if (!nps) return;
    const od = num(cells[2]);
    if (od === null) return;
    const common = {
      componentType: 'FLANGE',
      nps,
      dn: num(cells[1]),
      classRating: String(classRating),
      facing: 'RF',
      unitSystem: 'METRIC',
      standard: 'ASME B16.47 Series B',
      source,
      sourceRow: idx + 3,
      datasetVersion: 'pipedata-db/2026.06.dbphase89',
      flangeOdMm: od,
      flangeThicknessMm: num(cells[3]),
      rfDiaMm: num(cells[4]),
      pcdMm: num(cells[5]),
      boltCount: num(cells[6]),
      boltSizeUnc: clean(cells[7]),
      isoBoltSizeMm: num(cells[17]),
      rfHeightMm: num(cells[11]),
      hubXMm: num(cells[10]),
      weldDiaMm: num(cells[18]),
      wnLengthMm: num(cells[13]),
    };
    const wnWeight = num(cells[15]);
    out.push({
      ...common,
      subtype: 'WN',
      id: `FLANGE|WN|B1647B|NPS${nps}|CL${classRating}|RF`,
      weightKg: wnWeight,
      dataStatus: wnWeight !== null ? 'READY' : 'PARTIAL',
    });
    const blindThk = num(cells[14]);
    const blindWt = num(cells[16]);
    if (blindThk !== null || blindWt !== null) {
      out.push({
        ...common,
        subtype: 'BLIND',
        id: `FLANGE|BLIND|B1647B|NPS${nps}|CL${classRating}|RF`,
        blindThicknessMm: blindThk,
        hubXMm: null,
        weldDiaMm: null,
        wnLengthMm: null,
        weightKg: blindWt,
        dataStatus: blindWt !== null ? 'READY' : 'PARTIAL',
      });
    }
  });
  return out;
}

export function parseB1647SeriesACsv(text, classRating, source) {
  const rows = splitCsvRows(text);
  const out = [];
  rows.slice(2).forEach((cells, idx) => {
    const nps = clean(cells[0]);
    if (!nps) return;
    const od = num(cells[2]);
    if (od === null) return;
    const common = {
      componentType: 'FLANGE',
      nps,
      dn: num(cells[1]),
      classRating: String(classRating),
      facing: 'RF',
      unitSystem: 'METRIC',
      standard: 'ASME B16.47 Series A',
      source,
      sourceRow: idx + 3,
      datasetVersion: 'pipedata-db/2026.06.dbphase89',
      flangeOdMm: od,
      flangeThicknessMm: num(cells[3]),
      rfDiaMm: num(cells[10]),
      rfHeightMm: num(cells[11]),
      pcdMm: num(cells[18]),
      boltCount: num(cells[19]),
      boltSizeUnc: clean(cells[20]),
      isoBoltSizeMm: num(cells[25]),
      hubXMm: num(cells[4]),
      weldDiaMm: num(cells[43]),
      wnLengthMm: num(cells[8]),
    };
    const wnWeight = num(cells[26]);
    out.push({
      ...common,
      subtype: 'WN',
      id: `FLANGE|WN|B1647A|NPS${nps}|CL${classRating}|RF`,
      weightKg: wnWeight,
      dataStatus: wnWeight !== null ? 'READY' : 'PARTIAL',
    });
    const blindThk = num(cells[34]);
    const blindWt = num(cells[28]);
    if (blindThk !== null || blindWt !== null) {
      out.push({
        ...common,
        subtype: 'BLIND',
        id: `FLANGE|BLIND|B1647A|NPS${nps}|CL${classRating}|RF`,
        blindThicknessMm: blindThk,
        hubXMm: null,
        weldDiaMm: null,
        wnLengthMm: null,
        weightKg: blindWt,
        dataStatus: blindWt !== null ? 'READY' : 'PARTIAL',
      });
    }
  });
  return out;
}

export function deriveRtjFlangeVariantRows(flangeRows) {
  return flangeRows
    .filter((r) => r.rtjRfDiaMm != null && r.rtjRfDiaMm > 0)
    .map((r) => ({
      ...r,
      id: r.id.replace(/\|METRIC$/, '|RTJ'),
      facing: 'RTJ',
      rfDiaMm: r.rtjRfDiaMm,
      rfHeightMm: r.rtjRfHeightMm ?? r.rfHeightMm,
    }));
}

const clean = (v) => { const t = String(v ?? '').trim(); return !t || /^(N\/A|SPA)$/i.test(t) ? null : t; };
const num = (v) => { const c = clean(v); const n = c !== null ? Number(c) : NaN; return Number.isFinite(n) ? roundDim(n, 3) : null; };
const tagged = (val, col, unit) => val === null ? { value: null, basis: 'UNAVAILABLE', sourceColumn: col } : { value: val, basis: 'SOURCE_VALUE', sourceColumn: col, unit };
