import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './browserHarness.mjs';

const {server,port}=await startStaticServer();
const origin=`http://127.0.0.1:${port}`,url=origin+'/pipetools/index.html';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:920}});
const page=await context.newPage(),exceptions=[];
page.on('pageerror',error=>exceptions.push(error.message));
page.setDefaultTimeout(15_000);
await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());

const at=selector=>page.locator(selector).first();
const click=selector=>at(selector).click();
const wait=selector=>at(selector).waitFor({state:'visible'});
const text=(selector,expected)=>page.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[selector,expected]);
const session=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering);
const choose=async(selector,value)=>{
  const field=at(selector);
  if(await field.inputValue()===value)return;
  const node=await field.elementHandle();
  await field.selectOption(value);
  await page.waitForFunction(el=>!el.isConnected,node);
  await node.dispose();
};
const enter=async(selector,value)=>{
  const field=at(selector);
  if(await field.inputValue()===value)return;
  const node=await field.elementHandle();
  await field.fill(value);
  await field.press('Tab');
  await page.waitForFunction(el=>!el.isConnected,node);
  await node.dispose();
};
const assertFits=async(selector,minHeight)=>{
  // Measure the connected current SVG; worker redraws replace DOM nodes.
  // The original size requirements remain mandatory.
  const handle=await page.waitForFunction(([s,h])=>{const el=document.querySelector(s);if(!el?.isConnected)return false;const r=el.getBoundingClientRect();return r.height>=h&&r.width>230?{width:r.width,height:r.height}:false;},[selector,minHeight]).catch(async error=>{
    const state=await page.evaluate(s=>{const el=document.querySelector(s);return {viewport:innerWidth,ancestors:el?Array.from((function*(n){while(n){yield n;n=n.parentElement;}})(el),n=>({tag:n.tagName,id:n.id,display:getComputedStyle(n).display,width:n.getBoundingClientRect().width,height:n.getBoundingClientRect().height})):[]};},selector);
    throw Error('Drawing never reached usable dimensions: '+JSON.stringify(state),{cause:error});
  });
  const bounds=await handle.jsonValue();await handle.dispose();
  assert.ok(bounds.height>=minHeight&&bounds.width>230,JSON.stringify(bounds));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
};

try {
  await page.goto(url+'?fresh=1');
  await click('[data-module="Section Designer"]');
  await choose('[data-sd-preset]','bm03');
  await wait('#sd-section-svg');
  await assertFits('#sd-section-svg',250);
  assert.equal(await page.locator('.sd-minimap-svg').count(),3);
  assert.match(await at('[data-minimap-line="L8"]').textContent(),/H unavailable/);
  await click('[data-sd-center-tab="loopPlan"]');
  await assertFits('#sd-loop-plan-svg',250);
  await text('.sd-plan-status','Route unavailable for L8');

  await choose('[data-sd-preset]','mixed3TierSupported');
  await click('[data-sd-center-tab="section"]');
  await wait('#sd-section-svg');
  await wait('[data-minimap-reserve="2"]');
  await click('[data-sd-center-tab="loopPlan"]');
  assert.equal(await page.locator('#sd-loop-plan-svg [data-loop-line-id]').count(),3);
  await click('[data-minimap-open-tier="2"]');
  await wait('#sd-loop-plan-svg [data-plan-reserve-tier="2"]');
  assert.equal(await page.locator('#sd-loop-plan-svg [data-loop-line-id]').count(),0);
  await text('.sd-plan-status','Tier 2 future space');
  await choose('[data-loop-tier-filter]','3');
  await choose('[data-rack-plan-projection]','ISO');
  await at('#sd-loop-plan-svg [data-loop-line-id="L3"]').press('Enter');
  await page.waitForFunction(()=>document.querySelector('[data-loop-line-id="L3"]')?.getAttribute('aria-pressed')==='true');
  assert.equal(await at('[data-loop-line-id="L3"]').getAttribute('data-plan-spatial'),'true');
  assert.match(await at('[data-loop-line-id="L3"]').getAttribute('aria-label'),/1.83 m rise/);
  await page.setViewportSize({width:390,height:844});
  await assertFits('#sd-loop-plan-svg',250);
  await click('[data-sd-center-tab="section"]');
  await assertFits('#sd-section-svg',250);

  await click('[data-module="2D Bundle Calc"]');
  await click('[data-bundle-nav="screening2d"]');
  await choose('[data-scr-field="mode"]','RACK_LINKED_STATIC');
  await choose('[data-scr-field="rackLineId"]','L3');
  await wait('[data-component-copy="L3"]:enabled');
  const initialRack=(await session()).sectionDesigner;
  await click('[data-component-copy="L3"]');
  await wait('[data-component-route-table]');
  const firstNode=await at('[data-component-node]').getAttribute('data-component-node');
  await enter(`[data-component-node="${firstNode}"] [data-component-node-field="y"]`,'5');
  assert.deepEqual((await session()).sectionDesigner.lines,initialRack.lines);
  await click('[data-component-save]');
  await text('[data-component-copy-status]','Saved route to L3');
  const updated=(await session()).sectionDesigner.lines;
  assert.deepEqual(updated.slice(0,2),initialRack.lines.slice(0,2));
  assert.equal(updated[2].physicalRoute.geometry.nodes[0].y,5);
  await click('[data-linked-open-owner]');
  await wait('#sd-section-svg');
  assert.equal((await session()).sectionDesigner.selectedLineId,'L3');
  await click('[data-minimap-open-tier="3"]');
  await wait('[data-loop-line-id="L3"]');
  assert.match(await at('[data-loop-line-id="L3"]').getAttribute('aria-label'),/Tier 3/);

  await page.setViewportSize({width:1440,height:920});
  await click('[data-module="2D Bundle Calc"]');
  await choose('[data-scr-field="mode"]','COMPONENT_TABLE');
  await click('[data-component-empty]');
  await click('[data-component-add-node]');
  await enter('[data-component-node="N1"] [data-component-node-field="x"]','0');
  await enter('[data-component-node="N1"] [data-component-node-field="y"]','0');
  await choose('[data-component-node="N1"] [data-component-node-field="restraint"]','ANCHOR');
  await click('[data-component-add-support]');
  await enter('[data-component-node="N2"] [data-component-node-field="x"]','1000');
  await enter('[data-component-node="N2"] [data-component-node-field="y"]','0');
  await enter('[data-component-node="N2"] [data-component-load="x"]','1000');
  await click('[data-component-add-member="PIPE"]');
  await choose('[data-component-member="M1"] [data-component-member-field="startNodeId"]','N1');
  await choose('[data-component-member="M1"] [data-component-member-field="endNodeId"]','N2');
  await enter('[data-component-member="M1"] [data-component-member-field="diameter"]','114.3');
  await enter('[data-component-member="M1"] [data-component-member-field="thickness"]','6');
  await text('[data-linked-support="N1"]','-1000.000');
  assert.equal(await at('[data-component-node="N2"] [data-component-node-field="restraint"]').inputValue(),'VERTICAL');

  for(const [kind,field] of [['ELBOW','[data-component-elbow="radiusMm"]'],['TEE','.component-fitting-detail'],['REDUCER','[data-component-outlet="outletOdMm"]']]){
    await click(`[data-component-add-member="${kind}"]`);
    await wait(field);
    await text('#solver-results','INPUTS NEEDED');
    await page.locator('[data-component-remove-member]').last().click();
    await text('[data-linked-support="N1"]','-1000.000');
  }
  await choose('[data-workspace-execution]','worker');
  await text('[data-workspace-execution-status]','Execution: worker');
  await text('[data-linked-support="N1"]','-1000.000');
  await page.goto(url);
  await wait('[data-component-route-table]');
  assert.equal(await at('[data-component-node="N2"] [data-component-load="x"]').inputValue(),'1000');
  await text('[data-linked-support="N1"]','-1000.000');
  for(const width of [320,375,390,430]){
    await page.setViewportSize({width,height:844});
    await page.locator('#linked-route-svg').waitFor({state:'visible'});
    await assertFits('#linked-route-svg',225);
  }
  assert.deepEqual(exceptions,[]);
  console.log('PASS BM-03 recovery, the mixed 3-tier rack and the component table at desktop and narrow widths');
} finally {
  if(exceptions.length)console.error(exceptions);
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
