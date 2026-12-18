import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

// Use the actual shipped UI and real source data. These receipts are advisory,
// not additional release gates. No fabricated records or replacement clipboard.
export async function runAuditRemainderReview(browser,origin,out){
 const receipts=[],failures=[];
 const check=async(id,fn)=>{try{const data=await fn();receipts.push({id,...data});}catch(e){failures.push({id,error:String(e)});}};
 const open=async(width,permissions=[])=>{
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<768,permissions});
  const page=await ctx.newPage();await page.goto(origin+'/pipetools/index.html?fresh=1');
  await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
  return {ctx,page};
 };
 for(const width of [390,1440]){
  const {ctx,page}=await open(width,['clipboard-read','clipboard-write']);
  try{
   await check('UI-13 health navigation '+width,async()=>{
    const health=page.locator('#db-health-chip details');
    if(!await health.evaluate(n=>n.open))await health.locator('summary').click();
    const bounds=await health.locator('.db-coverage-panel').boundingBox();
    assert.ok(bounds&&bounds.x>=-1&&bounds.x+bounds.width<=width+1);
    await page.keyboard.press('Escape');assert.equal(await health.evaluate(n=>n.open),false);
    await health.locator('summary').click();await health.locator('[data-card="FLANGE"]').click();
    await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('FLANGE|'));
    assert.equal(await health.evaluate(n=>n.open),false);
    return {width,family:'FLANGE',bounds};
   });
   await check('UI-15/16 actual drawing control names '+width,async()=>{
    if(width<768){await page.locator('[data-mobile-stage-btn="rows"]').click();}
    await page.locator('#table-frame tr[data-row-id]').first().click();
    await page.waitForFunction(()=>!!document.querySelector('#source-svg-body svg[data-selected-row-id]'));
    if(width<768&&!(await page.locator('#source-svg-panel').isVisible()))await page.locator('[data-mobile-stage-btn="drawing"]').click();
    const more=page.locator('[data-drawing-more]');if(!await more.evaluate(n=>n.open))await more.locator('summary').click();
    const actions=await page.locator('#source-svg-panel button[data-detail-action]').evaluateAll(ns=>ns.map(n=>({action:n.dataset.detailAction,name:n.getAttribute('aria-label')||n.textContent.trim()||n.title,title:n.title})));
    assert.ok(actions.length>=10);assert.ok(actions.every(n=>n.name));
    for(const action of ['svg-fit','svg-zoom-in','svg-zoom-out','svg-focus-dimension','open-svg-preview','download-svg']){
     assert.ok(actions.find(n=>n.action===action)?.title,action+' lacks hover explanation');
    }
    await more.locator('summary').click();
    return {width,actions};
   });
   if(width===1440)await check('UI-27/28 real support search and copy with no manufacturer drawing',async()=>{
    const query=page.locator('#global-search');await query.fill('SUPPORT SHOE');await query.press('Enter');
    await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('SUPPORT|'));
    const row=page.locator('#table-frame tr[data-row-id]').first(),id=await row.getAttribute('data-row-id');await row.click();
    const sheet=page.locator('#source-svg-body svg[data-support-source-sheet="true"]');
    await sheet.waitFor({state:'visible'});
    assert.equal(await sheet.getAttribute('data-selected-row-id'),id);
    assert.match(await sheet.textContent(),/Project support data — no source drawing/);
    assert.match(await sheet.textContent(),/Not manufacturer or standards-based dimensions/);
    await page.locator('[data-inspector-toggle]').click();
    const copy=page.locator('#inspector-panel [data-detail-action="copy-json"]');assert.equal(await copy.isEnabled(),true);
    await copy.click();await page.waitForFunction(id=>navigator.clipboard.readText().then(v=>{try{return JSON.parse(v).id===id;}catch{return false;}}),id);
    await page.waitForFunction(()=>document.querySelector('#inspector-panel [data-detail-status]')?.textContent==='Copied row JSON');
    await page.locator('[data-clear-search]').click();
    await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('FLANGE|'));
    return {rowId:id,returnedFamily:'FLANGE'};
   });
   if(width===390)await check('UI-18 mobile Span containment',async()=>{
    await page.locator('#mobile-module-trigger').click();
    await page.locator('[data-module="Pipe Span"]').click();await page.locator('[data-span-workstation]').waitFor();
    await page.locator('[data-span-mode="analysis"]').click();
    await page.locator('.pipe-span-physical-drawing svg').waitFor();
    const before=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,workstation:document.querySelector('[data-span-workstation]').getBoundingClientRect().width}));
    await page.locator('#span-zoom-in').click();await page.locator('#span-fit').click();
    const after=await page.evaluate(()=>({viewport:innerWidth,documentWidth:document.documentElement.scrollWidth,workstation:document.querySelector('[data-span-workstation]').getBoundingClientRect().width}));
    assert.ok(before.documentWidth<=width+2&&after.documentWidth<=width+2);assert.ok(after.workstation<=width+2);
    return {before,after};
   });
  }finally{await ctx.close();}
 }
 // Browser clipboard denial is not emulated. Exercise the real denied-permission
 // route only if the browser exposes it; distinguish unavailable reproduction.
 const {ctx,page}=await open(1440);
 try{
  await check('UI-14 clipboard denial real browser',async()=>{
   const row=page.locator('#table-frame tr[data-row-id]').first();await row.click();
   await page.locator('[data-inspector-toggle]').click();
   const button=page.locator('#inspector-panel [data-detail-action="copy-json"]');await button.waitFor();
   // A background document has no focus or user activation. The browser itself
   // decides whether either clipboard API is permitted.
   const foreground=await ctx.newPage();await foreground.goto('about:blank');await foreground.bringToFront();
   await page.evaluate(()=>{document.querySelector('#inspector-panel [data-detail-action="copy-json"]').click();});
   await page.waitForFunction(()=>document.querySelector('#inspector-panel [data-detail-status]')?.textContent.length>0);
   const status=await page.locator('#inspector-panel [data-detail-status]').textContent();
   if(!status.startsWith('Copy failed'))return {outcome:'DENIAL_NOT_REPRODUCED',status};
   assert.match(status,/Copy failed/);return {outcome:'DENIED',status};
  });
 }finally{await ctx.close();}
 console.log('R07_B6_REMAINDER '+JSON.stringify({receipts,failures}));
 await writeFile(path.join(out,'R07-B6-audit-remainder.json'),JSON.stringify({receipts,failures},null,2));
}
