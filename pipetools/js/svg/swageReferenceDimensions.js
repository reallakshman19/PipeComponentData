// Original Fswa1 representative section in the combined FswaReference SVG.
// These witnesses establish common terminal dimensions, not a selected end construction.
import {factFromPaths,formatFact} from '../dimensionDisplay.js';
import {draftingLine,dimensionSegment,draftingText,svgEscape} from './dimensionDrafting.js';
const p=(x,y)=>({x,y});
export const swageWitnesses=Object.freeze([
 {slot:'Large OD ref.',path:'dimensions.largeEndOdMm',ends:[p(435.34203,-376.18822),p(611.34203,-376.18822)],axis:'x',at:-324,label:p(523.34203,-294)},
 {slot:'Small OD ref.',path:'dimensions.smallEndOdMm',ends:[p(469.97703,-864.97822),p(576.70703,-864.97822)],axis:'x',at:-916,label:p(523.34203,-936)},
 {slot:'End-to-end ref.',path:'dimensions.overallLengthMm',ends:[p(435.34203,-376.18822),p(469.97703,-864.97822)],axis:'y',at:380,label:p(365,-625)}
]);
export function swageReferenceFacts(row,code){
 if(code!=='FswaReference'||row?.componentType!=='FITTING'||row.subtype!=='SWAGE_NIPPLE')return [];
 return swageWitnesses.flatMap(w=>{
  const fact=factFromPaths(row,[w.path],{label:w.slot});
  return fact?.basis==='SOURCE_VALUE'&&Number.isFinite(fact.rawValue)&&fact.rawValue>0?[{...w,fact}]:[];
 });
}
export function addSwageReferenceDimensions(svg,row,code,pop){
 const source=svg.querySelector('[data-original-source="Fswa1"]');
 if(!source)return;
 for(const w of swageReferenceFacts(row,code)){
  const [e1,e2]=w.ends,project=e=>w.axis==='x'?p(e.x,w.at):p(w.at,e.y);
  const a=project(e1),b=project(e2),label=w.slot+' '+formatFact(w.fact);
  const g=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
  g.setAttribute('data-source-dimension-geometry','Fswa1:'+w.slot);
  // Apply the same source transform to the new sibling, never alter the source body.
  g.setAttribute('transform',source.getAttribute('transform')??'');
  g.innerHTML=draftingLine(e1,a,{extra:'data-source-witness="true"'})+draftingLine(e2,b,{extra:'data-source-witness="true"'})+
   dimensionSegment(a,b,{arrowSize:10})+draftingText(label,w.label.x,w.label.y,{anchor:w.axis==='y'?'end':'middle',size:22,extra:`data-pipetools-source-backed="true" data-pipetools-slot="${svgEscape(w.slot)}" data-pipetools-fact-path="${svgEscape(w.path)}"`});
  svg.append(g);
  pop.slots.push({sourceCode:code,slot:w.slot,status:'populated',confidence:1,reason:'Common terminal dimension on original Fswa1 reference profile; construction not selected',factLabel:w.slot,factPath:w.path,displayValue:formatFact(w.fact),suppressedOverlayLabels:[w.path]});
  pop.populatedLabels.push(w.slot);pop.populatedCount++;
  pop.suppressedOverlayLabels=[...new Set([...pop.suppressedOverlayLabels,w.path])];
 }
}
