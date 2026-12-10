import assert from 'node:assert/strict';
import test from 'node:test';
import {findBrowserExecutable,startStaticServer,launchBrowserCdp} from './browserHarness.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
for(const [viewport,width,height,mobile] of [['desktop',1440,900,false],['mobile',390,844,true]])test('Chromium '+viewport+': visible basic surfaces, shared rack method and stored edits',async()=>{
 const exe=findBrowserExecutable();assert.ok(exe,'Chromium required');const {server,port,failedRequests}=await startStaticServer();let browser;
 try{browser=await launchBrowserCdp(exe,{advanced:false});const {cdp}=browser;
 await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
 const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const until=async(expr,label)=>{for(let i=0;i<200;i++){if(await ev(expr))return;await pause(100);}throw Error('Missing '+label);};
 const sel=s=>'Boolean(document.querySelector('+JSON.stringify(s)+'))',click=async s=>{await until(sel(s),s);await ev('document.querySelector('+JSON.stringify(s)+').click()');},change=async(s,v)=>{await until(sel(s),s);await ev('(()=>{const x=document.querySelector('+JSON.stringify(s)+');x.value='+JSON.stringify(v)+';x.dispatchEvent(new Event("change",{bubbles:true}));})()');},val=(s,v)=>'document.querySelector('+JSON.stringify(s)+')?.value==='+JSON.stringify(v);
 await cdp('Page.navigate',{url:'http://127.0.0.1:'+port+'/pipetools/index.html'});await until(sel('[data-module="Section Designer"]'),'modules');assert.equal(await ev(sel('[data-module="3D Stress & Network"]')),false);
 await click('[data-module="Section Designer"]');const method='[data-sd-global="staticAnalysisMethod"]';await change(method,'piping-load-cases');await until(val(method,'piping-load-cases'),'rack method selected');assert.equal(await ev(sel('[data-sd-center-tab="structural3d"]')),false);assert.equal(await ev(sel('[data-sd-center-tab="sharedProject"]')),false);
 await click('[data-module="2D Bundle Calc"]');await click('[data-bundle-nav="loop"]');assert.equal(await ev(sel('[data-bundle-nav="project"]')),false);const sync='[data-bundle-sync-line]';await until(sel(sync),'source picker');const id=await ev('document.querySelector("[data-bundle-sync-line]").options[1].value');await change(sync,id);await until(val('[data-loop-field="staticAnalysisMethod"]','piping-load-cases'),'handoff method');
 await click('[data-bundle-nav="rack"]');await until(sel('[data-rack-field="staticAnalysisMethod"]'),'rack fields');await click('[data-bundle-nav="simp"]');await until(sel('[data-simp-field="staticAnalysisMethod"]'),'simple fields');await change('[data-simp-field="staticAnalysisMethod"]','physical-flexibility-cases');await until(sel('#simp_out_max_se'),'real output');await until(sel('[data-engineering-export="json"]'),'export action');
 await cdp('Page.reload',{ignoreCache:true});await until(val('[data-simp-field="staticAnalysisMethod"]','physical-flexibility-cases'),'reloaded choice');await click('[data-module="Section Designer"]');await until(val(method,'piping-load-cases'),'owner restored');assert.deepEqual(failedRequests,[]);assert.deepEqual(browser.errors.filter(x=>x.startsWith('PageException')),[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
