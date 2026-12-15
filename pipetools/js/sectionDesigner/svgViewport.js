// One world-coordinate camera for section and plan. Plan keeps its existing
// inverse scale storage convention for compatibility with other plan controls.
export function svgClientPoint(svg,x,y){
 try{const c=svg.getScreenCTM();if(!c)return null;const m=c.inverse();const p=new DOMPoint(x,y).matrixTransform(m);return Number.isFinite(p.x)&&Number.isFinite(p.y)?p:null;}catch{return null;}
}
export function svgPanDelta(svg,dx,dy){
 const p=svgClientPoint(svg,0,0),q=svgClientPoint(svg,dx,dy);
 return p&&q?{x:q.x-p.x,y:q.y-p.y}:null;
}
export function applyCameraViewBox(svg,b,v,inverse=false){
 if(!svg||!b||![b.x,b.y,b.w,b.h,v.scale,v.panX,v.panY].every(Number.isFinite)||b.w<=0||b.h<=0||v.scale<=0)return false;
 const factor=inverse?v.scale:1/v.scale,w=b.w*factor,h=b.h*factor;
 svg.setAttribute('viewBox',[b.x+(b.w-w)/2+v.panX,b.y+(b.h-h)/2+v.panY,w,h].join(' '));return true;
}
export function changeCameraZoom(svg,base,v,action,{inverse=false,min,max,step=1.25,client}={}){
 if(!base)return false;
 const anchor=client?svgClientPoint(svg,client.clientX,client.clientY):null;
 if(action==='fit'){v.scale=1;v.panX=0;v.panY=0;}
 else if(action==='in'||action==='out'){
  const magnification=inverse?1/v.scale:v.scale;
  const next=Math.max(min,Math.min(max,magnification*(action==='in'?step:1/step)));
  v.scale=inverse?1/next:next;
 }else return false;
 if(!applyCameraViewBox(svg,base,v,inverse))return false;
 if(anchor){const after=svgClientPoint(svg,client.clientX,client.clientY);if(after){v.panX+=anchor.x-after.x;v.panY+=anchor.y-after.y;applyCameraViewBox(svg,base,v,inverse);}}
 return true;
}
