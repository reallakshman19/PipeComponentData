export function scoreRow(row, filters) {
  let score = 0;
  score += exact(row.componentType ?? row.component ?? row.componentFamily, filters.component, 100);
  score += exact(row.valveType ?? subtypeVal(row), filters.valveType, 100);
  score += exact(row.flangeType ?? row.type ?? subtypeVal(row), filters.flangeType, 90);
  score += matchFitting(row.fittingType ?? row.type ?? subtypeVal(row), filters.fittingType) ? 90 : 0;
  score += exact(row.reducerType ?? subtypeVal(row), filters.reducerType, 90);
  score += exact(row.oletType ?? subtypeVal(row), filters.oletType, 90);
  score += exact(row.supportKind ?? subtypeVal(row), filters.supportKind, 90);
  score += exact(subtypeVal(row), filters.gasketType, 90);
  score += exact(row.endType ?? row.endConnection, filters.endType, 60);
  score += exact(row.facing, filters.facing, 50);
  score += exact(String(row.classRating ?? ''), filters.classRating, 70);
  score += matchNps(row, filters.nps) ? 80 : 0;
  score += exact(Number(row.dn), filters.dn, 80);
  score += matchSchedule(row, filters.schedule) ? 40 : 0;
  if ((row.dataStatus ?? row.status) === 'READY') score += 10;
  return score;
}

export function rowMatchesFilters(row, filters) {
  return Object.entries(filters).every(([key, value]) => {
    if (value == null || value === '') return true;
    if (key === 'component') return same(row.componentType ?? row.component ?? row.componentFamily, value);
    if (key === 'endType') return same(row.endType ?? row.endConnection, value);
    if (key === 'flangeType') return same(row.flangeType ?? subtypeVal(row), value);
    if (key === 'fittingType') return matchFitting(row.fittingType ?? subtypeVal(row), value);
    if (key === 'valveType') return matchValve(row.valveType ?? subtypeVal(row), value);
    if (key === 'reducerType') return same(row.reducerType ?? subtypeVal(row), value);
    if (key === 'oletType') return same(row.oletType ?? subtypeVal(row), value);
    if (key === 'supportKind') return same(row.supportKind ?? subtypeVal(row), value);
    if (key === 'gasketType') return same(subtypeVal(row), value);
    if (key === 'subtype') return same(subtypeVal(row), value);
    if (key === 'nps') return matchNps(row, value);
    if (key === 'dn') return Number(row.dn) === Number(value);
    if (key === 'schedule') return matchSchedule(row, value);
    return same(row[key], value);
  });
}

function subtypeVal(row) {
  return row.subtype ?? row.valveType ?? row.flangeType ?? row.fittingType ?? row.reducerType ?? row.oletType ?? row.supportKind ?? row.type;
}
function matchValve(actual, expected) {
  if (!expected) return true;
  if (same(actual, expected)) return true;
  return same(expected, 'CHECK') && (same(actual, 'SWING_CHECK') || same(actual, 'WAFER_CHECK'));
}
function matchFitting(actual, expected) {
  if (!expected) return true;
  if (same(actual, expected)) return true;
  if (same(expected, 'ELBOW_90_LR') && same(actual, 'ELBOW_90')) return true;
  if (same(expected, 'TEE') && (same(actual, 'TEE_STRAIGHT') || same(actual, 'TEE_REDUCING'))) return true;
  return false;
}
function matchNps(row, expected) {
  if (!expected) return true;
  const exp = String(expected).toUpperCase();
  if (same(row.nps, exp)) return true;
  if (row.largeNps && row.smallNps && same(`${row.largeNps}x${row.smallNps}`, exp)) return true;
  return !exp.includes('X') && same(row.largeNps, exp);
}
function matchSchedule(row, expected) {
  if (!expected) return true;
  const actual = row.schedule ?? row.largeSchedule ?? row.scheduleOrRating;
  return canonSch(actual) === canonSch(expected);
}
function canonSch(v) {
  const s = String(v ?? '').trim().toUpperCase();
  if (s === 'SCHSTD') return 'STD';
  if (s === 'SCHXS') return 'XS';
  if (s === 'SCHXXS') return 'XXS';
  return s.replace(/^SCH\s*/, '');
}
function exact(actual, expected, points) { return (expected == null || expected === '') ? 0 : (same(actual, expected) ? points : 0); }
function same(actual, expected) { return String(actual ?? '').toUpperCase() === String(expected ?? '').toUpperCase(); }
