import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import path from 'node:path';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.rack-network-browser');
await mkdir(work,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),errors=[];
const base='http://127.0.0.1:'+port+'/pipetools/index.html';
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'?fresh=1');await enableAdvancedWorkspace(page);
 await page.evaluate(async()=>{
  const {fixture}=await import('/tests/e7-rack-fixture.mjs'),{createInitialSectionDesignerState}=await import('/pipetools/js/sectionDesigner/state.js'),{saveSessionState}=await import('/pipetools/js/storage/hudStateStore.js'),{engineeringSnapshot}=await import('/pipetools/js/storage/engineeringSession.js');
  const sd={...createInitialSectionDesignerState(),...fixture()};
  const network3d={sourceMode:'sectionLine',rackInputMode:'linked',sourceRackCaseId:'BASE',solverId:'physical-flexibility-cases',executionMode:'foreground',flexibilityTab:'Results'};
  saveSessionState({activeModule:'3D Stress & Network',component:'PIPE',engineering:engineeringSnapshot({sectionDesigner:sd,network3d})});
 });
 await page.goto(base);await page.locator('[data-module="3D Stress & Network"]').click();
 await page.locator('#n3d-source').selectOption('sectionLine');await page.locator('#n3d-solver').selectOption('physical-flexibility-cases');
 await page.locator('[data-flex-tab="Results"]').click();
 const panel=page.locator('[data-network-rack-panel]'),button=panel.locator('[data-network-rack-calculate]');
 await button.click();await panel.locator('[data-rack-shared-results]').waitFor({state:'visible',timeout:60000});
 async function exported(name){const [d]=await Promise.all([page.waitForEvent('download'),page.locator('[data-rack-shared-export="json"]').click()]);const dest=path.join(work,name);await d.saveAs(dest);return JSON.parse(await readFile(dest,'utf8'));}
 const first=await exported('E7-R3-rack-physical.json');assert.equal(first.signConvention,'PIPE_ON_RACK');assert.equal(first.rows.length,15);assert.equal(first.extrema.length,5);assert.ok(first.rows.some(r=>r.caseId==='UP'&&r.forceN[2]>0));
 await page.locator('#n3d-solver').selectOption('piping-load-cases');await page.locator('[data-network-rack-panel] [data-rack-shared-results]').waitFor({state:'visible'});const second=await exported('E7-R3-rack-reference-view.json');assert.deepEqual(second.rows,first.rows);assert.equal(second.methodId,first.methodId);
 await page.locator('[data-network-rack-clear]').click();await page.locator('[data-rack-shared-results]').waitFor({state:'detached'});assert.equal(await page.locator('[data-rack-shared-export]').count(),0);
 await page.locator('#n3d-execution').selectOption('worker');await page.locator('[data-network-rack-calculate]').click();await page.locator('[data-rack-shared-results]').waitFor({state:'visible',timeout:60000});const third=await exported('E7-R3-rack-worker.json');assert.deepEqual(third.rows,first.rows);
 await page.locator('#n3d-source').selectOption('orthogonal3d');await page.locator('[data-network-rack-panel]').waitFor({state:'detached'});
 await page.locator('#n3d-source').selectOption('sectionLine');await page.locator('[data-network-rack-panel]').waitFor();assert.equal(await page.locator('[data-rack-shared-results]').count(),0);
 await page.locator('#n3d-solver').selectOption('physical-flexibility-cases');await page.locator('[data-flex-tab="Results"]').click();await page.locator('[data-network-rack-calculate]').click();await page.locator('#network-rack-svg').waitFor({state:'visible',timeout:60000});
 const controls=page.locator('[data-rack-owner-controls]');await controls.locator('summary').click();assert.equal(await controls.locator('[data-rack-static-method]').inputValue(),'physical-flexibility-cases');
 await controls.locator('[data-rack-case-add]').click();await page.locator('[data-rack-shared-results]').waitFor({state:'detached'});assert.equal(await page.locator('[data-rack-shared-export]').count(),0);assert.equal(await page.locator('[data-rack-owner-controls] [data-rack-case-row]').count(),3);
 await page.locator('[data-module="Section Designer"]').click();await page.locator('[data-sd-open-network]').click();try{await page.locator('[data-network-rack-panel]').waitFor({state:'visible'});}catch(e){console.error('E7_R3_HANDOFF_FAILURE',JSON.stringify(await page.evaluate(()=>({source:document.querySelector('#n3d-source')?.value??null,solver:document.querySelector('#n3d-solver')?.value??null,rackMode:document.querySelector('#n3d-rack-input-mode')?.value??null,selectedTabs:[...document.querySelectorAll('[data-flex-tab]')].map(x=>({id:x.dataset.flexTab,pressed:x.getAttribute('aria-pressed'),selected:x.getAttribute('aria-selected'),classes:x.className})),panelCount:document.querySelectorAll('[data-network-rack-panel]').length,bodyText:document.body.innerText.slice(0,6000)}))),JSON.stringify(errors));throw e;}assert.equal(await page.locator('[data-rack-owner-controls] [data-rack-case-row]').count(),3);
 assert.deepEqual(errors,[]);console.log('E7_R3_BROWSER PASS 15 groups; physical/reference view parity; worker parity; clear and source invalidation');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
