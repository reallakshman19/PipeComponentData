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
 await page.evaluate(()=>{window.stage42SourceControl=document.querySelector('#n3d-source');});
 const sourceTrace=async()=>page.evaluate(()=>({source:document.querySelector('#n3d-source')?.value,solver:document.querySelector('#n3d-solver')?.value,rackMode:document.querySelector('#n3d-rack-input-mode')?.value,tabs:[...document.querySelectorAll('[data-flex-tab]')].map(x=>[x.dataset.flexTab,x.className]),panel:!!document.querySelector('[data-network-rack-panel]'),results:!!document.querySelector('[data-rack-shared-results]')}));
 for(const width of [1440,412]){
  await page.setViewportSize({width,height:915});
  for(let i=0;i<10;i++){
   try{await page.locator('#n3d-source').selectOption('orthogonal3d');await page.locator('[data-network-rack-panel]').waitFor({state:'detached'});
    await page.locator('#n3d-source').selectOption('sectionLine');await page.locator('[data-network-rack-panel]').waitFor();assert.equal(await page.locator('[data-rack-shared-results]').count(),0);assert.equal(await page.evaluate(()=>window.stage42SourceControl===document.querySelector('#n3d-source')),true,'source selector remains mounted across redraws');}
   catch(e){console.error('EMP_E7_SOURCE_RETURN_FAIL',width,i,JSON.stringify(await sourceTrace()),JSON.stringify(errors));throw e;}
  }
 }
 await page.setViewportSize({width:1440,height:1000});console.log('EMP_E7_SOURCE_RETURN PASS 20 desktop/mobile cycles');
 await page.locator('#n3d-solver').selectOption('physical-flexibility-cases');await page.locator('[data-flex-tab="Results"]').click();await page.locator('[data-network-rack-calculate]').click();await page.locator('#network-rack-svg').waitFor({state:'visible',timeout:60000});
 const controls=page.locator('[data-rack-owner-controls]');await controls.locator(':scope > summary').click();assert.equal(await controls.locator('[data-rack-static-method]').inputValue(),'physical-flexibility-cases');
 await controls.locator('[data-rack-case-add]').click();await page.locator('[data-rack-shared-results]').waitFor({state:'detached'});assert.equal(await page.locator('[data-rack-shared-export]').count(),0);assert.equal(await page.locator('[data-rack-owner-controls] [data-rack-case-row]').count(),3);
 await controls.evaluate(el=>el.open=true);await controls.locator('[data-rack-range-add]').click();const ownerRange=controls.locator('[data-rack-range-row]').last();await controls.evaluate(el=>el.open=true);await ownerRange.locator('[data-rack-range="from"]').selectOption('BASE');await controls.evaluate(el=>el.open=true);await ownerRange.locator('[data-rack-range="to"]').selectOption('UP');await controls.evaluate(el=>el.open=true);await ownerRange.locator('[data-rack-range="allowableMPa"]').fill('25');await ownerRange.locator('[data-rack-range="allowableMPa"]').press('Tab');await controls.evaluate(el=>el.open=true);await ownerRange.locator('[data-rack-range-reverse]').click();await controls.evaluate(el=>el.open=true);assert.equal(await ownerRange.locator('[data-rack-range="from"]').inputValue(),'UP');assert.equal(await ownerRange.locator('[data-rack-range="to"]').inputValue(),'BASE');assert.equal(await ownerRange.locator('[data-rack-range="allowableMPa"]').inputValue(),'25');await ownerRange.locator('[data-rack-range="allowableMPa"]').fill('');await ownerRange.locator('[data-rack-range="allowableMPa"]').press('Tab');await controls.evaluate(el=>el.open=true);assert.equal(await ownerRange.locator('[data-rack-range="allowableMPa"]').inputValue(),'');const exactRange=await ownerRange.getAttribute('data-rack-range-id');assert.equal(await ownerRange.locator('[data-rack-range-remove]').getAttribute('data-rack-range-remove'),exactRange);await ownerRange.locator('[data-rack-range-remove]').click();assert.equal(await controls.locator('[data-rack-range-id="'+exactRange+'"]').count(),0);console.log('R04_M14_RACK_RANGE_UI PASS add, endpoints, allowable, atomic reverse, clear, remove');
 await page.locator('[data-module="Section Designer"]').click();await page.locator('[data-sd-open-network]').click();try{await page.locator('[data-network-rack-panel]').waitFor({state:'visible'});}catch(e){console.error('E7_R3_HANDOFF_FAILURE',JSON.stringify(await page.evaluate(()=>({source:document.querySelector('#n3d-source')?.value??null,solver:document.querySelector('#n3d-solver')?.value??null,rackMode:document.querySelector('#n3d-rack-input-mode')?.value??null,selectedTabs:[...document.querySelectorAll('[data-flex-tab]')].map(x=>({id:x.dataset.flexTab,pressed:x.getAttribute('aria-pressed'),selected:x.getAttribute('aria-selected'),classes:x.className})),panelCount:document.querySelectorAll('[data-network-rack-panel]').length,bodyText:document.body.innerText.slice(0,6000)}))),JSON.stringify(errors));throw e;}assert.equal(await page.locator('[data-rack-owner-controls] [data-rack-case-row]').count(),3);
 assert.deepEqual(errors,[]);console.log('E7_R3_BROWSER PASS 15 groups; physical/reference view parity; worker parity; clear and source invalidation');
 // Generate an actual source-node proposal via the rack study, then use the shared owner command.
 await page.locator('[data-module="2D Bundle Calc"]').click();await page.locator('[data-bundle-nav="rack"]').click();
 if(!await page.locator('[data-rack-study]').count())await page.locator('[data-bundle-whole-rack]').click();
 const profile=await page.evaluate(async()=>{const {fixture}=await import('/tests/e7-rack-fixture.mjs'),l=fixture().lines[0],n=l.physicalRoute.geometry.nodes[1];return ['ALT',l.id,n.id,'',n.y+5,'','',''].join(',');});
 await page.locator('[data-rack-study] > summary').click();await page.locator('[data-rack-study-run]').click();await page.locator('[data-rack-study-preview="R1"]').waitFor({state:'visible',timeout:60000});
 const guided=page.locator('[data-rack-guidance="baseline"] [data-guided-kind="SUPPORT_REACTION"]').first();await guided.evaluate(el=>el.closest('details').open=true);await guided.locator('[data-guided-source]').click();assert.equal(await page.locator('[data-rack-coupling]').evaluate(el=>document.activeElement===el),true);console.log('R04_O4_SUPPORT_OWNER_FOCUS PASS actual owner coupling');await guided.locator('[data-guided-field="field"]').selectOption('physicalProfiles');await guided.locator('[data-guided-field="alternatives"]').fill(profile);await guided.locator('[data-guided-execute]').click();await page.locator('[data-rack-study-preview="R2"]').waitFor({state:'visible',timeout:60000});console.log('R04_L_GUIDED_RACK PASS actual governing support → physical profile → calculate → candidate');await page.locator('[data-rack-study-preview="R2"]').click();const snapshot=()=>page.evaluate(async()=>{const {loadSessionState}=await import('/pipetools/js/storage/hudStateStore.js');return loadSessionState()?.engineering?.sectionDesigner?.lines??null;});const beforeOwner=await snapshot();assert.ok(beforeOwner?.length);await page.locator('[data-rack-study-send="R2"]').click();await page.locator('[data-proposal-apply]').click();const undo=page.locator('[data-proposal-rack-undo]');await undo.waitFor({state:'visible'});await page.waitForFunction(async before=>{const {loadSessionState}=await import('/pipetools/js/storage/hudStateStore.js');return JSON.stringify(loadSessionState()?.engineering?.sectionDesigner?.lines)!==JSON.stringify(before);},beforeOwner);await undo.click();await page.waitForFunction(async before=>{const {loadSessionState}=await import('/pipetools/js/storage/hudStateStore.js');const current=loadSessionState()?.engineering?.sectionDesigner?.lines;if(!current)return false;const content=lines=>lines.map(l=>l.physicalRoute?{...l,physicalRoute:Object.fromEntries(Object.entries(l.physicalRoute).filter(([k])=>k!=='revision'))}:l);return JSON.stringify(content(current))===JSON.stringify(content(before));},beforeOwner);const restoredOwner=await snapshot();assert.ok((restoredOwner[0].physicalRoute.revision??0)>(beforeOwner[0].physicalRoute.revision??0));console.log('R04_O8_BROWSER_APPLY_UNDO PASS actual persisted owner mutation and restoration, revision advanced');
 const registry=page.locator('[data-design-proposals]'),ownerProof=[];
 const openDetails=async loc=>{await loc.waitFor({state:'attached'});const parents=await loc.evaluate(el=>{const a=[];for(let p=el;p;p=p.parentElement)if(p.tagName==='DETAILS')a.push(p);return a.length;});for(let i=parents-1;i>=0;i--){const d=loc.locator('xpath=ancestor-or-self::details['+(i+1)+']');if(!await d.evaluate(el=>el.open))await d.locator(':scope > summary').click();}};
 const openOwner=async from=>{await openDetails(registry);const button=registry.locator('[data-proposal-open]').last();const proposalId=await button.getAttribute('data-proposal-open');assert.ok(proposalId);await button.click();await page.locator('[data-sd-center-tab="section"]').waitFor({state:'visible'});assert.equal(await page.locator('[data-design-navigation] [data-design-line]').inputValue(),'L1');ownerProof.push({from,proposalId,owner:'Section Designer',line:'L1'});console.log('D25_OWNER_JOURNEY '+JSON.stringify(ownerProof.at(-1)));};
 await openOwner('Whole rack');
 await page.locator('[data-module="2D Bundle Calc"]').click();await page.locator('[data-bundle-nav="loop"]').click();await openOwner('Loop');
 const nav=page.locator('[data-design-navigation]');await openDetails(nav);await nav.locator('[data-design-line]').selectOption('L1');await nav.locator('[data-design-go="bundle"]').click();await page.locator('[data-scr-field="rackLineId"]').waitFor({state:'attached'});await openOwner('Linked Bundle');
 await openDetails(nav);await nav.locator('[data-design-go="network"]').click();await page.locator('[data-flex-tab="Results"]').waitFor({state:'visible'});await page.locator('[data-flex-tab="Results"]').click();await openOwner('Network');
 assert.equal(new Set(ownerProof.map(x=>x.proposalId)).size,1);console.log('D21_PROPOSAL_OWNER '+JSON.stringify(ownerProof));
 // Shared rack coupling is accessible in the basic Bundle workspace even with
 // advanced 3D hidden. Author real owner inputs, then inspect native export.
 await page.locator('[data-module="Settings"]').click();
 await page.locator('[data-setting-field="showAdvanced3d"]').selectOption('false');
 await page.locator('[data-module="3D Stress & Network"]').waitFor({state:'detached'});
 await page.locator('[data-module="2D Bundle Calc"]').click();
 await page.locator('[data-bundle-nav="rack"]').click();
 await page.locator('[data-bundle-active="rack"]').waitFor();
 const toggle=page.locator('[data-bundle-whole-rack]');
 // The prior proposal journey already enters Whole rack. Do not close an
 // already active view just to simulate entry again.
 if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
 const panel2=page.locator('[data-bundle-whole-rack-panel]');await panel2.waitFor();
 const rackInputs=panel2.locator('[data-rack-owner-controls]');
 if(!await rackInputs.evaluate(el=>el.open))await rackInputs.locator(':scope > summary').click();
 assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.equal(await rackInputs.evaluate(el=>el.open),true);
 const group=first.rows.filter(r=>r.caseId==='BASE')[2].groupId;
 await panel2.locator('[data-rack-coupling]').fill(JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000}]));
 await panel2.locator('[data-rack-coupling]').press('Tab');
 await page.waitForFunction(()=>document.querySelector('[data-bundle-whole-rack-panel] [data-rack-shared-results]')?.innerText.includes('COUPLED_LINEAR_TRANSLATION'),null,{timeout:60000});
 assert.equal(await rackInputs.evaluate(el=>el.open),true,'owner inputs stay expanded across result redraw');
 const [d4]=await Promise.all([page.waitForEvent('download'),panel2.locator('[data-rack-shared-export="json"]').click()]);
 const dest4=path.join(work,'R03-D-basic-coupled-rack.json');await d4.saveAs(dest4);
 const actual=JSON.parse(await readFile(dest4,'utf8')),port=actual.coupling.BASE.rows[0];
 assert.equal(port.groupId,group);assert.ok(Math.abs(port.residualN)<1e-5);assert.notEqual(port.displacementMm,0);assert.equal(actual.signConvention,'PIPE_ON_RACK');
 await page.setViewportSize({width:412,height:915});await page.reload();await page.locator('[data-bundle-whole-rack-panel] [data-rack-shared-results]').waitFor({state:'visible',timeout:60000});
 assert.ok((await page.locator('[data-rack-coupling]').inputValue()).includes(group));
 const mobile=await exported('R03-D-mobile-reloaded.json');assert.deepEqual(mobile.coupling,actual.coupling);assert.ok(mobile.derived?.states?.length);
 await page.locator('[data-bundle-whole-rack]').click();await page.locator('[data-rack-code-spec]').first().waitFor({state:'attached'});
 assert.deepEqual(errors,[]);console.log('R03_D_BASIC_BUNDLE PASS authored shared supports, actual export, reload and independent return');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
