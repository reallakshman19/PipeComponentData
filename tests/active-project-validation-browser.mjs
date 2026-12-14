import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.active-project-browser');await mkdir(work,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),evidence=[];
const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.max(1e-3,Math.abs(b)*1e-7),label+': '+a+' != '+b);
async function exercise(page,width){
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const nav=name=>page.locator('[data-module="'+name+'"]').click();
 const open=async name=>{const panel=page.locator('details[data-n3-section="'+name+'"]');await panel.waitFor({state:'attached'});if(!await panel.evaluate(el=>el.open))await panel.locator(':scope > summary').click();};
 const change=async(selector,value)=>{const el=page.locator(selector);await el.waitFor({state:'attached'});const tag=await el.evaluate(n=>n.tagName);const h=await el.elementHandle();try{
   if(tag==='SELECT')await el.selectOption(String(value));else{await el.fill(String(value));await el.dispatchEvent('change');}
   if(selector==='#n3d-source'){
    // Stable control is intentional. Wait for authoritative rendered state, not a DOM detach.
    await page.waitForFunction(v=>{const n=document.querySelector('#n3d-source');return n?.value===v&&n.dataset.renderedSource===v&&!!document.querySelector('#n3d-copy-route');},String(value),{timeout:30000});
    assert.equal(await h.evaluate(n=>n.isConnected),true);
   }else await page.waitForFunction(n=>!n.isConnected,h,{timeout:30000});
  }finally{await h.dispose();}};
 const click=async(selector,next)=>{await page.locator(selector).click();if(next)await page.locator(next).waitFor({state:'attached',timeout:60000});};
 const field=(id,k)=>'[data-route-node="'+id+'"] [data-route-node-field="'+k+'"]';
 const member=(id,k)=>'[data-route-member="'+id+'"] [data-route-member-field="'+k+'"]';
 async function validation(label){
  await nav('Reports');const unlock=page.locator('#rep-unlock-benchmarks');if(await unlock.isVisible()){await unlock.click();const access=page.locator('[data-benchmark-access]');await access.locator('input[type=password]').fill('PSV');await access.locator('button[type=submit]').click();}const previous=Number(await page.locator('[data-validation-summary]').getAttribute('data-validation-run'));await click('#rep-run-validation');
  await page.waitForFunction(old=>Number(document.querySelector('[data-active-project-validation]')?.dataset.projectValidationRun)>old,previous,{timeout:60000});
  const pending=page.waitForEvent('download',{timeout:30000});await click('#rep-dl-json');const d=await pending,p=path.join(work,'active-'+width+'-'+label+'.json');await d.saveAs(p);const a=JSON.parse(await readFile(p,'utf8'));
  assert.equal(a.activeProjectStale,false);assert.deepEqual(a.summary.signed,{passed:540,total:540});assert.equal(a.activeProjectValidation.workspaces.length,3);assert.ok(a.activeProjectValidation.workspaces.every(w=>w.rows.length===12));
  return a.activeProjectValidation;
 }
 function compare(label,report,rate,x=1000,caseId='BASE'){
  const mass=rate*2,Rz=1000+mass*10,My=-2000000-mass*10000;
  for(const w of report.workspaces){assert.equal(w.caseId,caseId,label+' '+w.workspace+' selected case');assert.ok(w.sourceKind==='AUTHORED_RACK_ROUTE'||w.sourceKind==='LINKED_RACK');const r=w.reactions.A1.reaction;near(r[0],-x,label+' '+w.workspace+' Fx');near(r[2],Rz,label+' '+w.workspace+' Fz');near(r[4],My,label+' '+w.workspace+' My');near(w.rows.find(r=>r.id==='MASS').values.appliedKg,mass,label+' mass');assert.equal(w.rows.find(r=>r.id==='EQUILIBRIUM').status,'PASS');}
  const record={width,label,workspaces:report.workspaces.map(w=>({workspace:w.workspace,caseId:w.caseId,revision:w.revision,reaction:w.reactions.A1.reaction,massKg:w.rows.find(r=>r.id==='MASS').values.appliedKg,catalog:w.rows.find(r=>r.id==='CATALOG').values.authority})),status:'PASS'};evidence.push(record);console.log('S06B ACTUAL PROJECT '+JSON.stringify(record));
 }
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await nav('3D Stress & Network');await change('#n3d-source','orthogonal3d');await change('#n3d-solver','spatial-frame-3d');try{await click('#n3d-copy-route','[data-route-node="A1"]');}catch(e){console.error('R03_ROUTE_COPY_FAILURE',JSON.stringify(await page.evaluate(()=>({source:document.querySelector('#n3d-source')?.value,solver:document.querySelector('#n3d-solver')?.value,nodes:[...document.querySelectorAll('[data-route-node]')].map(n=>n.dataset.routeNode),body:document.body.innerText.slice(0,5000)}))),JSON.stringify(errors));throw e;}
 // Author through ordinary controls, not a benchmark JSON import.
 await click('[data-route-remove-node="A2"]');await page.locator('[data-route-node="A2"]').waitFor({state:'detached'});
 await click('[data-route-remove-node="E2"]');await page.locator('[data-route-node="E2"]').waitFor({state:'detached'});
 await change(field('E1','x'),2000);await change(field('A1','rackGroup'),'BENT1');
 const source=await page.evaluate(async()=>{const {loadComponentRows}=await import('/pipetools/js/loaders/componentLoader.js'),dbIndex=await (await fetch('/pipetools/data/db-index.json')).json(),result=await loadComponentRows('PIPE',{root:'..',dbIndex}),value=v=>v&&typeof v==='object'?v.value:v;const rows=result.rows.filter(r=>Number.isFinite(value(r.odMm))&&Number.isFinite(value(r.wallMm))&&Number.isFinite(value(r.weightKgPerM??r.weights?.weightKgPerM))&&((r.weightKgPerM??r.weights?.weightKgPerM)?.basis==='SOURCE_VALUE'||r.valueBasis?.weightKgPerM==='SOURCE_VALUE'));const r=rows.find(r=>value(r.odMm)===219.1&&value(r.wallMm)===8.18)??rows[0];if(!r)throw Error('No exact source-backed pipe row');return {id:r.id,od:value(r.odMm),wall:value(r.wallMm),rate:value(r.weightKgPerM??r.weights?.weightKgPerM)};});
 await change(member('SEG-1','diameter'),source.od);await change(member('SEG-1','thickness'),source.wall);
 await open('components');await page.waitForFunction(id=>[...document.querySelectorAll('#n3-catalog-rows option')].some(o=>o.value===id),source.id,{timeout:60000});
 await change('[data-n3-component="catalogRowId"]',source.id);await open('components');await change('[data-n3-component="modulusMPa"]',200000);await open('components');await change('[data-n3-component="thermalStrain"]',0);await open('components');await change('[data-n3-component="fluidDensityKgM3"]',0);
 await open('engineering-settings');await change('[data-n3-frame="insulationMm"]',0);await open('engineering-settings');await change('[data-n3-accel="2"]',-10000);
 await open('boundaries');await change('[data-n3-boundary-node]','E1');await open('boundaries');await change('[data-n3-load="x"]',1000);await open('boundaries');await change('[data-n3-load="z"]',-1000);
 await click('#n3d-adopt-rack','[data-rack-physical-owner]');
 const a=await validation('adopt');compare('adopt exact catalog and physical input',a,source.rate);
 await nav('3D Stress & Network');await open('components');await change('[data-n3-component="massKg"]',0);
 await nav('Reports');assert.equal(await page.locator('[data-active-project-validation]').getAttribute('data-project-validation-stale'),'true');
 compare('explicit zero mass',await validation('zero-mass'),0);
 await nav('3D Stress & Network');await open('components');await change('[data-n3-component="massKg"]','');
 compare('clear override restores source',await validation('clear-mass'),source.rate);
 await nav('3D Stress & Network');await click('[data-rack-catalog-live]');await page.waitForFunction(id=>document.querySelector('[data-rack-physical-owner]')?.textContent.includes('Live source')&&[...document.querySelectorAll('#n3-catalog-rows option')].some(o=>o.value===id),source.id,{timeout:60000});
 const live=await validation('live');compare('live source refresh',live,source.rate);assert.ok(live.workspaces.every(w=>w.rows.find(r=>r.id==='CATALOG').values.authority==='LIVE'));
 await nav('3D Stress & Network');await click('[data-rack-catalog-freeze]');await page.waitForFunction(()=>document.querySelector('[data-rack-physical-owner]')?.textContent.includes('Frozen snapshot'));
 const frozen=await validation('freeze');compare('freeze current source',frozen,source.rate);assert.ok(frozen.workspaces.every(w=>w.rows.find(r=>r.id==='CATALOG').values.authority==='FROZEN'));
 await nav('3D Stress & Network');await open('boundaries');await change('[data-n3-boundary-node]','E1');await open('boundaries');await change('[data-n3-load="x"]',0);
 compare('edit signed force to zero',await validation('zero-force'),source.rate,0);
 await nav('Section Designer');await page.locator('[data-sd-center-tab="structural3d"]').click();await page.locator('[data-rack-case-add]').waitFor({state:'attached'});await click('[data-rack-case-add]');
 await page.waitForFunction(()=>[...document.querySelectorAll('[data-rack-case-row]')].some(r=>r.textContent.includes('CASE1')));
 await nav('3D Stress & Network');await change('#n3d-rack-case','CASE1');await nav('2D Bundle Calc');await click('[data-bundle-nav="screening2d"]');await change('[data-scr-field="mode"]','RACK_LINKED_STATIC');await change('[data-scr-field="rackCaseId"]','CASE1');
 compare('named rack case across workspaces',await validation('named'),source.rate,0,'CASE1');
 // fresh=1 deliberately suppresses restoration. Reopen the normal production URL.
 const reopen=new URL(page.url());reopen.searchParams.delete('fresh');await page.goto(reopen.href);await page.locator('[data-validation-summary]').waitFor({state:'attached',timeout:60000});
 compare('persisted route and case after reload',await validation('reopened'),source.rate,0,'CASE1');
 assert.deepEqual(errors,[]);
}
try{for(const v of [{width:1440,height:1000},{width:412,height:915}]){const c=await browser.newContext({viewport:v,acceptDownloads:true,isMobile:v.width<500,hasTouch:v.width<500});try{await exercise(await c.newPage(),v.width);}finally{await c.close();}}assert.equal(evidence.length,16);}finally{await writeFile(path.join(work,'S06B-actual-project-validation.json'),JSON.stringify(evidence,null,2));await browser.close();await new Promise(resolve=>server.close(resolve));}
