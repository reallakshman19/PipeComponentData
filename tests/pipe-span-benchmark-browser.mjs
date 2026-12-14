import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {BENCHMARKS,benchmarkTargetMode} from '../pipetools/js/pipeSpan/benchmarkCatalog.js';
const $=(page,selector)=>page.locator(selector);
const mode=(page,id)=>$ (page,'[data-span-mode="'+id+'"]');
export async function captureProfessionalBenchmarks(page,workspace){
 const dir=path.join(workspace,'professional-benchmarks');await mkdir(dir,{recursive:true});
 const records=[],screens=[],errors=[];
 const dialog=$(page,'[data-span-benchmark-library]');
 const open=async scope=>{await $(page,'#span-validation-library').click();const access=page.locator('[data-benchmark-access]');if(await access.isVisible()){await access.locator('input[type=password]').fill('PSV');await access.locator('button[type=submit]').click();}await dialog.waitFor({state:'visible'});if(scope)await dialog.locator('[data-benchmark-scope="'+scope+'"]').click();};
 const close=async()=>{if(await dialog.isVisible())await dialog.locator('[data-benchmark-close]').click();};
 const snap=async name=>{await page.screenshot({path:path.join(dir,name+'.png')});screens.push(name+'.png');};
 const pick=async id=>{await mode(page,id).click();await $(page,'#span-mode-'+id).waitFor({state:'visible'});};
 try{
 await page.setViewportSize({width:1920,height:1050});
 await pick('sizing');await open();assert.equal(await dialog.locator('[data-benchmark-id]').count(),2);await close();
 await pick('analysis');await open();assert.equal(await dialog.locator('[data-benchmark-id]').count(),6);await close();
 await pick('compare');await open();assert.equal(await dialog.locator('[data-benchmark-id]').count(),2);await close();
 for(const b of BENCHMARKS){
  try{
   await open('all');const card=dialog.locator('[data-benchmark-id="'+b.id+'"]');
   const link=card.locator('a[download$=".pdf"]');
   const d=page.waitForEvent('download');await link.click();const pdf=path.join(dir,b.id+'.pdf');await (await d).saveAs(pdf);assert.equal((await readFile(pdf)).subarray(0,5).toString(),'%PDF-');
   const before=await $(page,'#span-project-name').inputValue();await card.locator('[data-benchmark-run]').click();await card.locator('[data-benchmark-comparison]').first().waitFor({state:'visible',timeout:30000});
   const comparisons=await card.locator('[data-benchmark-comparison]').evaluateAll(nodes=>nodes.map(n=>({case:n.dataset.case,matches:Number(n.dataset.matches),total:Number(n.dataset.total)})));
   assert.equal(comparisons.length,b.projects.length);assert.equal(await $(page,'#span-project-name').inputValue(),before);
   records.push({id:b.id,pdf:true,comparisons});await close();
   for(const file of b.projects){
    await open('all');await dialog.locator('[data-benchmark-open="'+file+'"]').click();await dialog.waitFor({state:'detached'});
    const project=JSON.parse(await readFile(path.join(process.cwd(),'pipetools/data/validation/benchmarks',file),'utf8'));
    await page.waitForFunction(name=>document.querySelector('#span-project-name')?.value===name,project.metadata.name);
    await $(page,'#span-mode-'+benchmarkTargetMode(b,'all')).waitFor({state:'visible'});
    assert.equal(await $(page,'#span-gravityCase').inputValue(),project.input.gravityCase);
    const prefix=file.replace('.project.json','');await $(page,'[data-span-editor="pipe"]').click();const input=$(page,'#span-input-toggle');if(await input.getAttribute('aria-expanded')==='false')await input.click();
    await snap(prefix+'-01-input');await $(page,'[data-span-editor="advanced"]').click();await snap(prefix+'-01-advanced');await $(page,'[data-span-editor="pipe"]').click();
    await pick('report');await $(page,'#span-mode-report .pipe-span-trace').first().scrollIntoViewIfNeeded();await snap(prefix+'-02-calculation');
    await pick(benchmarkTargetMode(b,'all'));if(b.mode==='analysis'){await $(page,'[data-span-diagram="all"]').click();await $(page,'#span-fit').click();}
    await snap(prefix+'-03-result');
   }
  }catch(error){errors.push({id:b.id,message:error.message});await close().catch(()=>{});}
 }
 for(const width of [1920,1280,768,360]){await page.setViewportSize({width,height:900});await open('all');assert.equal(await dialog.locator('[data-benchmark-id]').count(),8);const dims=await dialog.evaluate(n=>({left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right,width:innerWidth}));assert.ok(dims.left>=-1&&dims.right<=dims.width+1);await snap('library-'+width);await close();}
 }finally{const report={records,screens,errors};await writeFile(path.join(dir,'browser-evidence.json'),JSON.stringify(report,null,2));console.log('PROFESSIONAL_BENCHMARK_EVIDENCE '+JSON.stringify(report));await close().catch(()=>{});await page.setViewportSize({width:1500,height:1050});}
}
