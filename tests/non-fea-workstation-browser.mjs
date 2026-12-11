import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.flexibility-browser');
await mkdir(work,{recursive:true});const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);
 await page.locator('[data-module="3D Stress & Network"]').click();
 await page.locator('#n3d-flex-workstation').click();
 await page.locator('#n3d-source').selectOption('customJson');
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE',meta:{loads:{z:-1000}}}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Explicit',meta:{modulusMPa:200000,shearModulusMPa:80000,poisson:.25,thermalStrain:0,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0}}]};
 const input=page.locator('[data-flex-import]');await input.fill(JSON.stringify(g));await input.press('Tab');
 await page.locator('[data-flex-tab="Properties"]').click();assert.equal(await page.locator('[data-flex-inspector]').isVisible(),true);
 await page.locator('[data-flex-tab="Supports"]').click();await page.locator('[data-flex-node="A"]').click();
 await page.locator('[data-flex-tab="Loads"]').click();
 await page.locator('[data-flex-calculate]').click();
 await page.locator('[data-flex-export]:enabled').waitFor({state:'visible',timeout:60000});
 const [d]=await Promise.all([page.waitForEvent('download'),page.locator('[data-flex-export]').click()]);const dest=path.join(work,'non-fea-workstation.json');await d.saveAs(dest);
 const report=JSON.parse(await readFile(dest,'utf8'));assert.equal(report.frame.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D');assert.equal(report.frame.results.physicalProject.members.length,1);assert.equal(report.frame.results.physicalProject.nodes.length,2);
 await page.screenshot({path:path.join(work,'non-fea-workstation-solved.png'),fullPage:true});
 const model=page.locator('[data-flex-tab="Model"]');assert.equal(await model.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));}),true);
 await model.click();const next={...g,nodes:g.nodes.map(n=>n.id==='B'?{...n,x:1200}:n)};await page.locator('[data-flex-import]').fill(JSON.stringify(next));await page.locator('[data-flex-import]').press('Tab');
 await page.locator('[data-flex-tab="Results"]').click();assert.equal(await page.locator('[data-flex-export]').isDisabled(),true);
 await page.locator('#n3d-execution').selectOption('worker');await page.locator('[data-flex-calculate]').click();await page.locator('[data-flex-export]:enabled').waitFor({state:'visible',timeout:60000});const [d2]=await Promise.all([page.waitForEvent('download'),page.locator('[data-flex-export]').click()]);const dst=path.join(work,'non-fea-workstation-recalculated.json');await d2.saveAs(dst);const after=JSON.parse(await readFile(dst,'utf8'));assert.equal(after.frame.results.physicalProject.nodes.find(n=>n.id==='B').xyz[0],1200);assert.equal(after.frame.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D');
 // N09: actual canonical partial-restraint route through background worker and export.
 await page.locator('[data-flex-tab="Model"]').click();
 const partial={...g,nodes:[{id:'A',x:0,y:0,z:0,restraint:'PIN',meta:{sketcherSupport:{restraint:{x:true,y:true,z:true,rx:true,ry:false,rz:false}}}},{id:'M',x:500,y:0,z:0,restraint:'FREE',meta:{loads:{z:-1000}}},{id:'B',x:1000,y:0,z:0,restraint:'GUIDE_X'}],segments:[{...g.segments[0],id:'AM',endNodeId:'M'},{...g.segments[0],id:'MB',startNodeId:'M',endNodeId:'B'}]};
 await page.locator('[data-flex-import]').fill(JSON.stringify(partial));await page.locator('[data-flex-import]').press('Tab');
 await page.locator('[data-flex-calculate]').click();await page.locator('[data-flex-export]:enabled').waitFor({state:'visible',timeout:60000});
 const [d3]=await Promise.all([page.waitForEvent('download'),page.locator('[data-flex-export]').click()]);const out=path.join(work,'non-fea-workstation-partial-restraints.json');await d3.saveAs(out);
 const general=JSON.parse(await readFile(out,'utf8')).frame.results;
 assert.equal(general.diagnostics.algorithm,'SPARSE_GENERAL_FORCE_METHOD');assert.equal(general.diagnostics.rootAnchors,0);assert.equal(general.physicalProject.nodes.length,3);assert.equal(general.physicalProject.members.length,2);
 assert.deepEqual(Object.keys(general.physicalProject.nodes.find(n=>n.id==='A').supports).sort(),['rx','x','y','z']);assert.deepEqual(Object.keys(general.physicalProject.nodes.find(n=>n.id==='B').supports).sort(),['y','z']);
 assert.ok(general.nodeResults.M.displacement[2]<0);assert.ok(Math.abs(general.nodeResults.A.reaction[2]-general.nodeResults.B.reaction[2])<1e-6);
 assert.ok(general.diagnostics.relativeEquilibriumResidual<1e-8);assert.ok(general.diagnostics.compatibilityResidualScaledMm<1e-6);
 assert.ok(await page.getByText('Continuous section extrema — numerical search',{exact:true}).isVisible());
 console.log('N09_WORKSTATION PASS '+JSON.stringify(general.diagnostics));
 // R02-B2 — real imported curved elbow, worker and export; property source visible.
 await page.locator('[data-flex-tab="Model"]').click();
 const elbow={...g,nodes:[{id:'A',x:150,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:150,z:0,restraint:'FREE',meta:{loads:{rz:100000}}}],segments:[{...g.segments[0],id:'E',type:'ELBOW',meta:{...g.segments[0].meta,arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2},bendFactorMethod:'B31J2017_UNFLANGED_90',bendPressureCorrection:'NO'}}]};
 await page.locator('[data-flex-import]').fill(JSON.stringify(elbow));await page.locator('[data-flex-import]').press('Tab');
 await page.locator('[data-flex-calculate]').click();try{await page.locator('[data-flex-export]:enabled').waitFor({state:'visible',timeout:60000});}catch(e){console.log('E7_R4_ELBOW_FAILURE '+JSON.stringify({status:await page.locator('[data-flex-status]').textContent(),shell:await page.locator('.physical-flex-shell').innerText(),errors}));throw e;}
 const [d4]=await Promise.all([page.waitForEvent('download'),page.locator('[data-flex-export]').click()]);const ep=path.join(work,'non-fea-workstation-elbow.json');await d4.saveAs(ep);
 const e=JSON.parse(await readFile(ep,'utf8')).frame.results,fac=e.inputRecords.E.fitting.factors;
 assert.equal(fac.method,'B31J2017_UNFLANGED_90');assert.ok(fac.flexibilityInPlane>1);assert.ok(e.memberResults.E.intensifiedMaxEquivalentStressMPa>e.memberResults.E.nominalMaxEquivalentStressMPa);
 await page.locator('[data-flex-tab="Properties"]').click();
 const inspector=page.locator('[data-flex-inspector]');await inspector.locator('td').filter({hasText:'Factor source'}).first().waitFor({state:'visible'});await inspector.locator('td').filter({hasText:fac.source}).first().waitFor({state:'visible'});
 assert.ok((await inspector.innerText()).includes(fac.source));
 console.log('R02_B2_WORKSTATION PASS '+JSON.stringify({factors:fac,nominal:e.memberResults.E.nominalMaxEquivalentStressMPa,intensified:e.memberResults.E.intensifiedMaxEquivalentStressMPa}));
 await page.locator('#n3d-solver').selectOption('auto');await page.locator('[data-flex-method]').filter({hasText:'Selected: auto'}).waitFor({state:'visible'});assert.ok((await page.locator('[data-flex-method]').innerText()).includes('Selected: auto'));
 await page.locator('[data-flex-calculate]').click();await page.locator('[data-flex-export]:enabled').waitFor({state:'visible',timeout:60000});
 const [d5]=await Promise.all([page.waitForEvent('download'),page.locator('[data-flex-export]').click()]);const ap=path.join(work,'auto-method-elbow.json');await d5.saveAs(ap);const auto=JSON.parse(await readFile(ap,'utf8'));assert.equal(auto.analysisMethod.actual,'physical-flexibility-cases');assert.equal(auto.analysisMethod.requested,'auto');assert.equal(auto.frame.methodId,'PHYSICAL_FORCE_FLEXIBILITY_3D');console.log('R02_C1_WORKSTATION PASS');
 await page.locator('[data-flex-record-toggle]').click();const record=page.locator('[data-n3-section="engineering-record"]');await record.waitFor({state:'visible'});await record.locator('summary').click();const [rd]=await Promise.all([page.waitForEvent('download'),record.locator('[data-engineering-export="json"]').click()]);const recordPath=path.join(work,'non-fea-common-engineering-record.json');await rd.saveAs(recordPath);const engineering=JSON.parse(await readFile(recordPath,'utf8'));assert.equal(engineering.workspace,'NETWORK_3D');assert.equal(engineering.result.methodId,'PHYSICAL_FORCE_FLEXIBILITY_CASES');assert.ok(engineering.outputs.reactions.length);console.log('E7_R4_PHYSICAL_RECORD PASS');
 assert.deepEqual(errors,[]);await page.screenshot({path:path.join(work,'non-fea-workstation.png'),fullPage:true});await writeFile(path.join(work,'non-fea-workstation-receipt.json'),JSON.stringify({status:'PASS',method:report.frame.methodId,tabs:5,staleResultCleared:true,workerRecalculated:true,pointerHit:true,generalPartialRestraints:true,errors},null,2));console.log('NON_FEA_WORKSTATION PASS');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
