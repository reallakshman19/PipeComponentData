import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {modalCases,modalPairs} from '../src/validation/professionalModalReferences.js';
import {printModalReport} from './fixtures/eb06-modal-report.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.eb06-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
const results=[];
try{
 const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await context.newPage();
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);
 await page.locator('[data-module="3D Stress & Network"]').click();
 for(const b of modalCases){
  const captures=[],evidence={id:b.id,sha:process.env.GITHUB_SHA??'local',captures,rows:[]};
  const open=async p=>{await p.waitFor({state:'visible',timeout:12000});if(!await p.evaluate(n=>n.open))await p.locator(':scope > summary').click();};
  const cap=async(key,loc)=>{let last;for(let attempt=0;attempt<3;attempt++){try{await loc.waitFor({state:'visible',timeout:15000});await loc.scrollIntoViewIfNeeded({timeout:15000});await loc.evaluate(async el=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});const file=b.id+'-'+key+'.png';await loc.screenshot({path:path.join(dir,file),timeout:15000});captures.push({key,file});return;}catch(e){last=e;if(!/not attached|detached|stable|Timeout/i.test(e.message))break;}}captures.push({key,reason:last?.message??'Capture unavailable'});};
  try{
   const {componentRows,modalAnalysis,...settings}=b.settings;
   const project={schema:'pipe-component-data.engineering-project',version:1,id:'IR-'+b.id,name:'Independent '+b.id,revision:0,geometry:b.geometry,source:{contract:'candidate-network/v1',workspace:'IR_BENCHMARK'},settings:{candidateNetwork:{solverId:'modal-frame-3d',executionMode:'worker',frameSettings:settings,projectCatalogRows:componentRows,modalCount:12,modalAlgorithm:'sparse',modalIterations:250,modalMaxDof:180}},edits:{},stressDraft:{}};
   await writeFile(path.join(dir,b.id+'-project.engineering.json'),JSON.stringify(project,null,2));
   await page.locator('[data-portable-file]').setInputFiles({name:b.id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
   await page.waitForFunction(id=>document.querySelector('[data-portable-name]')?.value==='Independent '+id&&document.querySelector('#n3d-solver')?.value==='modal-frame-3d'&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',b.id,{timeout:60000});
   const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);
   const dl=page.waitForEvent('download',{timeout:30000});await panel.locator('[data-engineering-export="json"]').click();const download=await dl,filename=path.join(dir,b.id+'-actual.json');await download.saveAs(filename);
   const actual=JSON.parse(await readFile(filename,'utf8'));assert.equal(actual.sourceId,'IR-'+b.id);assert.equal(actual.inputs.solverId,'modal-frame-3d');evidence.caseId=actual.selectedCaseId;evidence.revision=actual.projectRevision;
   evidence.rows=modalPairs(b,actual.result);evidence.status=actual.result.results.modal.status;
   await cap('geometry',page.locator('#n3d-svg'));
   const route=page.locator('[data-n3-section="route-editor"]');await open(route);await cap('route',route);const tip=route.locator('[data-route-node="N'+b.n+'"]');assert.equal(await tip.locator('[data-route-node-field="massKg"]').inputValue(),String(b.input.tipKg));await cap('tip-input',tip);
   const comp=page.locator('[data-n3-section="components"]');await open(comp);const sel=comp.locator('[data-n3-setting="selectedComponentId"]');if(await sel.inputValue()!=='P0')await sel.selectOption('P0');await open(comp);await comp.locator('[data-n3-declared-member] h4').filter({hasText:'Declared member inputs — P0'}).waitFor({state:'visible'});await cap('material',comp.locator('[data-n3-declared-member]'));
   const boundary=page.locator('[data-n3-section="boundaries"]');await open(boundary);await boundary.locator('[data-n3-boundary-node]').selectOption('N0');await open(boundary);await cap('support',boundary.locator('table').first());
   const adv=page.locator('[data-n3-section="advanced"]');await open(adv);await cap('modal-settings',adv);
   await open(panel);
   for(const key of ['calc-section','calc-physical-mass','calc-modal-basis','calc-modal-eigen','frame-modal-shape']){
    await panel.locator('[data-record-table]').selectOption(key);await cap(key,panel.locator('[data-record-rows]'));
   }
   const frequencyTable=page.locator('[data-static-result] table').filter({hasText:'Effective mass X/Y/Z kg'});
   const frequencyRows=frequencyTable.locator('tbody tr');
   const modeValues=actual.result.results.modal.modes;
   assert.equal(await frequencyRows.count(),modeValues.length);
   for(const [i,m] of modeValues.entries()){
    const cells=await frequencyRows.nth(i).locator('td').allTextContents();
    assert.equal(Number(cells[0]),m.mode);assert.ok(Math.abs(Number(cells[1])-m.frequencyHz)<=5.1e-7);
   }
   await cap('frequencies',frequencyTable);
   // Capture each targeted result row individually: tall/scroll-clipped tables may
   // render only a header or a subset in the whole-table image. Actual row identity
   // was checked against the downloaded achieved result above.
   for(const id of evidence.rows.flatMap(x=>x.modeIds??[])){
    const i=modeValues.findIndex(m=>m.mode===id);
    await cap('frequency-row-'+id,frequencyRows.nth(i));
   }
   if(b.input.tipKg>0){
    await panel.locator('[data-record-table]').selectOption('calc-physical-mass');
    await panel.locator('[data-record-search]').fill('node:N'+b.n);
    const row=panel.locator('[data-record-rows] tbody tr');assert.equal(await row.count(),1);
    const cells=await row.locator('td').allTextContents();assert.ok(cells.includes('node:N'+b.n));assert.ok(cells.includes(String(b.input.tipKg)));
    await cap('tip-mass',panel.locator('[data-record-rows]'));await panel.locator('[data-record-search]').fill('');
   }
   const plot=page.locator('[data-n3-section="modal-plot"]');await open(plot);await plot.locator('[data-modal-amplitude]').fill('200');await plot.locator('[data-modal-amplitude]').press('Tab');
   for(const id of evidence.rows.flatMap(x=>x.modeIds??[])){
    const m=actual.result.results.modal.modes.find(x=>x.mode===id),axis=m.shape['N'+b.n]?.[1]??0,z=m.shape['N'+b.n]?.[2]??0,projection=Math.abs(axis)>=Math.abs(z)?'XY':'XZ';
    await plot.locator('[data-modal-mode]').selectOption(String(id));await plot.locator('[data-modal-projection]').selectOption(projection);
    const svg=plot.locator('[data-modal-plot]');await svg.waitFor({state:'visible'});
    const coords=await svg.evaluate(s=>({mode:Number(s.dataset.mode),projection:s.dataset.projection,amplitude:Number(s.dataset.amplitudeMm),scale:Number(s.dataset.scale),ox:Number(s.dataset.offsetX),oy:Number(s.dataset.offsetY),members:[...s.querySelectorAll('[data-modal-member]')].map(p=>({id:p.dataset.modalMember,start:p.dataset.modalStart,end:p.dataset.modalEnd,points:Array.from(p.points,v=>[v.x,v.y])}))}));
    const nodeMap=new Map(b.geometry.nodes.map(n=>[n.id,n])),errors=coords.members.flatMap(seg=>[seg.start,seg.end].map((nid,i)=>{const n=nodeMap.get(nid),d=m.shape[nid],expected=[n.x+200*d[0],-(projection==='XY'?n.y+200*d[1]:n.z+200*d[2])],actual=[(seg.points[i][0]-coords.ox)/coords.scale,(seg.points[i][1]-coords.oy)/coords.scale];return Math.hypot(actual[0]-expected[0],actual[1]-expected[1]);}));
    evidence.plots??=[];evidence.plots.push({id,projection,members:coords.members.length,maxErrorMm:Math.max(...errors),passed:coords.mode===id&&coords.projection===projection&&coords.amplitude===200&&coords.members.length===b.n&&errors.every(x=>x<.002)});
    await cap('mode-'+id,plot);
   }
  }catch(e){evidence.error=e.message;}
  evidence.completeness=!evidence.error&&evidence.rows.length===3&&evidence.rows.every(x=>x.passed)&&evidence.plots?.length===6&&evidence.plots.every(x=>x.passed)&&captures.length>=23+(b.input.tipKg>0?1:0)&&captures.every(x=>x.file)?'CAPTURED — review identity and scope':'PARTIAL — inspect missing evidence';
  results.push(evidence);await writeFile(path.join(dir,'EB06-browser-evidence.json'),JSON.stringify(results,null,2));await printModalReport(context,b,evidence,dir);console.log('EB06_BROWSER '+JSON.stringify({id:b.id,status:evidence.status,completeness:evidence.completeness,rows:evidence.rows,plots:evidence.plots,error:evidence.error}));
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
