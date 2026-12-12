import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function runMobileTouch(browser,origin,out){
 const evidence=[],failures=[];
 for(const width of [320,375,390,430]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
  try{
   const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
   await page.goto(origin+'/pipetools/index.html');
   await page.locator('#table-frame tr[data-row-id]').first().tap();
   const host=page.locator('[data-pipespec-source-svg-host]'),panel=page.locator('#source-svg-panel');
   await host.locator('[data-dxf-symbol-svg]').waitFor();
   const identity=await host.locator('[data-dxf-symbol-svg]').getAttribute('data-selected-row-id');
   await page.locator('[data-mobile-expand-drawing]').tap();
   await page.locator('[data-detail-action="svg-fit"]').tap();
   await host.scrollIntoViewIfNeeded();
   const b=await host.boundingBox();assert.ok(b&&b.width>100&&b.height>100);
   const x=b.x+b.width/2,y=b.y+b.height/2;
   const scale=()=>panel.getAttribute('data-svg-scale').then(Number);
   const before=await scale();
   const points=gap=>[{x:x-gap,y,id:1},{x:x+gap,y,id:2}];
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(25)});
   for(const gap of [30,35,40,45])await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(gap)});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   const after=await scale();assert.ok(after>before,'actual two-touch pinch did not enlarge');
   assert.equal(await host.locator('[data-dxf-symbol-svg]').getAttribute('data-selected-row-id'),identity);
   assert.equal(await host.getAttribute('data-pinch-active'),null);
   await page.screenshot({path:path.join(out,'mobile-touch-'+width+'.png')});
   await page.locator('[data-drawing-more] summary').tap();
   await page.locator('[data-dimension-reader-mode]').selectOption('closed');
   await page.reload();await page.locator('#table-frame tr[data-row-id]').first().tap();
   await page.locator('[data-dxf-symbol-svg]').waitFor();
   await page.locator('[data-drawing-more] summary').tap();
   assert.equal(await page.locator('[data-dimension-reader-mode]').inputValue(),'closed');
   assert.equal(await page.locator('[data-mobile-dimension-reader]').evaluate(n=>n.open),false);
   await page.locator('[data-dimension-reader-mode]').selectOption('auto');
   evidence.push({width,identity,before,after,readerPersistence:true});
  }catch(error){failures.push({width,error:String(error)});}finally{await ctx.close();}
 }
 await writeFile(path.join(out,'mobile-touch.json'),JSON.stringify({evidence,failures},null,2));
 console.log('R04B_TOUCH',JSON.stringify({evidence,failures}));assert.deepEqual(failures,[]);
}
