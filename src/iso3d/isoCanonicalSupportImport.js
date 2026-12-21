import { defaultSupportClearances } from './isoSupportClearances.js';
import { isoVerticalSupport } from './isoVerticalSupport.js';

const PRESET = { ANCHOR:'ANCHOR', GUIDE:'GUIDE', LINESTOP:'STOP', PIN:'PIN', SPRING:'SPRING', FRICTION_SHOE:'FRICTION_SHOE' };

export function canonicalSupportPreset(row, additional) {
  const rows = [row, ...additional];
  if (rows.length === 1) return row.kind === 'REST' ? (row.unilateral ? 'REST' : 'VERTICAL') : PRESET[row.kind] ?? null;
  const kinds = rows.map(r => r.kind);
  if (new Set(kinds).size !== kinds.length || kinds.some(kind => !['REST','GUIDE','LINESTOP'].includes(kind))) return null;
  const rest = rows.find(r => r.kind === 'REST');
  if (!rest) return 'GUIDE_STOP';
  return [rest.unilateral ? 'REST' : 'HOLD_DOWN', kinds.includes('GUIDE') ? 'GUIDE' : null,
    kinds.includes('LINESTOP') ? 'STOP' : null].filter(Boolean).join('_');
}

export function canonicalSupportInput(rows, preset, axis, gapData, unconfirmedGaps) {
  const rest = rows.find(r => r.kind === 'REST');
  const vertical = isoVerticalSupport(preset);
  const explicit = gapData?.clearances;
  const storedVertical = rest && rest === rows[0] && vertical?.liftOff === rest.unilateral
    && rest.frame === 'GLOBAL' && rest.direction === 'Z' && rest.vector == null && rest.reference == null;
  const fromClearances = gapData?.mappedRest === true && explicit?.length
    && explicit.every(item => item?.neg != null && item?.pos != null);
  // A standalone canonical Z restraint already states both sides via its two-way flag and scalar gap.
  const hasParameters = rest && ((rest.frictionCoefficient ?? 0) > 0 || (rest.gap ?? 0) > 0
    || rest.stiffness != null || rest.normalStiffness != null);
  const legacyDoubleActing = !gapData && rows.length === 1 && rest?.unilateral === false && hasParameters;
  const mappedRest = Boolean(storedVertical && (fromClearances || legacyDoubleActing));
  if (rows.some(r => r.stiffness != null && (r.kind !== 'REST' || !r.unilateral && !mappedRest) && r.kind !== 'SPRING')
    || (rows.some(r => (r.frictionCoefficient ?? 0) > 0 && !(mappedRest && r === rest)) && preset !== 'FRICTION_SHOE')
    || (rest && !rest.unilateral && !mappedRest && (rest.normalStiffness != null || rest.gap > 0 && !explicit))) {
    return { error:'Support stiffness, friction or bilateral gap needs an explicit mapping.' };
  }
  if (explicit && rest?.gap != null && !explicit.some(row => row.role === 'rest' && row.neg === rest.gap
    && (rest.unilateral || !mappedRest || row.pos === rest.gap))) {
    return { error:'Rest gap conflicts with the PipeTools clearance data.' };
  }
  if (mappedRest && rest.stiffness != null && rest.normalStiffness != null && rest.stiffness !== rest.normalStiffness) {
    return { error:'Conflicting source normal stiffness values.' };
  }
  const directional = rows.some(r => r.frame === 'PIPE');
  const clearances = explicit ?? (mappedRest || directional || unconfirmedGaps.length
    ? defaultSupportClearances(preset, axis).map(row => unconfirmedGaps.some(g => g.role === row.role)
      ? { ...row, neg:null, pos:null }
      : row.role === 'rest' && vertical ? { ...row, neg:rest?.gap ?? 0, pos:vertical.liftOff ? 'free' : rest?.gap ?? 0 } : row)
    : undefined);
  return { clearances, mappedRest, gapMm:rest?.gap ?? rows[0].gap,
    normalStiffnessNPerMm:rest?.normalStiffness ?? rest?.stiffness ?? rows[0].normalStiffness };
}
