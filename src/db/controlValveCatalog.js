import { splitCsvRows } from '../sourceParsers/csvCells.js';
import { roundDim } from './sourceErrata.js';

export function controlValveKey(row) {
  return [
    'VALVE',
    'CONTROL',
    'FLANGED',
    `NPS${row.nps}`,
    `CL${row.classRating}`,
    row.facing,
  ].join('|');
}

export function parseControlValveTable(text, options = {}) {
  const rows = splitCsvRows(text);
  const headers = rows[1] ?? [];
  const rawRecords = rows.slice(2).map((cells) =>
    Object.fromEntries(headers.map((header, columnIndex) => [header.trim(), clean(cells[columnIndex])]))
  );
  const unitScale = inferControlValveScale(rawRecords, options);
  return rawRecords.map((raw, index) => makeControlValveRow(raw, {
    ...options,
    unitScale,
    sourceRowNumber: index + 3,
    sourceColumns: headers.length,
  }));
}

function inferControlValveScale(rawRecords, options) {
  if (options.unitSystem === 'IMPERIAL') return 25.4;
  if (options.unitSystem === 'METRIC') return 1;
  const f2fValues = rawRecords
    .map((r) => numberOrNull(r['RF Face to Face']))
    .filter((v) => v !== null && v > 0);
  if (f2fValues.length) {
    return Math.max(...f2fValues) < 60 ? 25.4 : 1;
  }
  return String(options.classRating ?? '150') === '300' ? 25.4 : 1;
}

function makeControlValveRow(raw, options) {
  const classRating = String(options.classRating ?? '150');
  const unitScale = Number(options.unitScale ?? (classRating === '300' ? 25.4 : 1));
  const base = {
    componentType: 'VALVE',
    valveType: 'CONTROL',
    endType: 'FLANGED',
    classRating,
    facing: options.facing ?? 'RF',
    standard: options.standard ?? 'ASME B16.10',
    source: options.source ?? '',
    datasetVersion: options.datasetVersion ?? 'pipedata-db/2026.06.dbphase76',
    dataStatus: 'READY',
  };

  const row = {
    ...base,
    nps: String(raw['Control Valve NB inches']),
    dn: numberOrNull(raw['Control Valve NB mm']),
    sourceRowNumber: options.sourceRowNumber,
    dimensions: {
      faceToFaceRfMm: taggedNumber(raw['RF Face to Face'], 'RF Face to Face', unitScale),
      faceToFaceRtjMm: taggedNumber(raw['RTJ Face to Face'], 'RTJ Face to Face', unitScale),
      heightMm: taggedNumber(raw['Height'], 'Height', unitScale),
      diaphragmDiaMm: taggedNumber(raw['Diaphram Diameter'], 'Diaphram Diameter', unitScale),
      sideHandwheelStandoutMm: taggedNumber(raw['Side HW Standout'], 'Side HW Standout', unitScale),
      sideHandwheelDiaMm: taggedNumber(raw['Side HW Diameter'], 'Side HW Diameter', unitScale),
    },
    weights: {
      rfRtjKg: taggedNumber(raw['weight RF/RTJ'], 'weight RF/RTJ', unitScale),
      buttWeldKg: taggedNumber(raw['weight BW'], 'weight BW', unitScale),
    },
    provenance: {
      standard: base.standard,
      source: base.source,
      datasetVersion: base.datasetVersion,
      dataStatus: 'READY',
      sourceRowNumber: options.sourceRowNumber,
    },
  };

  row.id = controlValveKey(row);
  row.dataStatus = hasUnavailable(row) ? 'PARTIAL' : 'READY';
  row.provenance.dataStatus = row.dataStatus;
  return row;
}

function taggedNumber(value, sourceColumn, unitScale) {
  let parsed = numberOrNull(value);
  if (parsed !== null && !sourceColumn.includes('weight')) {
    parsed = roundDim(parsed * unitScale, 3);
  } else if (parsed !== null) {
    parsed = roundDim(parsed, 3);
  }
  return parsed === null
    ? { value: null, basis: 'UNAVAILABLE', sourceColumn }
    : { value: parsed, basis: 'SOURCE_VALUE', sourceColumn, unit: sourceColumn.includes('weight') ? 'kg' : 'mm' };
}

function hasUnavailable(row) {
  const tagged = [...Object.values(row.dimensions), ...Object.values(row.weights)];
  return tagged.some((item) => item.basis === 'UNAVAILABLE');
}

function clean(value) {
  const text = String(value ?? '').trim();
  return text === '' || text === 'N/A' || text === 'SPA' ? null : text;
}

function numberOrNull(value) {
  const cleaned = clean(value);
  if (cleaned === null) return null;
  const numeric = Number(cleaned);
  return Number.isFinite(numeric) ? numeric : null;
}
