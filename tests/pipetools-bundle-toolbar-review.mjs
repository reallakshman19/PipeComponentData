import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,'Expected '+a+' ≈ '+b);
export async function runBundleToolbarReview(browser,origin,out){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage(),receipts=[],errors=[],failures=[];
 page.on('pageerror',e=>errors.push(e.message));
 const canvas=id=>page.locator('#'+id);
 const ready=async id=>{await page.waitForFunction(id=>{const n=document.getElementById(id);return n?.dataset.bundleCanvasReady==='true'&&n.dataset.bundleDrawingState==='ready'&&n.width>0&&n.height>0;},id);};
 const snapshot=async id=>canvas(id).evaluate(n=>{
  const {viewScale,viewFontScale,viewPanX,viewPanY}=n.dataset;
  const data=n.getContext('2d').getImageData(0,0,n.width,n.height).data;
  let hash=2166136261;for(let i=0;i<data.length;i++)hash=Math.imul(hash^data[i],16777619);
  return {scale:Number(viewScale),font:Number(viewFontScale),x:Number(viewPanX),y:Number(viewPanY),hash:hash>>>0,width:n.width,height:n.height};
 });
 const goto=async tab=>{const nav=page.locator('[data-bundle-nav="'+tab+'"]');if(await nav.getAttribute('aria-current')!=='page')await nav.click();await page.locator('[data-bundle-active="'+tab+'"]').waitFor();};
 const click=async(id,action)=>{
  const wrap=canvas(id).locator('..'),b=action==='reset'?wrap.locator('[data-canvas-reset],[data-rack-zoom="reset"]'):wrap.locator('[data-rack-zoom="'+action+'"]');
  await b.click();
  assert.match(await wrap.locator('[data-bundle-canvas-feedback]').textContent(),/Zoom .*Text/);
  return snapshot(id);
 };
 try{
  await page.goto(origin+'/pipetools/index.html');
  await page.locator('[data-module="2D Bundle Calc"]').click();
  for(const [tab,id] of [['loop','canvas-loop'],['rack','canvas-rack-section'],['rack','canvas-rack-plan'],['simp','canvas-simp-3d']]){
   try{
    await goto(tab);await ready(id);
    const before=await snapshot(id);
    const other=tab==='rack'?(id.endsWith('section')?'canvas-rack-plan':'canvas-rack-section'):null;
    const peer=other?await snapshot(other):null;
    const zin=await click(id,'zoom-in');near(zin.scale,before.scale*1.12);near(zin.font,before.font);assert.notEqual(zin.hash,before.hash);receipts.push({id,action:'zoom-in'});
    const zout=await click(id,'zoom-out');near(zout.scale,before.scale);near(zout.x,before.x);near(zout.y,before.y);receipts.push({id,action:'zoom-out'});
    const fin=await click(id,'font-in');near(fin.font,before.font*1.12);near(fin.scale,before.scale);assert.notEqual(fin.hash,zout.hash);receipts.push({id,action:'font-in'});
    const fout=await click(id,'font-out');near(fout.font,before.font);near(fout.scale,before.scale);receipts.push({id,action:'font-out'});
    const reset=await click(id,'reset');near(reset.scale,1);near(reset.font,1);near(reset.x,0);near(reset.y,0);receipts.push({id,action:'reset'});
    if(peer)assert.deepEqual(await snapshot(other),peer,'Rack toolbar must not affect sibling canvas');
   }catch(e){failures.push({tab,id,error:String(e)});}
  }
  await goto('loop');await ready('canvas-loop');const view=await click('canvas-loop','zoom-in');
  await goto('rack');await ready('canvas-rack-section');await goto('loop');await ready('canvas-loop');
  near((await snapshot('canvas-loop')).scale,view.scale);receipts.push({case:'tab navigation restores owned view'});
  const old=await canvas('canvas-loop').elementHandle();
  const theme=await page.locator('html').getAttribute('data-theme');
  await page.locator('#theme-toggle-btn').click();
  await page.waitForFunction(({old,theme})=>document.documentElement.dataset.theme!==theme&&!old.isConnected,{old,theme});await ready('canvas-loop');
  near((await snapshot('canvas-loop')).scale,view.scale);
  receipts.push({case:'theme remount preserves view'});await old.dispose();
  await page.locator('[data-module="PipeSpec DB"]').click();
  await page.locator('#table-frame tr[data-row-id]').first().waitFor();
  await page.waitForFunction(()=>document.querySelector('.app-shell')?.dataset.activeModule==='PipeSpec DB'&&!document.getElementById('canvas-loop'));
  assert.equal(await canvas('canvas-loop').count(),0);
  await page.locator('[data-module="2D Bundle Calc"]').click();await goto('loop');await ready('canvas-loop');
  near((await snapshot('canvas-loop')).scale,1);
  receipts.push({case:'module exit disposes owner and session'});
  assert.deepEqual(failures,[]);assert.equal(receipts.filter(r=>r.action).length,20);assert.deepEqual(errors,[]);
 }finally{console.log('R07_B2_TOOLBARS '+JSON.stringify({receipts,failures,errors}));await writeFile(path.join(out,'R07-B2-bundle-toolbars.json'),JSON.stringify({receipts,failures,errors},null,2));await ctx.close();}
}
