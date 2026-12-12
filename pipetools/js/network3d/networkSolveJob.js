import {createDefaultEngine} from '../../../src/engine/index.js';
import {solveSimplified} from '../bundle/bundleMath.js';
import {solveLoopDesignStudy} from '../bundle/loopDesignStudy.js';
import {solveRackStudy} from '../bundle/rackDesignStudy.js';
import {solveLinkedRackStatic} from '../bundle/linkedRackStatic.js';
import {solveComponentRoute} from '../bundle/componentRouteCalculation.js';
const engine=createDefaultEngine();
export function runNetworkSolverJob({method,payload,rows=[],progress}){
 if(method==='workspace-rack-design')return solveRackStudy(payload.project,payload.assets,payload.plan,progress);
 if(method==='workspace-loop-design')return solveLoopDesignStudy({...payload,pipeCatalogRows:rows},payload.plan,progress);
 if(method==='workspace-rack')return engine.runSolver('rack-project-loads',payload.project,{assets:payload.assets});
 if(method==='workspace-simplified')return solveSimplified({...payload,pipeCatalogRows:rows});
 if(method==='workspace-linked')return solveLinkedRackStatic(payload.project,payload.caseId,payload.assets,payload.basis);
 if(method==='workspace-component-table')return solveComponentRoute(payload,rows);
 return engine.runSolver(method,payload,{assets:{componentRows:rows}});
}
