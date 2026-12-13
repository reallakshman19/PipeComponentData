// Capture actual history-table pixels; never recreate rows or change application CSS.
// A larger evidence viewport is allowed only after recording the original geometry.
export async function captureVisibleHistory(page,loc,file){
 const original=page.viewportSize();
 const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const rows=()=>loc.evaluate(e=>[...e.querySelectorAll('tr')].map(tr=>tr.innerText));
 const center=async()=>{await loc.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));await frames();};
 await loc.waitFor({state:'visible',timeout:10000});
 const identity=await rows(),attempts=[];
 const snapshot=()=>loc.evaluate(e=>{
  const r=e.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
  const hit=(a,b)=>{const n=document.elementFromPoint(a,b);return !!n&&(n===e||e.contains(n));};
  const rowRects=[...e.querySelectorAll('tr')].map(tr=>{const q=tr.getBoundingClientRect();return {text:tr.innerText,top:q.top,bottom:q.bottom,hit:[.1,.5,.9].every(f=>hit(q.left+q.width*f,(q.top+q.bottom)/2))};});
  const clipping=[];for(let p=e.parentElement;p;p=p.parentElement){const s=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(s.overflowX+' '+s.overflowY)){const b=p.getBoundingClientRect();clipping.push({tag:p.tagName,id:p.id,overflowX:s.overflowX,overflowY:s.overflowY,rect:b.toJSON()});}}
  return {rect:{x,y,width:right-x,height:bottom-y},table:r.toJSON(),viewport:{width:innerWidth,height:innerHeight},whole:r.left>=-.5&&r.right<=innerWidth+.5&&r.top>=-.5&&r.bottom<=innerHeight+.5,hit:!!(right>x&&bottom>y&&hit((x+right)/2,y+Math.min(8,(bottom-y)/2))&&hit((x+right)/2,bottom-Math.min(8,(bottom-y)/2))&&rowRects.every(q=>q.hit)),rows:rowRects,clipping,scrollX,scrollY};
 });
 let resized=false,receipt;
 try{
  await center();let before=await snapshot();attempts.push(before);
  if((!before.whole||!before.hit)&&original){
   // Measure actual rendered dimensions, reserve space for app chrome, keep the same DOM.
   const width=Math.ceil(Math.max(original.width*1.35,before.table.width+320));
   const height=Math.ceil(Math.max(original.height*1.5,before.table.height+480));
   await page.setViewportSize({width,height});resized=true;await frames();await center();
   before=await snapshot();attempts.push(before);
  }
  if(JSON.stringify(identity)!==JSON.stringify(await rows()))throw Error('History row content changed during capture preparation');
  if(!before.whole||!before.hit)throw Error('History table not wholly visible: '+JSON.stringify(attempts.map(a=>({viewport:a.viewport,table:a.table,rect:a.rect,whole:a.whole,hit:a.hit,clipping:a.clipping,obscuredRows:a.rows.filter(r=>!r.hit).map(r=>r.text)}))));
  const {x,y,width,height}=before.rect;
  await page.screenshot({path:file,clip:{x:x+before.scrollX,y:y+before.scrollY,width,height},timeout:10000,animations:'disabled'});
  const after=await snapshot();
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('History viewport or row content changed');
  receipt={...before,originalViewport:original,resized,attempts:attempts.map(a=>({viewport:a.viewport,rect:a.rect,table:a.table,whole:a.whole,hit:a.hit}))};
 }finally{
  if(resized){await page.setViewportSize(original);await frames();}
 }
 if(JSON.stringify(identity)!==JSON.stringify(await rows()))throw Error('History row content changed after viewport restoration');
 return receipt;
}
