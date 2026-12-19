/** Exact packaged app: real Chromium diagnostic; Windows D: evidence via PIPESPEC_TEST_DIR. */
import { chromium } from 'playwright';
import { exerciseDesktopCommandDock } from './iso-desktop-dock-browser.mjs';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { exerciseWt01FileJourney, exerciseRackSolve, exerciseBlankSketch, openIsoHudLength, confirmIsoRelocation } from './iso-draw-browser-journeys.mjs';
import { exerciseIsoFieldPresentation } from './iso-draw-field-presentation.mjs';
import { exerciseIsoPlacement } from './iso-draw-placement-browser.mjs';
import { exerciseIsoHudReview, exerciseIsoLandscape } from './iso-draw-hud-review.mjs';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';

const root=path.resolve(process.env.PIPESPEC_SITE_ROOT??'_site');
const out=path.resolve(process.env.PIPESPEC_TEST_DIR??'output/playwright');
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.uxml':'application/xml','.csv':'text/csv','.png':'image/png','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');let f=path.resolve(root,'.'+decodeURIComponent(url.pathname));
    if(url.pathname.endsWith('/'))f=path.join(f,'index.html');
    if(!f.startsWith(root+path.sep))throw Error('outside root');
    const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[path.extname(f)]??'application/octet-stream'});res.end(bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const url=`http://127.0.0.1:${server.address().port}/pipetools/index.html?fresh=1`;
const receipts=[];let browser;
function overlaps(a,b){return a&&b&&a.x<b.x+b.width&&a.x+a.width>b.x&&a.y<b.y+b.height&&a.y+a.height>b.y;}
try{
  browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  for (const [width,height] of [[1280,720],[1366,768],[1440,900]]) {
    const desktop = await browser.newPage({viewport:{width,height}});
    try { await exerciseDesktopCommandDock(desktop,url,out); }
    finally { await desktop.close(); }
  }
  for(const [width,height] of [[1440,900],[390,844]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<480}), errors=[],steps=[];
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const loc=s=>page.locator(s);
    const click=s=>pressIsoControl(page,s,width<480);
    const length = loc('[data-iso-gesture-editor="length"] [data-iso-gesture-field="length"]');
    const end = loc('[data-iso-gesture-editor="length"] [data-iso-gesture-field="fixedEnd"]');
    const sync=async()=>{await length.waitFor();return Number(await length.inputValue());};
    const openBar=()=>openIsoHudLength(page);
    try{
      await exerciseIsoHudReview(page,url,out,width);
      steps.push('selection, exact length preview and keyboard, retained tab and overlay, node tools, viewport layout');
      await page.goto(url,{waitUntil:'domcontentloaded'});
      const tab=loc('[data-module="3D Iso Draw"]');
      const menu=loc('#mobile-module-trigger[data-bound="true"]');
      await tab.or(menu).filter({visible:true}).first().waitFor();
      if(!await tab.isVisible())await menu.tap();
      await tab.click();await loc('#iso3d-svg').waitFor();
      if(width===390){
        await exerciseWt01FileJourney(page,out);
        steps.push('WT01 file picker, canvas selection, exact resize, undo and two exchanges');
      }
      await click('[data-iso-action="wt01"]');
      await loc('.iso-banner').filter({hasText:'Loaded WT01_C2'}).waitFor();
      assert.equal(await loc('[data-iso-gesture-editor="length"]').count(),0);
      await click('[data-iso-strip] [data-iso-toggle-edit-mode]');await openBar();
      let length=await sync();assert.ok(Math.abs(length-750.8)<.01);steps.push({WT01Length:length});
      assert.equal(await loc('[data-iso-gesture-apply]').isDisabled(),true);
      assert.match(await loc('[data-iso-gesture-summary]').textContent(),/No changes/);
      assert.equal(await loc('.iso-banner.is-err').count(),0);steps.push('calm unchanged');
      await openBar();await click('[data-iso-gesture-close]');await openBar();
      length=await sync();await end.selectOption('end');
      await loc('[data-iso-gesture-field="length"]').fill(String(length+100));
      await confirmIsoRelocation(page);
      await loc('#iso3d-svg [data-iso-gesture-motion="length"]').waitFor({state:'attached'});await page.screenshot({path:path.join(out,`iso-slider-preview-${width}.png`)});
      await click('[data-iso-gesture-apply]');await loc('.iso-banner').filter({hasText:'Resized S1'}).waitFor();
      await openBar();assert.ok(Math.abs((await sync())-length-100)<.01);
      await click('[data-iso-action="undo"]');await loc('.iso-banner').filter({hasText:'Undone last edit'}).waitFor();
      await openBar();assert.ok(Math.abs((await sync())-length)<.01);steps.push('resize +100 then undo');
      for(const mode of ['thickness','od','wall']){
        const color=loc('[data-iso-color-mode]'),legend=loc(`[data-iso-legend="${mode}"]`);
        await color.selectOption(mode);
        try { await legend.waitFor({timeout:2000}); }
        catch {
          // A preview worker can redraw the controls while Playwright dispatches the change.
          await color.selectOption(mode);
          await legend.waitFor();
        }
        assert.ok(!overlaps(await legend.boundingBox(),await loc('#iso3d-svg').boundingBox()),mode+' HUD overlap');
        assert.ok(!overlaps(await legend.boundingBox(),await loc('.iso-view-controls').boundingBox()),mode+' HUD overlap');
        await page.screenshot({path:path.join(out,`iso-${mode}-${width}.png`)});
        steps.push({mode,legend:await legend.textContent()});
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2),false);
      const rackPicker = loc('[data-iso-rack-import]');
      const importedRack = loc('.iso-banner').filter({hasText:'Imported Pipe Rack L1'});
      await revealIsoControl(rackPicker,width<480);
      await rackPicker.selectOption('L1');
      try { await importedRack.waitFor({timeout:2000}); }
      catch {
        // A preview refresh can replace the toolbar while the select change is dispatched.
        if (!await importedRack.isVisible()) {
          await revealIsoControl(rackPicker,width<480);
          await rackPicker.selectOption('L1');
        }
        await importedRack.waitFor();
      }
      await openBar();const rackLen=await sync();assert.ok(rackLen>0);
      await loc('[data-iso-gesture-field="length"]').fill('6096');assert.ok(Number(await loc('[data-iso-length-slider]').getAttribute('max'))>=9500);
      await loc('[data-iso-color-mode]').selectOption('thickness');await page.screenshot({path:path.join(out,`iso-rack-thickness-${width}.png`)});steps.push({rackLen,adaptiveMax:await loc('[data-iso-length-slider]').getAttribute('max')});
      await click('[data-iso-gesture-close]');
      await exerciseRackSolve(page);
      steps.push('edited and solved the same rack line');
      await click('[data-iso-action="sample"]');
      if(!await loc('[data-iso-run-solve]').count())await click('[data-iso-open="solver"]');
      await click('[data-iso-run-solve]');await loc('.iso-kpi-row').waitFor();
      await loc('[data-iso-color-mode]').selectOption('stress');await page.screenshot({path:path.join(out,`iso-solved-stress-${width}.png`)});
      steps.push('sample solved, stress overlay');
      await click('[data-iso-strip] [data-iso-toggle-edit-mode]');assert.equal(await loc('[data-iso-gesture-editor="length"]').count(),0);
      steps.push('locked after model switch');assert.deepEqual(errors,[]);
      if(width===390){await exerciseBlankSketch(page,out);steps.push('two-leg touch sketch, undo, redo and reopen');}
      await exerciseIsoFieldPresentation(page,out,width);
      steps.push('end tools, compact chrome, persistent desktop panel, missing elbow and contextual maps');
      await exerciseIsoPlacement(page,out,width);
      steps.push('exact fitting snap, blocked oversized snap, cancellation, resize and catalogue placement');
      assert.deepEqual(errors,[]);
      receipts.push({width,height,status:'PASS',steps,errors});
    }catch(e){receipts.push({width,height,status:'FAIL',steps,errors,error:e.stack??String(e)});await page.screenshot({path:path.join(out,`iso-slider-fail-${width}.png`)}).catch(()=>{});}
    finally{await page.close();}
  }
  const landscape = await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  try { await exerciseIsoLandscape(landscape,url,out); }
  finally { await landscape.close(); }
}finally{await browser?.close();server.close();await writeFile(path.join(out,'iso-slider-overlay-receipts.json'),JSON.stringify(receipts,null,2));}
assert.ok(receipts.length===2&&receipts.every(x=>x.status==='PASS'),JSON.stringify(receipts));
