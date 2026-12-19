// Flanged valve weights the Pipedata tables do not have, from the LOADCALC component-weight master:
// ball valves by bore and pattern (the VLV3 tables give one weight per size and do not say for which
// bore), the larger globe valves, triple-offset butterfly, ESDV and XCV. No Pipedata row is replaced.
import { splitCsvRows } from '../sourceParsers/csvCells.js';

export const LOADCALC_VALVE_VERSION = 'pipedata-db/2026.12.loadcalc-valves';
export const LOADCALC_VALVE_SOURCE = 'docs/LoadCalc/valve-weights.csv';
export const LOADCALC_VALVE_UPSTREAM = Object.freeze({
  repository: 'reallakshman19/LOADCALC',
  path: 'src/master-data/wtValveweights.json',
  commit: 'e420801b5a56fd7d285bd078e92f638a19970b97',
});
export const LOADCALC_VALVE_TYPES = Object.freeze({
  'Flanged Ball Valve -Full Bore': 'BALL_FULL_BORE',
  'Flanged Ball Valve-Reduced Bore': 'BALL_REDUCED_BORE',
  'Flanged Ball Valve -Short Pattern': 'BALL_SHORT_PATTERN',
  'Flanged Globe Valve': 'GLOBE',
  'Triple Offset Flanged Butterfly valve': 'BUTTERFLY_TRIPLE_OFFSET',
  'Instrument-ESDV/UZV': 'ESDV',
  'Instrument-XCV': 'XCV',
});
const HEADER = ['TypeDesc', 'NPS', 'DN', 'Class', 'RF-F/F', 'RTJ F/F', 'RF/RTJ KG', 'BW KG'];
const WEIGHT = 6, BUTTWELD = 7;
const CLASSES = ['150', '300', '600', '900', '1500', '2500'];
const NOTE = 'Weight from the LOADCALC component-weight master for this valve type. Not a manufacturer certificate; replace it with the vendor weight when known.';

export function parseLoadcalcValveSource(text) {
  const [header, ...body] = splitCsvRows(String(text).replace(/^\uFEFF/, ''));
  if (header?.join('|') !== HEADER.join('|')) throw Error('Unexpected LOADCALC valve source columns');
  const seen = new Set();
  const records = body.flatMap((cells, index) => {
    const line = index + 2;
    if (!cells.some(Boolean)) return [];
    const [code, nps, dn, classRating] = cells;
    const valveType = LOADCALC_VALVE_TYPES[code];
    if (!valveType) throw Error(`Unknown valve type ${code} on line ${line}`);
    if (!/^(?:\d+|\d+\+\d+\/\d+)$/.test(nps) || positive(dn) === null) throw Error(`Invalid size on line ${line}`);
    if (!CLASSES.includes(classRating)) throw Error(`Invalid class ${classRating} on line ${line}`);
    if (positive(cells[WEIGHT]) === null) throw Error(`Missing weight on line ${line}`);
    const key = [valveType, nps, classRating].join('|');
    if (seen.has(key)) throw Error(`Duplicate valve ${key}`);
    seen.add(key);
    return [{ valveType, nps, dn: Number(dn), classRating, line, cells }];
  });
  return records.flatMap((record) => rowsOf(record, lighterThanSmallerSize(record, records)));
}

export function buildLoadcalcValvePack(read) {
  const rows = parseLoadcalcValveSource(read(LOADCALC_VALVE_SOURCE));
  return {
    schema: 'pipedata-normalized-valves/v1',
    metadata: {
      family: 'VALVE',
      datasetVersion: LOADCALC_VALVE_VERSION,
      generationMode: 'SOURCE_BACKED_LOADCALC_VALVES',
      sourceFiles: [LOADCALC_VALVE_SOURCE],
      upstream: { ...LOADCALC_VALVE_UPSTREAM },
      sourceTableRows: new Set(rows.map((row) => row.sourceRowNumber)).size,
      rowCount: rows.length,
      sampledRowCount: rows.length,
    },
    rows,
  };
}

function rowsOf(record, smaller) {
  const lengths = { faceToFaceRfMm: fact(record, 4, 'mm'), faceToFaceRtjMm: fact(record, 5, 'mm') };
  const weight = weightFact(record);
  // One source weight covers both faces; an RTJ row needs an RTJ length.
  const facings = lengths.faceToFaceRtjMm.value === null ? ['RF'] : ['RF', 'RTJ'];
  return facings.map((facing) => {
    const length = lengths[facing === 'RF' ? 'faceToFaceRfMm' : 'faceToFaceRtjMm'].value;
    const dataStatus = length === null || weight.value === null ? 'PARTIAL' : 'READY';
    const base = { source: LOADCALC_VALVE_SOURCE, sourceRowNumber: record.line, datasetVersion: LOADCALC_VALVE_VERSION, dataStatus };
    const { valveType, nps, dn, classRating } = record;
    return {
      id: ['VALVE', valveType, 'FLANGED', `NPS${nps}`, `CL${classRating}`, facing].join('|'),
      componentType: 'VALVE', valveType, endType: 'FLANGED', classRating, facing, nps, dn,
      ...base,
      dimensions: structuredClone(lengths),
      weights: { rfRtjKg: { ...weight } },
      provenance: { ...base, notes: [NOTE], upstream: { ...LOADCALC_VALVE_UPSTREAM } },
      diagnostics: diagnosticsOf(record, weight, smaller),
    };
  });
}

function lighterThanSmallerSize(record, records) {
  return records
    .filter((other) => other.valveType === record.valveType && other.classRating === record.classRating && other.dn < record.dn && !tooLight(other))
    .sort((a, b) => b.dn - a.dn)
    .find((other) => Number(other.cells[WEIGHT]) > Number(record.cells[WEIGHT])) ?? null;
}

// A flanged valve cannot weigh less than the same valve with butt-weld ends.
function tooLight(record) {
  return positive(record.cells[BUTTWELD]) > positive(record.cells[WEIGHT]);
}

function weightFact(record) {
  const listed = fact(record, WEIGHT, 'kg');
  return tooLight(record) ? { ...listed, value: null, basis: 'UNAVAILABLE', sourceIssue: 'LIGHTER_THAN_BUTT_WELD' } : listed;
}

function diagnosticsOf(record, weight, smaller) {
  const warn = (code, message) => [{ code, severity: 'WARNING', message }];
  if (weight.sourceIssue) {
    return warn('SOURCE_WEIGHT_REJECTED', `The source lists ${record.cells[WEIGHT]} kg flanged but ${record.cells[BUTTWELD]} kg with butt-weld ends. The weight is left unavailable.`);
  }
  if (!smaller) return [];
  return warn('SOURCE_WEIGHT_STEP', `The source lists NPS ${smaller.nps} of this type and class as heavier (${smaller.cells[WEIGHT]} kg). Value kept as listed.`);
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
