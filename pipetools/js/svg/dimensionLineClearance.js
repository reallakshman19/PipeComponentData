// Screen-space segment clipping. This measures straight SVG line intersections
// only; curves and stroke thickness are deliberately not inferred from bounding boxes.
export function lineInsideRect(line,box){
 const [x,y,u,v]=line,dx=u-x,dy=v-y;
 let lo=0,hi=1;
 for(const [p,q] of [[-dx,x-box.left],[dx,box.right-x],[-dy,y-box.top],[dy,box.bottom-y]]){
  if(p===0){if(q<0)return 0;continue;}
  const t=q/p;
  if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
  if(lo>=hi)return 0;
 }
 return (hi-lo)*Math.hypot(dx,dy);
}
export function visibleDrawingLines(svg){
 return [...svg.querySelectorAll('line')].flatMap(n=>{
  const style=getComputedStyle(n);
  if(style.display==='none'||style.visibility==='hidden'||style.stroke==='none'||Number(style.strokeOpacity)===0)return [];
  const m=n.getScreenCTM();if(!m)return [];
  const x=n.x1.baseVal.value,y=n.y1.baseVal.value,u=n.x2.baseVal.value,v=n.y2.baseVal.value;
  const a=new DOMPoint(x,y).matrixTransform(m),b=new DOMPoint(u,v).matrixTransform(m);
  return [[a.x,a.y,b.x,b.y]];
 });
}
export function lineClearance(before,after,lines,budget=.5){
 // Charge only newly introduced ink; decreases on another line cannot conceal a new crossing.
 let growth=0;for(const line of lines){growth+=Math.max(0,lineInsideRect(line,after)-lineInsideRect(line,before));if(growth>budget+1e-9)return false;}return true;
}
