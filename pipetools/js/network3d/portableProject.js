import {resolveAnalysisMethod} from '../../../src/engine/project/analysisMethod.js';
import {isLiveCatalog,liveCatalogMember} from '../../../src/engine/project/catalogAuthority.js';
import {reconcileResolvedCaseEdits} from './projectCaseEdits.js';
import {createEngineeringProject,readEngineeringProject,reviseEngineeringProject,inspectEngineeringProject} from '../../../src/engine/project/engineeringProject.js';
// Reuse Main's schema. The active candidate network session owns editable inputs.
export const portableFields=['solverId','executionMode','executionPolicy','frameSettings','arcMaxAngleDeg','framePressureMPa','contacts','pressureSurfaces','componentOverrides','arcDrafts','junctionEdits','caseNodeOverrides','cases','range','authoredRanges','retainedProjectCaseSpec','pressureDesign','historySteps','wind','modalCount','modalMaxDof','modalAlgorithm','modalIterations','responseSpectrum','staticLoads','displayCaseId','selectedBoundaryCaseId','selectedBoundaryNodeId','projectCaseSpec','projectCaseDraft','projectCatalogRows'];
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const pick=n=>Object.fromEntries(portableFields.filter(k=>n[k]!==undefined).map(k=>[k,n[k]]));
export const clearPortableFields=()=>Object.fromEntries(portableFields.map(k=>[k,undefined]));
export function capturePortableProject({id,name,n3={},geometry,settings={},caseSpec,rows=[],source,linked=false,selectedCaseId}){
 const sourceSettings=linked?caseSpec?.baseSettings??settings:settings;
 const frameSettings={...sourceSettings,catalogAuthority:'FROZEN'};delete frameSettings.componentRows;
 if(isLiveCatalog(sourceSettings))geometry={...geometry,segments:(geometry.segments??[]).map(s=>liveCatalogMember(s,sourceSettings))};
 const actualMethod=resolveAnalysisMethod({requested:n3.solverId,linked,ownerMethod:sourceSettings.staticAnalysisMethod,geometry,settings:sourceSettings}).actual;
 const snapshot=linked?{solverId:actualMethod,executionMode:n3.executionMode,executionPolicy:n3.executionPolicy,frameSettings,arcMaxAngleDeg:frameSettings.arcMaxAngleDeg,contacts:frameSettings.contacts,pressureSurfaces:frameSettings.pressureSurfaces,wind:frameSettings.wind,projectCaseSpec:{cases:(caseSpec?.cases??[]).map(c=>{const {componentRows,...settings}=c.settings??{};return {...c,settings:{...settings,...(Array.isArray(componentRows)&&JSON.stringify(componentRows)!==JSON.stringify(rows)?{componentRows}:{})}};}),ranges:caseSpec?.ranges??[]}}:{...pick(n3),frameSettings};
 if(selectedCaseId!=null)snapshot.displayCaseId=selectedCaseId;
 snapshot.projectCatalogRows=rows;
 if(snapshot.projectCaseSpec)snapshot.projectCaseSpec={...snapshot.projectCaseSpec,cases:snapshot.projectCaseSpec.cases.map(c=>isLiveCatalog(c.settings)?{...c,settings:{...c.settings,catalogAuthority:'FROZEN'}}:c)};
 if(linked){snapshot.frameSettings.staticAnalysisMethod=actualMethod;snapshot.componentOverrides={};snapshot.junctionEdits=[];snapshot.caseNodeOverrides={};}
 return createEngineeringProject({id,name,geometry,settings:{candidateNetwork:snapshot},source:{...source,...(linked?{requestedMethod:n3.solverId,actualMethod}:{}),contract:'candidate-network/v1'},edits:{},stressDraft:n3.portableProject?.stressDraft??{}});
}
export function openPortableProject(value){
 const project=readEngineeringProject(value),native=project.settings.candidateNetwork,notes=inspectEngineeringProject(project).map(w=>w.message);
 let snapshot;
 if(object(native)){
  snapshot=pick(native);
  if(snapshot.projectCatalogRows!==undefined&&!Array.isArray(snapshot.projectCatalogRows))throw Error('Invalid project catalog snapshot.');
  if(snapshot.projectCaseSpec!==undefined&&(!object(snapshot.projectCaseSpec)||!Array.isArray(snapshot.projectCaseSpec.cases)||!Array.isArray(snapshot.projectCaseSpec.ranges)))throw Error('Invalid project case definitions.');
 }else{
  snapshot={solverId:'spatial-frame-3d',frameSettings:{},projectCatalogRows:[]};
  const compatible=['arcMaxAngleDeg','contactLoadPath','contactLoadSteps','contactMaxIterations','contactMaxStepCuts'];
  for(const k of compatible)if(project.settings[k]!==undefined){if(k==='arcMaxAngleDeg')snapshot[k]=project.settings[k];else snapshot.frameSettings[k]=project.settings[k];}
  notes.push('Main project opened as an editable route. Original solver-specific settings, edits and stress draft retained in the portable file; unsupported inputs not silently executed.');
 }
 return {...clearPortableFields(),...snapshot,sourceMode:'editableRoute',rackPhysicalOwner:null,sourceRackCaseId:null,rackInputMode:null,editableGeometry:project.geometry,portableProject:project,projectMessage:notes.join(' '),sourceEdits:{},selectedComponentId:null,selectedBoundaryNodeId:snapshot.selectedBoundaryNodeId??null};
}
export function reconcilePortablePatch(previous,patch){
 let next={...previous,...patch};
 if(next.sourceMode!=='editableRoute'||!next.portableProject)return next;
 if(patch.portableProject&&patch.portableProject.id!==previous.portableProject?.id)return next;
 next=reconcileResolvedCaseEdits(previous,patch,next);
 const p=next.portableProject;
 try{next.portableProject=reviseEngineeringProject(p,{geometry:next.editableGeometry,settings:{...p.settings,candidateNetwork:pick(next)},stressDraft:next.stressDrafts?.['project:'+p.id]??p.stressDraft});}
 catch(e){next.projectMessage='Project revision unavailable: '+e.message+'; editable inputs retained.';}
 return next;
}
export function portableExport(n3){
 const p=n3.portableProject;if(!p)throw Error('Create or open an engineering project first.');
 return reviseEngineeringProject(p,{geometry:n3.editableGeometry,settings:{...p.settings,candidateNetwork:pick(n3)},stressDraft:n3.stressDrafts?.['project:'+p.id]??p.stressDraft});
}
export function updateProjectCases(n3,text){
 try{const parsed=JSON.parse(text);if(!object(parsed)||!Array.isArray(parsed.cases)||!Array.isArray(parsed.ranges)||![...parsed.cases,...parsed.ranges].every(object))throw Error('Expected cases and ranges arrays.');
 return {projectCaseSpec:parsed,projectCaseDraft:undefined,projectMessage:''};}
 catch(e){return {projectCaseDraft:text,projectMessage:'Case edit not applied: '+e.message+'; previous explicit case definitions retained.'};}
}

// Explicit refresh affects common catalog authority, not separate case snapshots.
export function portableCatalogRefreshPatch(n3){
 const frameSettings={...n3.frameSettings,catalogAuthority:'LIVE'};delete frameSettings.componentRows;
 const projectCaseSpec=n3.projectCaseSpec;
 // Keep source case records byte-for-byte; common rows/authority resolve at execution.
 return {frameSettings,projectCatalogRows:undefined,...(projectCaseSpec?{projectCaseSpec}:{}),projectMessage:'Live common catalog selected; separate case snapshots retained. Capture a new project to freeze newly resolved rows.'};
}
