import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const area=d=>Math.PI*d*d/4;
// Browser controls are the only route for entering process conditions.
// Independent physical oracle: conserve mass and compare momentum scaling.
export async function exerciseCorrectiveFit(page,workspace){
 const $=s=>page.locator(s),wait=()=>page.waitForTimeout(130);
 const select=async(s,v)=>{await $(s).selectOption(v);await wait();};
 const edit=async(s,v)=>{await $(s).fill(String(v));await $(s).press('Tab');await wait();};
 const mode=async id=>{await $('[data-span-mode="'+id+'"]').click();await wait();};
 const field=k=>'[data-fit-field="'+k+'"]';
 const fixture={...handSamples[4].input,service:'CUSTOM',customFluidDensityKgM3:1000,continuousSpansCsv:'2,4',supportLayoutMode:'EXPLICIT',supportPositionsCsv:'0,2,6',overhangM:0,fitCases:{},frequencyElementsPerSpan:12};
 const file=path.join(workspace,'corrective-fit-input.project.json');
 await writeFile(file,JSON.stringify(createSpanProject(fixture,{}, {name:'Corrective FIT browser proof'})));
 await $('#span-project-file').setInputFiles(file);
 await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Corrective FIT browser proof');
 const save=async(id,name)=>{if(id!=='#span-save-file'){const menu=$('#span-export-menu');if(!(await menu.evaluate(e=>e.open)))await menu.locator('summary').click();}const pending=page.waitForEvent('download');await $(id).click();const target=path.join(workspace,name);await (await pending).saveAs(target);return target;};
 const report=async name=>JSON.parse(await readFile(await save('#span-export-results',name+'.json'),'utf8'));
 const ope=r=>r.cases.find(c=>c.name==='OPERATING').vibration;
 const checks=[];
 await mode('vibration');
 await select(field('phase'),'LIQUID');await edit(field('velocityMps'),5);
 let r=await report('corrective-liquid'),v=ope(r);
 assert.equal(v.fit.status,'CALCULATED');
 assert.deepEqual(v.fit.zones.map(z=>z.spanM),[2,4]);assert.ok(v.fit.rows.every(s=>s.spanM===4));
 await select(field('assessmentBasis'),'LOCAL_ZONE');r=await report('corrective-local-zones');assert.ok(ope(r).fit.rows.some(s=>s.spanM===2&&s.classificationProvisional));
 await select(field('assessmentBasis'),'WHOLE_LINE');
 assert.equal(v.fit.rows.length,3);
 for(const row of v.fit.rows)near(row.velocityMps,5*area(180)/area(row.odMm-2*row.wallMm));
 checks.push({phase:'LIQUID',velocities:v.fit.rows.map(s=>s.velocityMps),zones:v.fit.zones.map(z=>z.spanM)});
 await select(field('flowBasis'),'LOCAL_VELOCITY');r=await report('corrective-local-velocity');assert.ok(ope(r).fit.rows.every(s=>s.velocityMps===5));
 await select(field('flowBasis'),'');
 await select(field('supportClass'),'FLEXIBLE');await edit(field('velocityMps'),30);
 await select(field('frequencyBasis'),'ENTERED');await edit(field('representativeFrequencyHz'),1);
 r=await report('corrective-frequency-one');assert.ok(ope(r).fit.rows.every(s=>s.refinedLof===null&&s.appliedLof===s.lof));
 await edit(field('representativeFrequencyHz'),2);
 r=await report('corrective-advanced');assert.ok(ope(r).fit.rows.every(s=>s.refinedLof>0&&s.frequencyBasis==='USER_ENTERED'));
 await select(field('frequencyBasis'),'');await select(field('supportClass'),'');
 await mode('analysis');await $('[data-span-editor="pipe"]').click();await edit('#span-customFluidDensityKgM3',5);await mode('vibration');
 await select(field('phase'),'GAS');await edit(field('velocityMps'),20);await edit(field('gasViscosityPaS'),.00002);
 r=await report('corrective-gas');v=ope(r);assert.equal(v.fit.status,'CALCULATED');
 for(const s of v.fit.rows){near(s.densityKgM3,5);near(s.viscosityFactor,Math.sqrt(.02));near(s.velocityMps,20*area(180)/area(s.odMm-2*s.wallMm));}
 checks.push({phase:'GAS',velocities:v.fit.rows.map(s=>s.velocityMps),fvf:v.fit.rows[0].viscosityFactor});
 await select(field('phase'),'MULTIPHASE');
 for(const [k,n] of [['gasMassKgHr',10000],['liquidMassKgHr',10000],['gasDensityKgM3',5],['liquidDensityKgM3',1000]])await edit(field(k),n);
 r=await report('corrective-multiphase-declared');v=ope(r);
 const rho=20000/2010;
 for(const s of v.fit.rows){near(s.densityKgM3,rho);near(s.structuralDensityKgM3,5);near(s.velocityMps,(2010/3600)/area((s.odMm-2*s.wallMm)/1000));}
 await select(field('structuralDensityBasis'),'HOMOGENEOUS');
 r=await report('corrective-multiphase-adopted');v=ope(r);for(const s of v.fit.rows)near(s.structuralDensityKgM3,rho);
 near(r.cases[0].fluidDensityKgM3,rho);near(r.cases[1].fluidDensityKgM3,1000);near(r.cases[2].fluidDensityKgM3,0);
 checks.push({phase:'MULTIPHASE',rho,velocities:v.fit.rows.map(s=>s.velocityMps),structuralDensity:r.cases[0].fluidDensityKgM3});
 await select('#span-gravityCase','HYDROTEST');await select(field('phase'),'LIQUID');await edit(field('velocityMps'),2);
 r=await report('corrective-hydrotest');assert.equal(r.cases[1].vibration.fit.status,'CALCULATED');near(r.cases[1].vibration.fit.rows[0].velocityMps,2);
 await select('#span-gravityCase','EMPTY');assert.match(await $('[data-span-fit-status]').innerText(),/UNDEFINED/);assert.match(await $('[data-span-frequency-status]').innerText(),/CALCULATED/);
 await select('#span-gravityCase','OPERATING');assert.equal(await $(field('phase')).inputValue(),'MULTIPHASE');assert.equal(await $(field('structuralDensityBasis')).inputValue(),'HOMOGENEOUS');
 await edit('#span-frequency-mesh',4);await edit('#span-frequency-tolerance',.01);
 r=await report('corrective-mesh');assert.ok(ope(r).frequency.convergence.comparisons.length===3);
 const saved=await save('#span-save-file','corrective-fit-saved.project.json');
 const csv=await readFile(await save('#span-export-csv','corrective-fit-results.csv'),'utf8');
 assert.match(csv,/"TRACE","HYDROTEST-f1","HYDROTEST"/);assert.match(csv,/"TRACE","EMPTY-f1","EMPTY"/);assert.match(csv,/"Physical UID"/);assert.match(csv,/"Applied LOF"/);assert.match(csv,/"Assessment basis"/);
 const html=await readFile(await save('#span-export-report','corrective-fit-report.html'),'utf8');
 assert.match(html,/Physical UID/);assert.match(html,/Structural density/);assert.match(html,/Coverage/);
 await $('#span-project-file').setInputFiles(saved);await wait();await mode('vibration');
 assert.equal(await $(field('phase')).inputValue(),'MULTIPHASE');assert.equal(await $(field('structuralDensityBasis')).inputValue(),'HOMOGENEOUS');
 const reopened=await report('corrective-reopened');near(ope(reopened).frequency.totalMassKg,ope(r).frequency.totalMassKg);
 near(ope(reopened).fit.governing.lof,ope(r).fit.governing.lof);
 assert.deepEqual(reopened.sections.map(s=>s.physicalUid),r.sections.map(s=>s.physicalUid));
 const viewports=[];
 for(const [width,height] of [[360,800],[420,900],[768,1024],[1280,1050],[1920,1050]]){
   await page.setViewportSize({width,height});await wait();
   let tabs=0;
   for(const id of ['sizing','analysis','vibration','compare','report']){
     await mode(id);assert.equal(await $('[data-span-mode="'+id+'"]').getAttribute('aria-selected'),'true');assert.ok(await $('#span-mode-'+id).isVisible());tabs++;
   }
   await mode('analysis');
   for(const [rail,kind,ids] of [['input','editor',['pipe','supports','loads','advanced']],['results','result',['reactions','sections','stress','bearing','formula','diagnostics']]]){
     const toggle=$('#span-'+rail+'-toggle');if(await toggle.getAttribute('aria-expanded')==='false')await toggle.click();
     for(const id of ids){await $('[data-span-'+kind+'="'+id+'"]').click();assert.equal(await $('[data-span-'+kind+'="'+id+'"]').getAttribute('aria-selected'),'true');assert.ok(await $('#span-'+kind+'-'+id).isVisible());tabs++;}
   }
   await mode('vibration');assert.match(await $('[data-span-fit-status]').innerText(),/CALCULATED/);
   const dims=await page.evaluate(()=>({width:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
   assert.ok(dims.width<=dims.client+2,JSON.stringify({width,...dims}));
   await page.screenshot({path:path.join(workspace,'corrective-fit-'+width+'.png')});viewports.push({width,height,tabs});
 }
 await page.setViewportSize({width:1500,height:1050});await mode('analysis');
 const evidence={checks,viewports,tabInteractions:viewports.reduce((n,v)=>n+v.tabs,0),caseIsolation:true,projectReopen:true,exportFormats:3};
 await writeFile(path.join(workspace,'corrective-browser-proof.json'),JSON.stringify(evidence,null,2));console.log('CORRECTIVE_BROWSER_PROOF '+JSON.stringify(evidence));
}
