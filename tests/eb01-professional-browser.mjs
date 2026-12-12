import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {renderProfessionalSheet} from './fixtures/eb01-professional-sheet.mjs';
const dir=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.eb01-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');
 await enableAdvancedWorkspace(page);
 await page.locator('[data-module="Reports"]').click();
 const summary=page.locator('[data-validation-summary]');await summary.waitFor();
 const previous=Number(await summary.getAttribute('data-validation-run'));
 await page.locator('#rep-run-validation').click();
 await page.waitForFunction(old=>Number(document.querySelector('[data-validation-summary]')?.dataset.validationRun)>old,previous,{timeout:60000});
 const pending=page.waitForEvent('download');await page.locator('#rep-dl-json').click();const d=await pending;
 const filename=path.join(dir,'EB01-actual-report.json');await d.saveAs(filename);
 const exported=JSON.parse(await readFile(filename,'utf8')),cases=exported.benchmarkReport.cases.filter(c=>/^SB-0[1-6]$/.test(c.id));assert.equal(cases.length,6);
 console.log('EB01_ACTUAL '+JSON.stringify({summary:exported.summary,cases:cases.map(c=>({id:c.id,passed:c.passed,matched:c.passedCount,total:c.totalCount,rows:c.rows.map(r=>({key:r.key,actual:r.actual,expected:r.expected,passed:r.passed}))}))}));
 for(const c of cases){
  const detail=page.locator('[data-benchmark-detail="'+c.id+'"]');if(!await detail.evaluate(n=>n.open))await detail.locator(':scope > summary').click();
  const input=detail.locator('details').filter({hasText:'Declared benchmark geometry and inputs'});await input.locator('summary').click();
  // Capture real Reports input record and the actual results table, not an invented solver image.
  const inputShot=await input.locator('summary').screenshot(),resultShot=await detail.locator('table').screenshot();
  await writeFile(path.join(dir,c.id+'-input.png'),inputShot);await writeFile(path.join(dir,c.id+'-results.png'),resultShot);
  const print=await context.newPage();await print.setContent(renderProfessionalSheet(c,exported.benchmarkReport,{inputShot,resultShot,revision:process.env.GITHUB_SHA??'local checkout'}));
  await print.pdf({path:path.join(dir,c.id+'-R00.pdf'),format:'A4',landscape:true,printBackground:true,margin:{top:'10mm',bottom:'10mm',left:'10mm',right:'10mm'}});
  await print.close();await detail.locator(':scope > summary').click();
 }
 assert.ok(cases.every(c=>c.passed),'physical differences remain visible in exported results');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
