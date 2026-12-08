import { splitCsvRows } from '../sourceParsers/csvCells.js';
import { roundDim } from './sourceErrata.js';

const FLAT_CLASSES_1 = [
  ['150', 6, 13],
  ['300', 7, 14],
  ['400', 8, 15],
  ['600', 9, 16],
  ['900', 10, 17],
];

const FLAT_CLASSES_LARGE = [
  ['150', 6, 13],
  ['300', 7, 14],
  ['400', 8, 15],
  ['600', 9, 16],
];

const SPIRAL_CLASSES_1 = ['150', '300', '400', '600', '900', '1500', '2500'];
const SPIRAL_CLASSES_LARGE = ['150', '300', '400', '600', '900'];

export function parseFlatRingGasketCsv(text, options = {}) {
  const rows = splitCsvRows(text);
  const series = options.series ?? null;
  const standard = options.standard ?? (series ? `ASME B16.21 / B16.47 ${series}` : 'ASME B16.21');
  const classCols = series ? FLAT_CLASSES_LARGE : FLAT_CLASSES_1;
  const out = [];

  rows.slice(2).forEach((cells, idx) => {
    const nps = clean(cells[0]);
    if (!nps) return;
    const dn = normalizeDn(numberOrNull(cells[1]), nps);
    const idVal = numberOrNull(cells[3]);
    for (const [cls, odCol, wtCol] of classCols) {
      const odVal = numberOrNull(cells[odCol]);
      const wtVal = numberOrNull(cells[wtCol]);
      if (odVal === null && wtVal === null) continue;
      out.push(makeGasketRow({
        subtype: 'FLAT_RING',
        series,
        nps,
        dn,
        classRating: cls,
        facing: 'RF',
        standard,
        source: options.source ?? '',
        sourceRowNumber: idx + 3,
        dimensions: {
          outerDiaMm: tagged(odVal, `OD_${cls}#`, 'mm'),
          innerDiaMm: tagged(idVal, 'ID', 'mm'),
          thicknessMm: unavailable('thk'),
          landingIdMm: unavailable('landing id'),
          landingOdMm: unavailable('landing od'),
          pitchDiaMm: unavailable('pitch dia'),
        },
        weights: { weightKg: tagged(wtVal, `${cls}# wt`, 'kg') },
      }));
    }
  });
  return out;
}

export function parseSpiralWoundGasketCsv(text, options = {}) {
  const rows = splitCsvRows(text);
  const series = options.series ?? null;
  const standard = options.standard ?? (series ? `ASME B16.20 / B16.47 ${series}` : 'ASME B16.20');
  const out = [];

  rows.slice(2).forEach((cells, idx) => {
    const nps = clean(cells[0]);
    if (!nps) return;
    const dn = normalizeDn(numberOrNull(cells[1]), nps);
    const thkVal = numberOrNull(cells[series ? 27 : 32]);
    const list = series ? SPIRAL_CLASSES_LARGE : SPIRAL_CLASSES_1;

    list.forEach((cls, cIdx) => {
      const idVal = series ? numberOrNull(cells[2 + cIdx * 4]) : numberOrNull(cells[2 + cIdx]);
      const landId = series ? numberOrNull(cells[3 + cIdx * 4]) : numberOrNull(cells[9 + cIdx]);
      const landOd = series ? numberOrNull(cells[4 + cIdx * 4]) : numberOrNull(cells[cIdx < 4 ? 16 : 17]);
      const odVal = series ? numberOrNull(cells[5 + cIdx * 4]) : numberOrNull(cells[18 + cIdx]);
      const wtVal = numberOrNull(cells[(series ? 22 : 25) + cIdx]);
      if (odVal === null && idVal === null) return;
      out.push(makeGasketRow({
        subtype: 'SPIRAL_WOUND',
        series,
        nps,
        dn,
        classRating: cls,
        facing: 'RF',
        standard,
        source: options.source ?? '',
        sourceRowNumber: idx + 3,
        dimensions: {
          outerDiaMm: tagged(odVal, `od ${cls}`, 'mm'),
          innerDiaMm: tagged(idVal, `id ${cls}`, 'mm'),
          thicknessMm: tagged(thkVal, 'thk', 'mm'),
          landingIdMm: tagged(landId, `landing id ${cls}`, 'mm'),
          landingOdMm: tagged(landOd, `landing od ${cls}`, 'mm'),
          pitchDiaMm: unavailable('pitch dia'),
        },
        weights: { weightKg: tagged(wtVal, `${cls}# wt`, 'kg') },
      }));
    });
  });
  return out;
}

export function parseRtjGasketCsv(text, options = {}) {
  const rows = splitCsvRows(text);
  const style = options.style ?? 'R';
  return rows.slice(2).map((cells, idx) => {
    const ringNo = clean(cells[0]);
    if (!ringNo) return null;
    const isR = style === 'R';
    const odVal = isR ? null : numberOrNull(cells[2]);
    const idVal = isR ? null : numberOrNull(cells[3]);
    const pitchVal = isR ? numberOrNull(cells[2]) : (odVal !== null && idVal !== null ? roundDim((odVal + idVal) / 2, 2) : null);
    return makeGasketRow({
      subtype: 'RTJ',
      ringType: style,
      ringNo,
      nps: ringNo,
      dn: style === 'BX' ? numberOrNull(cells[10]) : null,
      classRating: 'RTJ',
      facing: 'RTJ',
      standard: 'ASME B16.20',
      source: options.source ?? '',
      sourceRowNumber: idx + 3,
      dimensions: {
        outerDiaMm: tagged(odVal, 'od', 'mm'),
        innerDiaMm: tagged(idVal, 'id', 'mm'),
        thicknessMm: tagged(isR ? (numberOrNull(cells[5]) ?? numberOrNull(cells[4])) : numberOrNull(cells[4]), isR ? 'H-height oct' : 'height', 'mm'),
        widthMm: tagged(numberOrNull(cells[isR ? 3 : 5]), isR ? 'A-width' : 'width', 'mm'),
        pitchDiaMm: isR ? tagged(pitchVal, 'P-pitch dia', 'mm') : (pitchVal !== null ? { value: pitchVal, basis: 'DERIVED_VALUE', sourceColumn: '(od+id)/2', unit: 'mm' } : unavailable('pitch dia')),
        landingIdMm: unavailable('landing id'),
        landingOdMm: unavailable('landing od'),
      },
      weights: { weightKg: tagged(numberOrNull(cells[isR ? 8 : 9]), 'wtkg', 'kg') },
    });
  }).filter(Boolean);
}

function makeGasketRow(data) {
  const tag = data.series ? `|${data.series.replace(/\s+/g, '')}` : '';
  const id = `GASKET|${data.subtype}${tag}|NPS${data.nps}|CL${data.classRating}|${data.facing}`;
  const hasDim = Object.values(data.dimensions).some((d) => d.value !== null);
  const dataStatus = hasDim && data.weights.weightKg.value !== null ? 'READY' : 'PARTIAL';
  return {
    id,
    componentType: 'GASKET',
    subtype: data.subtype,
    ...(data.series && { series: data.series }),
    ...(data.ringNo && { ringNo: data.ringNo }),
    ...(data.ringType && { ringType: data.ringType }),
    nps: String(data.nps),
    dn: data.dn,
    classRating: data.classRating,
    facing: data.facing,
    standard: data.standard,
    source: data.source,
    sourceRowNumber: data.sourceRowNumber,
    datasetVersion: 'pipedata-db/2026.06.dbphase89',
    dataStatus,
    dimensions: data.dimensions,
    weights: data.weights,
    provenance: { standard: data.standard, source: data.source, datasetVersion: 'pipedata-db/2026.06.dbphase89', dataStatus, sourceRowNumber: data.sourceRowNumber },
  };
}

function normalizeDn(dn, nps) {
  const num = Number(nps);
  if (Number.isFinite(num) && num >= 26 && dn === num) return num * 25;
  return dn;
}

const clean = (v) => { const t = String(v ?? '').trim(); return !t || /^(N\/A|SPA|spare)$/i.test(t) ? null : t; };
const numberOrNull = (v) => { const c = clean(v); const n = c !== null ? Number(c) : NaN; return Number.isFinite(n) ? roundDim(n, 3) : null; };
const unavailable = (col) => ({ value: null, basis: 'UNAVAILABLE', sourceColumn: col });
const tagged = (val, col, unit) => val === null ? unavailable(col) : { value: val, basis: 'SOURCE_VALUE', sourceColumn: col, unit };
