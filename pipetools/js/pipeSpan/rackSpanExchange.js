import {createSpanProject,parseSpanProject} from './project.js';
const num=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;
export function rackLineSource(line,globalSettings={}){
 return {lineId:String(line.id??''),sizeNps:String(line.sizeNps??''),schedule:String(line.schedule??''),material:String(line.material??''),service:String(line.service??''),
  odMm:num(line.odMm),wallMm:num(line.wallMm),insulationMm:num(line.insulationThk),fluidDensityKgM3:num(line.fluidDensityKgM3),
  operatingF:num(line.tOperate),installationF:num(line.tInstall??globalSettings.tInstall)};
}
export function rackStudyStale(study,line,globalSettings){
 return !study?.rackSource||JSON.stringify(study.rackSource)!==JSON.stringify(rackLineSource(line,globalSettings));
}
// Store the explicit pipe model and support reactions on the selected rack line.
// No inferred physical correspondence to rack frames or expansion anchor bays.
export function createRackSpanStudy(input,assets,metadata,cases,model){
 return {schema:'pipetools.rack-span-study/v1',lineId:input.linkedSectionLineId,rackSource:input.rackLineSource??null,
  project:createSpanProject(input,assets,metadata),lengthMm:model.endMm,supports:model.supports.map(s=>({uid:s.supportUid,chainageMm:s.chainageMm,siteId:s.siteId})),
  cases:cases.map(c=>({name:c.name,status:c.status,maxReactionN:c.maxReactionN,maxDisplacementMm:c.maxDisplacementMm,utilization:c.utilization,stability:c.stability?.governing?.utilization??null,
  appliedLof:c.vibration?.fit?.governingApplied?.appliedLof??null,f1Hz:c.vibration?.frequency?.modes[0]?.frequencyHz??null,supports:c.supports,warnings:c.warnings})),
  note:'Pipe support study snapshot; reactions are not automatically assigned to rack frames.'};
}
export function restoreRackSpanStudy(study,lineId){
 if(study?.schema!=='pipetools.rack-span-study/v1'||study.lineId!==lineId)throw Error('Rack span study identity does not match this line.');
 const p=parseSpanProject(JSON.stringify(study.project));if(p.input.linkedSectionLineId!==lineId)throw Error('Saved project belongs to a different rack line.');return p;
}
