// Resolved case snapshots own their full physical input. Visible common edits
// explicitly change only touched paths, never re-merge inherited additive terms.
import {normalizeMomentKeys} from '../../../src/engine/frame/nodalLoads.js';
const canonicalMap=map=>Object.fromEntries(Object.entries(map??{}).map(([id,node])=>[id,{...node,...(node?.loads?{loads:normalizeMomentKeys({},node.loads)}:{})}]));
const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const ALL_CASES='__ALL_CASES__';
function delta(old={},next={},target={}){
 const out={...target};for(const k of new Set([...Object.keys(old??{}),...Object.keys(next??{})])){
  const a=old?.[k],b=next?.[k];if(equal(a,b))continue;
  if(b===undefined&&object(a)&&object(target?.[k])){const remaining=delta(a,{},target[k]);if(Object.keys(remaining).length)out[k]=remaining;else delete out[k];}else if(b===undefined)delete out[k];else if(object(b)&&object(a))out[k]=delta(a,b,object(target?.[k])?target[k]:{});else if(object(b))out[k]=delta({},b,object(target?.[k])?target[k]:{});else out[k]=b;
 }return out;
}
export function projectBoundaryMap(n3,caseId){
 if(!n3.projectCaseSpec)return null;
 return canonicalMap(caseId===ALL_CASES?n3.frameSettings?.nodeOverrides:n3.projectCaseSpec.cases.find(c=>c.id===caseId)?.settings?.nodeOverrides);
}
export function patchProjectBoundary(n3,caseId,nodeId,group,key,value){
 const spec=n3.projectCaseSpec;if(!spec)return null;
 if(caseId!==ALL_CASES&&spec.cases.filter(c=>c.id===caseId).length!==1)return {projectMessage:'Captured case '+caseId+' unavailable; existing input definitions retained.'};
 const change=map=>{const node={...canonicalMap(map)[nodeId]},fields={...node[group]};if(key===null)node[group]=value;else{if(value==null||value==='')delete fields[key];else fields[key]=value;node[group]=fields;}return {...map,[nodeId]:node};};
 if(caseId===ALL_CASES){
  const map=change(n3.frameSettings?.nodeOverrides),cases=spec.cases.map(c=>({...c,settings:{...c.settings,nodeOverrides:change(c.settings?.nodeOverrides)}}));
  return {frameSettings:{...n3.frameSettings,nodeOverrides:map},projectCaseSpec:{...spec,cases},projectMessage:'Explicit boundary edit applied to all captured cases.'};
 }
 return {projectCaseSpec:{...spec,cases:spec.cases.map(c=>c.id!==caseId?c:{...c,settings:{...c.settings,nodeOverrides:change(c.settings?.nodeOverrides)}})}};
}
export function reconcileResolvedCaseEdits(previous,patch,next){
 const spec=previous.projectCaseSpec;if(!spec||Object.hasOwn(patch,'projectCaseSpec')||previous.portableProject?.id!==next.portableProject?.id)return next;
 const commonKeys=['frameSettings','arcMaxAngleDeg','contacts','pressureSurfaces','framePressureMPa','wind'];
 if(!commonKeys.some(k=>Object.hasOwn(patch,k)))return next;
 let changed=false;const cases=spec.cases.map(c=>{
  if(c.settingsBasis!=='RESOLVED')return c;let s={...c.settings};
  if(Object.hasOwn(patch,'frameSettings')){
   const normalize=f=>({...f,...(f?.nodeOverrides?{nodeOverrides:canonicalMap(f.nodeOverrides)}:{})});
   s=delta(normalize(previous.frameSettings),normalize(next.frameSettings),normalize(s));
  }
  for(const k of commonKeys.slice(1))if(Object.hasOwn(patch,k)&&!equal(previous[k],next[k])){
   const key=k==='framePressureMPa'?'pressureMPa':k;if(next[k]===undefined)delete s[key];else s[key]=next[k];
  }
  if(Object.hasOwn(patch,'frameSettings')&&!equal(previous.frameSettings?.pressure,next.frameSettings?.pressure)){
   // Effective casePressure has highest mechanical pressure precedence.
   s.casePressure=delta(previous.frameSettings?.pressure,next.frameSettings?.pressure,s.casePressure);
  }
  if(Object.hasOwn(patch,'contacts')&&Array.isArray(next.contacts)){
   s.nodeOverrides={...s.nodeOverrides};for(const c of next.contacts){if(!['x','y','z'].includes(c.axis)||!c.nodeId)continue;const old=s.nodeOverrides[c.nodeId]??{};s.nodeOverrides[c.nodeId]={...old,restraint:{...old.restraint,[c.axis]:false}};}
  }
  const updated={...c,settings:s};
  if(Object.hasOwn(patch,'framePressureMPa')&&!equal(previous.framePressureMPa,next.framePressureMPa))updated.pressureMPa=next.framePressureMPa;
  changed ||= !equal(c,updated);return updated;
 });
 return changed?{...next,projectCaseSpec:{...spec,cases},projectMessage:'Changed common inputs applied to captured resolved cases; untouched case-specific inputs retained.'}:next;
}
