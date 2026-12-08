import {draftingLine,dimensionSegment} from './dimensionDrafting.js';
// Ftbw9: original CAD body outer tangent endpoints x=7534, y=12918 and 17233.
// Original source centerline y=15075; added outside diameter witness at x=6700.
export function concentricReducerODGeometry(){
 const a={x:6700,y:12918},b={x:6700,y:17233};
 return draftingLine({x:7534,y:a.y},{x:6500,y:a.y},{stroke:'#15803d',width:.9})+
 draftingLine({x:7534,y:b.y},{x:6500,y:b.y},{stroke:'#15803d',width:.9})+
 dimensionSegment(a,b,{arrowSize:190,extra:'data-source-dimension="Large OD"'});
}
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
 const label=sourceCode==='Ftbw9'?'Large OD':TEE_RUN_OD[sourceCode]?'OD':null;
 if(!label||!population.slots.some(s=>s.slot===label&&s.status==='populated'))return;
 const group=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
 group.setAttribute('data-source-dimension-geometry',sourceCode+':'+label);
 group.innerHTML=sourceCode==='Ftbw9'?concentricReducerODGeometry():teeRunODGeometry(sourceCode);svg.append(group);
}
