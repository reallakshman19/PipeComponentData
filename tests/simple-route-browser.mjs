import assert from 'node:assert/strict';
import test from 'node:test';
import {findBrowserExecutable,startStaticServer,launchBrowserCdp} from './browserHarness.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('Chromium: simple route component, support and movement inputs persist with worker execution',async()=>{
 const exe=findBrowserExecutable();assert.ok(exe,'Chromium required');const {server,port,failedRequests}=await startStaticServer();let browser;
 try{browser=await launchBrowserCdp(exe,{advanced:false});const {cdp}=browser;
 const ev=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
 const until=async(expr,label)=>{for(let i=0;i<240;i++){if(await ev(expr))return;await pause(100);}throw Error('Missing '+label);};
 const sel=s=>'Boolean(document.querySelector('+JSON.stringify(s)+'))',click=s=>ev('document.querySelector('+JSON.stringify(s)+')?.click()');
 const change=async(s,v)=>{assert.equal(await ev('(()=>{const x=document.querySelector('+JSON.stringify(s)+');if(!x)return false;x.value='+JSON.stringify(v)+';x.dispatchEvent(new Event("change",{bubbles:true}));return true;})()'),true,s);};
 const value=(s,v)=>'document.querySelector('+JSON.stringify(s)+')?.value==='+JSON.stringify(v);
 const url='http://127.0.0.1:'+port+'/pipetools/index.html';await cdp('Page.navigate',{url});await until(sel('[data-module="2D Bundle Calc"]'),'module');await click('[data-module="2D Bundle Calc"]');await until(sel('[data-bundle-nav="simp"]'),'bundle');await click('[data-bundle-nav="simp"]');await until(sel('[data-simp-field="staticAnalysisMethod"]'),'simple route');
 const rad='[data-simp-seg-field="bendRadiusMm"]',support='[data-simp-seg-field="endSupport"]',mass='[data-simp-seg-field="pointMassKg"]',move='[data-simp-field="endMoveXMm"]';
 await change('[data-simp-field="staticAnalysisMethod"]','physical-flexibility-cases');await change(rad,'200');await change(support,'GUIDE_X');await change(mass,'25');await change(move,'1');await change('[data-workspace-execution]','worker');
 await until('document.querySelector("[data-workspace-execution-status]")?.textContent.includes("Execution: worker")&&Boolean(document.querySelector("#simp_out_max_se"))','actual worker result');
 await cdp('Page.reload',{ignoreCache:true});await until(sel(rad),'reloaded simple route');for(const [s,v] of [[rad,'200'],[support,'GUIDE_X'],[mass,'25'],[move,'1']])await until(value(s,v),s);await until(sel('#simp_out_max_se'),'reloaded numerical result');assert.deepEqual(failedRequests,[]);assert.deepEqual(browser.errors.filter(x=>x.startsWith('PageException')),[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
