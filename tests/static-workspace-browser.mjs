import assert from 'node:assert/strict';
import test from 'node:test';
import {findBrowserExecutable,startStaticServer,launchBrowserCdp} from './browserHarness.mjs';

const pause=ms=>new Promise(r=>setTimeout(r,ms));
test('Actual Chromium: basic static workspace route edit, support selection, view reuse and reload',async()=>{
 const exe=findBrowserExecutable();
 assert.ok(exe,'A Chromium/Chrome/Edge executable is required for this browser diagnostic.');
 const {server,port,failedRequests}=await startStaticServer();
 let browser;
 try{
  browser=await launchBrowserCdp(exe);const {cdp}=browser;
  const evalPage=async expression=>{const r=await cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value;};
  const until=async(expression,label)=>{for(let i=0;i<150;i++){const v=await evalPage(expression);if(v)return v;await pause(100);}throw Error('Browser did not reach '+label);};
  const click=selector=>evalPage('document.querySelector('+JSON.stringify(selector)+')?.click()');
  const change=async(selector,value)=>{const ok=await evalPage(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return false;el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);assert.equal(ok,true,selector);};
  await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/pipetools/index.html`});
  await until('Boolean(document.querySelector(\'[data-module="3D Stress & Network"]\'))','application module toolbar');
  await click('[data-module="3D Stress & Network"]');
  await until('Boolean(document.querySelector("#n3d-source"))','network source selection');
  await change('#n3d-source','orthogonal3d');
  await until('Boolean(document.querySelector("#n3d-svg [data-route-node-hit]"))','real 3D sample');
  const foreground=await until(`(()=>{const h=document.querySelector('[data-static-execution]'),r=document.querySelector('[data-static-result]');return h?.dataset.staticExecution==='foreground'&&r?.textContent.includes('MPa')?r.textContent:null;})()`,'foreground engineering output');
  await change('#n3d-execution','worker');
  const workerOutput=await until(`(()=>{const h=document.querySelector('[data-static-execution]'),r=document.querySelector('[data-static-result]');return h?.dataset.staticExecution==='worker'&&h.dataset.staticPending==='false'&&r?.textContent.includes('MPa')?r.textContent:null;})()`,'actual worker engineering output');
  assert.equal(workerOutput,foreground,'foreground and background route results agree');
  const parity=await evalPage(`(async()=>{const {createDefaultEngine}=await import('/src/engine/index.js'),{createStaticSolveCache}=await import('/pipetools/js/network3d/solveCache.js'),{createBackgroundSolveCache}=await import('/pipetools/js/network3d/backgroundSolveCache.js');const engine=createDefaultEngine(),sync=createStaticSolveCache(engine.runSolver),cache=createBackgroundSolveCache(sync),owner={},geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'S',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel',meta:{massKg:0}}]},base={thermalEnabled:false,modulusMPa:200000,shearModulusMPa:80000,accelerationMmS2:[0,0,0]},p1={geometry,settings:{...base,nodeOverrides:{B:{loads:{z:-1000}}}}},p2={geometry,settings:{...base,nodeOverrides:{B:{loads:{z:-2000}}}}};try{const first=cache.run(owner,'spatial-frame-3d',p1);const second=cache.run(owner,'spatial-frame-3d',p2);let last;for(let i=0;i<200;i++){last=cache.run(owner,'spatial-frame-3d',p2);if(!last.pending)break;await new Promise(r=>setTimeout(r,20));}const expected=sync(owner,'spatial-frame-3d',p2);return {pending:[first.pending,second.pending],execution:last.execution,parity:JSON.stringify(last.result?.results)===JSON.stringify(expected.result.results),reaction:last.result?.results?.nodeResults?.A?.reaction?.[2]};}finally{cache.dispose(owner);}})()`);
  assert.deepEqual(parity.pending,[true,true]);assert.equal(parity.execution,'worker');assert.equal(parity.parity,true);assert.ok(Math.abs(parity.reaction-2000)<1e-6,'superseded result never published');
  await change('#n3d-execution','foreground');
  await until(`document.querySelector('[data-static-execution]')?.dataset.staticExecution==='foreground'`,'foreground restored');
  await click('#n3d-copy-route');
  await until('Boolean(document.querySelector("[data-route-node]"))','editable geometry');
  const initial=await evalPage('document.querySelectorAll("[data-route-node]").length');
  assert.ok(initial>=3);
  await change('[data-route-view]','XZ');
  await until('document.querySelector("[data-route-view]")?.value==="XZ"','XZ view');
  await until('document.querySelector("[data-static-solve-reused]")?.dataset.staticSolveReused==="true"','reused static analysis');
  const node=await evalPage('document.querySelector("[data-route-node-hit]")?.dataset.routeNodeHit');
  assert.ok(node);const sel='[data-route-node="'+node+'"] [data-route-node-field="x"]';
  const x0=await evalPage('Number(document.querySelector('+JSON.stringify(sel)+').value)');
  await change(sel,String(x0+100));
  await until('Number(document.querySelector('+JSON.stringify(sel)+')?.value)==='+String(x0+100),'edited coordinate');
  // Direct pointer drag is exercised through actual Chromium input events.
  await cdp('Page.bringToFront');
  const hit=await until(`(()=>{const g=document.querySelector('[data-route-node-hit="'+${JSON.stringify(node)}+'"]');const circle=g?.querySelector('circle');if(!circle)return null;circle.scrollIntoView({block:'center',inline:'center',behavior:'instant'});const b=circle.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return document.elementFromPoint(x,y)?.closest('[data-route-node-hit]')===g?{x,y}:null;})()`,'visible node pointer hit target');
  assert.ok(hit);
  await evalPage(`(()=>{window.__staticDragEvents=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{if(window.__staticDragEvents.length<30)window.__staticDragEvents.push({type,target:e.target.closest?.('[data-route-node-hit]')?.dataset.routeNodeHit??e.target.id,tag:e.target.tagName,cls:String(e.target.getAttribute?.('class')??''),clientX:e.clientX,clientY:e.clientY,scroll:document.querySelector('[data-static-workspace-scroll]')?.scrollTop});},true);})()`);
  const stable=await until(`(async()=>{const sample=()=>{const g=document.querySelector('[data-route-node-hit="'+${JSON.stringify(node)}+'"]'),b=g?.querySelector('circle')?.getBoundingClientRect();if(!b)return null;const x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);return document.elementFromPoint(x,y)?.closest('[data-route-node-hit]')===g?{x,y,g}:null;};let a=sample();if(!a)return null;for(let i=0;i<4;i++){await new Promise(requestAnimationFrame);const b=sample();if(!b||a.g!==b.g||a.x!==b.x||a.y!==b.y)return null;a=b;}return {x:a.x,y:a.y};})()`,'stable visible pointer target after rendering');
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:stable.x,y:stable.y,button:'none',buttons:0});
  await until(`window.__staticDragEvents.some(e=>e.type==='pointermove'&&e.target===${JSON.stringify(node)})`,'real hover on node');
  console.log('Target before pointer input: '+JSON.stringify(stable));
  await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:stable.x,y:stable.y,button:'left',buttons:1,clickCount:1});
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:stable.x+20,y:stable.y,button:'left',buttons:1});
  await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:stable.x+20,y:stable.y,button:'left',buttons:0,clickCount:1});
  try{await until('Number.isFinite(Number(document.querySelector('+JSON.stringify(sel)+')?.value))&&Number(document.querySelector('+JSON.stringify(sel)+')?.value)!=='+String(x0+100),'graphical node movement');}catch(e){console.log('Pointer diagnostic: '+JSON.stringify(await evalPage('window.__staticDragEvents')));console.log('Page errors: '+JSON.stringify(browser.errors));throw e;}
  console.log('Pointer diagnostic: '+JSON.stringify(await evalPage('window.__staticDragEvents')));
  const xSaved=await evalPage('Number(document.querySelector('+JSON.stringify(sel)+').value)');
  assert.ok(Number.isFinite(xSaved));
  const timings=[];
  for(const v of ['XY','YZ','ISO','XZ','XY','ISO']){
   const t=Date.now();await change('[data-route-view]',v);
   await until('document.querySelector("[data-route-view]")?.value==='+JSON.stringify(v)+'&&document.querySelector("[data-static-solve-reused]")?.dataset.staticSolveReused==="true"','projection reuse '+v);
   timings.push(Date.now()-t);
  }
  await cdp('Page.reload',{ignoreCache:true});
  await until('Boolean(document.querySelector("#n3d-source"))||Boolean(document.querySelector(\'[data-module="3D Stress & Network"]\'))','reopened application');
  if(!await evalPage('Boolean(document.querySelector("#n3d-source"))'))await click('[data-module="3D Stress & Network"]');
  await until('Boolean(document.querySelector('+JSON.stringify(sel)+'))','reopened editable route');
  assert.equal(await evalPage('Number(document.querySelector('+JSON.stringify(sel)+').value)'),xSaved);
  const exceptions=browser.errors.filter(x=>x.startsWith('PageException'));
  assert.deepEqual(exceptions,[]);
  console.log(JSON.stringify({browser:exe,nodeCount:initial,draggedNode:node,coordinateBefore:x0,coordinateAfter:xSaved,viewChanges:timings.length,viewInteractionMs:timings,medianViewInteractionMs:[...timings].sort((a,b)=>a-b)[Math.floor(timings.length/2)],pageExceptions:exceptions.length,failedRequests:failedRequests.slice(0,10)}));
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
});
