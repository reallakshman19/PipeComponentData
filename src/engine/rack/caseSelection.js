import {GRAVITY_MM_S2} from '../units.js';
import {settingsFor} from '../frame/loadCases.js';
export function rackBaseSettings(global={},assets={}){
 return {accelerationMmS2:global.accelerationMmS2??[0,0,-GRAVITY_MM_S2],componentRows:assets.componentRows??assets.pipeRows??[],...global.frameSettings};
}
export function rackLineCaseSettings(base,c,lineId){
 return c?settingsFor(settingsFor(base,c),c.lineOverrides?.[lineId]??{}):base;
}
export function selectRackLineCase(project,lineId,caseId='BASE',assets={}){
 const base=rackBaseSettings(project.globalSettings,assets);
 const cases=project.globalSettings?.rackCases??[];
 const chosen=caseId==='BASE'?null:cases.find(c=>c.id===caseId);
 return {settings:rackLineCaseSettings(base,chosen,lineId),caseId:chosen?.id??'BASE',warnings:caseId!=='BASE'&&!chosen?['Requested rack case '+caseId+' unavailable; displaying BASE instead.']:[]};
}
