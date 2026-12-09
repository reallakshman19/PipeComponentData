import {geometryAt} from './sectionRecovery.js';
// Positive linear effective wall and mean diameter make A(x)=pi*t(x)*(D(x)-t(x)).
export function sectionAreaAt(s,x){
 const g=geometryAt(s,x);return Math.PI*g.effectiveWallMm*(g.odMm-g.effectiveWallMm);
}
// Exact compliance for a linear annular taper with constant material E.
// Use log1p for nearly proportional endpoints (including uniform geometry).
export function axialCompliance(s,lo,hi,E){
 const a=geometryAt(s,lo),b=geometryAt(s,hi),t=a.effectiveWallMm,m=a.odMm-t,u=b.effectiveWallMm,v=b.odMm-u;
 if(![t,m,u,v,E,hi-lo].every(x=>Number.isFinite(x)&&x>0))return null;
 const r=u/t,k=v/m,high=Math.max(r,k),low=Math.min(r,k),d=(high-low)/low;
 const mean=d===0?1/low:Math.log1p(d)/d/low;
 return (hi-lo)*mean/(Math.PI*E*t*m);
}
// Endpoint/midpoint gravity values define an exact quadratic for the declared
// linear OD/wall, constant material/fluid and insulation thickness in a cell.
export function sectionWeightAt(s,x){
 if(s.kind!=='REDUCER')return s.weightNPerM??s.calculation.engineering.totalWeightNPerM;
 const a=s.startCalculation.engineering.totalWeightNPerM,m=s.calculation.engineering.totalWeightNPerM,b=s.endCalculation.engineering.totalWeightNPerM;
 const t=(x-s.startMm)/(s.endMm-s.startMm);
 return a+(-3*a+4*m-b)*t+(2*a-4*m+2*b)*t*t;
}
export function integrateSectionWeight(s,lo,hi){
 return (hi-lo)/6000*(sectionWeightAt(s,lo)+4*sectionWeightAt(s,(lo+hi)/2)+sectionWeightAt(s,hi));
}
// Partition the positive load at removed-pipe boundaries. The negative load
// then cancels exactly the matching uniform cell representation in both
// static and modal assembly, while exact integrated totals are preserved.
export function sectionGravityLoads(sections,removedLoads){
 return sections.flatMap(s=>{
  const cuts=[...new Set([s.startMm,s.endMm,...removedLoads.filter(l=>l.kind==='REMOVED_PIPE'&&l.startMm<s.endMm&&l.endMm>s.startMm).flatMap(l=>[Math.max(s.startMm,l.startMm),Math.min(s.endMm,l.endMm)])])].sort((a,b)=>a-b);
  return cuts.slice(1).map((endMm,i)=>{const startMm=cuts[i],forceN=integrateSectionWeight(s,startMm,endMm);
   return {startMm,endMm,forceN,massKg:forceN/9.81,massOwnership:'PIPE_AND_ATTACHED_WEIGHT',sectionId:s.id};});
 });
}
export function contactSectionAt(s,x){
 const g=geometryAt(s,x),c=s.calculation;
 return {...c,row:{...c.row,odMm:g.odMm,thicknessMm:g.wallMm},engineering:{...c.engineering,effectiveWallMm:g.effectiveWallMm}};
}
