import { worstStatus } from '../../../src/validation/index.js';
import { solvePipeRackKernel, solveRackLoopOrderKernel } from '../../../src/engine/index.js';
import { evaluateMistBasic } from '../../../src/engine/rack/loopOrder.js';

export { worstStatus };

export function evaluateMist(line = {}) {
  return evaluateMistBasic(line);
}

export function solveRackLoopOrder(lines = [], globalSettings = {}, methodology = 'GUIDED_CANTILEVER', globalInputs = {}, dbOptions = {}) {
  return solveRackLoopOrderKernel(lines, globalSettings, methodology, globalInputs, dbOptions);
}

export function solvePipeRack(lines = [], globalSettings = {}, methodology = 'GUIDED_CANTILEVER', globalInputs = {}, dbOptions = {}) {
  return solvePipeRackKernel(lines, globalSettings, methodology, globalInputs, dbOptions);
}
