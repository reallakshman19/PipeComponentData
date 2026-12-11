import {engineeringOutput} from '../network3d/engineeringOutput.js';
// Same solved geometry and frame used by the displayed standalone result.
// Artificial rigid-body datums must not appear as physical supports.
export function standaloneEngineeringRecord(state,solved){
 if(!solved?.valid||!solved.geometry||!solved.frame)return null;
 const geometry=solved.geometry,frame=solved.frame,datumIds=solved.datumIds??[],caseId=solved.caseId??'THERMAL';
 const output=engineeringOutput(geometry,{[caseId]:frame},[],null,{excludeNodes:datumIds,settings:solved.frameSettings});
 return {details:{workspace:'STANDALONE_SIMPLIFIED',sourceId:state.simpHeader?.linkedLineId??state.handoffSource?.id??null,selectedCaseId:caseId,geometry,inputs:{units:state.units,header:state.simpHeader,segments:state.simpSegments,frameSettings:solved.frameSettings,sectionSourceId:solved.sourceId,sectionBasis:solved.sectionBasis,datumIds,scope:caseId==='THERMAL'?'THERMAL_SCREENING':'LINEAR_STATIC_SCREENING'},result:frame,codeAssessment:solved.codeAssessment??null,warnings:solved.warnings},output,projectSpec:{baseSettings:solved.frameSettings}};
}

// Export the exact combined/native line result, not separate scalar screening estimates.
export function bundleLineEngineeringRecord(state,row,mode='COMBINED'){
 const c=mode==='AUTHORED'?row?.codeAssessment:row?.combined;
 const spec=mode==='AUTHORED'?c?.inputs:c;
 if(!spec?.geometry||!c?.result)return null;
 const calculation=mode==='AUTHORED'?{status:c.result.assessment?.status??c.status,methodId:c.methodId,results:c.result,warnings:c.warnings}:c.result;
 const frames=Object.fromEntries(Object.entries(calculation.results?.cases??{}).filter(([,x])=>x.frame?.results?.nodeResults).map(([id,x])=>[id,x.frame]));
 if(!Object.keys(frames).length)return null;
 const projectSpec={geometry:spec.geometry,baseSettings:spec.baseSettings,cases:spec.cases,ranges:spec.ranges??[]};
 const output=engineeringOutput(spec.geometry,frames,spec.baseSettings?.nozzleDefinitions??[],calculation);
 return {details:{workspace:'BUNDLE_'+mode,sourceId:row.id,selectedCaseId:Object.keys(frames)[0],geometry:spec.geometry,inputs:{units:state.units,row:state.rackRows.find(r=>r.id===row.id),projectSpec},result:calculation,warnings:c.warnings},output,projectSpec};
}
