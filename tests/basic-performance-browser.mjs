import {chromium} from 'playwright';
import {startStaticServer} from './browserHarness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.execution-browser');await mkdir(work,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');
 const records=await page.evaluate(async()=>{const {createInitialBundleState}=await import('/pipetools/js/bundle/bundleState.js'),{solveRack}=await import('/pipetools/js/bundle/bundleMath.js'),{basicBundleCalculation}=await import('/pipetools/js/common/basicCalculationCache.js'),records=[];
 for(const n of [2,5,10]){const b=createInitialBundleState({bundleUnits:'Imperial',defaultStaticMethod:'physical-flexibility-cases'});b.rackRows=Array.from({length:n},(_,i)=>({...b.rackRows[0],id:i+1,nps:'4',sch:'40',sectionRef:{id:'P',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,dryWeightKgPerM:16},materialProps:{E_psi:28e6,expansionInPer100ft:1.5,warnings:[]},startAnch:0,endAnch:100,spacing:30,loopWidth:12,loopDepth:15,insul:0,sg:1}));const owner={},first=basicBundleCalculation(owner,'rack',b);if(!first.result.valid)throw Error('Invalid real bundle');for(let i=0;i<5;i++){for(const mode of ['direct','cached']){const start=performance.now(),result=mode==='direct'?solveRack(b):basicBundleCalculation(owner,'rack',b).result,ms=performance.now()-start;if(JSON.stringify(result)!==JSON.stringify(first.result))throw Error('Result mismatch');records.push({n,repeat:i+1,mode,ms});}}}return records;});
 assert.equal(records.length,30);
 await page.locator('[data-module="2D Bundle Calc"]').click();await page.locator('[data-bundle-nav="rack"]').click();const shell=page.locator('[data-bundle-active="rack"]');await shell.waitFor();const read=async()=>Number(await shell.getAttribute('data-basic-solves'));let baseline=await read();const view=[],physical=[];
 for(let i=0;i<10;i++){await page.locator('#theme-toggle-btn').click();await page.waitForTimeout(150);view.push(await read());}assert.ok(view.every(v=>v===baseline),'view-only recalculation '+JSON.stringify(view));
 const depth=page.locator('[data-rack-field="loopDepth"]').first();for(let i=0;i<10;i++){const value=String(Number(await depth.inputValue())+.1);await depth.fill(value);await depth.dispatchEvent('change');await page.waitForFunction(n=>Number(document.querySelector('[data-bundle-active="rack"]')?.dataset.basicSolves)>n,baseline+i);physical.push(await read());}assert.deepEqual(physical,Array.from({length:10},(_,i)=>baseline+i+1));assert.deepEqual(errors,[]);
 const evidence={records,view,physical,baseline};await writeFile(path.join(work,'opt07-basic-performance.json'),JSON.stringify(evidence,null,2));console.log('OPT07_BASIC_PERFORMANCE '+JSON.stringify(evidence));
}finally{await browser.close();await new Promise(r=>server.close(r));}
