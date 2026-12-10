// Original shared Blnu2 CAD sheet: left solid blank, right open spacer.
// Web width/thickness witnesses are the actual handle edges in face/section views.
// The ID source reference belongs only to the open spacer, never to the solid plate.
import {factFromPaths,formatFact} from '../dimensionDisplay.js';
import {draftingLine,dimensionSegment,draftingText,svgEscape} from './dimensionDrafting.js';
const p=(x,y)=>({x,y});
const profile={
 Blnu2Blank:{subtype:'PADDLE_BLANK',width:[474.55437,512.95437],widthEnds:[-485.84142,-485.84142],thickness:[704.80663,716.80663]},
 Blnu2Spacer:{subtype:'PADDLE_SPACER',width:[1073.80952,1112.20952],widthEnds:[-485.84142,-503.06242],thickness:[1299.7777,1311.7777]}
};
export function paddleReferenceFacts(row,code){
 const spec=profile[code];
 if(!spec||row?.componentType!=='LINE_BLANK'||row.subtype!==spec.subtype)return [];
 const fields=[['Web width','dimensions.webWidthMm',spec.width,spec.widthEnds],['Web thickness','dimensions.webThicknessMm',spec.thickness,[-479.84142,-479.84142]]];
 if(code==='Blnu2Spacer')fields.push(['Opening reference','dimensions.sourceOpeningReferenceMm',[1028.20952,1157.80952]]);
 return fields.flatMap(([slot,path,x,ends])=>{
  const f=factFromPaths(row,[path],{label:slot});
  return f&&f.basis==='SOURCE_VALUE'&&typeof f.rawValue==='number'&&Number.isFinite(f.rawValue)&&f.rawValue>0?[{slot,path,x,ends,fact:f}]:[];
 });
}
export function addPaddleReferenceDimensions(svg,row,code,pop){
 for(const f of paddleReferenceFacts(row,code)){
  const [x1,x2]=f.x,mid=(x1+x2)/2;
  const opening=f.slot==='Opening reference',y=opening?-695.84142:-435;
  const a=p(x1,y),b=p(x2,y);
  const prefix=opening?'Source ID ref. ':f.slot==='Web width'?'Web W ':'Web t ';
  const label=prefix+formatFact(f.fact),g=svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg','g');
  g.setAttribute('data-source-dimension-geometry',code+':'+f.slot);
  g.innerHTML=(opening?'':draftingLine(p(x1,f.ends[0]),p(x1,y+6),{extra:'data-source-witness="true"'})+draftingLine(p(x2,f.ends[1]),p(x2,y+6),{extra:'data-source-witness="true"'}))+
   dimensionSegment(a,b,{arrowSize:opening?9:6,outside:!opening})+
   draftingText(label,mid,opening?y-14:y+22,{size:16,extra:`data-pipetools-source-backed="true" data-pipetools-slot="${svgEscape(f.slot)}" data-pipetools-fact-path="${svgEscape(f.path)}"`});
  svg.append(g);
  pop.slots.push({sourceCode:code,slot:f.slot,status:'populated',confidence:1,reason:'Original Blnu2 handle/section witness; shared sheet NTS',factLabel:f.slot,factPath:f.path,displayValue:formatFact(f.fact),suppressedOverlayLabels:[f.path]});
  pop.populatedLabels.push(f.slot);pop.populatedCount++;
  pop.suppressedOverlayLabels=[...new Set([...pop.suppressedOverlayLabels,f.path])];
 }
}
