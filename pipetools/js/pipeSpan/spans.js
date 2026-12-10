const pow = Math.pow;

const METHOD_KEYS = Object.freeze({
  SIMPLY: ['simplyDeflectionM', 'simplyStressM'],
  CONTINUOUS: ['continuousDeflectionM', 'continuousStressM'],
  FIXED: ['fixedDeflectionM', 'fixedStressM'],
  AVERAGE: ['averageDeflectionM', 'averageStressM'],
});

export function bearingWidthMm(row, constants) {
  return constants.bearingBaseMmFor42In * row.odMm / constants.bearingBaseOdMm;
}

export function indentationSpanM(row, weightNPerM, constants) {
  return constants.allowableIndentationStressNmm2 *
    (constants.bearingLengthMm + bearingWidthMm(row, constants)) * pow(row.thicknessMm, 2) /
    (0.644 * weightNPerM * pow((row.odMm / 2) * row.thicknessMm, 0.5));
}

export function deflectionSpanM(factor, row, weightNPerM, constants, momentOfInertiaCm4) {
  return pow((factor * constants.youngsModulusNmm2 * momentOfInertiaCm4 *
    constants.allowableDeflectionMm) / (weightNPerM * 100000), 0.25);
}

export function stressSpanM(factor, row, weightNPerM, constants, momentOfInertiaCm4) {
  return pow((factor * constants.allowableStressNmm2 * momentOfInertiaCm4) /
    (row.odMm * weightNPerM), 0.5);
}

export function spanCases(row, weightNPerM, constants, momentOfInertiaCm4) {
  const simplyDeflectionM = deflectionSpanM(76.8, row, weightNPerM, constants, momentOfInertiaCm4);
  const simplyStressM = stressSpanM(160, row, weightNPerM, constants, momentOfInertiaCm4);
  const continuousDeflectionM = deflectionSpanM(184.63396370639438, row, weightNPerM, constants, momentOfInertiaCm4);
  const continuousStressM = stressSpanM(160, row, weightNPerM, constants, momentOfInertiaCm4);
  const civilContinuousDeflectionM = deflectionSpanM(192, row, weightNPerM, constants, momentOfInertiaCm4);
  const civilContinuousStressM = stressSpanM(160, row, weightNPerM, constants, momentOfInertiaCm4);
  const fixedDeflectionM = deflectionSpanM(384, row, weightNPerM, constants, momentOfInertiaCm4);
  const fixedStressM = stressSpanM(240, row, weightNPerM, constants, momentOfInertiaCm4);
  const kellogDeflectionM = deflectionSpanM(100, row, weightNPerM, constants, momentOfInertiaCm4);
  const kellogStressM = stressSpanM(200, row, weightNPerM, constants, momentOfInertiaCm4);
  const averageDeflectionM = deflectionSpanM(128, row, weightNPerM, constants, momentOfInertiaCm4);
  const averageStressM = stressSpanM(200, row, weightNPerM, constants, momentOfInertiaCm4);
  return { simplyDeflectionM, simplyStressM, continuousDeflectionM, continuousStressM,
    civilContinuousDeflectionM, civilContinuousStressM, fixedDeflectionM, fixedStressM,
    kellogDeflectionM, kellogStressM, averageDeflectionM, averageStressM };
}

export function selectedMethodSpanM(cases, method = 'CONTINUOUS') {
  const keys = METHOD_KEYS[method] ?? METHOD_KEYS.CONTINUOUS;
  return Math.min(...keys.map((key) => cases[key]).filter(Number.isFinite));
}

export function leastAllowableSpanM(cases, indentation) {
  return Math.min(indentation, ...Object.values(cases).filter(Number.isFinite));
}

export function governingSpanM(cases, indentation, method = 'CONTINUOUS') {
  return Math.min(indentation, selectedMethodSpanM(cases, method));
}

 // Source scope, not a new code check. Coefficients are fixed equation definitions.
export const SPAN_METHOD_BASIS=Object.freeze({
 simply:{basis:'CLASSICAL_UDL',applicability:'Prismatic simply supported beam; uniform load, small deflection.',deflection:76.8,stress:160},
 continuous:{basis:'CLASSICAL_TWO_EQUAL_SPANS_UDL',applicability:'Two equal continuous spans, simple outer supports, equal uniform load; not arbitrary multispan.',deflection:184.63396370639438,stress:160},
 civilContinuous:{basis:'LEGACY_APPROXIMATION',applicability:'192 approximation; original source not supplied.',deflection:192,stress:160},
 fixed:{basis:'CLASSICAL_UDL',applicability:'Prismatic fixed-fixed beam; uniform load and fully fixed rotations.',deflection:384,stress:240},
 kellog:{basis:'LEGACY_CORRELATION',applicability:'Kellogg-labeled coefficient; original source and domain not supplied.',deflection:100,stress:200},
 average:{basis:'LEGACY_CORRELATION',applicability:'Interpolated screening coefficient, not a physical restraint model.',deflection:128,stress:200},
 indentation:{basis:'LEGACY_CORRELATION',applicability:'Local bearing correlation; source, contact shape and allowable applicability not independently established.'}
});
