import {draftingLine,dimensionSegment} from './dimensionDrafting.js';

// Original converted outer-tangent endpoints, independently traceable to raw DXF handles.
// These are NTS drawing coordinates, not engineering dimensions.
export const REDUCER_WITNESSES=Object.freeze({
 Ftbw9:{
  'Large OD':{upper:[7534,12918],lower:[7534,17233],x:6700,end:6500,arrow:190},
  'Small OD':{upper:[13184,14167],lower:[13188,15947],x:14100,end:14200,arrow:100}
 },
 Ftbw10:{
  'Large OD':{upper:[8110,13002],lower:[8124,18046],x:6600,end:6500,arrow:200},
  'Small OD':{upper:[14704,15956],lower:[14691,18046],x:15600,end:15700,arrow:115}
 }
});
// Ftbw10 source handles 262–26B: the old green witness spans two different
// centreline elevations (15517 and 17015), not either end's outside profile.
// Match only the exact converted green LINE endpoints, never a broad body region.
const obsoleteOffsetLines=new Set([
 '7520,15517,5499,15517','7488,17015,5499,17015',
 '5619,17015,5542,16737','5619,17015,5696,16737',
 '5696,16737,5542,16737','5619,15517,5696,15794',
 '5619,15517,5542,15794','5542,15794,5696,15794',
 '5619,15794,5619,15989','5619,16563,5619,16737'
]);
export function isObsoleteEccentricOffsetLine(stroke,coords){
 if(stroke!=='rgb(0,255,0)')return false;
 return obsoleteOffsetLines.has(coords.join(','));
}
export function hideObsoleteEccentricOffset(svg){
 let count=0;
 for(const line of svg.querySelectorAll('line')){
  const coords=['x1','y1','x2','y2'].map(k=>line.getAttribute(k));
  if(!isObsoleteEccentricOffsetLine(line.getAttribute('stroke'),coords))continue;
  line.setAttribute('display','none');line.setAttribute('aria-hidden','true');
  line.dataset.replacedSourceOffset='true';count++;
 }
 return count;
}
export function reducerODGeometry(code,label){
 const spec=REDUCER_WITNESSES[code]?.[label];if(!spec)return '';
 const a={x:spec.x,y:spec.upper[1]},b={x:spec.x,y:spec.lower[1]};
 return draftingLine({x:spec.upper[0],y:a.y},{x:spec.end,y:a.y},{width:.9,extra:'data-source-witness="upper"'})+
 draftingLine({x:spec.lower[0],y:b.y},{x:spec.end,y:b.y},{width:.9,extra:'data-source-witness="lower"'})+
 dimensionSegment(a,b,{arrowSize:spec.arrow,extra:'data-source-dimension="'+label+'"'});
}
