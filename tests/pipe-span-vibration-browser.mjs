import assert from 'node:assert/strict';
import path from 'node:path';
import {writeFile,readFile} from 'node:fs/promises';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
export async function exerciseVibration(page,workspace){
 const $=s=>page.locator(s),wait=()=>page.waitForTimeout(150),select=async(s,v)=>{await $(s).selectOption(v);await wait();},edit=async(s,v)=>{await $(s).fill(String(v));await $(s).press('Tab');await wait();};
 const p={...handSamples[2].input,componentLoads:[],fitPhase:'LIQUID',fitFlowBasis:'VELOCITY',fitFlowValue:4.2,modalCellM:.25};
 const filename=path.join(workspace,'fit-frequency.project.json');await writeFile(filename,JSON.stringify(createSpanProject(p,{}, {name:'FIT frequency proof'})));await $('#span-project-file').setInputFiles(filename);await page.waitForFunction(()=>document.querySelector('#span-project-name')?.value==='FIT frequency proof');
 await $('[data-span-mode="fit"]').click();await wait();
 const freq=async()=>Number(await $('[data-frequency-mode="1"]').getAttribute('data-frequency-hz')),lof=async()=>Number(await $('[data-fit-lof]').getAttribute('data-fit-lof'));
 const D=.2,t=.01,d=D-2*t,I=Math.PI*(D**4-d**4)/64,m=Math.PI*(D**2-d**2)/4*7850+Math.PI*d*d/4*1000,expected=Math.PI/(2*36)*Math.sqrt(210e9*I/m);
 const near=(a,b,t=2e-4)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=Math.abs(b)*t,a+' != '+b);
 near(await freq(),expected);assert.equal(await $('[data-frequency-mode]').count(),3);const initial=await lof();assert.ok(initial>0);
 await edit('#span-fitFlowValue',8.4);near(await lof(),initial*4,1e-8);near(await freq(),expected);
 await select('#span-fitPhase','GAS');assert.equal(await $('[data-fit-status]').getAttribute('data-fit-status'),'UNDEFINED');await edit('#span-fitGasViscosityPaS',.00002);assert.equal(await $('[data-fit-status]').getAttribute('data-fit-status'),'CALCULATED');
 await select('#span-fitPhase','LIQUID');await select('#span-gravityCase','EMPTY');assert.equal(await $('[data-fit-status]').getAttribute('data-fit-status'),'NOT_APPLICABLE');assert.ok(await freq()>expected);
 await select('#span-gravityCase','OPERATING');near(await freq(),expected);near(await lof(),initial*4,1e-8);
 const menu=$('#span-export-menu');await menu.locator('summary').click();const download=page.waitForEvent('download');await $('#span-export-results').click();const output=path.join(workspace,'fit-frequency-results.json');await (await download).saveAs(output);const report=JSON.parse(await readFile(output,'utf8'));near(report.frequency.modes[0].frequencyHz,expected);near(report.fit.governing.lof,initial*4,1e-8);
 await page.screenshot({path:path.join(workspace,'fit-frequency.png')});console.log('VIBRATION_BROWSER_PROOF '+JSON.stringify({expectedHz:expected,actualHz:await freq(),modes:3,initialLof:initial,quadrupledLof:await lof(),missingViscosity:true,caseIsolation:true,report:true}));
}
