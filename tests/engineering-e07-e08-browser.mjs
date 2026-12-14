import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {benchmarks,benchmarkProject,anchoredSpans} from './fixtures/static-engineering-benchmarks.mjs';
import {near,assertBenchmark} from './fixtures/static-benchmark-assertions.mjs';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.e07-browser');await mkdir(work,{recursive:true});
const {server,port}=await startStaticServer(),base='http://127.0.0.1:'+port+'/pipetools/index.html',browser=await chromium.launch({headless:true}),report=[],errors=[];
async function record(page,label,workspace){const selector='details[data-n3-section="engineering-record"][data-record-workspace'+(workspace?'="'+workspace+'"':'')+']',panel=page.locator(selector);await panel.waitFor({state:'visible',timeout:60000});if(!await panel.evaluate(n=>n.open))await panel.locator('summary').click();try{const [d]=await Promise.all([page.waitForEvent('download',{timeout:30000}),panel.locator('[data-engineering-export="json"]').click()]);const p=path.join(work,label+'.json');await d.saveAs(p);return JSON.parse(await readFile(p,'utf8'));}catch(e){console.error('E07 EXPORT DIAGNOSTIC '+JSON.stringify(await page.evaluate(()=>({active:document.querySelector('[data-bundle-active]')?.dataset.bundleActive,workspace:document.querySelector('[data-shared-workspace]')?.dataset.sharedWorkspace,record:document.querySelector('[data-record-workspace]')?.dataset.recordWorkspace,status:document.querySelector('[data-engineering-export-status]')?.textContent,href:document.querySelector('[data-engineering-export="json"]')?.getAttribute('href'),open:document.querySelector('[data-record-workspace]')?.open}))));throw e;}}
async function compactJourney(page,reference,workspace,viewport){
 const panel=page.locator('details[data-record-workspace="'+workspace+'"]');
 await panel.locator('[data-record-table]').selectOption('reactions');await panel.locator('[data-record-case]').selectOption(reference.selectedCaseId);
 await panel.locator('[data-record-page-size]').selectOption('25');await panel.locator('[data-record-search]').fill('UNMATCHABLE_TEST_OWNER_987');
 assert.equal(await panel.locator('[data-record-rows] tbody tr').count(),0);await panel.locator('[data-record-search]').fill('');assert.ok(await panel.locator('[data-record-rows] tbody tr').count()<=25);
 await panel.locator('[data-engineering-archive-delivery]').selectOption('download');
 const prefix='S2-compact-'+workspace+'-'+viewport,archivePath=path.join(work,prefix+'.pcalc'),expandedPath=path.join(work,prefix+'.json');
 const [archive]=await Promise.all([page.waitForEvent('download',{timeout:60000}),panel.locator('[data-engineering-compact]').click()]);await archive.saveAs(archivePath);
 const file=panel.locator('[data-engineering-compact-open]');await file.setInputFiles(archivePath);await panel.locator('[data-engineering-compact-expand]').waitFor({state:'visible',timeout:60000});
 assert.match(await panel.locator('[data-engineering-compact-status]').textContent(),/current model unchanged/);
 const [expanded]=await Promise.all([page.waitForEvent('download',{timeout:60000}),panel.locator('[data-engineering-compact-expand]').click()]);await expanded.saveAs(expandedPath);
 assert.deepEqual(JSON.parse(await readFile(expandedPath,'utf8')),reference);assert.equal(await panel.getAttribute('data-record-revision'),String(reference.projectRevision));
 const content=await readFile(archivePath,'utf8'),lines=content.trimEnd().split('\n');await file.setInputFiles({name:'truncated.pcalc',mimeType:'application/octet-stream',buffer:Buffer.from(lines.slice(0,-1).join('\n'))});
 await page.waitForFunction(w=>document.querySelector('[data-record-workspace="'+w+'"] [data-engineering-compact-status]')?.textContent.includes('Incomplete'),workspace,{timeout:30000});assert.equal(await panel.locator('[data-engineering-compact-expand]').isVisible(),false);
 console.log('S2_COMPACT_UI '+JSON.stringify({workspace,viewport,actions:['filtered paging','real download','reopen and expand exact v1','truncated file rejection'],bytes:Buffer.byteLength(content),status:'PASS'}));
}
async function check(page,b,workspace,viewport){const r=await record(page,b.id+'-'+workspace+'-'+viewport,workspace);assert.equal(r.workspace,workspace);assert.equal(r.sourceId,'IR-'+b.id);assert.equal(r.projectRevision,0);assert.equal(r.selectedCaseId,'BENCH');assertBenchmark(b,r.result.results.cases.BENCH.frame);assert.ok(r.outputs.massCases.BENCH);report.push({benchmark:b.id,workspace,viewport,revision:r.projectRevision,status:'PASS'});console.log('E07 APP '+JSON.stringify(report.at(-1)));if(b.id==='B1')await compactJourney(page,r,workspace,viewport);return r;}
async function navigate(page,name){await page.locator('[data-module="'+name+'"]').click();}
async function validateReportsButton(page,viewport){
 await navigate(page,'Reports');const summary=page.locator('[data-validation-summary]');
 await summary.waitFor({state:'attached',timeout:60000});
 const previous=Number(await summary.getAttribute('data-validation-run'));
 await page.locator('#rep-run-validation').click();
 await page.waitForFunction(old=>Number(document.querySelector('[data-validation-summary]')?.dataset.validationRun)>old,previous,{timeout:60000});
 assert.equal(await summary.getAttribute('data-validation-status'),'PASSED');
 assert.match(await summary.textContent(),/18 physical configurations.*540\/540 signed reaction checks/);
 const detail=page.locator('[data-benchmark-detail="B10"]');await detail.locator(':scope > summary').click();
 assert.match(await detail.textContent(),/Closed-end pressure thrust/);
 assert.equal(await detail.locator('[data-benchmark-assertion="SIGNED_REACTION"]').count(),18);
 const pending=page.waitForEvent('download',{timeout:30000});await page.locator('#rep-dl-json').click();const d=await pending,p=path.join(work,'S06-validation-'+viewport+'.json');await d.saveAs(p);
 const exported=JSON.parse(await readFile(p,'utf8'));assert.equal(exported.benchmarkReport.status,'PASSED');assert.equal(exported.benchmarkReport.runId,Number(await summary.getAttribute('data-validation-run')));
 assert.deepEqual(exported.summary.signed,{passed:540,total:540});assert.equal(exported.summary.physical,18);assert.equal(exported.benchmarkReport.cases.length,22);
 const physical=exported.benchmarkReport.cases.filter(c=>c.scope==='PHYSICAL_STATIC');assert.ok(physical.every(c=>c.inputs?.geometry?.segments?.length&&c.rows.every(r=>r.passed)));
 console.log('S06 VALIDATION BUTTON '+JSON.stringify({viewport,runId:exported.benchmarkReport.runId,...exported.summary,status:'PASS'}));
}

try{for(const viewport of [{width:1440,height:1000},{width:412,height:915}]){
 const ctx=await browser.newContext({viewport,acceptDownloads:true,isMobile:viewport.width<500,hasTouch:viewport.width<500});const page=await ctx.newPage();page.on('pageerror',e=>{errors.push(e.message);console.error('E07 PAGEERROR '+e.stack);});
 try{
 await page.goto(base+'?fresh=1');await enableAdvancedWorkspace(page);
 await validateReportsButton(page,viewport.width);
 for(const b of benchmarks){
  await navigate(page,'3D Stress & Network');const file=page.locator('[data-portable-file]');await file.waitFor({state:'attached'});await file.setInputFiles({name:b.id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(benchmarkProject(b)))});
  await page.waitForFunction(id=>document.querySelector('#n3d-source')?.value==='editableRoute'&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false'&&document.querySelector('[data-portable-name]')?.value==='Independent '+id,b.id,{timeout:60000});
  await check(page,b,'NETWORK_3D',viewport.width);
  if(b.id==='B1'){const panel=page.locator('details[data-n3-section="support-engineering"]');if(!await panel.evaluate(n=>n.open))await panel.locator('summary').click();await panel.locator('[data-spring-node]').selectOption(JSON.stringify(['B','z']));await panel.locator('[data-spring-cold]').selectOption('COLD');await panel.locator('[data-spring-hot]').selectOption('HOT');await panel.locator('[data-spring-rates]').fill('25,100,400');await panel.locator('[data-spring-target]').fill('500');await panel.locator('[data-spring-limit]').fill('25');await panel.locator('[data-spring-resolve]').click();await panel.locator('[data-spring-candidates] tbody tr').first().waitFor({state:'visible',timeout:30000});assert.equal(await panel.locator('[data-spring-candidates] tbody tr').count(),3);assert.match(await panel.locator('[data-spring-candidates]').textContent(),/CALCULATED/);console.log('E07 SPRING '+viewport.width+' PASS');}
  await navigate(page,'Section Designer');await page.locator('[data-sd-center-tab="sharedProject"]').click();await page.locator('[data-shared-pending="false"][data-shared-execution="worker"]').waitFor({timeout:60000});assert.equal(await page.locator('[data-shared-reused]').getAttribute('data-shared-reused'),'true');await check(page,b,'RACK_SHARED_PROJECT',viewport.width);
  await navigate(page,'2D Bundle Calc');for(const [tab,workspace] of [['simp','STANDALONE_SHARED_PROJECT'],['screening2d','LINKED_SHARED_PROJECT']]){await page.locator('[data-bundle-nav="'+tab+'"]').click();await page.locator('[data-bundle-active="'+tab+'"]').waitFor();const control=page.locator('[data-bundle-shared-review]');if((await control.textContent()).includes('Review shared'))await control.click();await page.locator('[data-shared-workspace="'+workspace+'"][data-shared-pending="false"][data-shared-execution="worker"]').waitFor({timeout:60000});await check(page,b,workspace,viewport.width);}

  if(b.id==='B1'){
   await navigate(page,'3D Stress & Network');await page.locator('[data-static-pending="false"]').waitFor({timeout:60000});
   const boundary=page.locator('details[data-n3-section="boundaries"]');if(!await boundary.evaluate(n=>n.open))await boundary.locator('summary').click();
   const oldNode=await boundary.locator('[data-n3-boundary-node]').elementHandle();await boundary.locator('[data-n3-boundary-node]').selectOption('B');await page.waitForFunction(n=>!n.isConnected,oldNode,{timeout:30000});await oldNode.dispose();await page.waitForFunction(()=>document.querySelector('[data-n3-boundary-node]')?.value==='B');
   const oldCase=await boundary.locator('[data-n3-boundary-case]').elementHandle();await boundary.locator('[data-n3-boundary-case]').selectOption('BENCH');await page.waitForFunction(n=>!n.isConnected,oldCase,{timeout:30000});await oldCase.dispose();await page.waitForFunction(()=>document.querySelector('[data-n3-boundary-node]')?.value==='B'&&document.querySelector('[data-n3-boundary-case]')?.value==='BENCH'&&document.querySelector('[data-n3-load="x"]')?.value==='1000',null,{timeout:30000});
   const x=boundary.locator('[data-n3-load="x"]');assert.equal(await x.inputValue(),'1000');
   const panel=page.locator('details[data-record-workspace="NETWORK_3D"]');if(!await panel.evaluate(n=>n.open))await panel.locator('summary').click();
   const revision=Number(await panel.getAttribute('data-record-revision'));assert.ok(await panel.evaluate(n=>n.open));
   await x.fill('0');await x.press('Tab');
   await page.waitForFunction(rev=>{const status=document.querySelector('[data-static-execution]'),p=document.querySelector('[data-record-workspace="NETWORK_3D"]');return status?.dataset.staticPending==='false'&&Number(status.dataset.staticProjectRevision)>rev&&p&&Number(p.dataset.recordRevision)>rev&&document.querySelector('[data-n3-load="x"]')?.value==='0';},revision,{timeout:60000});
   assert.equal(await panel.evaluate(n=>n.open),true,'open engineering record survives pending calculation');console.log('E09 DISCLOSURE '+viewport.width+' OPEN PASS');
   const changed=await record(page,'E07-case-edit-'+viewport.width);assert.ok(changed.projectRevision>0);near(changed.result.results.cases.BENCH.frame.results.nodeResults.A.reaction[0],0,'edited x');near(changed.result.results.cases.BENCH.frame.results.nodeResults.A.reaction[1],-2000,'untouched y');assert.equal(changed.result.results.cases.COLD.effectiveSettings.nodeOverrides.B.loads.z,-1000);console.log('E07 CASE EDIT '+viewport.width+' PASS');
   // Closing a result is deliberate. Change load again, and verify the new revision does not reopen it.
   await panel.locator('summary').click();assert.equal(await panel.evaluate(n=>n.open),false);const editedRev=changed.projectRevision;
   await x.fill('1000');await x.press('Tab');await page.waitForFunction(rev=>{const p=document.querySelector('[data-record-workspace="NETWORK_3D"]'),s=document.querySelector('[data-static-execution]');return s?.dataset.staticPending==='false'&&p&&Number(p.dataset.recordRevision)>rev;},editedRev,{timeout:60000});
   assert.equal(await panel.evaluate(n=>n.open),false,'explicit close survives recalculation');console.log('E09 DISCLOSURE '+viewport.width+' CLOSED PASS');
   await panel.locator('summary').click();await navigate(page,'Section Designer');await page.locator('[data-sd-center-tab="sharedProject"]').click();await page.locator('[data-record-workspace="RACK_SHARED_PROJECT"]').waitFor();const rack=page.locator('[data-record-workspace="RACK_SHARED_PROJECT"]');if(await rack.evaluate(n=>n.open))await rack.locator('summary').click();await navigate(page,'3D Stress & Network');await panel.waitFor();assert.equal(await panel.evaluate(n=>n.open),true,'Rack close must not change Network disclosure');console.log('E09 DISCLOSURE '+viewport.width+' ISOLATION PASS');
  }
 }
 // Direct actual worker cancellation/obsolete result test, using a real large model.
 const small=benchmarkProject(benchmarks[0]),large=anchoredSpans(1000);
 const w=await page.evaluate(async({small,large})=>{const {createBackgroundSolveCache}=await import('/pipetools/js/network3d/backgroundSolveCache.js'),{createStaticSolveCache}=await import('/pipetools/js/network3d/solveCache.js'),{createDefaultEngine}=await import('/src/engine/index.js');const cache=createBackgroundSolveCache(createStaticSolveCache(createDefaultEngine().runSolver)),owner={},hits=[],p={geometry:small.geometry,settings:small.settings.candidateNetwork.frameSettings};
 cache.run(owner,'spatial-frame-3d',large,[],()=>hits.push('obsolete'));
 const latest=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker timeout')),60000);const notify=()=>{const r=cache.run(owner,'spatial-frame-3d',p,[],notify);if(!r.pending){clearTimeout(timer);hits.push('latest');resolve(r);}};cache.run(owner,'spatial-frame-3d',p,[],notify);});
 cache.run(owner,'spatial-frame-3d',large,[],()=>hits.push('cancelled'));cache.cancelPending(owner);
 const again=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('worker timeout')),60000);const notify=()=>{const r=cache.run(owner,'spatial-frame-3d',p,[],notify);if(!r.pending){clearTimeout(timer);resolve(r);}};const immediate=cache.run(owner,'spatial-frame-3d',p,[],notify);if(!immediate.pending){clearTimeout(timer);resolve(immediate);}});cache.dispose(owner);return {hits,execution:latest.execution,force:latest.result.results.nodeResults.A.reaction[0],again:again.result.results.nodeResults.A.reaction[0]};},{small,large});assert.deepEqual(w.hits,['latest']);assert.equal(w.execution,'worker');near(w.force,-1000,'latest');near(w.again,-1000,'restart');console.log('E08 WORKER '+JSON.stringify({viewport:viewport.width,...w}));
 
 if(viewport.width===1440){
  const catalog=await page.evaluate(async geometry=>{
   const {networkCatalogRows,networkCatalogState,retryNetworkCatalog}=await import('/pipetools/js/network3d/networkCatalog.js'),state={dbIndex:await (await fetch('/pipetools/data/db-index.json')).json(),network3d:{selectedComponentId:'P'}};
   const load=()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('catalog load timeout')),60000);const tick=()=>{const rows=networkCatalogRows(state,geometry,tick),s=networkCatalogState(state);if(s.length&&s.every(x=>!x.loading)){clearTimeout(timer);resolve({rows,s});}};tick();});
   const a=await load();state.network3d.selectedComponentId='V';const b=await load();retryNetworkCatalog(state,true);const c=await load();
   return {families:c.s.map(x=>x.family),issues:c.s.flatMap(x=>x.issues),counts:c.s.map(x=>[x.family,c.rows.filter(r=>String(r.id).startsWith(x.family+'|')).length]),same:a.rows.length===b.rows.length&&a.rows.every((r,i)=>r===b.rows[i]),before:a.rows.length,after:c.rows.length};
  },{...benchmarks[5].geometry,segments:[...benchmarks[5].geometry.segments,{id:'OLET-CATALOG',type:'OLET'}]});
  assert.deepEqual(catalog.families,['FITTING','FLANGE','OLET','PIPE','REDUCER','VALVE']);assert.deepEqual(catalog.issues,[]);assert.equal(catalog.same,true);assert.ok(catalog.counts.every(([,n])=>n>0));assert.equal(catalog.before,catalog.after);console.log('E08 CATALOG '+JSON.stringify(catalog));
 }

 }finally{await ctx.close();}
}assert.equal(report.length,48);assert.deepEqual(errors,[]);}finally{await writeFile(path.join(work,'E07-E08-browser.json'),JSON.stringify({report,errors},null,2));await browser.close();await new Promise(resolve=>server.close(resolve));}
