import {createDefaultEngine} from '../../../src/engine/index.js';
const engine=createDefaultEngine();
// Worker and UI share the same registry, projections, mechanics and diagnostics.
export function runNetworkSolverJob({method,payload,rows=[]}){
 return engine.runSolver(method,payload,{assets:{componentRows:rows}});
}
