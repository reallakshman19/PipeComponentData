import assert from 'node:assert/strict';
import test from 'node:test';
import {findBrowserExecutable,startStaticServer,launchBrowserCdp} from './browserHarness.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('Chromium: basic navigation, advanced re-enable and hidden restored project',async()=>{
 const exe=findBrowserExecutable();assert.ok(exe,'Chromium required');const {server,port,failedRequests}=await startStaticServer();let browser;
 try{
  browser=await launchBrowserCdp(exe,{advanced:false});const {cdp}=browser;
  const evaluate=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
  const until=async(expr,label)=>{for(let i=0;i<150;i++){if(await evaluate(expr))return;await pause(100);}throw Error('Missing '+label);};
  const click=async sel=>{assert.equal(await evaluate('(()=>{const x=document.querySelector('+JSON.stringify(sel)+');if(!x)return false;x.click();return true;})()'),true,sel);};
  const change=async(sel,val)=>{assert.equal(await evaluate('(()=>{const x=document.querySelector('+JSON.stringify(sel)+');if(!x)return false;x.value='+JSON.stringify(val)+';x.dispatchEvent(new Event("change",{bubbles:true}));return true;})()'),true,sel);};
  const selector=s=>'Boolean(document.querySelector('+JSON.stringify(s)+'))';const url='http://127.0.0.1:'+port+'/pipetools/index.html';
  await cdp('Page.navigate',{url});await until(selector('[data-module="2D Bundle Calc"]'),'basic toolbar');
  assert.equal(await evaluate(selector('[data-module="3D Stress & Network"]')),false);
  await click('[data-module="2D Bundle Calc"]');await until(selector('[data-bundle-nav="simp"]'),'Bundle');assert.equal(await evaluate(selector('[data-bundle-nav="project"]')),false);await click('[data-bundle-nav="simp"]');await until(selector('[data-simp-field="staticAnalysisMethod"]'),'simplified method');assert.equal(await evaluate(selector('[data-bundle-shared-review]')),false);
  // Exercise the actual basic workspace controls. Invalid optional case input
  // must not replace the nominal result; navigation preserves authored text.
  await until(selector('[data-simp-code-spec]'),'simplified code editor');
  await until(selector('[data-simp-seg-field="bodyCogFraction"]'),'rigid COG input');
  assert.equal(await evaluate('Array.from(document.querySelector(\'[data-simp-seg-field="componentType"]\').options).some(o=>o.value==="RIGID")'),true);
  await change('[data-simp-code-spec]','{');await until('document.body.innerText.includes("NOT_ASSESSED")','simplified malformed case warning');
  await click('[data-bundle-nav="loop"]');await until(selector('[data-loop-code-spec]'),'loop code editor');
  await change('[data-loop-code-spec]','{');await until('document.body.innerText.includes("NOT_ASSESSED")','loop malformed case warning');
  await click('[data-bundle-nav="rack"]');await until(selector('[data-rack-code-spec]'),'bundle line code editor');
  const lineSpec=await evaluate('document.querySelector("[data-rack-code-spec]").getAttribute("data-rack-code-spec")');
  const lineSelector='[data-rack-code-spec="'+lineSpec+'"]';
  await change(lineSelector,'{');await until('document.body.innerText.includes("NOT_ASSESSED")','bundle malformed case warning');
  await click('[data-bundle-nav="simp"]');await until('document.querySelector("[data-simp-code-spec]")?.value==="{"','simplified authored text retained');
  await change('[data-simp-code-spec]','');
  await change('[data-code-structured] > label select','ASME B31.3-2022');
  await change('[data-code-group="case"] [data-code-field="id"]','SUS');
  await change('[data-code-group="case"] [data-code-field="category"]','SUSTAINED');
  await click('[data-code-group="case"] [data-code-apply]');
  await until('JSON.parse(document.querySelector("[data-simp-code-spec]")?.value||"{}").cases?.[0]?.id==="SUS"','structured case serialized');
  await change('[data-simp-code-spec]','');
  await click('[data-bundle-nav="loop"]');await until('document.querySelector("[data-loop-code-spec]")?.value==="{"','loop authored text retained');await change('[data-loop-code-spec]','');
  await click('[data-bundle-nav="rack"]');await until('document.querySelector('+JSON.stringify(lineSelector)+')?.value==="{"','bundle authored text retained');await change(lineSelector,'');
  await click('[data-module="Section Designer"]');await until(selector('[data-sd-center-tab="section"]'),'section');assert.equal(await evaluate(selector('[data-sd-center-tab="structural3d"]')),false);assert.equal(await evaluate(selector('[data-sd-open-network]')),false);await click('[data-sd-center-tab="loopPlan"]');
  await click('[data-module="Settings"]');await until(selector('[data-setting-field="showAdvanced3d"]'),'settings');await change('[data-setting-field="showAdvanced3d"]','true');await until(selector('[data-module="3D Stress & Network"]'),'advanced visible');await click('[data-module="3D Stress & Network"]');await until(selector('#n3d-source'),'network');await change('#n3d-source','orthogonal3d');await until('document.querySelector("#n3d-source")?.value==="orthogonal3d"','sample selected');
  // Change the real persisted preference without changing the last active module, then reload.
  await evaluate('(()=>{const key="pipetools.ui.settings.v1";const s=JSON.parse(localStorage.getItem(key));s.showAdvanced3d=false;localStorage.setItem(key,JSON.stringify(s));})()');await cdp('Page.navigate',{url});await until(selector('[data-bundle-nav="simp"]'),'restored basic workspace');assert.equal(await evaluate(selector('#n3d-source')),false);
  await click('[data-module="Settings"]');await until(selector('[data-setting-field="showAdvanced3d"]'),'settings after reload');await change('[data-setting-field="showAdvanced3d"]','true');await until(selector('[data-module="3D Stress & Network"]'),'advanced restored');await click('[data-module="3D Stress & Network"]');await until('document.querySelector("#n3d-source")?.value==="orthogonal3d"','advanced source preserved');
  assert.deepEqual(failedRequests,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
