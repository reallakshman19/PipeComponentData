export function applyInferenceRules(parsed) {
  const next = { ...parsed, filters: { ...parsed.filters } };
  if (next.filters.lineBlankType) { next.filters.component = 'LINE_BLANK'; next.filters.subtype = next.filters.lineBlankType; delete next.filters.lineBlankType; }
  else if (next.filters.valveType) next.filters.component = 'VALVE';
  else if (next.filters.flangeType) next.filters.component = 'FLANGE';
  else if (next.filters.fittingType) next.filters.component = 'FITTING';
  else if (next.filters.reducerType) next.filters.component = 'REDUCER';
  else if (next.filters.oletType) next.filters.component = 'OLET';
  else if (next.filters.gasketType) next.filters.component = 'GASKET';
  else if (next.filters.supportKind) next.filters.component = 'SUPPORT';

  if (next.filters.fittingType === 'REDUCER') {
    delete next.filters.fittingType;
    next.filters.component = 'REDUCER';
  }
  if (!next.filters.component && (next.filters.schedule === '3000' || next.filters.schedule === '6000')) {
    next.filters.component = 'OLET';
  }
  if (next.filters.component === 'FLANGE' && next.filters.endType === 'FLANGED') {
    delete next.filters.endType;
  }
  if (next.filters.facing && next.filters.facing !== 'NA' && !next.filters.endType && next.filters.component === 'VALVE') {
    next.filters.endType = next.filters.valveType === 'BUTTERFLY_LUG' ? 'LUG' : 'FLANGED';
  }
  if (next.filters.facing && next.filters.facing !== 'NA' && next.filters.component === 'VALVE' && next.filters.endType && !['FLANGED','LUG'].includes(next.filters.endType)) {
    next.warnings = [...next.warnings, 'Facing ignored because the selected valve end does not carry a facing'];
    delete next.filters.facing;
  }
  return next;
}
