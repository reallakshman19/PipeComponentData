import { readFinite } from '../../validation/preSolveChecks.js';

export const INSULATED_PIPE_SHOE_MM = 100;

export const rackInsulationMm = thickness => Math.max(0, readFinite(thickness) ?? 0);
export const rackShoeWidthMm = odMm => Math.max(80, odMm * 0.55);

// The tier datum is top of steel. The shoe sits below the outside of the insulation.
export function rackPipeBearing(beamTopMm, odMm, insulationThickness) {
  const insulationMm = rackInsulationMm(insulationThickness);
  const outsideRadiusMm = odMm / 2 + insulationMm;
  const shoeHeightMm = insulationMm > 0 ? INSULATED_PIPE_SHOE_MM : 0;
  return { beamTopMm, outsideRadiusMm, shoeHeightMm, insulationMm, centerMm: beamTopMm + shoeHeightMm + outsideRadiusMm };
}
