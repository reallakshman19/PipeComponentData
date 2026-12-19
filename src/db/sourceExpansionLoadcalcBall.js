// Flanged ball-valve weights by bore and pattern, from the LOADCALC component-weight master.
// The VLV3 source tables give one weight per size and do not say for which bore, so these rows
// are separate valve types beside BALL and never replace a BALL row.
import { splitCsvRows } from '../sourceParsers/csvCells.js';

export const LOADCALC_BALL_VERSION = 'pipedata-db/2026.12.loadcalc-ball';
export const LOADCALC_BALL_SOURCE = 'docs/LoadCalc/ball-valve-weights.csv';
export const LOADCALC_BALL_UPSTREAM = Object.freeze({
  repository: 'reallakshman19/LOADCALC',
  path: 'src/master-data/wtValveweights.json',
  commit: 'e420801b5a56fd7d285bd078e92f638a19970b97',
});
export const BALL_VARIANTS = Object.freeze({
  'VLV3-1': 'BALL_FULL_BORE',
  VLV3: 'BALL_REDUCED_BORE',
  'VLV3-2': 'BALL_SHORT_PATTERN',
});
const HEADER = ['Type', 'TypeDesc', 'NPS', 'DN', 'Class', 'RF-F/F', 'RTJ F/F', 'RF/RTJ KG'];
const CLASSES = ['150', '300', '600', '900', '1500', '2500'];
const NOTE = 'Weight from the LOADCALC component-weight master for this bore or pattern. Not a manufacturer certificate; replace it with the vendor weight when known.';

export function parseLoadcalcBallSource(text) {
  const [header, ...body] = splitCsvRows(String(text).replace(/^\uFEFF/, ''));
  if (header?.join('|') !== HEADER.join('|')) throw Error('Unexpected LOADCALC ball source columns');
  const seen = new Set();
  const records = body.flatMap((cells, index) => {
    const line = index + 2;
    if (!cells.some(Boolean)) return [];
    const [code, , nps, dn, classRating] = cells;
    const valveType = BALL_VARIANTS[code];
    if (!valveType) throw Error(`Unknown ball valve type ${code} on line ${line}`);
    if (!/^(?:\d+|\d+\+\d+\/\d+)$/.test(nps) || positive(dn) === null) throw Error(`Invalid size on line ${line}`);
    if (!CLASSES.includes(classRating)) throw Error(`Invalid class ${classRating} on line ${line}`);
    if (positive(cells[7]) === null) throw Error(`Missing weight on line ${line}`);
    const key = [valveType, nps, classRating].join('|');
    if (seen.has(key)) throw Error(`Duplicate ball valve ${key}`);
    seen.add(key);
    return [{ valveType, nps, dn: Number(dn), classRating, line, cells }];
  });
  return records.flatMap((record) => rowsOf(record, lighterThanSmallerSize(record, records)));
}

export function buildLoadcalcBallPack(read) {
  const rows = parseLoadcalcBallSource(read(LOADCALC_BALL_SOURCE));
  return {
    schema: 'pipedata-normalized-valves/v1',
    metadata: {
      family: 'VALVE',
      datasetVersion: LOADCALC_BALL_VERSION,
      generationMode: 'SOURCE_BACKED_LOADCALC_BALL_BORE',
      sourceFiles: [LOADCALC_BALL_SOURCE],
      upstream: { ...LOADCALC_BALL_UPSTREAM },
      sourceTableRows: new Set(rows.map((row) => row.sourceRowNumber)).size,
      rowCount: rows.length,
      sampledRowCount: rows.length,
    },
    rows,
  };
}

function rowsOf(record, smaller) {
  const lengths = { faceToFaceRfMm: fact(record, 5, 'mm'), faceToFaceRtjMm: fact(record, 6, 'mm') };
  // One source weight covers both faces; an RTJ row needs an RTJ length.
  const facings = lengths.faceToFaceRtjMm.value === null ? ['RF'] : ['RF', 'RTJ'];
  return facings.map((facing) => {
    const length = lengths[facing === 'RF' ? 'faceToFaceRfMm' : 'faceToFaceRtjMm'].value;
    const dataStatus = length === null ? 'PARTIAL' : 'READY';
    const base = { source: LOADCALC_BALL_SOURCE, sourceRowNumber: record.line, datasetVersion: LOADCALC_BALL_VERSION, dataStatus };
    const { valveType, nps, dn, classRating } = record;
    return {
      id: ['VALVE', valveType, 'FLANGED', `NPS${nps}`, `CL${classRating}`, facing].join('|'),
      componentType: 'VALVE', valveType, endType: 'FLANGED', classRating, facing, nps, dn,
      ...base,
      dimensions: structuredClone(lengths),
      weights: { rfRtjKg: fact(record, 7, 'kg') },
      provenance: { ...base, notes: [NOTE], upstream: { ...LOADCALC_BALL_UPSTREAM } },
      diagnostics: smaller ? [{
        code: 'SOURCE_WEIGHT_STEP', severity: 'WARNING',
        message: `The source lists NPS ${smaller.nps} of this type and class as heavier (${smaller.cells[7]} kg). Value kept as listed.`,
      }] : [],
    };
  });
}

function lighterThanSmallerSize(record, records) {
  return records
    .filter((other) => other.valveType === record.valveType && other.classRating === record.classRating && other.dn < record.dn)
    .sort((a, b) => b.dn - a.dn)
    .find((other) => Number(other.cells[7]) > Number(record.cells[7])) ?? null;
}

function fact(record, index, unit) {
  const value = positive(record.cells[index]);
  return {
    value, unit, basis: value === null ? 'UNAVAILABLE' : 'SOURCE_VALUE',
    sourceColumn: HEADER[index], sourceColumnNumber: index + 1, sourceCell: record.cells[index] ?? null,
  };
}

function positive(text) {
  return /^\d+(?:\.\d+)?$/.test(text ?? '') && Number(text) > 0 ? Number(text) : null;
}
