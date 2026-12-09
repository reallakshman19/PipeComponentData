import {calculatePipeSpan,calculatePipeSpanDetailRows} from './calculate.js';
import {analyzeSpan,compareGravityCases} from './spanAnalysis.js';
// Source arrays are replaced by catalogue loaders; serialize engineering
// inputs to detect accidental in-place changes. Do not cache view state.
export function createSpanAnalysisCache(){
 let active=null,details=null,cases=null;
 const stats={static:0,details:0,cases:0};
 const same=(a,b)=>a&&a.key===b.key&&a.pipeRows===b.pipeRows&&a.componentRows===b.componentRows&&a.materialKey===b.materialKey;
 return {get(input,assets){
  const key=JSON.stringify(input),deps={key,pipeRows:assets.pipeRows,componentRows:assets.componentRows,materialKey:JSON.stringify(assets.materialCurves??null)};
  if(!same(active,deps)){
   const ownedInput=structuredClone(input),ownedAssets={...assets,...(assets.materialCurves?{materialCurves:structuredClone(assets.materialCurves)}:{})};
   const result=calculatePipeSpan(ownedInput,undefined,ownedAssets),analysis=analyzeSpan(ownedInput,ownedAssets,result);
   active={...deps,result,analysis,input:ownedInput,assets:ownedAssets};details=null;cases=null;stats.static++;
  }
  const own=active;
  return {result:own.result,analysis:own.analysis,
   getDetails(){if(active!==own)return calculatePipeSpanDetailRows(own.input,own.assets);if(details===null){details=calculatePipeSpanDetailRows(own.input,own.assets);stats.details++;}return details;},
   getCases(){if(active!==own)return compareGravityCases(own.input,own.assets,own.analysis,true);if(cases===null){cases=compareGravityCases(own.input,own.assets,own.analysis,true);stats.cases++;}return cases;}};
 },stats:()=>({...stats})};
}
const caches=new WeakMap();
export function spanAnalysisCache(state){if(!caches.has(state))caches.set(state,createSpanAnalysisCache());return caches.get(state);}
