import { solveCommonCases } from '../../../src/engine/flexibility/staticDispatch.js';
import { physicalRackRoute,rackPhysicalLineSettings } from '../../../src/engine/rack/physicalRoute.js';
import { engineeringOutput } from '../network3d/engineeringOutput.js';

export function solveComponentRoute({route,id}, rows) {
  const line={physicalRoute:route},resolved=physicalRackRoute(line),caseId='BASE';
  if(!resolved?.geometry)return {id,caseId,error:resolved?.error??'Route geometry unavailable.'};
  const geometry=resolved.geometry,settings=rackPhysicalLineSettings(line,{componentRows:rows});
  const spec={geometry,baseSettings:settings,cases:[{id:caseId,category:'OPERATING'}]};
  try{
    const result=solveCommonCases(spec),calculation=result.results?.cases?.[caseId],frame=calculation?.frame??null;
    const output=frame?engineeringOutput(geometry,{BASE:frame},spec.baseSettings.nozzleDefinitions,result):null;
    return {id,caseId,geometry,settings:calculation?.effectiveSettings??settings,result,calculation,frame,output,
      resultBasis:'Independent component model',warnings:[...new Set([...(result.warnings??[]),...(frame?.warnings??[]),...(calculation?.warnings??[])])],
      error:frame?null:'The route has no static result. Review the restraints and input diagnostics.'};
  }catch(error){
    return {id,caseId,geometry,error:error.message,warnings:[]};
  }
}
