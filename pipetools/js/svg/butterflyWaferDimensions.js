// Vlfl7: source profile witnesses measured in original CAD SVG coordinate space.
// Original file: symbols/dxf/symbols/vlfl7.svg; no geometry scaling from CSV.
import {factFromPaths,formatFact} from '../dimensionDisplay.js';
import {draftingLine,dimensionSegment,draftingText,svgEscape} from './dimensionDrafting.js';
const p=(x,y)=>({x,y});
const witnesses=[
 {slot:'ID',path:'dimensions.innerDiaMm',prefix:'Ø ',a:p(15378,13687),b:p(15378,16338),w1:p(13276,13687),w2:p(13276,16338),label:p(15600,15090),anchor:'start'},
 {slot:'Body width',path:'dimensions.bodyWidthMm',prefix:'W ',a:p(5499,18400),b:p(8879,18400),w1:p(5499,15013),w2:p(8879,15013),label:p(7189,18820),anchor:'middle'}
];
export function butterflyWaferDimensions(row,sourceCode){
 if(sourceCode!=='Vlfl7'||String(row?.valveType??row?.subtype).toUpperCase()!=='BUTTERFLY_WAFER'||row.endType!=='WAFER')return [];
 return witnesses.flatMap(w=>{
  const fact=factFromPaths(row,[w.path],{label:w.slot});
  if(!fact||typeof fact.rawValue!=='number'||!Number.isFinite(fact.rawValue)||fact.rawValue<=0)return [];
  return [{...w,fact}];
 });
}
export function addButterflyWaferDimensions(svg,row,sourceCode,population){
 for(const w of butterflyWaferDimensions(row,sourceCode)){
  if(population.slots.some(s=>s.status==='populated'&&s.factPath===w.fact.path))continue;
  const text=w.prefix+formatFact(w.fact);
  const group=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
  group.setAttribute('data-source-dimension-geometry',sourceCode+':'+w.slot);
  group.innerHTML=draftingLine(w.w1,w.a,{width:.85,extra:'data-source-witness="true"'})+
   draftingLine(w.w2,w.b,{width:.85,extra:'data-source-witness="true"'})+
   dimensionSegment(w.a,w.b,{arrowSize:170})+
   draftingText(text,w.label.x,w.label.y,{anchor:w.anchor,size:280,extra:`data-pipetools-source-backed="true" data-pipetools-slot="${svgEscape(w.slot)}" data-pipetools-fact-path="${svgEscape(w.fact.path)}"`});
  svg.append(group);
  population.slots.push({sourceCode,slot:w.slot,status:'populated',confidence:1,reason:'Original Vlfl7 CAD profile witness and exact CSV field',factLabel:w.slot,factPath:w.fact.path,displayValue:formatFact(w.fact),targetTextAfter:text,suppressedOverlayLabels:[w.slot,w.fact.path]});
  population.populatedLabels.push(w.slot);population.populatedCount++;
  population.suppressedOverlayLabels=[...new Set([...population.suppressedOverlayLabels,w.slot,w.fact.path])];
 }
}
