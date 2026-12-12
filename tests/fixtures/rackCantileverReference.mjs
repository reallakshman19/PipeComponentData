import { createDefaultLine } from '../../pipetools/js/sectionDesigner/defaults.js';
import { createInitialSectionDesignerState } from '../../pipetools/js/sectionDesigner/state.js';

const stationFt = [0, 10, 25, 40, 60, 75, 90, 100];
const gravity = 9.80665;
const odMm = 168.3, wallMm = 7.11, pipeYmm = 4000, steelZmm = 10600;

export function rackCantileverFixture({ side = 'Y+', insulationMm = 0 } = {}) {
  const project = createInitialSectionDesignerState('mixed3TierSupported', 'auto');
  project.lines.push(createDefaultLine({ id: 'L4', color: '#86efac', sizeNps: 6, tier: 3, hasFlange: false,
    spacing_override: side === 'Y+' ? pipeYmm : -pipeYmm, rackSupportZone: side,
    insulationThk: insulationMm, insulationDensityKgM3: 100, densityKgM3: 7850, fluidDensityKgM3: 0,
    tInstall: 70, tOperate: 70, loopOverrides: { H_ft: 0, W_ft: 0 } }, 3));
  project.structuralSettings.cantilevers = stationFt.map((ft, i) => ({ id: `C${i + 1}`, stationMm: ft * 304.8, tier: 3, side,
    reachMm: ft >= 40 && ft <= 60 ? 1100 : 3200, restraint: i === 0 ? 'ANCHOR' : i === stationFt.length - 1 ? 'PIN' : 'VERTICAL' }));
  return project;
}

export function cantileverReference({ insulationMm = 0, side = 'Y+' } = {}) {
  const pipeArea = Math.PI * wallMm * (odMm - wallMm);
  const insulatedArea = Math.PI * insulationMm * (odMm + insulationMm);
  const weightN = (7850 * pipeArea + 100 * insulatedArea) * 30480e-9 * gravity;
  // Release the vertical bearings to a uniform cantilever. Solve the point-load
  // influence equations in x/L coordinates, with deflection scaled by w L^4/EI.
  const u = stationFt.slice(1).map(ft => ft / 100);
  const influence = (x, a) => Math.min(x, a) ** 2 * (3 * Math.max(x, a) - Math.min(x, a)) / 6;
  const matrix = u.map(x => [...u.map(a => influence(x, a)), x * x * (6 - 4 * x + x * x) / 24]);
  for (const [i, row] of matrix.entries()) {
    const pivot = row[i];
    for (let j = i; j <= u.length; j++) row[j] /= pivot;
    for (const [k, target] of matrix.entries()) {
      if (k === i) continue;
      const factor = target[i];
      for (let j = i; j <= u.length; j++) target[j] -= row[j] * factor;
    }
  }
  const fractions = matrix.map(row => row.at(-1));
  const reactions = [1 - fractions.reduce((a, b) => a + b, 0), ...fractions];
  const sign = side === 'Y+' ? 1 : -1, shoeHeightMm = insulationMm > 0 ? 100 : 0;
  const supports = stationFt.map((ft, i) => {
    const rootYmm = sign * (ft >= 40 && ft <= 60 ? 3300 : 1200), fzN = -reactions[i] * weightN;
    return { id: `CB-C${i + 1}`, stationMm: ft * 304.8, rootYmm, tipYmm: sign * 4400,
      armMm: sign * pipeYmm - rootYmm, fzN, mxNmm: fzN * (sign * pipeYmm - rootYmm) };
  });
  return { odMm, wallMm, pipeYmm: sign * pipeYmm, steelZmm, centerZmm: steelZmm + odMm / 2 + insulationMm + shoeHeightMm,
    shoeHeightMm, weightN, supports, columnWidthMm: 2400, overallSteelWidthMm: 7700 };
}
