import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {createMaterialSnapshot} from '../pipetools/js/pipeSpan/materialSnapshot.js';
export async function exerciseSpanWorker(page,workspace){
 const input={...handSamples[2].input,componentLoads:[],sectionOverrides:[],pointLoads:[],continuousSpansCsv:'12',overhangM:0,thermalAxialMode:'OFF',supportPositionsCsv:'0,12',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true}},fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5}},frequencyElementsPerSpan:4};
 const settings={gridM:.1,minimumSpacingM:.2,maxAlternatives:10,maxAdded:2,excludedRegions:'5.5,6.5',newSupportType:'BEARING',newLateral:'',objective:'MIN_RATIO',maxAppliedLof:'',minFrequencyHz:'',movableUids:[]};
 const perf=await page.evaluate(async({input,settings})=>{
  const {startSpanStudy}=await import('./js/pipeSpan/studyClient.js'),{runStudyTasks}=await import('./js/pipeSpan/studyTasks.js');
  const proof=[];
  for(const n of [10,50,100]){
   const task={kind:'DESIGN',input,assets:{},settings:{...settings,maxAlternatives:n-1}},results=[];let ticks=0;
   const t0=performance.now(),timer=setInterval(()=>ticks++,10);
   const j=startSpanStudy(task,{onResult:item=>results.push(item.result)});const done=await j.promise;clearInterval(timer);
   const workerMs=performance.now()-t0,t1=performance.now(),direct=[...runStudyTasks(task)].map(x=>x.result),directMs=performance.now()-t1;
   proof.push({n,mode:done.mode,count:results.length,cases:results.length*3,parity:JSON.stringify(results)===JSON.stringify(direct),workerMs,directMs,heartbeatTicks:ticks});
  }
  let count=0;const task={kind:'DESIGN',input,assets:{},settings:{...settings,maxAlternatives:99}};
  let j;j=startSpanStudy(task,{onResult:()=>{count++;if(count===2)j.cancel();}});const cancelled=await j.promise;await new Promise(r=>setTimeout(r,100));return {proof,cancelled,count};
 },{input,settings});
 for(const p of perf.proof){assert.equal(p.mode,'WORKER');assert.equal(p.count,p.n);assert.equal(p.parity,true);assert.ok(p.heartbeatTicks>0);}
 assert.equal(perf.cancelled.cancelled,true);assert.equal(perf.count,2);
 const s=structuredClone(createMaterialSnapshot()),key=s.modulusKeys.CS,i=s.modulus.values[key].findIndex(v=>Number.isFinite(v)&&v>0);s.modulus.values[key][i]*=.9;
 const project=createSpanProject({...input,material:'CS',materialCurveKey:'FAMILY',temperatureC:(s.modulus.temperatures[i]-32)/1.8},{materialCurves:s},{name:'Source integrity worker proof'});
 const f=path.join(workspace,'source-edited.project.json');await writeFile(f,JSON.stringify(project));await page.locator('#span-project-file').setInputFiles(f);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Source integrity worker proof');
 await page.locator('[data-span-mode="analysis"]').click();await page.locator('[data-span-editor="advanced"]').click();
 const details=page.locator('details').filter({has:page.locator('summary', {hasText:'Material source comparison'})}).first();
 await details.locator('summary').click();assert.match(await details.innerText(),/EDITED/);
 await page.screenshot({path:path.join(workspace,'source-integrity.png')});
 await page.locator('#span-adopt-material').click();await page.waitForFunction(()=>[...document.querySelectorAll('summary')].some(x=>x.textContent.includes('Material source comparison · MATCH')));
 assert.match(await page.locator('#span-source-mode').innerText(),/Saved source snapshot/);
 const dl=page.waitForEvent('download');await page.locator('#span-save-file').click();const out=path.join(workspace,'source-adopted.project.json');await (await dl).saveAs(out);const adopted=JSON.parse(await readFile(out,'utf8'));assert.deepEqual(adopted.assets.materialCurves,createMaterialSnapshot());assert.deepEqual(adopted.assets.pipeRows,project.assets.pipeRows);assert.deepEqual(adopted.assets.componentRows,project.assets.componentRows);
 console.log('STUDY_WORKER_BROWSER_PROOF '+JSON.stringify({...perf,materialAdoption:true}));await writeFile(path.join(workspace,'study-worker-proof.json'),JSON.stringify({...perf,materialAdoption:true},null,2));
}
