import { REDUCER_MATRIX_OD } from './reducerMatrixOd.generated.js';

// A relational projection of two explicit size rows in the SAME committed metric source.
// Never substitute another schedule, infer OD from NPS, or assign a reducer geometry type.
export function projectReducerMatrixRow(row) {
  if (!row || row.componentType !== 'REDUCER') return row;
  if (Object.hasOwn(row.dimensions || {}, 'smallEndOdMm')) return row;
  const source = row.source ?? row.provenance?.source;
  const matrix = Object.hasOwn(REDUCER_MATRIX_OD, source) ? REDUCER_MATRIX_OD[source] : null;
  if (!matrix) return row;
  const large = Object.hasOwn(matrix, row.largeNps) ? matrix[row.largeNps] : null;
  const small = Object.hasOwn(matrix, row.smallNps) ? matrix[row.smallNps] : null;
  const identityMatches = !!large && large[0] === row.sourceRowNumber;
  const value = identityMatches ? small?.[2] ?? null : null;
  const sourceIssue = !identityMatches ? 'SOURCE_ROW_MISMATCH'
    : !small ? 'SOURCE_SIZE_ABSENT'
    : value == null ? 'SOURCE_CELL_UNAVAILABLE'
    : large[2] != null && value >= large[2] ? 'NON_REDUCING_END_DIAMETERS' : null;
  const smallEndOdMm = {
    value, unit: 'mm', basis: value == null ? 'UNAVAILABLE' : 'SOURCE_VALUE',
    sourceColumn: `od [row=${row.smallNps},left-half]`,
    sourceRowNumber: identityMatches ? small?.[0] ?? null : null,
    sourceCell: identityMatches ? small?.[1] ?? null : null,
    ...(sourceIssue ? {sourceIssue} : {})
  };
  return {...row, dimensions: {...row.dimensions, smallEndOdMm}};
}
