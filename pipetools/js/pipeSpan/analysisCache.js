import {calculatePipeSpan,calculatePipeSpanDetailRows} from './calculate.js';
import {analyzeSpan,compareGravityCases} from './spanAnalysis.js';
import {parseNps,normalizeSchedule as scheduleKey} from '../../../src/engine/props/catalogBridge.js';
import {normalizePipeSpanInput} from './calculate.js';
// Scope dependency comparison to selected records and the active detail schedule.
// Compare contents, not only array identity; own a clone for stale lazy callbacks.
function sourceDependencies(rawInput,assets){
 const input=normalizePipeSpanInput(rawInput);
 const sections=input.sectionOverrides??[],components=input.componentLoads??[];
 const schedule=scheduleKey(input.customRow?.schedule??input.schedule);
 const pipeKeys=new Set([input,...sections.filter(s=>['DB','ENDPOINT_DB'].includes(s.geometrySource))].flatMap(s=>[
  parseNps(s.nps??input.nps)+'|'+scheduleKey(s.schedule??input.schedule),
  ...(s.geometrySource==='ENDPOINT_DB'?[parseNps(s.endNps??s.nps??input.nps)+'|'+scheduleKey(s.endSchedule??s.schedule??input.schedule)]:[])
 ]));
 const componentKeys=new Set(components.filter(c=>c.massSource==='DB').map(c=>String(c.kind).toUpperCase()+'|'+c.sourceId));
 const pipeRows=(assets.pipeRows??[]).filter(r=>pipeKeys.has(parseNps(r.nps)+'|'+scheduleKey(r.schedule))||scheduleKey(r.schedule)===schedule);
 const componentRows=(assets.componentRows??[]).filter(r=>componentKeys.has(String(r.componentType).toUpperCase()+'|'+r.id));
 return JSON.stringify([pipeRows,componentRows,assets.materialCurves??null]);
}
export function createSpanAnalysisCache(){
 let active=null,details=null,cases=null;
 const stats={static:0,details:0,cases:0};
 return {get(input,assets){
  const key=JSON.stringify(input),sourceKey=sourceDependencies(input,assets);
  if(!active||active.key!==key||active.sourceKey!==sourceKey||active.pipeRows!==assets.pipeRows||active.componentRows!==assets.componentRows){
   const ownedInput=structuredClone(input),ownedAssets={...assets,pipeRows:structuredClone(assets.pipeRows??[]),componentRows:structuredClone(assets.componentRows??[]),...(assets.materialCurves?{materialCurves:structuredClone(assets.materialCurves)}:{})};
   const result=calculatePipeSpan(ownedInput,undefined,ownedAssets),analysis=analyzeSpan(ownedInput,ownedAssets,result);
   active={key,sourceKey,pipeRows:assets.pipeRows,componentRows:assets.componentRows,result,analysis,input:ownedInput,assets:ownedAssets};details=null;cases=null;stats.static++;
  }
  const own=active;
  return {result:own.result,analysis:own.analysis,
   getDetails(){if(active!==own)return calculatePipeSpanDetailRows(own.input,own.assets);if(details===null){details=calculatePipeSpanDetailRows(own.input,own.assets);stats.details++;}return details;},
   getCases(){if(active!==own)return compareGravityCases(own.input,own.assets,own.analysis,true);if(cases===null){cases=compareGravityCases(own.input,own.assets,own.analysis,true);stats.cases++;}return cases;}};
 },stats:()=>({...stats})};
}
const caches=new WeakMap();
export function spanAnalysisCache(state){if(!caches.has(state))caches.set(state,createSpanAnalysisCache());return caches.get(state);}
