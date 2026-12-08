import { applySmartTierFixToLines, calculateRackPipeSpacing, solveRackLayoutKernel } from '../../../src/engine/index.js';

export { calculateRackPipeSpacing, applySmartTierFixToLines };

export function solveRackLayout(lines = [], globalSettings = {}, structSettings = {}, dbOptions = {}) {
  return solveRackLayoutKernel(lines, globalSettings, structSettings, dbOptions);
}
