import {chromium} from 'playwright';
import {startStaticServer} from './browserHarness.mjs';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.flexibility-browser');
await mkdir(work,{recursive:true});const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');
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
 assert.deepEqual(errors,[]);await page.screenshot({path:path.join(work,'non-fea-workstation.png'),fullPage:true});await writeFile(path.join(work,'non-fea-workstation-receipt.json'),JSON.stringify({status:'PASS',method:report.frame.methodId,tabs:5,staleResultCleared:true,workerRecalculated:true,pointerHit:true,errors},null,2));console.log('NON_FEA_WORKSTATION PASS');
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
