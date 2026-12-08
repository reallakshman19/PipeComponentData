// Measure mounted native dimension labels in the drawing's own coordinate frame.
// Keep all original anchor coordinates and geometry unchanged. Expand the visible
// sheet only when a source-backed text glyph extends beyond its declared viewBox.
export function includeNativeLabelBounds(svg) {
 if(!svg?.isConnected||!svg.viewBox?.baseVal)return false;
 const box=svg.viewBox.baseVal;
 if(!(box.width>0&&box.height>0))return false;
 let minX=box.x,minY=box.y,maxX=box.x+box.width,maxY=box.y+box.height;
 const root=svg.getCTM?.();if(!root)return false;
 const inv=root.inverse();
 for(const node of svg.querySelectorAll('text[data-pipetools-source-backed="true"]')){
  if(!node.getCTM||getComputedStyle(node).display==='none')continue;
  let b,m;
  try{b=node.getBBox();m=inv.multiply(node.getCTM());}catch{continue;}
  if(!(b.width>0&&b.height>0))continue;
  const pad=b.height*.18;
  for(const [x,y] of [[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]]){
   const p=new DOMPoint(x,y).matrixTransform(m);
   if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
   minX=Math.min(minX,p.x-pad);minY=Math.min(minY,p.y-pad);maxX=Math.max(maxX,p.x+pad);maxY=Math.max(maxY,p.y+pad);
  }
 }
 if(minX===box.x&&minY===box.y&&maxX===box.x+box.width&&maxY===box.y+box.height)return false;
 svg.setAttribute('viewBox',[minX,minY,maxX-minX,maxY-minY].map(v=>Number(v.toFixed(6))).join(' '));
 svg.dataset.nativeLabelBounds='expanded';
 return true;
}
