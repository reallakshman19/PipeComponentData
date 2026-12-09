import {draftingLine,dimensionSegment} from './dimensionDrafting.js';
import {REDUCER_WITNESSES,reducerODGeometry,hideObsoleteEccentricOffset} from './reducerDimensionWitnesses.js';
export function concentricReducerODGeometry(){return reducerODGeometry('Ftbw9','Large OD');}
const TEE_RUN_OD = {
 Ftbw6:{x:6500,upper:[7871,14938],lower:[7871,19080],overrun:100,arrowSize:170},
 Ftbw7:{x:9450,upper:[9764,14886],lower:[9764,16045],overrun:35,arrowSize:55}
};
export function teeRunODGeometry(code){
 const spec=TEE_RUN_OD[code];if(!spec)return '';
 const a={x:spec.x,y:spec.upper[1]},b={x:spec.x,y:spec.lower[1]};
 return draftingLine({x:spec.upper[0],y:a.y},{x:a.x-spec.overrun,y:a.y},{width:.9})+
 draftingLine({x:spec.lower[0],y:b.y},{x:b.x-spec.overrun,y:b.y},{width:.9})+
 dimensionSegment(a,b,{arrowSize:spec.arrowSize,extra:'data-source-dimension="OD"'});
}
export function addSourceBoundDimensions(svg,sourceCode,population){
 if(sourceCode==='Ftbw10')hideObsoleteEccentricOffset(svg);
 const labels=REDUCER_WITNESSES[sourceCode]?Object.keys(REDUCER_WITNESSES[sourceCode]):TEE_RUN_OD[sourceCode]?['OD']:[];
 for(const label of labels){
  if(!population.slots.some(s=>s.slot===label&&s.status==='populated'))continue;
  const group=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
  group.setAttribute('data-source-dimension-geometry',sourceCode+':'+label);
  group.innerHTML=REDUCER_WITNESSES[sourceCode]?reducerODGeometry(sourceCode,label):teeRunODGeometry(sourceCode);svg.append(group);
 }
}
