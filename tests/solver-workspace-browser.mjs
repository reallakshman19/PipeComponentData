import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { startStaticServer, selectBrowserModule } from './browserHarness.mjs';

const {server,port}=await startStaticServer();
const origin=`http://127.0.0.1:${port}`, url=origin+'/pipetools/index.html';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:1440,height:900}});
const page=await context.newPage();
page.setDefaultTimeout(20_000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());

const negative=JSON.parse(readFileSync(new URL('../fixtures/negative/pipetools-workspace-choices.json',import.meta.url)));
const at=selector=>page.locator(selector).first();
const module=name=>selectBrowserModule(page,name);
const tab=name=>at(`[data-bundle-nav="${name}"]`).click();
const text=(selector,expected)=>page.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[selector,expected]);
const saveState=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering);
const choose=async(selector,value)=>{
  await at(selector).selectOption(value);
  await page.waitForFunction(([s,v])=>document.querySelector(s)?.value===v,[selector,value]);
};
const edit=async(selector,value)=>{
  const control=at(selector);
  const node=await control.elementHandle();
  await control.fill(value);
  await control.press('Tab');
  await page.waitForFunction(el=>!el.isConnected,node);
  await node.dispose();
};
async function seed(loopPatch={}) {
  await page.evaluate(async patch=>{
    const {createInitialBundleState}=await import('/pipetools/js/bundle/bundleState.js');
    const {guidedRackFixture}=await import('/tests/fixtures/solverWorkspaceFixture.mjs');
    const {engineeringSnapshot}=await import('/pipetools/js/storage/engineeringSession.js');
    const {saveSessionState}=await import('/pipetools/js/storage/hudStateStore.js');
    const b=createInitialBundleState({bundleUnits:'Imperial',defaultStaticMethod:'auto'});
    b.loop={...b.loop,...patch};
    saveSessionState({activeModule:'2D Bundle Calc',engineering:engineeringSnapshot({bundleState:b,sectionDesigner:guidedRackFixture()})});
  },loopPatch);
  await page.goto(url);
  await at('[data-loop-field="shape"]').waitFor();
}

async function proposal() {
  await at('[data-sd-study-alternatives]').click();
  await at('[data-rack-comparison-row="BASE"]').waitFor();
  assert.match(await at('#rack-study').innerText(),/Section Designer baseline.*Unassessed/s);
  assert.equal(await at('[data-rack-study]').evaluate(el=>el.open),false);
  assert.equal(await at('[data-guided-rack-field="lineId"]').inputValue(),'L1');
  await choose('[data-guided-rack-field="bayId"]','SOUTH');
  await at('[data-guided-rack-run]:enabled').click();
  await page.getByRole('button',{name:'Loop leg (Y) +2.5 ft',exact:true}).click();
  await text('.rack-study-selection','10.5 ft');
  await at('[data-guided-rack-send]').click();
  await page.getByRole('table',{name:'Before and after'}).last().waitFor();
}

try {
  await page.goto(url+'?fresh=1');
  await seed(negative.archivedZ);
  assert.equal(await page.locator('[data-loop-field="model"]').count(),0);
  assert.equal(await page.locator('[data-loop-code-spec], [data-bundle-sync-line]').count(),0);
  await text('#loop_out_status','NOT APPLICABLE');
  await text('#solver-results .solver-diagnostic-error','four-elbow U-loop');
  assert.ok(await at('[data-loop-field="shape"]').isDisabled());
  await at('[data-loop-use-physical]').click();
  await text('#solver-results','Physical Z');
  assert.equal((await saveState()).bundleState.loop.model,'FRAME_GEOMETRY');

  await seed({model:'LEGACY_WORKBOOK',shape:'U'});
  await text('#solver-results','Archived worksheet result');
  await at('#loop_out_stress_a').waitFor();
  assert.ok(await at('[data-loop-field="shape"]').isDisabled());
  await at('[data-loop-use-physical]').click();
  await page.getByText('Archived worksheet comparison',{exact:true}).click();
  await text('#module-stage','Kellogg U-loop basis');

  await seed(negative.unmappedAlloy);
  await text('#solver-results','no mapped thermal expansion curve');
  await at('#canvas-loop[data-bundle-canvas-ready="true"]').waitFor();
  assert.equal(await at('[data-loop-field="mat"]').inputValue(),negative.unmappedAlloy.mat);
  assert.equal(await at('[data-loop-field="mat"]').getAttribute('aria-invalid'),'true');
  assert.ok(await page.locator('[data-loop-field="mat"] option:disabled').count()>0);
  assert.equal(await page.locator('[data-loop-field="staticAnalysisMethod"] option[value="piping-load-cases"]').count(),0);
  await page.setViewportSize({width:390,height:844});
  await text('#solver-results','no mapped thermal expansion curve');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1440,height:900});

  await module('Settings');
  await choose('[data-setting-field="showAdvanced3d"]','true');
  await module('2D Bundle Calc');
  await tab('simp');
  await at('[data-n3-section="simple-pipe-defaults"] > summary').click();
  const method='[data-simp-field="staticAnalysisMethod"]';
  await choose(method,'piping-load-cases');
  await text('#solver-results','Method used · Beam-element FEA');
  const stress=await at('#simp_out_max_se').textContent();
  await choose('[data-workspace-execution]','worker');
  await text('[data-workspace-execution-status]','Execution: worker');
  await text('#solver-results','Method used · Beam-element FEA');
  assert.equal(await at('#simp_out_max_se').textContent(),stress);
  assert.match(await at('#solver-results').innerText(),/Stress (?:unassessed|within allowable|exceeds allowable)/);

  await module('Section Designer');
  const original=(await saveState()).sectionDesigner.lines;
  await proposal();
  assert.deepEqual((await saveState()).sectionDesigner.lines,original);
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  const applied=(await saveState()).sectionDesigner.lines;
  assert.equal(applied[0].loopOverrides.bayDimensions.SOUTH.H_ft,10.5);
  assert.deepEqual(applied[1],original[1]);
  await at('[data-proposal-rack-undo]').click();
  await text('[data-design-proposals] [role="status"]','Restored 1 rack fields');
  assert.deepEqual((await saveState()).sectionDesigner.lines,original);
  await page.setViewportSize({width:390,height:844});
  await proposal();
  const temp='[data-sd-line-field="L1"][data-field="tOperate"]';
  await at('[data-sd-edit-toggle="L1"]').click();
  await edit(temp,'320');
  await at('[data-proposal-apply]:disabled').waitFor();
  await text('[data-proposal-apply]','Apply');
  assert.match(await at('[data-design-proposals]').textContent(),/inputs changed. Compare again/i);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));

  await module('2D Bundle Calc');
  await tab('screening2d');
  await choose('[data-scr-field="mode"]','RACK_LINKED_STATIC');
  await at('#linked-route-svg [data-route-member-hit]').waitFor();
  await page.getByRole('link',{name:'Drawing',exact:true}).click();
  assert.equal(await page.locator(':focus').getAttribute('id'),'solver-drawing');
  assert.equal(await at('[data-linked-view="ISO"]').getAttribute('aria-pressed'),'true');
  await at('[data-linked-view="XY"]').click();
  await at('#linked-route-svg [data-route-member-hit]').press('Enter');
  await at('[data-linked-member][aria-current="true"]').waitFor();
  await at('#linked-route-svg [aria-label^="Support"]').press('Enter');
  await at('[data-linked-support][aria-current="true"]').waitFor();
  await page.getByText('Member force and moment diagrams',{exact:true}).click();
  assert.equal(await at('.station-diagram').evaluate(el=>el.getBoundingClientRect().height),170);
  assert.equal(await at('[data-station-rows]').evaluate(el=>el.open),false);
  const diagram=await at('.station-diagram').elementHandle();
  await page.setViewportSize({width:1440,height:900});
  assert.equal(await at('.station-diagram').evaluate(el=>el.getBoundingClientRect().height),210);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await diagram.evaluate(el=>el.isConnected&&el.closest('details').open),true,'viewport change must retain the open station diagram');
  await diagram.dispose();
  const hot=await at('[data-linked-member]').innerText();
  await choose('[data-scr-field="rackCaseId"]','COLD');
  await text('[data-linked-selection]','L1 · COLD');
  assert.equal(await at('[data-station-case]').inputValue(),'COLD');
  assert.notEqual(await at('[data-linked-member]').innerText(),hot);
  await choose('[data-scr-field="rackLineId"]','ACTUAL');
  await at('#linked-route-svg [data-route-member-hit="ACTUAL-P"]').waitFor();
  assert.equal(await at('#linked-route-svg [data-route-member-hit]').count(),1);
  await text('[data-linked-selection]','ACTUAL · COLD');
  assert.deepEqual(errors,[]);
  console.log('PASS solver choices, rack review and drawing at 1440 px and 390 px');
} finally {
  if(errors.length)console.error('Browser page errors',errors);
  await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
