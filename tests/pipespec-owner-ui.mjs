import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const families=['PIPE','VALVE','FLANGE','FITTING','GASKET','LINE_BLANK','REDUCER','OLET'];
async function measure(page){
 return page.evaluate(()=>{
  const box=n=>n.getBoundingClientRect(),panel=document.querySelector('#source-svg-panel'),table=document.querySelector('.table-panel'),identity=panel.querySelector('[data-selected-drawing-identity]');
  const controls=[...panel.querySelectorAll('.source-svg-tools>:is(button,details)')].filter(n=>box(n).height>0).map(n=>box(n).toJSON());
  const rows=[...document.querySelectorAll('#inspector-body .detail-row')].filter(n=>n.getClientRects().length&&box(n).height>0);
  const overlap=rows.slice(1).filter((n,i)=>box(n).top<box(rows[i]).bottom-1).map(n=>n.textContent);
  const overflow=rows.filter(n=>n.scrollHeight>n.clientHeight+2||n.scrollWidth>n.clientWidth+2).map(n=>({text:n.textContent,client:n.clientWidth,scroll:n.scrollWidth}));
  const textOverflow=rows.flatMap(n=>[...n.querySelectorAll(':scope > span,.detail-value-text')].filter(t=>{const range=document.createRange();range.selectNodeContents(t);return [...range.getClientRects()].some(r=>r.left<box(n).left-1||r.right>box(n).right+1||r.top<box(n).top-1||r.bottom>box(n).bottom+1);}).map(t=>t.textContent));
  const g=identity?.getBBox(),vb=identity?.ownerSVGElement.viewBox.baseVal,original=identity?.ownerSVGElement.dataset.selectedDrawingOriginalViewBox.split(' ').map(Number);
  const titleFits=!!g&&g.x>=vb.x-.01&&g.x+g.width<=vb.x+vb.width+.01&&g.y>=vb.y-.01&&g.y+g.height<=original[1]+.01;
  return {controls,overlap,overflow,textOverflow,tableBottom:box(table).bottom,drawingTop:box(panel).top,rows:rows.length,identityLines:identity?.textContent,titleFits};
 });
}
export async function runOwnerUiReview(browser,origin,out){
 const evidence=[],failures=[];
 for(const width of [320,375,390,430,1024,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<=768});
  const page=await ctx.newPage();
  try{
   await page.goto(origin+'/pipetools/index.html');
   await page.locator('#table-frame tr[data-row-id]').first().waitFor();
   if(width<=768){assert.equal(await page.locator('#source-svg-panel').isVisible(),false);assert.equal(await page.locator('#source-svg-body [data-dxf-symbol-svg],#source-svg-body [data-selected-drawing-identity]').count(),0);assert.equal(await page.locator('#source-svg-body [data-spec-dock]').count(),0);}
   assert.equal(await page.locator('#inspector-body .detail-provenance').count(),0,'source review hidden by default');
   await page.locator('[data-module="Settings"]').click();
   await page.locator('[data-setting-field="showSourceEngineeringStatus"]').selectOption('true');
   await page.reload();
   await page.locator('[data-module="PipeSpec DB"]').click();
   assert.equal(await page.locator('[data-module="Pipe Span"]').textContent(),'Pipe Support Span');
   await page.locator('#table-frame tr[data-row-id]').first().waitFor();
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.ui.settings.v1')).showSourceEngineeringStatus),true);
   for(const family of width<=768?families:['FLANGE']){
    try{
     if(width<=768){
      const toggle=page.locator('[data-mobile-filters-toggle]');
      if(await toggle.getAttribute('aria-expanded')==='true')await page.locator('[data-mobile-filter-close]').click();
      await page.locator('[data-mobile-pane-btn="list"]').click();
     }
     // Component cards are outside the modal. Choose the family before opening its filters.
     const card=page.locator('#dashboard-zone .card-btn[data-card="'+family+'"]');await card.click();
     await page.waitForFunction(f=>document.querySelector('#dashboard-zone .card-btn[data-card="'+f+'"]')?.classList.contains('active')&&document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith(f+'|'),family);
     const row=page.locator('#table-frame tr[data-row-id]').first();const selected=await row.getAttribute('data-row-id');
     if(width<=768){assert.equal(await page.locator('#source-svg-panel').isVisible(),false);assert.equal(await page.locator('#source-svg-body [data-selected-drawing-identity]').count(),0);}
     await row.click();
     await page.waitForFunction(id=>document.querySelector('#source-svg-body [data-selected-drawing-identity]')?.dataset.rowId===id,selected);
     const diagnostics=page.locator('[data-drawing-diagnostics]');
     assert.equal(await diagnostics.evaluate(n=>n.open),false,'diagnostics collapsed on selection');
     assert.equal(await diagnostics.locator('[data-source-svg-footer]').isVisible(),false);
     if(family==='FLANGE'){
      await diagnostics.locator(':scope > summary').click();
      assert.ok(await diagnostics.locator('[data-source-svg-footer]').isVisible());
      await diagnostics.locator(':scope > summary').click();
     }
     if(width>768){
      const h=await page.locator('.source-svg-head').evaluate(n=>{const a=n.querySelector('.drawing-heading').getBoundingClientRect(),b=n.querySelector('.source-svg-tools').getBoundingClientRect();return {sideBySide:a.right<=b.left+1,aligned:Math.abs((a.top+a.bottom-b.top-b.bottom)/2)<2};});
      assert.ok(h.sideBySide&&h.aligned,'single-row desktop drawing header');
     }
     const screenshot='R05E-'+width+'-'+family;
     await page.screenshot({path:path.join(out,screenshot+'.png'),fullPage:false});
     if(family==='FLANGE'){
      const hud=page.locator('#source-svg-panel .source-data-overlay');
      const drawing=page.locator('[data-pipespec-source-svg-host]');
      if(!await hud.evaluate(el=>el.open))await hud.locator(':scope > summary').click();
      const layout=await hud.evaluate(el=>{const a=el.getBoundingClientRect(),b=el.parentElement.querySelector('[data-pipespec-source-svg-host]').getBoundingClientRect();return {below:a.top>=b.bottom-1,scrolls:[el,...el.querySelectorAll('.dimension-diagnostics-body,.dimension-diagnostics-section')].some(n=>['auto','scroll'].includes(getComputedStyle(n).overflowY)),clipped:el.scrollHeight>el.clientHeight+2};});
      assert.ok(layout.below,'specs below drawing');assert.equal(layout.scrolls,false,'no nested specs scroll');assert.equal(layout.clipped,false,'all specs visible');
      assert.ok(await drawing.isVisible());
      assert.equal(await hud.locator('[title]').evaluateAll(nodes=>nodes.some(n=>/pipedata/i.test(n.title))),false);
      const query=hud.locator('[data-spec-query]'),filter=hud.locator('[data-spec-filter]');
      const all=await hud.locator('[data-spec-entry]').count();assert.ok(all>0);
      await query.fill('not-a-source-field-zzq');assert.equal(await hud.locator('[data-spec-entry]:visible').count(),0);
      await query.fill('');await filter.selectOption('mapped');
      assert.equal(await hud.locator('[data-spec-entry]:visible').count(),await hud.locator('[data-spec-entry][data-spec-kind="SVG"][data-spec-available="true"],[data-spec-entry][data-spec-kind="Callout"][data-spec-available="true"]').count());
      await filter.selectOption('all');assert.equal(await hud.locator('[data-spec-entry]:visible').count(),all);
      const dock=page.locator('[data-spec-dock]');if(!await dock.evaluate(n=>n.open))await dock.locator(':scope > summary').click();
      assert.equal(await dock.locator('.spec-dock-grid').evaluate(n=>['auto','scroll'].includes(getComputedStyle(n).overflowY)),false);
      await page.screenshot({path:path.join(out,'PR41-specs-'+width+'.png'),fullPage:true});
      await hud.locator(':scope > summary').click();
     }
     const bounds=await measure(page);
     await page.locator('#inspector-body .detail-provenance summary').click();
     const opened=await measure(page);
     await page.locator('#inspector-body .detail-provenance summary').click();
     evidence.push({width,family,selected,closed:bounds,opened});
     for(const m of [bounds,opened]){assert.deepEqual(m.overlap,[],'row overlap');assert.deepEqual(m.overflow,[],'row overflow');assert.deepEqual(m.textOverflow,[],'actual text outside row');assert.ok(m.titleFits,'title geometry');}
     assert.ok(!bounds.identityLines.includes('source dimensions · NTS'));
     if(width<=768){assert.equal(bounds.controls.length,6);assert.ok(bounds.controls.every(c=>Math.abs(c.top-bounds.controls[0].top)<1&&c.height>=43));assert.ok(bounds.drawingTop>=bounds.tableBottom-1);}
     await page.locator('[data-drawing-more] summary').click();
     for(const sel of ['[data-native-dimension-size]','[data-native-dimension-family]','[data-native-dimension-weight]','[data-native-dimension-boost]','[data-dimension-reader-mode]','[data-detail-action="svg-pan-home"]','[data-detail-action="svg-fix-offset"]','[data-detail-action="open-svg-preview"]'])assert.ok(await page.locator(sel).isVisible(),sel);
     const readerMode=page.locator('[data-dimension-reader-mode]');
     await readerMode.scrollIntoViewIfNeeded();
     assert.ok(await readerMode.evaluate(n=>{const r=n.getBoundingClientRect();const at=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return at===n||n.contains(at);}), 'drawing menu receives pointer above HUD');
     if(family==='FLANGE')await page.screenshot({path:path.join(out,'PR41-menu-'+width+'.png'),fullPage:false});
     await readerMode.selectOption('closed');
     assert.equal(await page.locator('[data-mobile-dimension-reader]').evaluate(n=>n.open),false);
     await readerMode.selectOption('open');assert.equal(await page.locator('[data-mobile-dimension-reader]').evaluate(n=>n.open),true);
     assert.equal(await page.evaluate(()=>localStorage.getItem('pipetools.dimensionReader.v1')),'open');
     await readerMode.selectOption('auto');assert.equal(await page.evaluate(()=>localStorage.getItem('pipetools.dimensionReader.v1')),'auto');
     await readerMode.press('Escape');assert.equal(await page.locator('[data-drawing-more]').evaluate(n=>n.open),false);
     if(family==='FLANGE'||family==='OLET'){
      const refs=page.locator('#catalog-source-reference-bottom [data-catalog-source-references][data-reference-family="'+family+'"]');assert.ok(await refs.count());
      assert.ok(await refs.evaluate(n=>!!(document.querySelector('#pipespec-workspace').compareDocumentPosition(n)&Node.DOCUMENT_POSITION_FOLLOWING)));
      await refs.locator(':scope > summary').click();const select=refs.locator('[data-reference-table]');await select.waitFor();
      const ids=await select.locator('option').evaluateAll(ns=>ns.map(n=>n.value));assert.equal(ids.length,family==='FLANGE'?20:56);
      for(const id of ids){await select.selectOption(id);assert.ok(await refs.locator('tbody tr').count()>0);}
      await refs.locator(':scope > summary').click();
     }
     assert.ok(await page.locator('#dashboard-zone .card-btn[data-card="SUPPORT"]').isDisabled());
     await page.locator('#theme-toggle-btn').click();await page.waitForFunction(()=>document.querySelector('#source-svg-body [data-selected-drawing-identity]'));
     const themed=await measure(page);assert.deepEqual(themed.overlap,[]);assert.deepEqual(themed.textOverflow,[]);
     await page.locator('#theme-toggle-btn').click();
    }catch(e){failures.push({width,family,error:String(e)});await page.screenshot({path:path.join(out,'R05E-failure-'+width+'-'+family+'.png'),fullPage:false}).catch(()=>{});}
   }
   // Real retained comparison and export across the current catalog.
   const firstId=await page.locator('#table-frame tr.selected').getAttribute('data-row-id');
   assert.ok(firstId);
   await page.locator('[data-catalog-pin]').click();
   if(width<=768)await page.locator('[data-mobile-pane-btn="list"]').click();
   const second=page.locator('#table-frame tr[data-row-id]').nth(1);
   if(await second.count()){await second.click();await page.locator('[data-catalog-pin]').click();}
   await page.locator('[data-catalog-open]').click();
   const compare=page.locator('[data-catalog-comparison]');
   assert.ok(await compare.isVisible());assert.ok(await compare.locator('tbody tr').count()>0);
   await compare.locator('[data-comparison-group]').selectOption('Weights');
   await compare.locator('[data-comparison-group]').selectOption('all');
   await compare.locator('[data-comparison-differences]').check();
   assert.equal(await compare.locator('tbody tr[data-comparison-different="false"]').count(),0);
   await compare.locator('[data-comparison-differences]').uncheck();
   await page.screenshot({path:path.join(out,'PR41-compare-'+width+'.png')});
   async function csvDownload(button,mode){
    const [file]=await Promise.all([page.waitForEvent('download'),button.click()]);
    assert.equal(file.suggestedFilename(),'component-'+mode+'.csv');
    const csv=await readFile(await file.path(),'utf8');
    assert.ok(csv.includes('"Record ID","Group","Property path"'));
    assert.ok(csv.includes('"Source file","Source row","Source column","Source cell"'));
    assert.doesNotMatch(csv,/pipedata/i);
    return csv;
   }
   if(width===1440){
    const csv=await csvDownload(compare.locator('[data-catalog-export="compared"]'),'compared');
    assert.ok(csv.includes('"'+firstId+'"'));
   }
   await compare.locator('[data-comparison-close]').click();
   if(width===1440){
    const currentId=await page.locator('#table-frame tr.selected').getAttribute('data-row-id');
    const selectedCsv=await csvDownload(page.locator('[data-catalog-export="selected"]'),'selected');
    assert.ok(selectedCsv.includes('"'+currentId+'"'));
    const filteredCsv=await csvDownload(page.locator('[data-catalog-export="filtered"]'),'filtered');
    assert.ok(filteredCsv.includes('"'+firstId+'"')&&filteredCsv.includes('"'+currentId+'"'));
   }
   await page.locator('[data-module="Pipe Span"]').click();
   await page.locator('.span-title').waitFor();
   assert.equal(await page.locator('.span-title').textContent(),'Pipe Support Span');
   assert.equal(await page.locator('[data-module="Pipe Span"]').textContent(),'Pipe Support Span');
   assert.equal(await page.getByRole('tab',{name:'Pipe Support Span',exact:true}).count(),1);
   await page.locator('[data-module="Settings"]').click();
   await page.locator('[data-setting-field="showSourceEngineeringStatus"]').selectOption('false');
   await page.locator('[data-module="PipeSpec DB"]').click();
   assert.equal(await page.locator('#inspector-body .detail-provenance').count(),0);
  }catch(e){failures.push({width,error:String(e)});}finally{await ctx.close();}
 }
 await writeFile(path.join(out,'R05-owner-ui.json'),JSON.stringify({evidence,failures},null,2));
 console.log('R05_OWNER_UI',JSON.stringify({measured:evidence.length,failures}));assert.deepEqual(failures,[]);
}
