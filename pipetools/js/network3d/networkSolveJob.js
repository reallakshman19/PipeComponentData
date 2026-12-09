import {createDefaultEngine} from '../../../src/engine/index.js';
import {solveSimplified} from '../bundle/bundleMath.js';
import {solveLinkedRackStatic} from '../bundle/linkedRackStatic.js';
const engine=createDefaultEngine();
export function runNetworkSolverJob({method,payload,rows=[]}){
 if(method==='workspace-rack')return engine.runSolver('rack-project-loads',payload.project,{assets:{...payload.assets,componentRows:payload.assets?.componentRows??rows}});
 if(method==='workspace-simplified')return solveSimplified({...payload,pipeCatalogRows:rows});
 if(method==='workspace-linked')return solveLinkedRackStatic(payload.project,payload.caseId,{...payload.assets,componentRows:payload.assets?.componentRows??rows});
 return engine.runSolver(method,payload,{assets:{componentRows:rows}});
}
