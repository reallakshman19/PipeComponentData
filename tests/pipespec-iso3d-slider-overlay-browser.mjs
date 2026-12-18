/** Exact packaged app: real Chromium diagnostic; Windows D: evidence via PIPESPEC_TEST_DIR. */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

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
  browser=await chromium.launch({headless:true});
  for(const [width,height] of [[1440,900],[390,844]]){
    const page=await browser.newPage({viewport:{width,height},hasTouch:width<480}), errors=[],steps=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const loc=s=>page.locator(s);
    const click=async s=>loc(s).click();
    const sync=async()=>{await loc('[data-iso-range-len]').waitFor();return Number(await loc('[data-iso-range-len]').inputValue());};
    const openBar=async()=>{if(await loc('[data-iso-range-bar] .iso-range-collapsed').count())await click('[data-iso-range-bar] [data-iso-toggle-draw]');};
    try{
      await page.goto(url,{waitUntil:'domcontentloaded'});
      const tab=loc('[data-module="3D Iso Draw"]');
      if(!await tab.isVisible()&&await loc('#mobile-module-trigger').isVisible())await click('#mobile-module-trigger');
      await tab.click();await loc('#iso3d-svg').waitFor();
      await click('[data-iso-action="wt01"]');
      await loc('.iso-banner').filter({hasText:'Loaded WT01_C2'}).waitFor();
      assert.equal(await loc('[data-iso-bottom-resize]').count(),0);
      await click('[data-iso-strip] [data-iso-toggle-edit-mode]');await openBar();
      let length=await sync();assert.ok(Math.abs(length-750.8)<.01);steps.push({WT01Length:length});
      await click('[data-iso-bottom-resize]');await loc('.iso-banner').filter({hasText:'already'}).waitFor();
      assert.equal(await loc('.iso-banner.is-err').count(),0);steps.push('calm unchanged');
      await openBar();await click('[data-iso-range-mode="add"]');assert.equal(await loc('[data-iso-add-leg]').count(),1);
      await click('[data-iso-range-mode="resize"]');
      length=await sync();await loc('[data-iso-range-len]').fill(String(length+100));
      await loc('#iso3d-svg .iso-rubber').waitFor();await page.screenshot({path:path.join(out,`iso-slider-preview-${width}.png`)});
      await click('[data-iso-bottom-resize]');await loc('.iso-banner').filter({hasText:'Resized S1'}).waitFor();
      await openBar();assert.ok(Math.abs((await sync())-length-100)<.01);
      await click('[data-iso-action="undo"]');await loc('.iso-banner').filter({hasText:'Undone last edit'}).waitFor();
      await openBar();assert.ok(Math.abs((await sync())-length)<.01);steps.push('resize +100 then undo');
      for(const mode of ['thickness','od','wall']){
        await loc('[data-iso-color-mode]').selectOption(mode);
        const legend=loc(`[data-iso-legend="${mode}"]`);await legend.waitFor();
        assert.ok(!overlaps(await legend.boundingBox(),await loc('.iso-hud-tr').boundingBox()),mode+' HUD overlap');
        assert.ok(!overlaps(await legend.boundingBox(),await loc('.iso-hud-tl').boundingBox()),mode+' HUD overlap');
        await page.screenshot({path:path.join(out,`iso-${mode}-${width}.png`)});
        steps.push({mode,legend:await legend.textContent()});
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2),false);
      await loc('[data-iso-rack-import]').selectOption('L1');await loc('.iso-banner').filter({hasText:'Imported Pipe Rack L1'}).waitFor();
      await openBar();const rackLen=await sync();assert.ok(rackLen>0);
      await loc('[data-iso-range-len]').fill('6096');assert.ok(Number(await loc('[data-iso-len-slider]').getAttribute('max'))>=9500);
      await loc('[data-iso-color-mode]').selectOption('thickness');await page.screenshot({path:path.join(out,`iso-rack-thickness-${width}.png`)});steps.push({rackLen,adaptiveMax:await loc('[data-iso-len-slider]').getAttribute('max')});
      await click('[data-iso-action="sample"]');await openBar();
      if(!await loc('[data-iso-run-solve]').count())await click('[data-iso-open="solver"]');
      await click('[data-iso-run-solve]');await loc('.iso-kpi-row').waitFor();
      await loc('[data-iso-color-mode]').selectOption('stress');await page.screenshot({path:path.join(out,`iso-solved-stress-${width}.png`)});
      steps.push('sample solved, stress overlay');
      await click('[data-iso-strip] [data-iso-toggle-edit-mode]');assert.equal(await loc('[data-iso-bottom-resize]').count(),0);
      steps.push('locked after model switch');assert.deepEqual(errors,[]);
      receipts.push({width,height,status:'PASS',steps,errors});
    }catch(e){receipts.push({width,height,status:'FAIL',steps,errors,error:String(e)});await page.screenshot({path:path.join(out,`iso-slider-fail-${width}.png`)}).catch(()=>{});}
    finally{await page.close();}
  }
}finally{await browser?.close();server.close();await writeFile(path.join(out,'iso-slider-overlay-receipts.json'),JSON.stringify(receipts,null,2));}
assert.ok(receipts.length===2&&receipts.every(x=>x.status==='PASS'),JSON.stringify(receipts));
