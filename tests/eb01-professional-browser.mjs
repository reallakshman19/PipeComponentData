import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace,openBenchmarkReports} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {professionalPressureCases,pressureComparison} from '../src/validation/professionalPressureReferences.js';
import {professionalComponentCases,componentComparison} from '../src/validation/professionalComponentReferences.js';
import {professionalSupportCases,supportComparison} from '../src/validation/professionalSupportReferences.js';
import {professionalThermalCases} from '../src/validation/professionalThermalReferences.js';
import {runFundamentalLiveFalsifiers,runSB02Transitions} from './fixtures/eb02-live-extensions.mjs';
import {professionalStaticCases} from '../src/validation/professionalStaticReferences.js';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {capturePairedEvidence} from './fixtures/eb01-paired-evidence.mjs';
import {runSB01LiveFalsifiers} from './fixtures/sb01-live-falsifiers.mjs';
const dir=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.eb01-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');
 await enableAdvancedWorkspace(page);
 const summary=await openBenchmarkReports(page);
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
   if(c===cases[0]){
    const runId=Number(await summary.getAttribute('data-validation-run'));
    await page.locator('#rep-run-validation').click();
    await page.waitForFunction(old=>Number(document.querySelector('[data-validation-summary]')?.dataset.validationRun)>old,runId);
    assert.equal(await detail.evaluate(n=>n.open),true);
    assert.equal(await input.evaluate(n=>n.open),true);
   }
  // Capture real Reports input record and the actual results table, not an invented solver image.
  const inputShot=await input.screenshot(),resultShot=await detail.locator('table').screenshot();
  await writeFile(path.join(dir,c.id+'-input.png'),inputShot);await writeFile(path.join(dir,c.id+'-results.png'),resultShot);
  // Reports assertions are supplemental evidence, not a substitute for matched UI stages.
  await detail.locator(':scope > summary').click();
 }
 assert.ok(cases.every(c=>c.passed),'physical differences remain visible in exported results');
 // Capture the actual editable Network model and worker result, separately from Reports.
 const editorEvidence=[];
 for(const b of [...professionalStaticCases,...professionalThermalCases,...professionalSupportCases,...professionalComponentCases,...professionalPressureCases]){
  await page.locator('[data-module="3D Stress & Network"]').click();
  const file=page.locator('[data-portable-file]');await file.waitFor({state:'attached'});
  const project=benchmarkProject(b);
  await writeFile(path.join(dir,b.id+'-project.engineering.json'),JSON.stringify(project,null,2));
  await file.setInputFiles({name:b.id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  await page.waitForFunction(id=>document.querySelector('#n3d-source')?.value==='editableRoute'&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false'&&document.querySelector('[data-portable-name]')?.value==='Independent '+id,b.id,{timeout:60000});
  const paired=await capturePairedEvidence(page,b,dir);
  const drawing=page.locator('#n3d-svg');await drawing.waitFor({state:'visible'});
  await drawing.screenshot({path:path.join(dir,b.id+'-editor-geometry.png')});
  await page.screenshot({path:path.join(dir,b.id+'-editor.png')});
  const record=page.locator('details[data-record-workspace="NETWORK_3D"]');await record.waitFor({state:'attached'});
  if(!await record.evaluate(n=>n.open))await record.locator('summary').click();
  const dl=page.waitForEvent('download',{timeout:30000});await record.locator('[data-engineering-export="json"]').click();const result=await dl;
  const filename=path.join(dir,b.id+'-editor-result.json');await result.saveAs(filename);
  const actual=JSON.parse(await readFile(filename,'utf8'));assert.equal(actual.sourceId,'IR-'+b.id);assert.equal(actual.selectedCaseId,'BENCH');
  const frame=actual.result.results.cases.BENCH.frame;
  const assertions=[...b.checks,...b.reactions.flatMap(({id,vec})=>vec.map((expected,i)=>({key:id+' reaction '+i,path:'results.nodeResults.'+id+'.reaction.'+i,expected,absTol:1e-4,relTol:1e-6})))];
  const rows=/^SB-2[1-4]/.test(b.id)?pressureComparison(b,actual.result):/^SB-(1[7-9]|20)/.test(b.id)?componentComparison(b,frame):/^SB-1[2-6]/.test(b.id)?supportComparison(b,frame):assertions.map(a=>{const value=a.path.split('.').reduce((v,k)=>v?.[k],frame);return {key:a.key,expected:a.expected,actual:value,passed:Number.isFinite(value)&&Math.abs(value-a.expected)<=Math.max(a.absTol??1e-6,Math.abs(a.expected)*(a.relTol??1e-6))};});
  await record.locator('summary').screenshot({path:path.join(dir,b.id+'-editor-result-heading.png')});
  editorEvidence.push({id:b.id,sourceId:actual.sourceId,revision:actual.projectRevision,caseId:actual.selectedCaseId,paired,rows});
  await writeFile(path.join(dir,'EB01-editor-evidence.json'),JSON.stringify(editorEvidence,null,2));
  console.log('EB01_EDITOR '+JSON.stringify({id:b.id,matched:rows.filter(r=>r.passed).length,total:rows.length}));
  if(b.id==='SB-01'){
   const live=await runSB01LiveFalsifiers(page,project,actual,dir);
   console.log('SB01_LIVE '+JSON.stringify(live));
  }else if(/^SB-0[2-6]$/.test(b.id)){
   const live=await runFundamentalLiveFalsifiers(page,b,project,actual,dir);console.log(b.id+'_LIVE '+JSON.stringify(live));
  }
  if(b.id==='SB-02'){const transitions=await runSB02Transitions(page,professionalStaticCases[0],b,dir);console.log('SB02_TRANSITIONS '+JSON.stringify(transitions));}
 }

}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
