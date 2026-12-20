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
  const mappedRest = gapData?.mappedRest === true && rest === rows[0] && vertical?.liftOff
    && gapData.clearances?.length && gapData.clearances.every(item => item?.neg != null && item?.pos != null);
  if (rows.some(r => r.stiffness != null && (r.kind !== 'REST' || !r.unilateral) && r.kind !== 'SPRING')
    || (rows.some(r => (r.frictionCoefficient ?? 0) > 0 && !(mappedRest && r === rest)) && preset !== 'FRICTION_SHOE')
    || (rows.some(r => r.kind === 'REST' && !r.unilateral && r.gap > 0) && !gapData?.clearances)) {
    return { error:'Support stiffness, friction or bilateral gap needs an explicit mapping.' };
  }
  const explicit = gapData?.clearances;
  if (explicit && rest?.gap != null && !explicit.some(row => row.role === 'rest' && row.neg === rest.gap)) {
    return { error:'Rest gap conflicts with the PipeTools clearance data.' };
  }
  const directional = rows.some(r => r.frame === 'PIPE');
  const clearances = explicit ?? (directional || unconfirmedGaps.length
    ? defaultSupportClearances(preset, axis).map(row => unconfirmedGaps.some(g => g.role === row.role)
      ? { ...row, neg:null, pos:null }
      : row.role === 'rest' && vertical?.liftOff ? { ...row, neg:rest?.gap ?? 0 } : row)
    : undefined);
  return { clearances, mappedRest, gapMm:rest?.gap ?? rows[0].gap,
    normalStiffnessNPerMm:rest?.normalStiffness ?? rest?.stiffness ?? rows[0].normalStiffness };
}
