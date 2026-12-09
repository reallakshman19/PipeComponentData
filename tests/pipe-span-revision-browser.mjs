import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile,readFile} from 'node:fs/promises';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
export async function exerciseRevisionComparison(page,workspace){
 const $=s=>page.locator(s),base={...handSamples[2].input,componentLoads:[],sectionOverrides:[],pointLoads:[],continuousSpansCsv:'6',supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',thermalAxialMode:'OFF',fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5}},frequencyElementsPerSpan:4};
 const a=createSpanProject(base,{}, {name:'Revision baseline',reference:'A'}),b=createSpanProject({...base,continuousSpansCsv:'12',supportPositionsCsv:'0,12'},{},{name:'Revision current',reference:'B'});
 const af=path.join(workspace,'revision-baseline.project.json'),bf=path.join(workspace,'revision-current.project.json');await writeFile(af,JSON.stringify(a));await writeFile(bf,JSON.stringify(b));
 await $('#span-project-file').setInputFiles(bf);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Revision current');
 await $('[data-span-mode="report"]').click();await $('.span-revision-panel summary').click();await $('#span-revision-file').setInputFiles(af);
 await page.waitForFunction(()=>document.querySelector('#span-revision-status')?.textContent==='Baseline loaded.');
 await $('#span-revision-run').click();await page.waitForFunction(()=>document.querySelector('#span-revision-status')?.textContent.startsWith('Complete.'));
 const dl=page.waitForEvent('download');await $('#span-revision-export').click();const f=path.join(workspace,'revision-comparison.json');await (await dl).saveAs(f);const r=JSON.parse(await readFile(f,'utf8'));assert.equal(r.executionMode,'WORKER');assert.deepEqual(r.baseline,a);assert.deepEqual(r.current,b);assert.equal(r.cases.length,3);
 for(const c of r.cases){assert.equal(c.metrics.length,6);const d=c.metrics.find(x=>x.key==='DEFLECTION'),s=c.metrics.find(x=>x.key==='STRESS'),m=c.metrics.find(x=>x.key==='MODE1');near(d.after.value,d.before.value*16);near(s.after.value,s.before.value*4);near(m.after.value,m.before.value/4,2e-5);}
 await page.screenshot({path:path.join(workspace,'revision-comparison.png')});
 await $('[data-span-mode="analysis"]').click();await $('#span-governing-evaluate').click();assert.equal(await $('[data-governing-metric]').count(),6);
 const sizes=[[360,800],[420,900],[768,1024],[1280,1050],[1920,1050]],viewports=[];
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});await page.waitForTimeout(80);
  const m=await $('.span-governing-panel').evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,cells:[...el.querySelectorAll('[data-governing-metric]')].map(x=>({key:x.dataset.governingMetric,coverage:x.dataset.coverage,width:x.getBoundingClientRect().width})),visible:!!el.getClientRects().length}));
  assert.equal(m.cells.length,6);assert.ok(m.visible&&m.scroll<=m.width+2&&m.cells.every(x=>x.width>0));
  assert.equal(await $('.pipe-span-physical-drawing svg').count(),1);await $('[data-governing-focus="STRESS"]').click();assert.equal(await $('[data-span-governing-marker="STRESS"]').count(),1);
  await page.screenshot({path:path.join(workspace,'governing-panel-'+width+'.png')});viewports.push({width,height,...m});
 }
 await page.setViewportSize({width:1280,height:1050});await $('[data-governing-focus="FIT"]').click();assert.equal(await $('[data-span-governing-marker="FIT"]').count(),1);
 const evidence={revisionWorker:r.executionMode,cases:3,quantities:6,comparisons:18,baselineUnchanged:true,viewports,markers:2};
 console.log('REVISION_BROWSER_PROOF '+JSON.stringify(evidence));await writeFile(path.join(workspace,'revision-browser-proof.json'),JSON.stringify(evidence,null,2));
}
