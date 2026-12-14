import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),String(a)+' != '+b);
export async function runSpanSectionControlReview(browser,origin,out){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await ctx.newPage(),receipts=[],errors=[],failures=[];
 page.on('pageerror',e=>errors.push(e.message));
 const check=async(name,fn)=>{try{await fn();receipts.push({name,pass:true});}catch(e){failures.push({name,error:String(e)});}};
 const click=sel=>page.locator(sel).click();
 const box=sel=>page.locator(sel).evaluate(n=>n.getAttribute('viewBox').split(/\s+/).map(Number));
 const file=async sel=>{const [d]=await Promise.all([page.waitForEvent('download'),click(sel)]);return {name:d.suggestedFilename(),text:await readFile(await d.path(),'utf8')};};
 const xml=async (payload,sel)=>page.evaluate(({payload,sel})=>{const doc=new DOMParser().parseFromString(payload,'image/svg+xml');if(doc.querySelector('parsererror'))throw Error('Invalid SVG');const svg=doc.documentElement;return {id:svg.id,viewBox:svg.getAttribute('viewBox'),count:svg.querySelectorAll(sel).length};},{payload,sel});
 try{
  await page.goto(origin+'/pipetools/index.html?fresh=1');
  await click('[data-module="Pipe Span"]');await page.locator('[data-span-workstation]').waitFor();
  await click('[data-span-mode="analysis"]');
  const svg='.pipe-span-physical-drawing svg';
  await page.locator(svg).waitFor();
  await check('span zoom in',async()=>{await click('#span-fit');await click('#span-zoom-in');assert.equal(await page.locator('#span-drawing-zoom').inputValue(),'1.5');});
  await check('span zoom out',async()=>{await click('#span-zoom-out');assert.equal(await page.locator('#span-drawing-zoom').inputValue(),'1');});
  await check('span zoom select',async()=>{await page.locator('#span-drawing-zoom').selectOption('2');assert.equal(await page.locator('#span-drawing-zoom').inputValue(),'2');});
  await check('span fit and scroll',async()=>{await page.locator('.pipe-span-physical-drawing').evaluate(n=>{n.scrollLeft=300;n.scrollTop=100;});await click('#span-fit');assert.equal(await page.locator('#span-drawing-zoom').inputValue(),'1');assert.deepEqual(await page.locator('.pipe-span-physical-drawing').evaluate(n=>[n.scrollLeft,n.scrollTop]),[0,0]);});
  await check('span pan/select ownership',async()=>{await click('#span-pan');assert.equal(await page.locator('#span-pan').getAttribute('aria-pressed'),'true');await click('#span-select-mode');assert.equal(await page.locator('#span-select-mode').getAttribute('aria-pressed'),'true');});
  await check('span diagram selection',async()=>{await click('[data-span-diagram="shearN"]');assert.equal(await page.locator('[data-span-diagram="shearN"]').getAttribute('aria-pressed'),'true');assert.equal(await page.locator(svg+' [data-diagram-panel="shearN"]').isVisible(),true);});
  await check('span full SVG from selected diagram',async()=>{const mounted=await page.locator(svg).evaluate(n=>({height:n.dataset.fullHeight,count:n.querySelectorAll('[data-diagram-panel]').length}));const d=await file('#span-export-svg'),x=await xml(d.text,'[data-diagram-panel]');assert.equal(d.name,'pipe-span-engineering.svg');assert.equal(x.viewBox,'0 0 960 '+mounted.height);assert.equal(x.count,mounted.count);});
  await check('span support selection and inspect',async()=>{const select=page.locator('#span-support-select'),id=await select.locator('option').nth(1).getAttribute('value');await select.selectOption(id);assert.equal(await select.inputValue(),id);assert.ok((await page.locator('#span-inspect-result').textContent()).length>0);});
  await click('[data-module="Section Designer"]');await page.locator('[data-sd-preset]').selectOption('mixed3Tier');
  await page.locator('#sd-section-svg').waitFor();
  const sec='#sd-section-svg',plan='#sd-loop-plan-svg';
  await check('section zoom in/out inverse',async()=>{await click('[data-sd-zoom="fit"]');const a=await box(sec);await click('[data-sd-zoom="in"]');near((await box(sec))[2],a[2]/1.25);await click('[data-sd-zoom="out"]');near((await box(sec))[2],a[2]);});
  await check('section fit',async()=>{const a=await box(sec);await click('[data-sd-zoom="in"]');await click('[data-sd-zoom="fit"]');(await box(sec)).forEach((v,i)=>near(v,a[i]));});
  await check('section measure mode',async()=>{await click('[data-sd-action="toggle-measure"]');await page.waitForFunction(()=>document.querySelector('.sd-workbench')?.dataset.measureModeActive==='true');await click('[data-sd-action="toggle-measure"]');await page.waitForFunction(()=>document.querySelector('.sd-workbench')?.dataset.measureModeActive==='');});
  const exportActive=async(id)=>{await page.locator('[data-sd-files] summary').click();const current=await page.locator('#'+id).getAttribute('viewBox');const d=await file('[data-sd-action="export-svg"]'),x=await xml(d.text,'path,line,circle,rect,polyline');assert.equal(d.name,id+'.svg');assert.equal(x.id,id);assert.equal(x.viewBox,current);assert.ok(x.count>0);};
  await check('section active SVG export',()=>exportActive('sd-section-svg'));
  await check('plan switch',async()=>{await click('[data-sd-center-tab="loopPlan"]');await page.locator(plan).waitFor();assert.equal(await page.locator('[data-sd-center-tab="loopPlan"]').getAttribute('aria-selected'),'true');assert.equal(await page.locator(sec).count(),0);});
  await check('plan zoom and fit',async()=>{await click('[data-sd-zoom="fit"]');const a=await box(plan);await click('[data-sd-zoom="in"]');near((await box(plan))[2],a[2]/1.25);await click('[data-sd-zoom="out"]');near((await box(plan))[2],a[2]);await click('[data-sd-zoom="fit"]');});
  await check('plan active SVG export',()=>exportActive('sd-loop-plan-svg'));
  assert.deepEqual(failures,[]);assert.equal(receipts.length,15);assert.deepEqual(errors,[]);
 }finally{console.log('R07_B3_CONTROLS '+JSON.stringify({receipts,failures,errors}));await writeFile(path.join(out,'R07-B3-span-section-controls.json'),JSON.stringify({receipts,failures,errors},null,2));await ctx.close();}
}
