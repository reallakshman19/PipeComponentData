import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {integratedCases} from '../src/validation/professionalIntegratedModels.js';
import {independentSystem,compareIntegrated} from '../src/validation/independentIntegratedFrame.js';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {independentCut,independentDisplacedPoint,compareRackGroups,stationKeys} from '../src/validation/independentIntegratedStations.js';
import {printIntegratedReport} from './fixtures/eb07-integrated-report.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const dir=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.eb07-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
const results=[];
try{
 const context=await browser.newContext({viewport:{width:1600,height:1100},acceptDownloads:true}),page=await context.newPage();
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();
 for(const b of integratedCases){
  const ref=independentSystem(b),project=benchmarkProject(b),captures=[],evidence={id:b.id,sha:process.env.GITHUB_SHA??'local',captures,rows:[],stationChecks:[],deformedChecks:[],rackChecks:[]};let actual=null;
  const open=async p=>{await p.waitFor({state:'visible',timeout:15000});if(!await p.evaluate(n=>n.open))await p.locator(':scope > summary').click();};
  const cap=async(key,loc)=>{let last;for(let attempt=0;attempt<3;attempt++){try{await loc.waitFor({state:'visible',timeout:15000});await loc.scrollIntoViewIfNeeded({timeout:15000});await loc.evaluate(async el=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});const file=b.id+'-'+key+'.png';await loc.screenshot({path:path.join(dir,file),timeout:15000});captures.push({key,file});return;}catch(e){last=e;if(!/not attached|detached|stable|Timeout/i.test(e.message))break;}}captures.push({key,reason:last?.message??'Capture unavailable'});};
  try{
   await writeFile(path.join(dir,b.id+'-project.engineering.json'),JSON.stringify(project,null,2));
   await page.locator('[data-portable-file]').setInputFiles({name:b.id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
   await page.waitForFunction(id=>document.querySelector('[data-portable-name]')?.value==='Independent '+id&&document.querySelector('#n3d-source')?.value==='editableRoute'&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',b.id,{timeout:120000});
   const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);const dl=page.waitForEvent('download',{timeout:60000});await panel.locator('[data-engineering-export="json"]').click();const d=await dl,f=path.join(dir,b.id+'-actual.json');await d.saveAs(f);actual=JSON.parse(await readFile(f,'utf8'));assert.equal(actual.sourceId,project.id);assert.equal(actual.inputs.solverId,'piping-load-cases');assert.equal(actual.geometry.nodes.length,b.geometry.nodes.length);assert.equal(actual.geometry.segments.length,b.geometry.segments.length);evidence.sourceId=actual.sourceId;evidence.revision=actual.projectRevision;evidence.rows=compareIntegrated(b,ref,actual.result);evidence.stationChecks=[];evidence.deformedChecks=[];evidence.rackChecks=ref.cases.flatMap(h=>compareRackGroups(b,h,actual.outputs?.rackGroupWrenches??[]));
   const view=page.locator('[data-route-view]');await view.selectOption('ISO');const toggle=page.locator('[data-route-deformed]');if(await toggle.isChecked())await toggle.uncheck();await cap('geometry',page.locator('#n3d-svg'));
   const route=page.locator('[data-n3-section="route-editor"]');await open(route);await cap('route',route.locator('[data-route-node]').first());await cap('route-member',route.locator('[data-route-member]').first());
   const comp=page.locator('[data-n3-section="components"]');await open(comp);await comp.locator('[data-n3-setting="selectedComponentId"]').selectOption(b.geometry.segments[0].id);await open(comp);await cap('material',comp.locator('[data-n3-declared-member]'));
   const record=async(key,table,caseId,search='')=>{await open(panel);await panel.locator('[data-record-table]').selectOption(table);await panel.locator('[data-record-case]').selectOption(caseId);await panel.locator('[data-record-search]').fill(search);await panel.locator('[data-record-rows] tbody tr').first().waitFor({state:'visible'});if(search){const cells=await panel.locator('[data-record-rows] tbody tr').first().locator('td').allTextContents();assert.equal(cells[0].trim(),caseId);assert.equal(cells[1].trim(),search);}await cap(key,panel.locator('[data-record-rows]'));await panel.locator('[data-record-search]').fill('');};
   for(const c of b.caseDefinitions){
    try{
     await page.locator('[data-display-case]').selectOption(c.id);
     await page.waitForFunction(id=>document.querySelector('[data-display-case]')?.value===id&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',c.id,{timeout:60000});
     const cases=page.locator('[data-n3-section="cases"]');await open(cases);await cap(c.id+'-case',cases.locator('[data-n3-captured-case-basis]'));if(Object.keys(c.settings.nodeOverrides??{}).length)await cap(c.id+'-nodal-actions',cases.locator('[data-n3-declared-nodal-actions]'));
     if(c.id==='BENCH')await record('BENCH-section','calc-section',c.id,b.geometry.segments[0].id);
     await record(c.id+'-motion','frame-motion',c.id,b.sample.witnessNodes[1]);
     await record(c.id+'-actions','calc-actions',c.id,b.sample.witnessMembers[0]);
     await record(c.id+'-reactions','frame-reactions',c.id,b.sample.witnessNodes[0]);
     await record(c.id+'-equilibrium','calc-equilibrium',c.id);if(b.id==='SB-28')await record(c.id+'-rack-origin','rack-group-origin',c.id,'BENT-0');
     if(!await toggle.isChecked())await toggle.check();const samples=page.locator('[data-route-samples]');if(await samples.inputValue()!=='8'){await samples.fill('8');await samples.press('Tab');}
     const scale=page.locator('[data-route-deform-scale]');await scale.fill('50');await scale.press('Tab');
     await page.waitForFunction(id=>{const s=document.querySelector('#n3d-svg');return s?.dataset.routeResultCase===id&&s.dataset.routeScale==='50'&&s.dataset.routeResultSamples==='8'&&Number(s.dataset.routeRecoveredCount)>0;},c.id,{timeout:30000});await cap(c.id+'-deformed',page.locator('#n3d-svg'));
     const h=ref.cases.find(v=>v.id===c.id),frame=actual.result.results.cases[c.id].frame,paths=await page.locator('#n3d-svg [data-deformed-member]').evaluateAll(els=>els.map(p=>({id:p.dataset.deformedMember,points:Array.from(p.points,v=>[v.x,v.y])}))),smap=new Map(b.geometry.segments.map(s=>[s.id,s])),project=p=>[(p[0]-p[1])*.866,(p[0]+p[1])*.43-p[2]*.85],errors=[];
     for(const p of paths)for(const [i,v] of p.points.entries()){const expected=project(independentDisplacedPoint(b,h,smap.get(p.id),i/(p.points.length-1),50));errors.push(Math.hypot(v[0]-expected[0],v[1]-expected[1]));}
     evidence.deformedChecks.push({caseId:c.id,paths:paths.length,points:errors.length,maxErrorMm:Math.max(...errors),passed:paths.length===b.geometry.segments.length&&new Set(paths.map(p=>p.id)).size===b.geometry.segments.length&&paths.every(p=>p.points.length===Number(8)+1)&&errors.every(x=>Number.isFinite(x)&&x<=.01)});
     const stations=page.locator('[data-n3-section="station-results"]');await open(stations);await stations.locator('[data-station-case]').selectOption(c.id);const mid=b.sample.witnessMembers.at(-1);await stations.locator('[data-station-member]').selectOption(mid);await stations.locator('[data-station-resolution]').selectOption('16');
     for(const key of ['shearZN','bendingYNmm']){await stations.locator('[data-station-quantity]').selectOption(key);const plot=stations.locator('.station-figure');const data=await plot.evaluate(n=>({L:Number(n.dataset.plotLengthMm),limit:Number(n.dataset.plotLimit),points:[...n.querySelectorAll('polyline')].flatMap(p=>Array.from(p.points,v=>[v.x,v.y]))}));const a=frame.results.elementResults[mid],idx=stationKeys.indexOf(key),errs=data.points.map(([x,y])=>{const station=(x-12)*data.L/316,actualValue=(85-y)*data.limit/65,expected=independentCut(h.memberResults[mid],a.localAxes,station)[idx];return Math.abs(actualValue-expected)/Math.max(1,Math.abs(expected),data.limit);});evidence.stationChecks.push({caseId:c.id,member:mid,key,points:errs.length,maxRelativeError:Math.max(...errs),passed:errs.length===17&&errs.every(v=>Number.isFinite(v)&&v<2e-5)});await cap(c.id+'-station-'+key,plot);}
    }catch(e){captures.push({key:c.id+'-case-stage',reason:e.message});}
   }
  }catch(e){evidence.error=e.message;}
  evidence.completeness=!evidence.error&&evidence.rows.length>0&&evidence.rows.every(x=>x.passed)&&evidence.stationChecks.length===2*b.caseDefinitions.length&&evidence.stationChecks.every(x=>x.passed)&&evidence.deformedChecks.length===b.caseDefinitions.length&&evidence.deformedChecks.every(x=>x.passed)&&evidence.rackChecks.every(x=>x.passed)&&captures.length>=4+6*b.caseDefinitions.length&&captures.every(x=>x.file)?'CAPTURED — review images and scope':'PARTIAL — inspect actual differences and missing captures';
  await writeFile(path.join(dir,b.id+'-independent.json'),JSON.stringify(ref,null,2));await writeFile(path.join(dir,b.id+'-evidence.json'),JSON.stringify(evidence,null,2));await printIntegratedReport(context,b,ref,actual,evidence,dir);
  results.push({id:b.id,matched:evidence.rows.filter(x=>x.passed).length,total:evidence.rows.length,failures:evidence.rows.filter(x=>!x.passed).slice(0,20),stations:evidence.stationChecks,deformed:evidence.deformedChecks,rackChecks:evidence.rackChecks?.length,rackFailed:evidence.rackChecks?.filter(x=>!x.passed).length,captures:captures.filter(x=>x.file).length,missing:captures.filter(x=>!x.file),completeness:evidence.completeness,error:evidence.error});await writeFile(path.join(dir,'EB07-browser-summary.json'),JSON.stringify(results,null,2));console.log('EB07_BROWSER '+JSON.stringify(results.at(-1)));
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
