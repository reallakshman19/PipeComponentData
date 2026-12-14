// Optional presentation-only callouts. Original CAD glyph anchors and geometry never move.
const NS='http://www.w3.org/2000/svg';
const snapshots=new WeakMap(),bindings=new WeakSet(),key='pipetools.nativeLabelSpread.v1';
export function clearLabelSpread(svg){
 for(const g of svg.querySelectorAll('[data-label-spread-layer]'))g.remove();
 for(const n of svg.querySelectorAll('[data-label-spread-hidden]')){
  const v=snapshots.get(n);if(v!=null)n.style.setProperty('opacity',v.value,v.priority);
  else n.style.removeProperty('opacity');
  n.removeAttribute('data-label-spread-hidden');snapshots.delete(n);
 }
}
export function labelSpreadEnabled(panel,refresh){
 const c=panel?.querySelector('[data-label-spread-mode]');if(!c)return false;
 if(!bindings.has(c)){bindings.add(c);try{const saved=localStorage.getItem(key);if(['original','spread'].includes(saved))c.value=saved;}catch{}
 c.addEventListener('change',()=>{try{localStorage.setItem(key,c.value);}catch{}refresh(panel.querySelector('[data-pipespec-source-svg-host]'));});}
 return c.value==='spread';
}
const intersects=(a,b,pad=1)=>a.left<b.right+pad&&a.right>b.left-pad&&a.top<b.bottom+pad&&a.bottom>b.top-pad;
export function spreadCandidates(origin,size,bounds){
 const out=[];for(const distance of [12,24,40,64])for(const [dx,dy] of [[0,-1],[0,1],[1,0],[-1,0],[1,-1],[-1,-1],[1,1],[-1,1]]){
  const x=origin.x+dx*distance,y=origin.y+dy*distance;
  const b={left:x-size.width/2,right:x+size.width/2,top:y-size.height/2,bottom:y+size.height/2};
  if(b.left>=bounds.left&&b.right<=bounds.right&&b.top>=bounds.top&&b.bottom<=bounds.bottom)out.push({x,y,box:b});
 }return out;
}
export function spreadNativeLabels(svg,labels,target,measure,lines,lineInsideRect){
 if(!(target>0))return 0;
 const rootMatrix=svg.getScreenCTM();if(!rootMatrix)return 0;
 const inverse=rootMatrix.inverse(),bounds=svg.getBoundingClientRect(),doc=svg.ownerDocument;
 const layer=doc.createElementNS(NS,'g');layer.dataset.labelSpreadLayer='true';layer.setAttribute('pointer-events','none');svg.append(layer);
 const originalOrder=[...svg.querySelectorAll('text[data-pipetools-source-backed="true"],[data-reference-fact-path] text:nth-of-type(2),[data-source-sheet-fact] text:nth-of-type(2)')].filter(n=>n.textContent.trim()&&getComputedStyle(n).display!=='none');
 const others=[...svg.querySelectorAll('text')].filter(n=>getComputedStyle(n).display!=='none').map(n=>({n,box:n.getBoundingClientRect()}));
 const rootScale=Math.hypot(rootMatrix.c,rootMatrix.d);if(!(rootScale>0)){layer.remove();return 0;}
 let count=0;
 for(const n of labels.filter(n=>measure(n)<target-1).sort((a,b)=>measure(a)-measure(b))){
  const r=n.getBoundingClientRect();if(!(r.width>0&&r.height>0)||!n.textContent.trim())continue;
  const origin={x:(r.left+r.right)/2,y:(r.top+r.bottom)/2};
  const t=doc.createElementNS(NS,'text');t.textContent=n.textContent;t.setAttribute('text-anchor','middle');t.setAttribute('dominant-baseline','central');
  const style=getComputedStyle(n);t.setAttribute('font-family',style.fontFamily);t.setAttribute('font-weight',style.fontWeight);
  const local=n.getScreenCTM();const effectiveFont=parseFloat(style.fontSize)*Math.hypot(local?.c??0,local?.d??0);
  if(!(effectiveFont>0))continue;
  t.setAttribute('font-size',String(effectiveFont/rootScale));t.setAttribute('fill','#17384b');t.setAttribute('stroke','#fff');t.setAttribute('stroke-width',String(2/rootScale));t.setAttribute('paint-order','stroke fill');layer.append(t);
  const rb=t.getBoundingClientRect(),occupied=others.filter(o=>o.n!==n).map(o=>o.box);
  if(!(rb.width>0&&rb.height>0)){t.remove();continue;}
  let chosen=null;
  for(const c of spreadCandidates(origin,rb,bounds)){
   if(occupied.some(b=>intersects(c.box,b))||lines.some(l=>lineInsideRect(l,c.box)>.25))continue;
   const dx=c.x-origin.x,dy=c.y-origin.y,len=Math.hypot(dx,dy);if(!len)continue;
   const tail=Math.min(.9,Math.max(rb.width/2/Math.max(Math.abs(dx),.001),rb.height/2/Math.max(Math.abs(dy),.001)));
   // A presentation leader starts at the original text location, not an invented physical endpoint.
   const end={x:c.x-dx*tail,y:c.y-dy*tail};
   const leader=[origin.x,origin.y,end.x,end.y];
   if(occupied.some(b=>lineInsideRect(leader,b)>0))continue;
   chosen={...c,end};break;
  }
  if(!chosen){t.remove();continue;}
  const at=new DOMPoint(chosen.x,chosen.y).matrixTransform(inverse),from=new DOMPoint(origin.x,origin.y).matrixTransform(inverse),end=new DOMPoint(chosen.end.x,chosen.end.y).matrixTransform(inverse);
  t.setAttribute('x',String(at.x));t.setAttribute('y',String(at.y));
  t.dataset.spreadSourceIndex=String(originalOrder.indexOf(n));if(n.dataset.selectedSpec==='true')t.dataset.selectedSpec='true';t.setAttribute('pointer-events','visiblePainted');t.setAttribute('cursor','pointer');
  const actual=t.getBoundingClientRect();
  if(actual.left<bounds.left||actual.right>bounds.right||actual.top<bounds.top||actual.bottom>bounds.bottom||occupied.some(b=>intersects(actual,b))||lines.some(l=>lineInsideRect(l,actual)>.25)){t.remove();continue;}
  const line=doc.createElementNS(NS,'line');for(const [k,v] of Object.entries({x1:from.x,y1:from.y,x2:end.x,y2:end.y}))line.setAttribute(k,String(v));
  line.setAttribute('stroke','#527990');line.setAttribute('stroke-width','1');line.setAttribute('stroke-dasharray','3 2');line.setAttribute('vector-effect','non-scaling-stroke');layer.insertBefore(line,t);
  snapshots.set(n,{value:n.style.getPropertyValue('opacity'),priority:n.style.getPropertyPriority('opacity')});n.dataset.labelSpreadHidden='true';n.style.setProperty('opacity','0','important');
  others.push({n:t,box:actual});count++;
 }
 if(!count)layer.remove();
 return count;
}
