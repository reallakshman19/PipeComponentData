import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';

// Runs on the same exact packaged application and real catalog as the existing workspace test.
export async function runUiActionReview(browser,origin,out){
 const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 const page=await context.newPage(),errors=[],receipts=[];
 page.on('pageerror',e=>errors.push(e.message));
 const action=key=>page.locator('#source-svg-panel [data-detail-action="'+key+'"]');
 const panel=page.locator('#source-svg-panel');
 const selected=()=>page.locator('#table-frame tr.selected').getAttribute('data-row-id');
 const mounted=()=>page.locator('#source-svg-body .source-svg-viewport > svg[data-selected-row-id]');
 const stable=async id=>{
  await page.waitForFunction(id=>{const p=document.querySelector('#source-svg-panel');const s=p?.querySelector('.source-svg-viewport > svg[data-selected-row-id]');return s?.dataset.selectedRowId===id&&p.dataset.currentSourceCode&&Number(p.dataset.svgScale)>0;},id);
  await page.waitForFunction(()=>!document.querySelector('#source-svg-panel [data-detail-action="svg-fit"]').disabled);
 };
 const menu=async()=>{const d=page.locator('[data-drawing-more]');if(!await d.evaluate(n=>n.open))await d.locator('summary').click();};
 const closeMenu=async()=>{const d=page.locator('[data-drawing-more]');if(await d.evaluate(n=>n.open))await d.locator('summary').click();};
 const view=()=>panel.evaluate(p=>({scale:Number(p.dataset.svgScale),panX:p.dataset.svgPanX,panY:p.dataset.svgPanY,mode:p.dataset.svgViewMode,code:p.dataset.currentSourceCode}));
 const local=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.dxf.sourceSvgOffsets.v1')||'{}').offsets||{});
 const record=(id,detail)=>receipts.push({id,...detail});
 try{
  await page.goto(origin+'/pipetools/index.html');
  await page.locator('#table-frame tr[data-row-id]').first().waitFor();
  await page.locator('#dashboard-zone .card-btn[data-card="PIPE"]').click();
  await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('PIPE|'));
  const rows=await page.locator('#table-frame tr[data-row-id]').evaluateAll(ns=>ns.slice(0,12).map(n=>n.dataset.rowId));
  assert.equal(rows.length,12);
  for(let i=0;i<rows.length;i++){
   const id=rows[i];await page.locator('#table-frame tr[data-row-id]').nth(i).click();await stable(id);
   assert.equal(await selected(),id);assert.equal(await mounted().getAttribute('data-selected-row-id'),id);
   if(i<10){
    // Compare actual exported SVG to the same mounted drawing; no mock geometry.
    const before=await mounted().evaluate(s=>({id:s.dataset.selectedRowId,labels:[...s.querySelectorAll('text[data-pipetools-fact-path]')].map(n=>[n.dataset.pipetoolsFactPath,n.textContent]),weight:[...s.querySelectorAll('[data-selected-drawing-weight]')].map(n=>n.textContent)}));
    await menu();
    const downloadPromise=page.waitForEvent('download');await action('download-svg').click();const download=await downloadPromise;
    const file=await download.path();const xml=await readFile(file,'utf8');
    const after=await page.evaluate(xml=>{const s=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;return {id:s.dataset.selectedRowId,labels:[...s.querySelectorAll('text[data-pipetools-fact-path]')].map(n=>[n.dataset.pipetoolsFactPath,n.textContent]),weight:[...s.querySelectorAll('[data-selected-drawing-weight]')].map(n=>n.textContent)};},xml);
    assert.deepEqual(after,before);record('CF03',{row:id,labels:before.labels.length,weight:before.weight.length});
    await closeMenu();
   }
   record('CF01',{row:id});
  }
  // Same selected row; explicit Save View is independent from temporary navigation.
  const id=await selected();await stable(id);await action('svg-fit').click();await action('svg-zoom-in').click();
  const saved=await view();await menu();
  let downloadCount=0;const count=()=>downloadCount++;page.on('download',count);
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await page.evaluate(()=>navigator.clipboard.writeText('R03 clipboard witness'));
  await action('svg-fix-offset').click();await page.waitForFunction(()=>document.querySelector('#source-svg-panel [data-detail-status][data-action-feedback="true"]')?.textContent.includes('View saved locally'));
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'R03 clipboard witness');assert.equal(downloadCount,0);
  assert.equal((await local())[saved.code].scale,saved.scale);record('CF02',{step:'save without side effect',saved});
  await closeMenu();await action('svg-zoom-in').click();assert.notEqual((await view()).scale,saved.scale);record('CF02',{step:'temporary zoom'});
  await action('svg-fit').click();assert.equal((await local())[saved.code].scale,saved.scale);record('CF02',{step:'fit preserves save'});
  await menu();await action('svg-pan-home').click();assert.equal((await view()).scale,saved.scale);record('CF02',{step:'reset restores save'});
  await page.reload();await page.locator('#table-frame tr.selected').waitFor();await stable(id);
  await page.waitForFunction(scale=>Number(document.querySelector('#source-svg-panel').dataset.svgScale)===scale,saved.scale);
  record('CF02',{step:'reload restores save'});
  await page.setViewportSize({width:1280,height:850});assert.equal((await view()).scale,saved.scale);record('CF02',{step:'resize preserves save'});
  await menu();await action('svg-clear-saved').click();assert.equal((await local())[saved.code],undefined);assert.ok(await action('svg-clear-saved').isDisabled());record('CF02',{step:'clear removes only explicit save'});
  await closeMenu();await action('svg-zoom-in').click();
  const key=saved.code+'|row='+encodeURIComponent(id);
  assert.ok(await page.evaluate(key=>JSON.parse(localStorage.getItem('pipetools.dxf.lastSvgView.v1')).views[key],key));record('CF02',{step:'row session identity',key});
  await page.locator('#global-search').fill('QZXUNKNOWN');await page.locator('#global-search').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#table-count')?.textContent.startsWith('0 rows'));
  assert.ok(await action('svg-fit').isDisabled());assert.equal(await page.locator('#source-svg-body svg[data-selected-row-id]').count(),0);
  const copy=page.locator('[data-detail-action="copy-json"]');if(await copy.count())assert.ok(await copy.isDisabled());
  record('CF01',{row:null,staleActions:false});page.off('download',count);
  assert.deepEqual(errors,[]);
 }finally{console.log('R03_UI_ACTIONS '+JSON.stringify({receipts,errors}));await writeFile(path.join(out,'R03-ui-action-receipt.json'),JSON.stringify({receipts,errors},null,2));await context.close();}
}
