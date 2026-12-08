import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {createHash} from 'node:crypto';
export async function exerciseSpanWorkstation(page,workspace){
  const $=id=>page.locator(id),drawing=$('.pipe-span-physical-drawing svg');
  const check=async(id,value)=>assert.equal(await $(id).getAttribute('aria-selected'),value);
  const mode=id=>$('[data-span-mode="'+id+'"]'),editor=id=>$('[data-span-editor="'+id+'"]'),result=id=>$('[data-span-result="'+id+'"]');
  const legacy='Legacy span coefficients and reference tables have not been independently verified';
  const visible=async el=>{await el.waitFor({state:'visible',timeout:10000});assert.ok(await el.isVisible(),await el.toString());};
  const absentProse=async()=>assert.ok(!(await $('[data-span-workstation]').innerText()).includes(legacy));
  await mode('analysis').click();await visible(drawing);await absentProse();
  await mode('sizing').click();await check('[data-span-mode="sizing"]','true');await visible($('#span-mode-sizing'));await visible($('#span-mode-sizing .span-sizing-sketch svg'));assert.equal(await $('#span-mode-sizing svg:visible').count(),1);assert.equal(await drawing.count(),1);assert.equal(await drawing.isVisible(),false);assert.equal(await $('#span-support-move').isVisible(),false);assert.equal(await editor('supports').isVisible(),false);assert.equal(await editor('loads').isVisible(),false);assert.equal(await result('reactions').isVisible(),false);assert.equal(await result('formula').getAttribute('aria-selected'),'true');assert.match(await $('.span-kpis:visible').innerText(),/Allowable spacing/);assert.doesNotMatch(await $('.span-kpis:visible').innerText(),/Peak bending stress/);
  await $('#span-detail-toggle').click();await visible($('[data-span-detail-empty]'));
  await $('#span-detail-toggle').click();await page.waitForTimeout(120);
  const s=handSamples[0],sampleFile=path.join(workspace,'workstation-sample.project.json');
  await writeFile(sampleFile,JSON.stringify(createSpanProject(s.input,s.assets,{name:'Workstation HC01'})));
  await $('#span-project-file').setInputFiles(sampleFile);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Workstation HC01');
  await $('#span-detail-toggle').click();await visible($('#span-mode-sizing .pipe-span-detail-table'));
  await $('#span-detail-toggle').click();await page.waitForTimeout(120);
  await mode('compare').click();assert.equal(await $('[data-span-case]').count(),3);await absentProse();
  await mode('report').click();await visible($('#span-mode-report'));const traces=$('#span-mode-report .pipe-span-trace');assert.equal(await traces.count(),3);for(let i=0;i<3;i++)await visible(traces.nth(i));assert.match(await traces.nth(0).innerText(),/Indentation span/);assert.match(await traces.nth(1).innerText(),/Moment equilibrium/);assert.match(await traces.nth(2).innerText(),/Mode 1/);
  await mode('analysis').click();await visible(drawing);assert.equal(await $('#span-mode-analysis .pipe-span-physical-drawing svg').count(),1);assert.equal(await $('#span-mode-analysis svg:visible').count(),1);assert.equal(await $('#span-mode-sizing .span-sizing-sketch svg').isVisible(),false);await visible(editor('supports'));await visible(result('reactions'));assert.match(await $('.span-kpis:visible').innerText(),/Peak bending stress/);
  await drawing.locator('[data-span-target="reaction"]').first().press('Enter');await check('[data-span-result="reactions"]','true');assert.ok(await page.locator(':focus').getAttribute('data-span-reaction-index')!==null);
  await drawing.locator('[data-span-target="span"]').first().press('Enter');await check('[data-span-editor="supports"]','true');assert.equal(await page.locator(':focus').getAttribute('data-span-bay-index'),'0');
  await drawing.locator('[data-span-target="od"]').first().press('Enter');await check('[data-span-editor="pipe"]','true');assert.equal(await page.locator(':focus').getAttribute('id'),'span-odMm');
  await editor('advanced').click();await visible($('#span-youngsModulusNmm2'));const originalE=await $('#span-youngsModulusNmm2').inputValue();
  await $('#span-youngsModulusNmm2').fill(String(Number(originalE)*.9));await $('#span-youngsModulusNmm2').press('Tab');
  await page.waitForTimeout(180);await check('[data-span-editor="advanced"]','true');assert.equal(Number(await $('#span-youngsModulusNmm2').inputValue()),Number(originalE)*.9);
  await $('#span-youngsModulusNmm2').fill(originalE);await $('#span-youngsModulusNmm2').press('Tab');await page.waitForTimeout(180);
  await editor('pipe').click();await visible($('#span-nps'));
  await editor('supports').click();await $('[data-span-support-pick="S2"]').click();
  await visible($('[data-span-support-properties="S2"]'));assert.equal(await $('#span-support-select').inputValue(),'S2');
  assert.equal(await drawing.locator('[data-support-id="S2"]').evaluate(el=>el.classList.contains('span-selected-support')),true);
  await $('#span-inspect-chainage').fill('2');await $('#span-inspect-chainage').press('Tab');
  await editor('loads').click();await visible($('#span-component-add'));await editor('supports').click();
  assert.equal(await $('#span-inspect-chainage').inputValue(),'2');
  await $('#span-input-toggle').click();assert.ok(!(await $('#span-editor-supports').isVisible()));await $('#span-input-toggle').click();await visible($('#span-editor-supports'));
  await result('sections').click();await visible($('#span-result-sections'));await result('bearing').click();await visible($('#span-result-bearing'));
  await $('#span-diagnostic-shortcut').click();await visible($('#span-result-diagnostics'));await absentProse();
  await $('#span-results-toggle').click();assert.ok(!(await $('#span-result-diagnostics').isVisible()));await $('#span-results-toggle').click();
  await $('[data-span-diagram="momentNmm"]').click();assert.equal(await drawing.getAttribute('viewBox'),'0 0 960 400');
  assert.equal(await drawing.locator('[data-diagram-panel="shearN"]').evaluate(el=>el.style.display),'none');
  const expectedMoment=await drawing.locator('[data-series="momentNmm"][data-extreme="max"]').getAttribute('data-value');
  await $('[data-span-diagram="all"]').click();assert.equal(await drawing.getAttribute('viewBox'),'0 0 960 790');assert.equal(await drawing.locator('[data-series="momentNmm"][data-extreme="max"]').getAttribute('data-value'),expectedMoment);
  await $('#span-fit').click();assert.equal(await drawing.locator('..').evaluate(e=>e.style.minWidth),'0px');assert.equal(await drawing.locator('..').evaluate(e=>e.style.width),'100%');
  await $('#span-zoom-in').click();assert.equal(await $('#span-drawing-zoom').inputValue(),'1.5');
  await $('#span-pan').click();assert.equal(await $('.pipe-span-physical-drawing').getAttribute('data-pan'),'true');
  await $('#span-select-mode').click();assert.equal(await $('.pipe-span-physical-drawing').getAttribute('data-pan'),'false');
  await $('[data-span-diagram="momentNmm"]').click();await $('#span-fit').click();await editor('pipe').click();await result('reactions').click();
  await page.waitForTimeout(180);const layout=await page.evaluate(()=>{const a=document.querySelector('.span-canvas').getBoundingClientRect(),b=document.querySelector('.span-result-rail').getBoundingClientRect();return {canvasBottom:a.bottom,resultTop:b.top,resultBottom:b.bottom,viewport:innerHeight};});assert.ok(layout.resultBottom<=layout.viewport&&layout.resultTop>=layout.canvasBottom-1,JSON.stringify(layout));
  const headerMetrics=[];
  for(const width of [1920,1500,1280]){
    await page.setViewportSize({width,height:1050});await page.waitForTimeout(120);
    const dims=await page.evaluate(()=>{
      const toolbar=document.querySelector('.span-toolbar'),overview=document.querySelector('.span-overview-row'),project=document.querySelector('.span-project-strip'),tabs=document.querySelector('.span-mode-tabs'),kpis=document.querySelector('.span-kpis:not([hidden])');
      const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,left:r.left,right:r.right,client:e.clientWidth,scroll:e.scrollWidth};};
      return {toolbar:rect(toolbar),overview:rect(overview),project:rect(project),tabs:rect(tabs),kpis:rect(kpis),metrics:[...kpis.children].map(rect),controls:[...toolbar.querySelectorAll('button,input:not([type=file]),select,a')].filter(x=>x.getClientRects().length).map(rect)};
    });
    assert.ok(dims.overview.top>=dims.toolbar.bottom-1&&dims.overview.top<=dims.toolbar.bottom+2,JSON.stringify(dims));
    assert.ok(dims.overview.bottom-dims.toolbar.top<=112,JSON.stringify(dims));
    assert.ok(dims.project.top>=dims.toolbar.top-1&&dims.project.bottom<=dims.toolbar.bottom+1,JSON.stringify(dims));
    assert.ok(dims.tabs.top>=dims.overview.top-1&&dims.tabs.bottom<=dims.overview.bottom+1&&dims.kpis.top>=dims.overview.top-1&&dims.kpis.bottom<=dims.overview.bottom+1,JSON.stringify(dims));
    assert.equal(dims.metrics.length,5);
    assert.ok(dims.metrics.every(m=>Math.abs(m.top-dims.metrics[0].top)<2&&m.right<=dims.overview.right+1&&m.scroll<=m.client+2),JSON.stringify(dims));
    assert.ok(dims.controls.every(m=>m.left>=dims.toolbar.left-1&&m.right<=dims.toolbar.right+1&&m.top>=dims.toolbar.top-1&&m.bottom<=dims.toolbar.bottom+1),JSON.stringify(dims));
    const drawingBar=await verifyDrawingRow(page);
    headerMetrics.push({width,headerHeight:dims.overview.bottom-dims.toolbar.top,toolbarHeight:dims.toolbar.height,overviewHeight:dims.overview.height,drawingBar});
    await page.locator('.span-drawing-tools').evaluate(el=>el.scrollLeft=0);
    await page.screenshot({path:path.join(workspace,'compact-header-'+width+'.png')});
  }
  await page.setViewportSize({width:1500,height:1050});await page.waitForTimeout(100);
  console.log('COMPACT_HEADER_PROOF '+JSON.stringify(headerMetrics));
  await page.screenshot({path:path.join(workspace,'workstation-desktop.png')});
  const pending=page.waitForEvent('download');await $('#span-validation-download').click();const dl=await pending;const file=path.join(workspace,'workstation-validation-proof.zip');await dl.saveAs(file);
  const bytes=await readFile(file);assert.equal(createHash('sha256').update(bytes).digest('hex'),'ce862d03fbf2a47dccf03f1e3d61c214784c31f74c282db6004f80d563d8efb3');
  await page.setViewportSize({width:420,height:900});await page.waitForTimeout(150);
  const mobileDrawingBar=await verifyDrawingRow(page);console.log('SINGLE_DRAWING_ROW_MOBILE '+JSON.stringify(mobileDrawingBar));
  await $('[data-span-diagram="momentNmm"]').click();assert.equal(await drawing.getAttribute('viewBox'),'0 0 960 400');await $('#span-fit').click();
  const overflow=await page.evaluate(()=>({client:document.documentElement.clientWidth,width:document.documentElement.scrollWidth}));assert.ok(overflow.width<=overflow.client+2,JSON.stringify(overflow));
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:path.join(workspace,'workstation-mobile.png')});
  const inputToggle=$('#span-input-toggle');if(await inputToggle.getAttribute('aria-expanded')==='false')await inputToggle.click();
  await editor('pipe').click();await visible($('#span-nps'));await inputToggle.click();assert.ok(!(await $('#span-nps').isVisible()));
  const resultToggle=$('#span-results-toggle');if(await resultToggle.getAttribute('aria-expanded')==='false')await resultToggle.click();
  await result('stress').click();await visible($('#span-result-stress'));await resultToggle.click();
  await page.setViewportSize({width:1500,height:1050});await page.waitForTimeout(150);await mode('analysis').click();await $('[data-span-diagram="all"]').click();await $('#span-fit').click();
  for(const [width,height] of [[1920,1050],[1500,1050],[1280,900],[420,900],[360,800]]){await page.setViewportSize({width,height});await mode('sizing').click();await visible($('#span-mode-sizing .span-sizing-sketch svg'));assert.equal(await $('#span-mode-sizing svg:visible').count(),1);assert.equal(await drawing.isVisible(),false);await mode('analysis').click();await visible(drawing);assert.equal(await $('#span-mode-analysis svg:visible').count(),1);assert.equal(await $('.span-sizing-sketch svg').isVisible(),false);const ratio=await drawing.evaluate(el=>el.parentElement.getBoundingClientRect().width/el.closest('.pipe-span-physical-drawing').clientWidth);if(width>760)assert.ok(ratio>=.95, String(ratio));}
  await page.setViewportSize({width:1500,height:1050});
  console.log('WORKSTATION_PROOF '+JSON.stringify({modes:5,editors:4,resultTabs:6,desktop:true,mobile:true,selection:true,retainedInput:true,diagrams:true,archiveBytes:bytes.length,archiveHash:'ce862d03fbf2a47dccf03f1e3d61c214784c31f74c282db6004f80d563d8efb3'}));
}

async function verifyDrawingRow(page){
  const data=await page.locator('.span-drawing-tools').evaluate(bar=>{
    const outer=bar.getBoundingClientRect(),controls=[...bar.querySelectorAll('button,input,select,output')].filter(el=>el.getClientRects().length);
    const rects=controls.map(el=>{const r=el.getBoundingClientRect();return {id:el.id||el.dataset.spanDiagram,top:r.top,bottom:r.bottom,left:r.left,right:r.right};});
    const old=bar.scrollLeft;bar.scrollLeft=bar.scrollWidth;const reach=bar.scrollLeft;bar.scrollLeft=old;
    return {height:outer.height,client:bar.clientWidth,scroll:bar.scrollWidth,reach,top:outer.top,bottom:outer.bottom,rects,display:getComputedStyle(bar).flexWrap};
  });
  assert.equal(data.display,'nowrap');
  assert.equal(data.rects.length,18,JSON.stringify(data));
  assert.ok(data.height<=49,JSON.stringify(data));
  assert.ok(data.rects.every(r=>r.top>=data.top-1&&r.bottom<=data.bottom+1),JSON.stringify(data));
  assert.ok(Math.max(...data.rects.map(r=>(r.top+r.bottom)/2))-Math.min(...data.rects.map(r=>(r.top+r.bottom)/2))<=3,JSON.stringify(data));
  assert.ok(data.reach>=data.scroll-data.client-2,JSON.stringify(data));
  return {height:data.height,availableWidth:data.client,contentWidth:data.scroll,controls:data.rects.length,horizontalScroll:data.scroll>data.client};
}
