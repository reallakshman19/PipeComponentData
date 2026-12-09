const METHOD_SPECS = Object.freeze({
  SIMPLY: Object.freeze({
    method: 'SIMPLY',
    code: 'BC-S1',
    title: 'Simply Supported (Pin + Roller)',
    mechanics: 'Kδ=76.8 · Kσ=160 · M_end=0',
    endMomentLabel: 'M=0 at ends · +wL²/8 midspan',
    supportKind: 'pin-roller',
    endStyle: 'square',
    spanCount: 1,
    curveKind: 'simply',
    prefix: 'simply',
  }),
  FIXED: Object.freeze({
    method: 'FIXED',
    code: 'BC-F2',
    title: 'Fixed-Fixed Encastré Anchor',
    mechanics: 'Kδ=384 · Kσ=240 · M_end=wL²/12',
    endMomentLabel: 'θ=0 at anchors · Inflect 0.21L',
    supportKind: 'fixed',
    endStyle: 'clamp',
    spanCount: 1,
    curveKind: 'fixed',
    prefix: 'fixed',
  }),
  CONTINUOUS: Object.freeze({
    method: 'CONTINUOUS',
    code: 'BC-C3',
    title: 'Continuous Two Equal Spans',
    mechanics: 'Kδ=184.634 · Kσ=160 · Two Bays',
    endMomentLabel: 'Pin ends · M at S2 = −wL²/8',
    supportKind: 'continuous',
    endStyle: 'square',
    spanCount: 2,
    curveKind: 'continuous',
    prefix: 'continuous',
  }),
  AVERAGE: Object.freeze({
    method: 'AVERAGE',
    code: 'BC-A2',
    title: 'Semi-Restrained (L.C. Peng Avg)',
    mechanics: 'Kδ=128 · Kσ=200 · M≈wL²/10',
    endMomentLabel: 'Empirical comparison; no solved rotational stiffness',
    supportKind: 'semi-fixed',
    endStyle: 'square',
    spanCount: 1,
    curveKind: 'average',
    prefix: 'average',
  }),
});

export const SAFE_METHOD_SET = new Set(Object.keys(METHOD_SPECS));

export function finiteOrNull(value, min = -Infinity) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= min ? num : null;
}

export function resolveBeamMethod(rawMethod) {
  const key = String(rawMethod ?? '').trim().toUpperCase();
  return SAFE_METHOD_SET.has(key) ? key : 'CONTINUOUS';
}

export function getPipeSpanMethodSpec(rawMethod) {
  return METHOD_SPECS[resolveBeamMethod(rawMethod)];
}

export function resolveControllingCriterion(result = {}, spec = METHOD_SPECS.CONTINUOUS) {
  const defl = finiteOrNull(result[`${spec.prefix}DeflectionM`], 0);
  const stress = finiteOrNull(result[`${spec.prefix}StressM`], 0);
  const indent = finiteOrNull(result.indentationSpanM, 0);
  const candidates = [
    defl != null ? { kind: 'DEFLECTION', value: defl } : null,
    stress != null ? { kind: 'BENDING STRESS', value: stress } : null,
    indent != null ? { kind: 'INDENTATION', value: indent } : null,
  ].filter(Boolean);
  if (!candidates.length) return { kind: 'UNRESOLVED', value: null };
  candidates.sort((a, b) => a.value - b.value);
  return candidates[0];
}

export function extractSpanDrawingModel(result = {}) {
  const row = result.row ?? {};
  const input = result.input ?? {};
  const constants = result.constants ?? {};
  const spec = getPipeSpanMethodSpec(input.beamMethod);
  const odMm = finiteOrNull(row.odMm, 1);
  const wallMm = finiteOrNull(row.wallMm ?? row.thicknessMm, 0.1);
  const idMm = odMm != null && wallMm != null && odMm > 2 * wallMm
    ? Number((odMm - 2 * wallMm).toFixed(2))
    : null;
  const insulationMm = finiteOrNull(row.insulationMm, 0);
  const governingSpanM = finiteOrNull(result.governingSpanM, 0);
  const referenceSpanM = finiteOrNull(result.qmsReferenceM, 0);
  const totalLoadNPerM = finiteOrNull(result.totalWeightNPerM ?? result.pipeWeightNPerM, 0);
  const bearingLengthMm = finiteOrNull(input.bearingLengthMm ?? constants.bearingLengthMm, 1);
  const bearingWidthMm = finiteOrNull(result.bearingWidthMm ?? input.bearingBaseMmFor42In ?? constants.bearingBaseMmFor42In, 0.1);
  const service = input.gravityCase==='EMPTY'?'EMPTY':input.gravityCase==='HYDROTEST'?'HYDROTEST':['WATER','CUSTOM','VAPOUR'].includes(input.service)?input.service:'VAPOUR';
  const insulation = String(input.insulation ?? 'BARE').toUpperCase() === 'INSULATED' ? 'INSULATED' : 'BARE';
  const material = String(input.material ?? 'CS').toUpperCase() === 'SS' ? 'SS' : 'CS';
  const npsText = finiteOrNull(input.nps ?? row.nps, 0);
  const scheduleText = String(input.schedule ?? row.schedule ?? '---').trim() || '---';
  const criterion = resolveControllingCriterion(result, spec);
  return {
    spec,
    criterion,
    nps: npsText,
    schedule: scheduleText,
    material,
    service,
    insulation,
    odMm,
    wallMm,
    effectiveWallMm:finiteOrNull(result.engineering?.effectiveWallMm,0.000001),
    idMm,
    insulationMm,
    governingSpanM,
    referenceSpanM,
    totalLoadNPerM,
    bearingLengthMm,
    bearingWidthMm,
  };
}
