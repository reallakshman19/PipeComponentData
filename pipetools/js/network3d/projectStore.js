import { readEngineeringProject,reviseEngineeringProject } from '../../../src/engine/project/engineeringProject.js';
const KEY='pipetools.engineering-project.active.v1';
export const projectScope=p=>'project:'+p.id;
const SETTING_KEYS=['solverId','loadCase','arcMaxAngleDeg','reducerSubdivisions','bendFlexibilityModel','contactLoadPath','contactLoadSteps','contactMaxIterations','contactForceToleranceN','contactDisplacementToleranceMm','contactRelaxation','contactMaxStepCuts','factorizationCacheSize'];
export const projectSettings=n=>Object.fromEntries(SETTING_KEYS.filter(k=>n[k]!==undefined).map(k=>[k,n[k]]));
export function projectStatePatch(p){
  const scope=projectScope(p);
  return {...Object.fromEntries(SETTING_KEYS.map(k=>[k,undefined])),...p.settings,sourceMode:'engineeringProject',project:p,engineeringEdits:{[scope]:p.edits},stressDrafts:{[scope]:p.stressDraft},stressResults:{},projectStorageWarning:null};
}
export function restoreEngineeringProjectState(){
  try{const raw=globalThis.localStorage?.getItem(KEY);return raw?projectStatePatch(readEngineeringProject(raw)):{};}
  catch(e){return {projectStorageWarning:'Saved engineering project could not be restored: '+e.message};}
}
export function reconcileProjectPatch(previous,patch,storage){
  let next={...previous,...patch};
  if(patch.project&&patch.project.id!==previous.project?.id){
    next={...next,engineeringEdits:{...previous.engineeringEdits,...patch.engineeringEdits},stressDrafts:{...previous.stressDrafts,...patch.stressDrafts}};
  }
  if(next.sourceMode!=='engineeringProject'||!next.project)return next;
  try{
    const scope=projectScope(next.project);
    const p=reviseEngineeringProject(next.project,{settings:projectSettings(next),edits:next.engineeringEdits?.[scope]??next.project.edits,stressDraft:next.stressDrafts?.[scope]??next.project.stressDraft});
    next={...next,project:p};
    // Keep only portable inputs, not duplicated calculation results, in browser storage.
    if(previous.project!==p||previous.sourceMode!==next.sourceMode||previous.projectStorageWarning){
      const store=storage??globalThis.localStorage;
      if(!store)throw Error('Browser storage unavailable');
      store.setItem(KEY,JSON.stringify(p));next.projectStorageWarning=null;
    }
  }catch(e){next.projectStorageWarning='Local project save unavailable: '+e.message+'. Export a portable project file to retain your inputs.';}
  return next;
}
