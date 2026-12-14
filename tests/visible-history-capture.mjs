// Capture actual history-table pixels in native scroll pages, never reconstructed rows.
// Each row must be fully visible in at least one real screenshot, with all cells unobscured.
export async function captureVisibleHistory(page,loc,file){
 const original=page.viewportSize(),frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await loc.waitFor({state:'visible',timeout:10000});
 const identity=()=>loc.evaluate(e=>[...e.querySelectorAll('tr')].map(r=>r.innerText));
 const expected=await identity();
 const savedScroll=await loc.evaluate(e=>{const a=[];for(let p=e.parentElement;p;p=p.parentElement)a.push([p.scrollLeft,p.scrollTop]);return a;});
 const snapshot=()=>loc.evaluate(e=>{
  const t=e.getBoundingClientRect();let x=0,y=0,right=innerWidth,bottom=innerHeight;
  const clipping=[];
  for(let p=e.parentElement;p;p=p.parentElement){
   const s=getComputedStyle(p),r=p.getBoundingClientRect(),l=r.left+p.clientLeft,u=r.top+p.clientTop;
   const cx=/auto|scroll|hidden|clip/.test(s.overflowX),cy=/auto|scroll|hidden|clip/.test(s.overflowY);
   if(cx){x=Math.max(x,l);right=Math.min(right,l+p.clientWidth);}
   if(cy){y=Math.max(y,u);bottom=Math.min(bottom,u+p.clientHeight);}
   if(cx||cy)clipping.push({tag:p.tagName,id:p.id,overflowX:s.overflowX,overflowY:s.overflowY,rect:r.toJSON(),scrollTop:p.scrollTop,scrollLeft:p.scrollLeft});
  }
  const hit=(row,a,b)=>{const n=document.elementFromPoint(a,b);return !!n&&row.contains(n);};
  const rows=[...e.querySelectorAll('tr')].map((row,i)=>{
   const r=row.getBoundingClientRect();
   const visible=r.width>0&&r.height>0&&r.left>=x-.5&&r.right<=right+.5&&r.top>=y-.5&&r.bottom<=bottom+.5;
   const clear=visible&&[...row.cells].every(c=>{const q=c.getBoundingClientRect();return [.15,.5,.85].every(f=>[.2,.8].every(v=>hit(row,q.left+f*q.width,q.top+v*q.height)));});
   return {i,text:row.innerText,rect:r.toJSON(),visible:!!clear};
  });
  return {table:t.toJSON(),clip:{x,y,right,bottom},viewport:{width:innerWidth,height:innerHeight},rows,clipping,scrollX,scrollY};
 });
 let resized=false;const pages=[],covered=new Set(),attempts=[];
 try{
  await loc.evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));await frames();
  let before=await snapshot();attempts.push({viewport:before.viewport,table:before.table,clip:before.clip});
  // Only horizontal expansion is useful: the native vertical scroll container is intentionally retained.
  if(original&&(before.table.left<before.clip.x-.5||before.table.right>before.clip.right+.5)){
   await page.setViewportSize({width:Math.ceil(Math.max(original.width*1.35,before.table.width+320)),height:original.height});
   resized=true;await frames();
  }
  for(let pass=0;covered.size<expected.length&&pass<expected.length;pass++){
   const i=expected.findIndex((_,j)=>!covered.has(j));
   await loc.locator('tr').nth(i).evaluate(e=>e.scrollIntoView({block:'center',inline:'center',behavior:'instant'}));
   await frames();before=await snapshot();
   if(JSON.stringify(expected)!==JSON.stringify(before.rows.map(r=>r.text)))throw Error('History row content changed during capture');
   const visible=before.rows.filter(r=>r.visible);
   if(!visible.some(r=>r.i===i))throw Error('Native scroll could not expose full row '+i+': '+JSON.stringify({clip:before.clip,table:before.table,row:before.rows[i],clipping:before.clipping}));
   const x=Math.max(before.clip.x,Math.min(...visible.map(r=>r.rect.left))),right=Math.min(before.clip.right,Math.max(...visible.map(r=>r.rect.right)));
   const y=Math.max(before.clip.y,Math.min(...visible.map(r=>r.rect.top))),bottom=Math.min(before.clip.bottom,Math.max(...visible.map(r=>r.rect.bottom)));
   const target=pages.length===0?file:file.replace(/\.png$/i,'-page'+(pages.length+1)+'.png');
   const clip={x:x+before.scrollX,y:y+before.scrollY,width:right-x,height:bottom-y};
   await page.screenshot({path:target,clip,timeout:10000,animations:'disabled'});
   const after=await snapshot();if(JSON.stringify(before)!==JSON.stringify(after))throw Error('History viewport or row content changed during screenshot');
   for(const row of visible)covered.add(row.i);
   pages.push({file:target.split(/[\\/]/).at(-1),rowIndices:visible.map(r=>r.i),rows:visible.map(r=>r.text),clip,viewport:before.viewport});
  }
  if(covered.size!==expected.length)throw Error('Incomplete history row coverage '+covered.size+'/'+expected.length);
 }finally{
  if(resized){await page.setViewportSize(original);await frames();}
  await loc.evaluate((e,a)=>{let i=0;for(let p=e.parentElement;p&&i<a.length;p=p.parentElement,i++){p.scrollLeft=a[i][0];p.scrollTop=a[i][1];}},savedScroll);
  await frames();
 }
 if(JSON.stringify(expected)!==JSON.stringify(await identity()))throw Error('History row content changed after viewport restoration');
 return {basis:'NATIVE_SCROLL_PAGES',originalViewport:original,resized,whole:pages.length===1,hit:true,rowCount:expected.length,coveredRows:[...covered].sort((a,b)=>a-b),pages,attempts};
}
