import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

export async function runStudioActionReview(browser,origin,out){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage(),receipts=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(origin+'/studio/index.html');
  await page.locator('#result-card').getByText('Exact match',{exact:true}).waitFor();
  const canvas=page.locator('#cad-canvas');
  const mode=m=>page.locator('#view-buttons [data-mode="'+m+'"]');
  const layer=k=>page.locator('#cad-toggles [data-studio-layer="'+k+'"]');
  for(const m of ['Iso','Top','Side','Dimensions','Source']){
   await mode(m).click();assert.equal(await mode(m).getAttribute('aria-pressed'),'true');
   if(m==='Iso'){assert.ok(await canvas.locator('svg').count());assert.match(await canvas.textContent(),/not a verified CAD projection/);}
   else if(m==='Top'||m==='Side')assert.match(await canvas.textContent(),/projection not supplied/);
   else {assert.ok(await canvas.locator('tbody tr').count()>0);assert.match(await canvas.textContent(),m==='Source'?/Source and provenance/:/Source dimensions/);}
   receipts.push({mode:m});
  }
  await mode('Dimensions').click();const count=await canvas.locator('tbody tr').count();assert.ok(count>0);
  await layer('dimensions').uncheck();assert.equal(await canvas.locator('tbody tr').count(),0);
  await layer('dimensions').check();assert.equal(await canvas.locator('tbody tr').count(),count);receipts.push({layer:'dimensions',rows:count});
  await layer('sourceTags').uncheck();assert.equal(await canvas.getByRole('columnheader',{name:'Basis',exact:true}).count(),0);
  await layer('sourceTags').check();await canvas.getByRole('columnheader',{name:'Basis',exact:true}).waitFor();assert.equal(await canvas.getByRole('columnheader',{name:'Basis',exact:true}).count(),1);assert.ok(await layer('sourceTags').evaluate(n=>document.activeElement===n),'Layer toggle retains keyboard focus');receipts.push({layer:'sourceTags'});
  await layer('provenance').uncheck();assert.equal(await canvas.getByRole('columnheader',{name:'Source column',exact:true}).count(),0);
  await layer('provenance').check();await canvas.getByRole('columnheader',{name:'Source column',exact:true}).waitFor();assert.equal(await canvas.getByRole('columnheader',{name:'Source column',exact:true}).count(),1);receipts.push({layer:'provenance'});
  await mode('Iso').click();const leaders=canvas.locator('[data-studio-leader]');
  const rendered=()=>leaders.evaluateAll(ns=>ns.map(n=>({display:getComputedStyle(n).display,visibility:getComputedStyle(n).visibility,length:n.localName==='line'&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden'?n.getTotalLength():null})));
  // A horizontal line has a zero-area bounding box but nonzero ink.
  const before=await rendered();assert.ok(before.length>0&&before.every(n=>n.display!=='none'&&n.visibility!=='hidden')&&before.some(n=>n.length>0));
  await layer('leaders').uncheck();assert.ok((await rendered()).every(n=>n.display==='none'));
  await layer('leaders').check();assert.deepEqual(await rendered(),before);receipts.push({layer:'leaders',count:before.length});
  await checkStudioLatestSelection(page,origin,receipts);
  assert.deepEqual(errors,[]);
 }finally{console.log('R04_STUDIO '+JSON.stringify({receipts,errors}));await writeFile(path.join(out,'R04-studio-actions.json'),JSON.stringify({receipts,errors},null,2));await ctx.close();}
}


// Delay a real, uncached catalog source response, then select another real row.
// Both responses use their original bytes; the negative case is response order only.
async function checkStudioLatestSelection(page,origin,receipts){
 const index=await (await page.request.get(origin+'/data/indexes/component-search.index.json')).json();
 const key=e=>encodeURIComponent(JSON.stringify([e.source,e.id]));
 const first=index.entries.find(e=>e.filters?.componentType==='PIPE'&&index.entries.some(n=>n.id===e.id&&n.source!==e.source));
 const alternate=index.entries.find(e=>e.id===first?.id&&e.source!==first.source);
 const second=index.entries.find(e=>e.filters?.componentType==='FLANGE'&&e.source!==first?.source);
 assert.ok(first&&alternate&&second);
 const url=new URL(origin+'/'+first.source).href;
 let release,started;const hold=new Promise(resolve=>release=resolve),entered=new Promise(resolve=>started=resolve);
 const handler=async route=>{started();await hold;await route.continue();};
 const selected=async e=>{
  await page.waitForFunction(({k,id})=>document.querySelectorAll('#component-table-body tr.selected button').length===1&&document.querySelector('#component-table-body tr.selected button')?.dataset.entryKey===k&&document.querySelector('#result-card strong')?.textContent==='Exact match'&&document.querySelector('#component-detail')?.textContent.includes(id),{k:key(e),id:e.id});
 };
 const button=e=>page.locator('#component-table-body button[data-entry-key='+JSON.stringify(key(e))+']');
 await page.route(url,handler);
 try{
  await page.locator('#category-tabs [data-category="Pipe"]').click();
  assert.equal(await button(first).count(),1);assert.equal(await button(alternate).count(),1);
  await button(first).click();await entered;
  // Change to the *other source* for the same engineering component ID while the
  // first source is held. This is the actual previously ambiguous selection.
  await button(alternate).click();await selected(alternate);
  const catalog=alternate.source.split('/').pop();
  assert.ok((await page.locator('#component-detail').textContent()).includes(catalog));
  receipts.push({case:'duplicate public ID resolves exact catalog source',id:alternate.id,source:alternate.source});
  await page.locator('#category-tabs [data-category="Flanges"]').click();await button(second).click();await selected(second);
  const response=page.waitForResponse(r=>r.url()===url);release();await(await response).finished();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await selected(second);
  assert.match(await page.locator('#result-card').textContent(),/flange/i);
  receipts.push({case:'late actual source response ignored',first:first.id,source:first.source,selected:second.id,selectedSource:second.source});
 }finally{release();await page.unroute(url,handler);}
}

// Real production classes, real HTML canvas, actual browser resize events; no replacement engines.
export async function runBundleLifecycleReview(browser,origin,out){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 let receipts=[];
 try{
  await page.goto(origin+'/pipetools/index.html');await page.locator('#table-frame tr[data-row-id]').first().waitFor();
  receipts=await page.evaluate(async()=>{
   const [{LoopCanvas},{RackSectionCanvas,RackPlanCanvas},{SimplifiedCanvas}]=await Promise.all([
    import(new URL('../spl2-bundle/js/spl2/spl2_loop_canvas.js',location.href).href),
    import(new URL('../spl2-bundle/js/spl2/spl2_rack_canvas.js',location.href).href),
    import(new URL('../spl2-bundle/js/spl2/spl2_simp_canvas.js',location.href).href)]);
   const host=document.createElement('div');host.style.cssText='width:320px;height:400px;position:fixed;left:-1000px;top:0';document.body.append(host);
   const result=[];
   try{
    for(const C of [LoopCanvas,RackSectionCanvas,RackPlanCanvas,SimplifiedCanvas]){
     let liveCalls=0,disposedCalls=0;
     for(let i=0;i<50;i++){
      const el=document.createElement('canvas');el.id='r04-lifecycle-canvas';host.append(el);
      const inst=new C(el.id);
      const resize=inst.resize.bind(inst);let disposed=false;
      inst.resize=()=>{if(disposed)disposedCalls++;else liveCalls++;return resize();};
      window.dispatchEvent(new Event('resize'));
      inst.destroy();disposed=true;
      // A disposed canvas must not respond to wheel even when its DOM element is still mounted.
      const before=inst.transform.scale;
      el.dispatchEvent(new WheelEvent('wheel',{deltaY:-100,clientX:50,clientY:50,cancelable:true}));
      if(inst.transform.scale!==before)throw Error(C.name+' disposed wheel listener survived');
      el.remove();window.dispatchEvent(new Event('resize'));
     }
     result.push({canvas:C.name,cycles:50,liveCalls,disposedCalls});
    }
    const el=document.createElement('canvas');el.id='r04-editor-witness';host.append(el);
    const inst=new LoopCanvas(el.id);inst.render();const label=inst.labels.find(l=>l.id==='loop_inp_w');if(!label)throw Error('Actual loop width label missing');
    const edits=[];el.addEventListener('canvas-edit',e=>edits.push(e.detail));
    inst.spawnInputOverlay(label,100,100);let input=document.getElementById('canvas-input-overlay');
    const initial=input.valueAsNumber;if(initial!==inst.dims.w)throw Error('Wrong real loop width prefill');
    input.value=String(initial+1);input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));input.dispatchEvent(new Event('blur'));
    if(edits.length!==1||edits[0].id!==label.id||edits[0].value!==initial+1)throw Error('Canvas edit must dispatch exactly once');
    inst.spawnInputOverlay(label,100,100);input=document.getElementById('canvas-input-overlay');input.value=String(initial+2);inst.destroy();input.dispatchEvent(new Event('blur'));
    if(edits.length!==1||document.getElementById('canvas-input-overlay'))throw Error('Disposed canvas editor survived or committed');
    result.push({case:'actual dimension editor',initial,edits:edits.length,disposedOverlay:false});el.remove();
   }finally{host.remove();}
   return result;
  });
  const cycles=receipts.filter(r=>r.canvas);assert.equal(cycles.length,4);for(const r of cycles){assert.equal(r.liveCalls,50,r.canvas);assert.equal(r.disposedCalls,0,r.canvas);}
  assert.equal(receipts.find(r=>r.case==='actual dimension editor')?.edits,1);
  assert.deepEqual(errors,[]);
 }finally{console.log('R04_BUNDLE_LIFECYCLE '+JSON.stringify({receipts,errors}));await writeFile(path.join(out,'R04-bundle-lifecycle.json'),JSON.stringify({receipts,errors},null,2));await ctx.close();}
}
