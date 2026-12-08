import {draftingLine,dimensionSegment} from './dimensionDrafting.js';
// Ftbw9: original CAD body outer tangent endpoints x=7534, y=12918 and 17233.
// Original source centerline y=15075; added outside diameter witness at x=6700.
export function concentricReducerODGeometry(){
 const a={x:6700,y:12918},b={x:6700,y:17233};
 return draftingLine({x:7534,y:a.y},{x:6500,y:a.y},{stroke:'#15803d',width:.9})+
 draftingLine({x:7534,y:b.y},{x:6500,y:b.y},{stroke:'#15803d',width:.9})+
 dimensionSegment(a,b,{arrowSize:190,extra:'data-source-dimension="Large OD"'});
}
export function addSourceBoundDimensions(svg,sourceCode,population){
 if(sourceCode!=='Ftbw9'||!population.slots.some(s=>s.slot==='Large OD'&&s.status==='populated'))return;
 const group=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
 group.setAttribute('data-source-dimension-geometry','Ftbw9:Large OD');
 group.innerHTML=concentricReducerODGeometry();svg.append(group);
}
