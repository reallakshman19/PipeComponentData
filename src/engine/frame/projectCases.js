import { solveSpatialFrameKernel } from './solveSpatialFrame.js';
const id=v=>typeof v==='string'&&v.trim().length>0;
export function mergeCaseSettings(base={},patch={}){
  const nodeOverrides={};
  for(const k of new Set([...Object.keys(base.nodeOverrides??{}),...Object.keys(patch.nodeOverrides??{})])){
    const a=base.nodeOverrides?.[k]??{},b=patch.nodeOverrides?.[k]??{};
    nodeOverrides[k]={...a,...b};
    for(const prop of ['loads','springs','movement','restraint'])nodeOverrides[k][prop]={...a[prop],...b[prop]};
  }
  const pressureOverrides={};
  for(const k of new Set([...Object.keys(base.pressureOverrides??{}),...Object.keys(patch.pressureOverrides??{})]))pressureOverrides[k]={...base.pressureOverrides?.[k],...patch.pressureOverrides?.[k]};
  return {...base,...patch,pressure:{...base.pressure,...patch.pressure},nodeOverrides,pressureOverrides};
}
function full(f){return f?.status==='CALCULATED'&&f.results?.contactConverged!==false;}
export function solveProjectCases(geometry,project){
  const frames=Object.create(null),caseKinds=Object.create(null),warnings=[],settingsById=Object.create(null),history=project.loadHistory??[];
  for(const c of project.cases??[]){
    if(!id(c?.id)||Object.hasOwn(frames,c.id)){warnings.push('Duplicate or missing case ID.');continue;}
    const settings=mergeCaseSettings(project.frameSettings,c.settings);settingsById[c.id]=settings;
    if(c.settings?.pressure)settings.casePressure={...c.settings.pressure,...c.settings.casePressure};
    caseKinds[c.id]=c.kind;
    try{
      if(c.kind==='SUSTAINED'||c.kind==='OCCASIONAL'){settings.loadCase='MECHANICAL_ONLY';settings.includeMovements=false;}
      else if(c.kind==='OPERATING')settings.loadCase='OPERATING';
      else if(c.kind==='THERMAL_ONLY')settings.loadCase='THERMAL_ONLY';
      else if(c.kind==='HISTORY'){
        const ids=history.map(s=>s.id),at=ids.indexOf(c.stageId);
        if(at<0||new Set(ids).size!==ids.length)throw Error('History checkpoint missing or duplicate stage ID.');
        if(Object.keys(c.settings??{}).length)throw Error('History checkpoints share one constant-stiffness load basis; case overrides not applicable.');
        settings.loadCase='OPERATING';settings.contactLoadStages=history.slice(0,at+1);
      }else throw Error('Unknown load case kind.');
      if(c.operatingReferenceCaseId){
        if(c.kind!=='SUSTAINED')throw Error('Operating tangent reference is only for sustained redistribution.');
        frames[c.id]={status:'DEFERRED'};continue;
      }
      if(c.continueFromCaseId){
        if(c.kind!=='OPERATING')throw Error('Discrete continuation requires an operating case.');
        const previous=frames[c.continueFromCaseId];
        if(!full(previous)||!previous.results.restartCheckpoint)throw Error('Earlier complete nonlinear contact checkpoint required.');
        settings.contactRestart=previous.results.restartCheckpoint;settings.contactLoadStages=undefined;
      }
      frames[c.id]=solveSpatialFrameKernel(geometry,settings);
      if(c.continueFromCaseId){frames[c.id].results.continuationBasis={previousCaseId:c.continueFromCaseId,method:'DISCRETE_NEW_STIFFNESS_AND_LOAD_VECTOR'};frames[c.id].warnings.push('Discrete continuation uses current stiffness and complete new load vector; intermediate path is not interpolated.');}
    }catch(e){frames[c.id]={status:'UNDEFINED',warnings:[e.message]};}
    if(!full(frames[c.id]))warnings.push(c.id+': '+(frames[c.id].warnings??[]).join('; '));
  }
  for(const c of project.cases??[]){
    if(frames[c.id]?.status!=='DEFERRED')continue;
    try{
      const ref=frames[c.operatingReferenceCaseId];
      if(!full(ref)||!['OPERATING','HISTORY'].includes(caseKinds[c.operatingReferenceCaseId]))throw Error('Complete operating reference state unavailable.');
      if(JSON.stringify(settingsById[c.id].contactLoadStages??null)!==JSON.stringify(settingsById[c.operatingReferenceCaseId]?.contactLoadStages??null)&&caseKinds[c.operatingReferenceCaseId]!=='HISTORY')warnings.push(c.id+': operating support configuration taken from a different load path.');
      const frozenContactStates=Object.fromEntries(Object.entries(ref.results.contactResults??{}).map(([k,v])=>[k,v.state]));
      const settings={...settingsById[c.id],frozenContactStates,contactLoadStages:undefined};
      frames[c.id]=solveSpatialFrameKernel(geometry,settings);
      frames[c.id].results.sustainedBasis={method:'FROZEN_OPERATING_TANGENT',referenceCaseId:c.operatingReferenceCaseId,states:frozenContactStates};
      frames[c.id].warnings.push('Incremental operating support redistribution only: contact offsets and residual friction omitted; tensile incremental reactions are possible.');
    }catch(e){frames[c.id]={status:'UNDEFINED',warnings:[e.message]};}
    if(!full(frames[c.id]))warnings.push(c.id+': '+(frames[c.id].warnings??[]).join('; '));
  }
  return {frames,caseKinds,warnings};
}
