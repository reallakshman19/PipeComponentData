import {glyphScreenHeight} from './nativeDimensionLayout.js';
// Read the mounted source labels, not estimated drawing geometry.
// A focus operation changes only the existing viewport transform.
import {sourceDrawingLabels,visibleDrawingLabel} from './readableDrawingLabels.js';
export function readableLabels(svg){
 return sourceDrawingLabels(svg).filter(n=>{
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
 const source=sourceDrawingLabels(svg);
 const height=n=>glyphScreenHeight(visibleDrawingLabel(svg,n,source.indexOf(n)));
 const labels=readableLabels(svg).sort((a,b)=>height(a)-height(b));
 if(!labels.length)return null;
 const last=cursors.get(svg);
 // Preserve ordering across uniform zoom; the current source node owns its cursor.
 const index=last?labels.indexOf(last):-1;
 const label=labels[(index+1)%labels.length];cursors.set(svg,label);return {label,index:(index+1)%labels.length,count:labels.length};
}
export function focusMountedDimension({svg,canvas,viewport,view,target,maxScale,applyView,panPixels,labelIndex}){
 const sourceLabels=sourceDrawingLabels(svg);
 const chosen=Number.isInteger(labelIndex)?sourceLabels[labelIndex]:null;
 const next=chosen?{label:chosen,index:labelIndex,count:sourceLabels.length}:nextReadableLabel(svg);
 if(!next||!canvas||!viewport)return null;
 const label=visibleDrawingLabel(svg,next.label,sourceLabels.indexOf(next.label)),scale=focusScale(view.scale,glyphScreenHeight(label),target,maxScale);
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

// Locate is not Read: keep scale unchanged, and do not move a fully visible label.
export function locateDelta(label,canvas){
 const axis=(lo,hi,min,max)=>hi-lo>max-min?(min+max-lo-hi)/2:lo<min?min-lo:hi>max?max-hi:0;
 return {x:axis(label.left,label.right,canvas.left,canvas.right),y:axis(label.top,label.bottom,canvas.top,canvas.bottom)};
}
export function locateMountedDimension({svg,canvas,viewport,view,applyView,panPixels,labelIndex}){
 const source=sourceDrawingLabels(svg),native=source[labelIndex];
 if(!native||!canvas||!viewport)return null;
 const label=visibleDrawingLabel(svg,native,labelIndex);
 const r=label.getBoundingClientRect(),bounds=canvas.getBoundingClientRect();
 if(!(r.width>0&&r.height>0&&bounds.width>0&&bounds.height>0))return null;
 const delta=locateDelta(r,bounds);
 if(delta.x||delta.y){
  const pan=panPixels(view);
  applyView({...view,panX:(pan.x+delta.x)+'px',panY:(pan.y+delta.y)+'px',source:'last-session-view'});
 }
 return {label:native,scale:view.scale,moved:Boolean(delta.x||delta.y)};
}

// Read a drawing at one magnification: no per-label font changes, no CAD edits.
// The preferred size is a user setting. The existing pan/zoom limit still applies.
export function minimumReadableHeight(heights){
 const measured=heights.filter(h=>Number.isFinite(h)&&h>0);
 return measured.length?Math.min(...measured):null;
}
export function readMountedDrawing({svg,canvas,viewport,view,target,maxScale,applyView,panPixels}){
 if(!svg||!canvas||!viewport)return null;
 const source=sourceDrawingLabels(svg);
 const nodes=source.map((n,i)=>visibleDrawingLabel(svg,n,i)).filter(n=>n&&n.getBoundingClientRect().width>0&&getComputedStyle(n).opacity!=='0');
 const measure=()=>minimumReadableHeight(nodes.map(glyphScreenHeight));
 const before=measure(),initial=focusScale(view.scale,before,target,maxScale);
 if(initial==null||!nodes.length)return null;
 const prev=viewport.style.getPropertyValue('transition'),priority=viewport.style.getPropertyPriority('transition');
 viewport.style.setProperty('transition','none','important');
 try{
  let scale=initial;
  // Re-measure after the actual transform; browser glyph rounding must not hide a shortfall.
  for(let i=0;i<3;i++){
   applyView({...view,scale,source:'last-session-view'});
   const height=measure();
   if(height==null||height>=target-.01||scale>=maxScale)break;
   const next=focusScale(scale,height,target,maxScale);
   if(next==null||next<=scale+1e-6)break;
   scale=next;
  }
  const boxes=nodes.map(n=>n.getBoundingClientRect());
  const bounds={left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right)),top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom))};
  const delta=focusDelta(bounds,canvas.getBoundingClientRect()),pan=panPixels(view);
  applyView({...view,scale,panX:(pan.x+delta.x)+'px',panY:(pan.y+delta.y)+'px',source:'last-session-view'});
  return {scale,before,height:measure(),target,count:nodes.length};
 }finally{
  if(prev)viewport.style.setProperty('transition',prev,priority);else viewport.style.removeProperty('transition');
 }
}
