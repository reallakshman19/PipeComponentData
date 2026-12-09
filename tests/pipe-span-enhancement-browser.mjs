import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile,readFile} from 'node:fs/promises';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),a+' != '+b);
export async function exerciseEngineeringEnhancements(page,workspace){
 const $=s=>page.locator(s),wait=()=>page.waitForTimeout(130);
 const click=async s=>{await $(s).click();await wait();};
 const edit=async(s,v)=>{await $(s).fill(String(v));await $(s).press('Tab');await wait();};
 const select=async(s,v)=>{await $(s).selectOption(v);await wait();};
 const mode=async id=>click('[data-span-mode="'+id+'"]'),editor=async id=>click('[data-span-editor="'+id+'"]');
 const field=k=>'[data-distributed-index="0"][data-distributed-field="'+k+'"]';
 const fixture={...handSamples[2].input,componentLoads:[],continuousSpansCsv:'6',overhangM:0,supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true,axialFixed:true},S2:{twoWay:true,axialFixed:true}},temperatureC:150,installationTemperatureC:0,thermalExpansionMicroPerC:15,thermalAxialMode:'RESTRAINTS',sectionOverrides:[{physicalUid:'taper',kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:100,endWallMm:5,divisions:1}],fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5,supportClass:'FLEXIBLE'}}};
 const f=path.join(workspace,'enhancement-input.project.json');await writeFile(f,JSON.stringify(createSpanProject(fixture,{}, {name:'Engineering enhancement browser proof'})));
 await $('#span-project-file').setInputFiles(f);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Engineering enhancement browser proof');
 const save=async(id,name)=>{if(id!=='#span-save-file'){const menu=$('#span-export-menu');if(!(await menu.evaluate(e=>e.open)))await menu.locator('summary').click();}const pending=page.waitForEvent('download');await $(id).click();const target=path.join(workspace,name);await (await pending).saveAs(target);return target;};
 const report=async name=>JSON.parse(await readFile(await save('#span-export-results',name+'.json'),'utf8'));
 const op=r=>r.cases.find(c=>c.name==='OPERATING');
 await mode('analysis');await editor('supports');
 for(const site of ['S1 (Anchor)','S2']){await click('[data-span-support-pick="'+site+'"]');await select('[data-support-id="'+site+'"][data-support-field="lateralRestraint"]','PIN');}
 await editor('loads');const initial=await report('enhancement-initial');
 near(op(initial).vibration.fit.governing.lof,159.8561058863291);near(op(initial).vibration.fit.governing.stationMm,6000);
 assert.equal(op(initial).stability.status,'SCREENED');
 await click('#span-distributed-add');await edit(field('startM'),1);await edit(field('endM'),5);await edit(field('forceNPerM'),100);await select(field('caseName'),'OPERATING');await select(field('ownership'),'EXTERNAL_FORCE');
 const force=await report('enhancement-external');near(force.result.totalForceN-initial.result.totalForceN,400);near(op(force).vibration.frequency.totalMassKg,op(initial).vibration.frequency.totalMassKg);
 await select(field('ownership'),'ATTACHED_WEIGHT');const attached=await report('enhancement-attached');near(attached.result.totalForceN,force.result.totalForceN);near(op(attached).vibration.frequency.totalMassKg-op(force).vibration.frequency.totalMassKg,400/9.81);near(attached.cases[1].totalForceN,initial.cases[1].totalForceN);
 await mode('vibration');assert.match(await $('[data-span-fit-status]').innerText(),/CALCULATED/);
 const saved=await save('#span-save-file','enhancement-saved.project.json');const csv=await readFile(await save('#span-export-csv','enhancement.csv'),'utf8');assert.match(csv,/"ATTACHED_WEIGHT"/);assert.match(csv,/"STABILITY"/);assert.match(csv,/"Assessment station"/);
 await $('#span-project-file').setInputFiles(saved);await wait();await mode('analysis');await editor('loads');assert.equal(await $(field('ownership')).inputValue(),'ATTACHED_WEIGHT');
 await page.screenshot({path:path.join(workspace,'enhancement-loads.png')});
 const evidence={taperEndpoint:op(initial).vibration.fit.governing,compression:op(initial).stability.governing,externalMass:op(force).vibration.frequency.totalMassKg,attachedMass:op(attached).vibration.frequency.totalMassKg,staticDelta:400,reopened:true};console.log('ENHANCEMENT_BROWSER_PROOF '+JSON.stringify(evidence));await writeFile(path.join(workspace,'enhancement-browser-proof.json'),JSON.stringify(evidence));
}
