import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

export async function runOwnerDefaultReview(browser,origin,out){
 const receipts=[],errors=[];
 const selectors=['[data-native-dimension-size]','[data-native-dimension-family]','[data-native-dimension-weight]','[data-native-dimension-boost]','[data-label-spread-mode]'];
 const expected=['uniform','Arial','500','0','spread'];
 const desktopModules=['PipeSpec DB','Pipe Span','Section Designer','2D Bundle Calc','3D Iso Draw','Reports','Settings'];
 const mobileModules=['PipeSpec DB','3D Iso Draw','Pipe Span','Section Designer','2D Bundle Calc','Reports','Settings'];
 for(const width of [1440,390]){
  const modules=width<768?mobileModules:desktopModules;
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<768}),page=await ctx.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const values=()=>Promise.all(selectors.map(sel=>page.locator(sel).inputValue()));
  const mounted=async()=>{
   await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
   await page.waitForFunction(()=>{const n=document.querySelector('[data-dxf-symbol-svg]');return !!n?.dataset.nativeTextLayout;});
  };
  try{
   await page.goto(origin+'/pipetools/index.html?fresh=1');await mounted();
   assert.deepEqual(await values(),expected);
   assert.deepEqual(await page.locator('#module-tabs [data-module]').evaluateAll(ns=>ns.map(n=>n.dataset.module)),modules);
   assert.equal(await page.locator('[data-dxf-symbol-svg]').evaluate(n=>JSON.parse(n.dataset.nativeTextLayout).mode),'uniform');
   receipts.push({width,case:'fresh preferences and module order',values:await values(),modules});
   const panel=page.locator('#source-svg-panel'),menu=panel.locator('[data-drawing-more]');
   if(!await menu.evaluate(n=>n.open))await menu.locator('summary').click();
   await page.screenshot({path:path.join(out,'owner-defaults-'+width+'.png')});
   // Return to Uniform with no prior font overrides.
   await page.locator(selectors[0]).selectOption('original');
   await page.locator(selectors[0]).selectOption('uniform');
   assert.deepEqual(await values(),expected);
   receipts.push({width,case:'uniform restores default family and weight'});
   if(width===1440){
    const custom=['uniform','Verdana','700','3','original'];
    for(let i=1;i<selectors.length;i++)await page.locator(selectors[i]).selectOption(custom[i]);
    assert.deepEqual(await values(),custom);
    const url=new URL(page.url());url.searchParams.delete('fresh');
    await page.goto(url.href);await mounted();assert.deepEqual(await values(),custom);
    receipts.push({width,case:'explicit settings survive reload',values:custom});
   }
  }finally{await ctx.close();}
 }
 assert.deepEqual(errors,[]);assert.equal(receipts.length,5);
 await writeFile(path.join(out,'owner-drawing-defaults.json'),JSON.stringify({receipts,errors},null,2));
 console.log('OWNER_DRAWING_DEFAULTS '+JSON.stringify({receipts,errors}));
}
