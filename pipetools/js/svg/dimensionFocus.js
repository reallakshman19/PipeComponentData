import {glyphScreenHeight} from './nativeDimensionLayout.js';
// Read the mounted source labels, not estimated drawing geometry.
// A focus operation changes only the existing viewport transform.
const selector='text[data-pipetools-source-backed="true"],[data-reference-fact-path] text:nth-of-type(2),[data-source-sheet-fact] text:nth-of-type(2)';
export function readableLabels(svg){
 return [...(svg?.querySelectorAll(selector)??[])].filter(n=>{
  const r=n.getBoundingClientRect();
  return n.textContent.trim()&&r.height>0&&r.width>0&&getComputedStyle(n).display!=='none';
 });
}
export function focusScale(current,height,target,max){
 if(![current,height,target,max].every(v=>Number.isFinite(v)&&v>0))return null;
 return Math.min(max,Math.max(current,current*target/height));
}
export function focusDelta(label,canvas){
 return {x:(canvas.left+canvas.right-label.left-label.right)/2,y:(canvas.top+canvas.bottom-label.top-label.bottom)/2};
}
const cursors=new WeakMap();
export function nextReadableLabel(svg){
 const labels=readableLabels(svg).sort((a,b)=>glyphScreenHeight(a)-glyphScreenHeight(b));
 if(!labels.length)return null;
 const last=cursors.get(svg);
 // Preserve ordering across uniform zoom; the current source node owns its cursor.
 const index=last?labels.indexOf(last):-1;
 const label=labels[(index+1)%labels.length];cursors.set(svg,label);return {label,index:(index+1)%labels.length,count:labels.length};
}
export function focusMountedDimension({svg,canvas,viewport,view,target,maxScale,applyView,panPixels,labelIndex}){
 const sourceLabels=[...new Set([...svg.querySelectorAll('text[data-pipetools-source-backed="true"]'),...svg.querySelectorAll('[data-source-sheet-fact] text:nth-of-type(2),[data-reference-fact-path] text:nth-of-type(2)')])].filter(n=>getComputedStyle(n).display!=='none');
 const chosen=Number.isInteger(labelIndex)?sourceLabels[labelIndex]:null;
 const next=chosen?{label:chosen,index:labelIndex,count:sourceLabels.length}:nextReadableLabel(svg);
 if(!next||!canvas||!viewport)return null;
 const label=next.label,scale=focusScale(view.scale,glyphScreenHeight(label),target,maxScale);
 if(scale==null)return null;
 const previous=viewport.style.getPropertyValue('transition'),priority=viewport.style.getPropertyPriority('transition');
 viewport.style.setProperty('transition','none','important');
 try{
  applyView({...view,scale,source:'last-session-view'});
  const delta=focusDelta(label.getBoundingClientRect(),canvas.getBoundingClientRect());
  const pan=panPixels(view);
  applyView({...view,scale,panX:(pan.x+delta.x)+'px',panY:(pan.y+delta.y)+'px',source:'last-session-view'});
  return {...next,scale,height:glyphScreenHeight(label),target};
 }finally{
  if(previous)viewport.style.setProperty('transition',previous,priority);else viewport.style.removeProperty('transition');
 }
}
