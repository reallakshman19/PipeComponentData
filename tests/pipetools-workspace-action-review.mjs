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
  await layer('sourceTags').check();assert.equal(await canvas.getByRole('columnheader',{name:'Basis',exact:true}).count(),1);receipts.push({layer:'sourceTags'});
  await layer('provenance').uncheck();assert.equal(await canvas.getByRole('columnheader',{name:'Source column',exact:true}).count(),0);
  await layer('provenance').check();assert.equal(await canvas.getByRole('columnheader',{name:'Source column',exact:true}).count(),1);receipts.push({layer:'provenance'});
  await mode('Iso').click();const leaders=canvas.locator('[data-studio-leader]').first();assert.ok(await leaders.isVisible());
  await layer('leaders').uncheck();assert.equal(await leaders.isVisible(),false);
  await layer('leaders').check();assert.ok(await leaders.isVisible());receipts.push({layer:'leaders'});
  assert.deepEqual(errors,[]);
 }finally{console.log('R04_STUDIO '+JSON.stringify({receipts,errors}));await writeFile(path.join(out,'R04-studio-actions.json'),JSON.stringify({receipts,errors},null,2));await ctx.close();}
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
   }finally{host.remove();}
   return result;
  });
  assert.equal(receipts.length,4);for(const r of receipts){assert.equal(r.liveCalls,50,r.canvas);assert.equal(r.disposedCalls,0,r.canvas);}
  assert.deepEqual(errors,[]);
 }finally{console.log('R04_BUNDLE_LIFECYCLE '+JSON.stringify({receipts,errors}));await writeFile(path.join(out,'R04-bundle-lifecycle.json'),JSON.stringify({receipts,errors},null,2));await ctx.close();}
}
