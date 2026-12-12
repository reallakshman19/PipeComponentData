// Screen-space segment clipping for line, polyline and polygon segments.
// Include sampled curves and conservative screen-space stroke extent.
export function lineInsideRect(line,box){
 const [x,y,u,v,r=0]=line,dx=u-x,dy=v-y;
 if(r>0)box={left:box.left-r,right:box.right+r,top:box.top-r,bottom:box.bottom+r};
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
 return [...svg.querySelectorAll('line,polyline,polygon,circle,ellipse,path')].flatMap(n=>{
  const style=getComputedStyle(n);
  if(style.display==='none'||style.visibility==='hidden'||style.stroke==='none'||Number(style.strokeOpacity)===0)return [];
  const m=n.getScreenCTM();if(!m)return [];
  const stroke=Number.parseFloat(style.strokeWidth),scale=style.vectorEffect==='non-scaling-stroke'?1:Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d));
  const radius=Number.isFinite(stroke)&&Number.isFinite(scale)?Math.max(0,stroke*scale/2):0;
  if(['circle','ellipse','path'].includes(n.localName))return curvedSegments(n,m).map(seg=>[...seg,radius]);
  const points=n.localName==='line'?[{x:n.x1.baseVal.value,y:n.y1.baseVal.value},{x:n.x2.baseVal.value,y:n.y2.baseVal.value}]:Array.from({length:n.points.numberOfItems},(_,i)=>n.points.getItem(i));
  const screen=points.map(p=>new DOMPoint(p.x,p.y).matrixTransform(m));
  return drawingSegments(screen,n.localName==='polygon').map(seg=>[...seg,radius]);
 });
}
export function lineClearance(before,after,lines,budget=.5){
 // Charge only newly introduced ink; decreases on another line cannot conceal a new crossing.
 let growth=0;for(const line of lines){growth+=Math.max(0,lineInsideRect(line,after)-lineInsideRect(line,before));if(growth>budget+1e-9)return false;}return true;
}

export function drawingSegments(points,closed=false){const segments=points.slice(1).map((p,i)=>[points[i].x,points[i].y,p.x,p.y]);if(closed&&points.length>2)segments.push([points.at(-1).x,points.at(-1).y,points[0].x,points[0].y]);return segments;}

function curvedSegments(node,m){
 // Avoid artificial bridges across multiple subpaths. The original path stays unchanged.
 if(node.localName==='path'&&(node.getAttribute('d')?.match(/[Mm]/g)?.length??0)!==1)return [];
 try{
  const length=node.getTotalLength(),screenScale=Math.max(Math.hypot(m.a,m.b),Math.hypot(m.c,m.d));
  if(!Number.isFinite(length)||length<=0||!Number.isFinite(screenScale))return [];
  const steps=Math.max(8,Math.min(128,Math.ceil(length*screenScale/5)));
  const points=Array.from({length:steps+1},(_,i)=>{const p=node.getPointAtLength(length*i/steps);return new DOMPoint(p.x,p.y).matrixTransform(m);});
  return drawingSegments(points);
 }catch{return [];}
}
