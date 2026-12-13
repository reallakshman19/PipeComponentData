// Capture pixels of the real, visible history table without a second scroll.
// Use viewport screenshots with page-relative clip; never reconstruct the table.
export async function captureVisibleHistory(page,loc,file){
 await loc.waitFor({state:'visible',timeout:10000});
 await loc.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const snapshot=()=>loc.evaluate(e=>{
  const r=e.getBoundingClientRect(),x=Math.max(0,r.left),y=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
  const hit=(a,b)=>{const n=document.elementFromPoint(a,b);return n&&(n===e||e.contains(n));};
  const rows=[...e.querySelectorAll('tr')].map(tr=>{const q=tr.getBoundingClientRect();return {text:tr.innerText,top:q.top,bottom:q.bottom};});
  return {rect:{x,y,width:right-x,height:bottom-y},whole:r.left>=-.5&&r.right<=innerWidth+.5&&r.top>=-.5&&r.bottom<=innerHeight+.5,hit:!!(right>x&&bottom>y&&hit((x+right)/2,(y+bottom)/2)&&hit((x+right)/2,y+Math.min(8,(bottom-y)/2))&&hit((x+right)/2,bottom-Math.min(8,(bottom-y)/2))),rows,scrollX,scrollY};
 });
 const before=await snapshot();
 if(!before.whole||!before.hit)throw Error('History table not wholly visible: '+JSON.stringify(before.rect));
 const {x,y,width,height}=before.rect;
 await page.screenshot({path:file,clip:{x:x+before.scrollX,y:y+before.scrollY,width,height},timeout:10000,animations:'disabled'});
 const after=await snapshot();
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('History viewport or row content changed');
 return before;
}
