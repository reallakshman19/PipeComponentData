const norm = (value) => String(value ?? '').trim().toUpperCase();
const same = (a, b) => norm(a) === norm(b);

export function isFacingApplicable(filters = {}) {
  return !filters.facing || same(filters.endType, 'FLANGED');
}

export function getRowSubtype(row = {}) {
  return row.subtype ?? row.valveType ?? row.flangeType ?? row.fittingType
    ?? row.reducerType ?? row.oletType ?? row.supportType ?? row.supportKind ?? row.type ?? null;
}

export function filterPipeSpecRows(rows = [], filters = {}) {
  return rows.filter((row) => rowMatchesFilters(row, filters));
}

export function rowMatchesFilters(row = {}, filters = {}) {
  if (filters.component && !same(row.componentType ?? row.component ?? row.componentFamily ?? row.family, filters.component)) return false;
  if (filters.subtype && !matchSubtype(getRowSubtype(row), filters.subtype)) return false;
  if (filters.valveType && !matchValve(row.valveType ?? getRowSubtype(row), filters.valveType)) return false;
  if (filters.flangeType && !same(row.flangeType ?? getRowSubtype(row), filters.flangeType)) return false;
  if (filters.fittingType && !matchFitting(row.fittingType ?? getRowSubtype(row), filters.fittingType)) return false;
  if (filters.reducerType && !same(row.reducerType ?? getRowSubtype(row), filters.reducerType)) return false;
  if (filters.oletType && !same(row.oletType ?? getRowSubtype(row), filters.oletType)) return false;
  if (filters.endType && !same(row.endType ?? row.endConnection, filters.endType)) return false;
  if (filters.facing && !same(row.facing, filters.facing)) return false;
  if (filters.classRating && !same(row.classRating, stripClass(filters.classRating))) return false;
  if (filters.nps && !matchNpsFilter(row, filters.nps)) return false;
  if (filters.dn && !same(row.dn, filters.dn)) return false;
  if (filters.schedule && !matchScheduleFilter(row, filters.schedule)) return false;
  return true;
}

export function getDashboardCounts(rows = [], filters = {}) {
  return {
    components: countBy(rows, (row) => row.componentType ?? row.component ?? row.componentFamily ?? row.family),
    subtypes: countBy(filterPipeSpecRows(rows, withoutKeys(filters, ['subtype', 'valveType'])), getRowSubtype),
    endTypes: countBy(filterPipeSpecRows(rows, withoutKeys(filters, ['endType'])), (row) => row.endType ?? row.endConnection),
    facings: countBy(filterPipeSpecRows(rows, withoutKeys(filters, ['facing'])), (row) => row.facing),
    classes: countBy(filterPipeSpecRows(rows, withoutKeys(filters, ['classRating'])), (row) => row.classRating),
    schedules: countBy(filterPipeSpecRows(rows, withoutKeys(filters, ['schedule'])), (row) => row.schedule ?? row.largeSchedule ?? row.scheduleOrRating),
    sizes: countBy(filterPipeSpecRows(rows, withoutKeys(filters, ['nps'])), rowSizeValue),
  };
}

export function getSelectedPipeSpecRow(rows = [], selectedRowId) {
  return rows.find((row) => row.id === selectedRowId) ?? null;
}

export function toDashboardFilterPatch(filters = {}) {
  const subtype = filters.subtype ?? filters.valveType ?? filters.flangeType ?? filters.fittingType
    ?? filters.reducerType ?? filters.oletType ?? null;
  return {
    component: filters.component ?? null,
    subtype,
    endType: filters.endType ?? filters.endConnection ?? null,
    facing: filters.facing ?? null,
    classRating: filters.classRating ? stripClass(filters.classRating) : null,
    nps: filters.nps == null ? null : String(filters.nps),
    dn: filters.dn ?? null,
    schedule: filters.schedule ?? filters.largeSchedule ?? filters.scheduleOrRating ?? null,
  };
}

function stripClass(value) {
  return String(value ?? '').toUpperCase().replace(/^CL\s*/, '');
}

function rowSizeValue(row = {}) {
  if (row.nps) return row.nps;
  if (row.largeNps && row.smallNps) return `${row.largeNps}x${row.smallNps}`;
  return row.largeNps ?? null;
}

function matchSubtype(actual, expected) {
  return matchValve(actual, expected) || matchFitting(actual, expected);
}

function matchValve(actual, expected) {
  if (same(actual, expected)) return true;
  if (same(expected, 'BUTTERFLY')) return same(actual, 'BUTTERFLY_WAFER') || same(actual, 'BUTTERFLY_LUG');
  return same(expected, 'CHECK') && (same(actual, 'SWING_CHECK') || same(actual, 'WAFER_CHECK'));
}

function matchFitting(actual, expected) {
  if (same(actual, expected)) return true;
  if (same(expected, 'ELBOW_90_LR') && same(actual, 'ELBOW_90')) return true;
  return same(expected, 'TEE') && (same(actual, 'TEE_STRAIGHT') || same(actual, 'TEE_REDUCING'));
}

function matchNpsFilter(row, expected) {
  const exp = norm(expected);
  if (same(row.nps, exp)) return true;
  if (row.largeNps && row.smallNps && same(`${row.largeNps}x${row.smallNps}`, exp)) return true;
  return !exp.includes('X') && same(row.largeNps, exp);
}

function canonSchedule(value) {
  const s = norm(value);
  if (s === 'SCHSTD') return 'STD';
  if (s === 'SCHXS') return 'XS';
  if (s === 'SCHXXS') return 'XXS';
  return s.replace(/^SCH\s*/, '');
}

function matchScheduleFilter(row, expected) {
  return canonSchedule(row.schedule ?? row.largeSchedule ?? row.scheduleOrRating) === canonSchedule(expected);
}

function withoutKeys(source, keys) {
  const next = { ...source };
  for (const key of keys) delete next[key];
  return next;
}

function countBy(rows, getter) {
  return rows.reduce((acc, row) => {
    const key = getter(row);
    if (key != null && key !== '') acc[String(key)] = (acc[String(key)] ?? 0) + 1;
    return acc;
  }, {});
}
