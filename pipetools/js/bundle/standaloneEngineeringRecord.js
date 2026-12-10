import {engineeringOutput} from '../network3d/engineeringOutput.js';
// Same solved geometry and frame used by the displayed standalone result.
// Artificial rigid-body datums must not appear as physical supports.
export function standaloneEngineeringRecord(state,solved){
 if(!solved?.valid||!solved.geometry||!solved.frame)return null;
 const geometry=solved.geometry,frame=solved.frame,datumIds=solved.datumIds??[],caseId=solved.caseId??'THERMAL';
 const output=engineeringOutput(geometry,{[caseId]:frame},[],null,{excludeNodes:datumIds});
 return {details:{workspace:'STANDALONE_SIMPLIFIED',sourceId:state.simpHeader?.linkedLineId??state.handoffSource?.id??null,selectedCaseId:caseId,geometry,inputs:{units:state.units,header:state.simpHeader,segments:state.simpSegments,frameSettings:solved.frameSettings,sectionSourceId:solved.sourceId,sectionBasis:solved.sectionBasis,datumIds,scope:caseId==='THERMAL'?'THERMAL_SCREENING':'LINEAR_STATIC_SCREENING'},result:frame,codeAssessment:solved.codeAssessment??null,warnings:solved.warnings},output,projectSpec:{baseSettings:solved.frameSettings}};
}
