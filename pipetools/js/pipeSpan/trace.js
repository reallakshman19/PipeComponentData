import {SPAN_METHOD_BASIS} from './spans.js';
const roundInput = (value) => typeof value === 'number' ? Number(value.toFixed(6)) : value;

export function traceStep(id, label, formula, inputs, result, unit) {
  return { id, label, formula, inputs: mapInputs(inputs), result: roundInput(result), unit };
}

function mapInputs(inputs) {
  return Object.fromEntries(Object.entries(inputs).map(([key, value]) => [key, roundInput(value)]));
}

function selectedFormula(method) {
  const label = method === 'SIMPLY' ? 'simply' : method === 'FIXED' ? 'fixed' : method === 'AVERAGE' ? 'average' : 'continuous';
  return `MIN(${label}DeflectionM, ${label}StressM)`;
}

export function createPipeSpanTrace(context) {
  const { row, constants, weights, mi, spans, indentation } = context;
  const { selectedMethodSpanM, leastAllowableSpanM, governingSpanM, beamMethod } = context;
  return [
    traceStep('pipe-weight', 'Empty pipe weight', weights.pipeWeightBasis==='CATALOG'?'Selected source dry kg/m × g':'π/4 × (OD²-ID²) × ρmetal (g/cm³) × g / 1000', {
      odMm: row.odMm, idMm: row.odMm - 2 * row.thicknessMm, thicknessMm: row.thicknessMm, densityGcm3:weights.pipeWeightBasis==='CATALOG'?null:constants.steelDensityGcm3,sourceId:weights.pipeWeightSourceId??null,basis:weights.pipeWeightBasis??'GEOMETRIC_DENSITY',
    }, weights.pipeWeightNPerM, 'N/m'),
    traceStep('insulation-weight', 'Potential insulation weight', 'π × (OD+tins) × tins × ρins × g / 10⁶', {
      odMm: row.odMm, insulationMm: row.insulationMm, densityKgM3: constants.insulationDensityKgM3,
    }, weights.insulationWeightNPerM, 'N/m'),
    traceStep('water-weight', 'Water weight', 'π/4 × ID² × ρwater × g / 10⁶', {
      idMm: row.odMm - 2 * row.thicknessMm, densityKgM3: constants.waterDensityKgM3,
    }, weights.waterWeightNPerM, 'N/m'),
    traceStep('fluid-weight', 'Active fluid weight', 'π/4 × ID² × selected fluid density × g / 10⁶', {idMm:row.odMm-2*row.thicknessMm}, weights.fluidWeightNPerM,'N/m'),
    traceStep('moment-inertia', 'Moment of inertia', 'π/64 × (OD⁴-ID⁴) / 10000', {
      odMm: row.odMm, idMm: row.odMm - 2 * row.thicknessMm,
    }, mi, 'cm4'),
    ...[['simply','Simply supported',76.8,160],['continuous','Continuous beam',184.63396370639438,160],['civilContinuous','Civil continuous',192,160],['fixed','Fixed beam',384,240],['kellog','Kellogg',100,200],['average','Average',128,200]].flatMap(([key,label,d,s])=>[
      traceStep(key+'-stress',label+' stress span','√('+s+' × S × I / (OD × w))',{stressNmm2:constants.allowableStressNmm2,miCm4:mi,odMm:row.odMm,weightNPerM:weights.totalWeightNPerM,basis:SPAN_METHOD_BASIS[key].basis,applicability:SPAN_METHOD_BASIS[key].applicability},spans[key+'StressM'],'m'),
      traceStep(key+'-deflection',label+' deflection span','⁴√('+d+' × E × I × δ / (w × 100000))',{youngsModulusNmm2:constants.youngsModulusNmm2,miCm4:mi,deflectionMm:constants.allowableDeflectionMm,weightNPerM:weights.totalWeightNPerM,basis:SPAN_METHOD_BASIS[key].basis,applicability:SPAN_METHOD_BASIS[key].applicability},spans[key+'DeflectionM'],'m')]),
    traceStep('indentation','Indentation span','S_b (L_b + b) t² / (0.644 w √(rt))',{allowableMPa:constants.allowableIndentationStressNmm2,lengthMm:constants.bearingLengthMm,widthMm:constants.bearingBaseMmFor42In*row.odMm/constants.bearingBaseOdMm,wallMm:context.effectiveWallMm??row.thicknessMm,radiusMm:row.odMm/2,weightNPerM:weights.totalWeightNPerM,basis:SPAN_METHOD_BASIS.indentation.basis,applicability:SPAN_METHOD_BASIS.indentation.applicability},indentation,'m'),
    traceStep('selected-method', 'Selected method span', selectedFormula(beamMethod), {
      beamMethod,
    }, selectedMethodSpanM, 'm'),
    traceStep('least-allowable', 'Least of all calculated spans', 'MIN(indentationSpanM, all method stress/deflection spans)', {
      indentationSpanM: indentation,
    }, leastAllowableSpanM, 'm'),
    traceStep('governing', 'Governing span', 'MIN(selectedMethodSpanM, indentationSpanM)', {
      selectedMethodSpanM, indentationSpanM: indentation,
    }, governingSpanM, 'm'),
  ];
}
