import {exerciseRecoveryParity} from './pipe-span-recovery-browser.mjs';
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
 near(initial.thermal.peakAxialStressMPa,-2*fixture.youngsModulusNmm2*.00225);near(initial.thermal.peakAxialStationMm,6000);
 await click('#span-distributed-add');await edit(field('startM'),1);await edit(field('endM'),5);await edit(field('forceNPerM'),100);await select(field('caseName'),'OPERATING');await select(field('ownership'),'EXTERNAL_FORCE');
 const force=await report('enhancement-external');near(force.result.totalForceN-initial.result.totalForceN,400);near(op(force).vibration.frequency.totalMassKg,op(initial).vibration.frequency.totalMassKg);
 await select(field('ownership'),'ATTACHED_WEIGHT');const attached=await report('enhancement-attached');near(attached.result.totalForceN,force.result.totalForceN);near(op(attached).vibration.frequency.totalMassKg-op(force).vibration.frequency.totalMassKg,400/9.81);near(attached.cases[1].totalForceN,initial.cases[1].totalForceN);
 await mode('vibration');assert.match(await $('[data-span-fit-status]').innerText(),/CALCULATED/);
 const saved=await save('#span-save-file','enhancement-saved.project.json');const csv=await readFile(await save('#span-export-csv','enhancement.csv'),'utf8');assert.match(csv,/"ATTACHED_WEIGHT"/);assert.match(csv,/"STABILITY"/);assert.match(csv,/"Assessment station"/);
 await $('#span-project-file').setInputFiles(saved);await wait();await mode('analysis');await editor('loads');assert.equal(await $(field('ownership')).inputValue(),'ATTACHED_WEIGHT');
 await page.screenshot({path:path.join(workspace,'enhancement-loads.png')});
 const correctionFixture={...fixture,hydrotestTemperatureC:150,emptyTemperatureC:150,componentLoads:[{kind:'VALVE',physicalUid:'gross',chainageM:5,lengthM:1,massKg:200,hydrotestMassKg:220,emptyMassKg:180,massMode:'REPLACE',massSource:'USER_ENTERED'}],supportPositionsCsv:'0,5,6',supportOverrides:{...fixture.supportOverrides,S2:{twoWay:true,bearingLengthMm:100,bearingWidthMm:4,bearingAllowableMPa:67},S3:{twoWay:true,axialFixed:true,lateralRestraint:'PIN'}}};
 const cf=path.join(workspace,'local-properties.project.json');await writeFile(cf,JSON.stringify(createSpanProject(correctionFixture,{}, {name:'Local properties corrective proof'})));await $('#span-project-file').setInputFiles(cf);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Local properties corrective proof');
 const corrected=await report('local-properties-results'),q0=9.81*Math.PI/4*((200**2-180**2)*7850+180**2*1000)/1e6,F=x=>x-x*x/12+x**3/432,removed=q0*(F(5.5)-F(4.5));
 near(corrected.components[0].removedN,removed);near(corrected.thermal.peakAxialStressMPa,-2*fixture.youngsModulusNmm2*.00225);near(corrected.supports[1].bearing.odMm,200-100*5/6);near(corrected.supports[1].bearing.effectiveWallMm,(200-100*5/6)/20);
 for(const c of corrected.cases){const q=c.name==='EMPTY'?9.81*Math.PI/4*(200**2-180**2)*7850/1e6:q0,m={OPERATING:200,HYDROTEST:220,EMPTY:180}[c.name];near(c.totalForceN,q*(F(6)-F(5.5)+F(4.5))+m*9.81);near(c.vibration.frequency.totalMassKg,c.totalForceN/9.81);}
 const correctedCsv=await readFile(await save('#span-export-csv','local-properties.csv'),'utf8');assert.match(correctedCsv,/"Integrated compliance"/);assert.match(correctedCsv,/"Removed gravity"/);assert.match(correctedCsv,/"Contact OD"/);
 const proof={peakAxialMPa:corrected.thermal.peakAxialStressMPa,peakStationMm:corrected.thermal.peakAxialStationMm,removedN:corrected.components[0].removedN,contact:corrected.supports[1].bearing,cases:corrected.cases.map(c=>({name:c.name,forceN:c.totalForceN,massKg:c.vibration.frequency.totalMassKg}))};console.log('LOCAL_PROPERTIES_BROWSER_PROOF '+JSON.stringify(proof));await writeFile(path.join(workspace,'local-properties-proof.json'),JSON.stringify(proof,null,2));
 const ownerFixture={...correctionFixture,additionalWeightNPerM:100,componentLoads:[{...correctionFixture.componentLoads[0],replacementInsulationOwnership:'RETAIN',replacementAdditionalOwnership:'RETAIN'}]};
 const ownerFile=path.join(workspace,'owner-ledger.project.json');await writeFile(ownerFile,JSON.stringify(createSpanProject(ownerFixture,{}, {name:'Mass owner browser proof'})));await $('#span-project-file').setInputFiles(ownerFile);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='Mass owner browser proof');await mode('analysis');await editor('loads');
 const ownerField='[data-component-index="0"][data-component-field="replacementAdditionalOwnership"]';assert.equal(await $(ownerField).inputValue(),'RETAIN');const retain=await report('owner-retained');await select(ownerField,'REPLACE');const replace=await report('owner-replaced');near(retain.result.totalForceN-replace.result.totalForceN,100);near(op(retain).vibration.frequency.totalMassKg-op(replace).vibration.frequency.totalMassKg,100/9.81);
 const ownerSaved=await save('#span-save-file','owner-ledger-saved.project.json');await $('#span-project-file').setInputFiles(ownerSaved);await wait();await mode('analysis');await editor('loads');assert.equal(await $(ownerField).inputValue(),'REPLACE');const ownerCsv=await readFile(await save('#span-export-csv','owner-ledger.csv'),'utf8');assert.match(ownerCsv,/"MASS_OWNER"/);await page.screenshot({path:path.join(workspace,'owner-ledger-controls.png')});
 console.log('MASS_OWNER_BROWSER_PROOF '+JSON.stringify({retained:retain.result.totalForceN,replaced:replace.result.totalForceN,massDelta:op(retain).vibration.frequency.totalMassKg-op(replace).vibration.frequency.totalMassKg,reopened:true}));
 const evidence={taperEndpoint:op(initial).vibration.fit.governing,compression:op(initial).stability.governing,externalMass:op(force).vibration.frequency.totalMassKg,attachedMass:op(attached).vibration.frequency.totalMassKg,staticDelta:400,reopened:true};console.log('ENHANCEMENT_BROWSER_PROOF '+JSON.stringify(evidence));await writeFile(path.join(workspace,'enhancement-browser-proof.json'),JSON.stringify(evidence));
 await exerciseRecoveryParity(page,workspace);
}
