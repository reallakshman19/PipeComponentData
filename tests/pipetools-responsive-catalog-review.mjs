import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

export async function runResponsiveCatalogReview(browser,origin,out){
 const receipts=[],failures=[];
 for(const width of [320,390,1440])for(const theme of ['dark','light']){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<768,permissions:['clipboard-read','clipboard-write']});
  const page=await ctx.newPage(),errors=[],checks=[];
  page.on('pageerror',e=>errors.push(e.message));
  const mobile=width<768,click=s=>page.locator(s).click();
  const bounds=async sel=>page.locator(sel).evaluate(n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,width:b.width,height:b.height};});
  try{
   await page.goto(origin+'/pipetools/index.html?fresh=1');
   await page.locator('#table-frame tr[data-row-id]').first().waitFor();
   if(await page.locator('html').getAttribute('data-theme')!==theme){await click('#theme-toggle-btn');await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);}
   await click('#dashboard-zone [data-card="FLANGE"]');
   await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('FLANGE|'));
   if(mobile){
    const toggle=page.locator('[data-mobile-filters-toggle]');
    if(await toggle.getAttribute('aria-expanded')==='true')await click('[data-mobile-filter-close]');
    await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert.match(await toggle.textContent(),/▴/);
    await page.keyboard.press('Escape');assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.match(await toggle.textContent(),/▾/);checks.push('filter open/escape');
   }
   const row=page.locator('#table-frame tr[data-row-id]').first(),id=await row.getAttribute('data-row-id');await row.click();
   await page.waitForFunction(id=>document.querySelector('#source-svg-body svg[data-selected-row-id]')?.dataset.selectedRowId===id,id);
   const panel=page.locator('#source-svg-panel');
   assert.ok(await panel.isVisible());const b=await bounds('#source-svg-panel');assert.ok(b.left>=-1&&b.right<=width+1);checks.push('selected drawing within viewport');
   const more=page.locator('[data-drawing-more]'),summary=more.locator('summary');
   if(await more.evaluate(n=>n.open))await summary.click();await summary.click();
   assert.equal(await more.evaluate(n=>n.open),true);await summary.press('Escape');assert.equal(await more.evaluate(n=>n.open),false);checks.push('drawing menu keyboard');
   const callouts=page.locator('#callout-panel'),copy=callouts.locator('[data-copy-value]').first();
   if(mobile&&!(await callouts.isVisible()))await click('[data-detail-action="open-drawing-specs"]');
   await copy.waitFor({state:'visible'});const value=await copy.getAttribute('data-copy-value');
   await copy.click();await page.waitForFunction(()=>document.querySelector('#callout-panel [data-copy-value]')?.dataset.copied==='true');
   assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),value);checks.push('real clipboard value');
   if(!mobile){const raw=await copy.getAttribute('data-copy-raw');await copy.click({modifiers:['Shift']});await page.waitForFunction(raw=>navigator.clipboard.readText().then(v=>v===raw),raw);checks.push('real raw clipboard value');}
   if(mobile){
    if(width===390&&theme==='dark'){
     const locate=callouts.locator('[data-focus-fact]').first();await locate.waitFor({state:'visible'});
     const fact=await locate.getAttribute('data-focus-fact'),scale=await panel.getAttribute('data-svg-scale');
     await locate.click();
     await page.waitForFunction(f=>[...document.querySelectorAll('#callout-panel [data-selected-spec="true"]')].some(n=>n.dataset.specKey===f),fact);
     assert.ok(await panel.locator('text[data-selected-spec="true"]').count()>0);assert.equal(await panel.getAttribute('data-svg-scale'),scale);
     checks.push('mobile locate exact source fact without zoom change');
    }
    const toggle=page.locator('[data-detail-action="open-drawing-specs"]');
    await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');
    await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');
    assert.ok(await callouts.isVisible());checks.push('callout collapse/restore');
    await click('[data-mobile-expand-drawing]');assert.equal(await page.locator('.app-shell').getAttribute('data-mobile-drawing-expanded'),'true');
    await page.keyboard.press('Escape');assert.equal(await page.locator('.app-shell').getAttribute('data-mobile-drawing-expanded'),'false');checks.push('expand/escape');
    await click('[data-mobile-pane-btn="details"]');assert.ok(await page.locator('#inspector-panel').isVisible());assert.equal(await panel.isVisible(),false);
    await click('[data-mobile-pane-btn="list"]');assert.ok(await page.locator('.table-panel').isVisible());
    await click('[data-mobile-pane-btn="drawing"]');assert.ok(await panel.isVisible());checks.push('list/details/drawing identity');
   }else{
    await click('[data-inspector-toggle]');assert.ok(await page.locator('#inspector-panel').isVisible());
    await click('[data-inspector-close]');assert.ok(await callouts.isVisible());checks.push('inspector/callout switching');
   }
   const overflow=await callouts.evaluate(n=>[...n.querySelectorAll('.callout-row')].filter(r=>r.scrollWidth>r.clientWidth+2).length);
   assert.equal(overflow,0);assert.deepEqual(errors,[]);
   await page.screenshot({path:path.join(out,'R07-B4-'+width+'-'+theme+'.png')});
   receipts.push({width,theme,id,checks,overflow,errors});
  }catch(e){failures.push({width,theme,checks,error:String(e),errors});}
  finally{await ctx.close();}
 }
 console.log('R07_B4_RESPONSIVE '+JSON.stringify({receipts,failures}));
 await writeFile(path.join(out,'R07-B4-responsive-catalog.json'),JSON.stringify({receipts,failures},null,2));
 assert.deepEqual(failures,[]);assert.equal(receipts.length,6);
}
