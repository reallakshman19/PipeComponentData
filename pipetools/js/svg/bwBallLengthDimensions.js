// Source profile witness: original Vlbw3 SVG (docs/Pipedata/Database/Vlbw/vlbw3.dxf).
// Pattern and operator are not selected in the catalog. Display both alternatives,
// never assert one is the actual installed length. Coordinates are NTS sheet units.
import {factFromPaths,formatFact} from '../dimensionDisplay.js';
import {draftingLine,dimensionSegment,draftingText,svgEscape} from './dimensionDrafting.js';
export const BW_BALL_ENDS=Object.freeze({left:{x:774.54434,y:-487.99932},right:{x:1158.10554,y:-488.1125}});
const fields=[['BW long pattern','dimensions.buttWeldLengthMm','BW long'],['BW short pattern','dimensions.shortPatternBwMm','BW short']];
export function bwBallLengthFacts(row,code){
 if(code!=='Vlbw3'||row?.componentType!=='VALVE'||row?.valveType!=='BALL'||row?.endType!=='BUTTWELD')return [];
 return fields.flatMap(([slot,path,prefix])=>{
  const fact=factFromPaths(row,[path],{label:slot});
  return fact&&typeof fact.rawValue==='number'&&Number.isFinite(fact.rawValue)&&fact.rawValue>0&&fact.basis==='SOURCE_VALUE'?[{slot,path,prefix,fact}]:[];
 });
}
export function addBwBallLengthDimensions(svg,row,code,pop){
 const facts=bwBallLengthFacts(row,code);
 if(!facts.length)return;
 const {left,right}=BW_BALL_ENDS,mid=(left.x+right.x)/2,y=-397;
 const a={x:left.x,y},b={x:right.x,y};
 const ns='http://www.w3.org/2000/svg',g=svg.ownerDocument.createElementNS(ns,'g');
 g.setAttribute('data-source-dimension-geometry','Vlbw3:BW length alternatives');
 g.innerHTML=draftingLine(left,{x:left.x,y:y+5},{extra:'data-source-witness="true"'})+
 draftingLine(right,{x:right.x,y:y+5},{extra:'data-source-witness="true"'})+
 dimensionSegment(a,b,{arrowSize:8})+
 facts.map((f,i)=>draftingText(f.prefix+' '+formatFact(f.fact),mid,y+20+20*i,{size:14,extra:`data-pipetools-source-backed="true" data-pipetools-slot="${svgEscape(f.slot)}" data-pipetools-fact-path="${svgEscape(f.path)}" data-pattern-alternative="true"`})).join('');
 svg.append(g);
 for(const f of facts){
  pop.slots.push({sourceCode:code,slot:f.slot,status:'populated',confidence:1,reason:'Verified BW end planes; pattern is an unselected source alternative',factLabel:f.slot,factPath:f.path,displayValue:formatFact(f.fact),suppressedOverlayLabels:[f.path]});
  pop.populatedLabels.push(f.slot);pop.populatedCount++;
  pop.suppressedOverlayLabels=[...new Set([...pop.suppressedOverlayLabels,f.path])];
 }
}
