import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { startStaticServer } from './browserHarness.mjs';

let failWorker = true, unblockWorker, workerRequests = 0, workerFailures = 0;
const workerGate = new Promise(resolve => { unblockWorker = resolve; });
const workerPath = '/pipetools/js/network3d/networkSolveWorker.js';
const { server, port } = await startStaticServer(undefined, async (url, req, res) => {
  if (url.pathname !== workerPath) return false;
  workerRequests++;
  res.setHeader('Cache-Control','no-store');
  if (!failWorker) return false;
  await workerGate;
  workerFailures++;
  res.writeHead(503);res.end('Worker outage fixture');
  return true;
});
const origin = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(15_000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const at = (selector) => page.locator(selector).first();
const module = (name) => at(`[data-module="${name}"]`).click();
const tab = (name) => at(`[data-bundle-nav="${name}"]`).click();
const change = async (selector, value) => {
  const control = at(selector);
  const previous = await control.inputValue();
  const node = await control.elementHandle();
  await control.fill(value);
  await control.press('Tab');
  if (value !== previous) await page.waitForFunction(element => !element.isConnected, node);
  await node.dispose();
};
const text = (selector, value) => page.waitForFunction(([s, v]) => document.querySelector(s)?.textContent.includes(v), [selector, value]);
const attribute = (selector, name, value) => page.waitForFunction(([s, n, v]) => document.querySelector(s)?.getAttribute(n) === v, [selector, name, value]);

let failPipes = true, failures = 0, recoveries = 0;
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
await context.route('**/data/normalized/pipes*.json', route => {
  if (!failPipes) { recoveries++; return route.continue(); }
  failures++;
  return route.fulfill({ status: 503, body: 'Catalog outage fixture' });
});

try {
  await page.addInitScript(() => {
    window.solverDrawingAudit = { loopLabels: new Set(), rackCircleTops: [] };
    const { fillText, arc } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.id === 'canvas-loop') window.solverDrawingAudit.loopLabels.add(text);
      return fillText.call(this, text, ...args);
    };
    CanvasRenderingContext2D.prototype.arc = function (x, y, radius, ...args) {
      if (this.canvas.id === 'canvas-rack-section') window.solverDrawingAudit.rackCircleTops.push(y - radius);
      return arc.call(this, x, y, radius, ...args);
    };
  });
  await page.goto(`${origin}/pipetools/index.html?fresh=1`);
  await module('2D Bundle Calc');
  await tab('loop');
  await at('[data-section-catalog-retry]:enabled').waitFor();
  assert.ok(failures > 0);
  assert.match(await at('[data-section-catalog-status]').textContent(), /PIPE.*HTTP 503/s);
  failPipes = false;
  await module('Section Designer');
  await at('[data-section-catalog-status]').waitFor({ state: 'detached' });
  assert.ok(recoveries > 0, 'Section retried the incomplete family without reloading');
  await at('[data-sd-action="run-loops"]').click();
  await attribute('[data-sd-center-tab="loopPlan"]', 'aria-selected', 'true');
  await at('[data-sd-files] > summary').click();
  const [download] = await Promise.all([page.waitForEvent('download'), at('[data-sd-action="export-json"]').click()]);
  const chunks = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk);
  const snapshot = JSON.parse(Buffer.concat(chunks).toString());
  assert.ok(snapshot.results.lines.length > 0);
  assert.match(await at('#table-kicker').textContent(), new RegExp(`Width ${Math.round(snapshot.sectionLayout.width_mm)} mm`));
  await text('.sd-toolbar .chip', snapshot.results.status);

  await module('2D Bundle Calc');
  await tab('loop');
  const install = '[data-loop-field="installTemp"]';
  assert.equal(await at('#loop_btn_run').count(), 0);
  await page.waitForFunction(() => window.solverDrawingAudit.loopLabels.has('99.06 m · S'));
  await at('#canvas-loop[data-bundle-canvas-ready="true"]').evaluate(canvas => {
    canvas.dispatchEvent(new CustomEvent('canvas-edit', { detail: { id: 'loop_inp_h', value: 8 } }));
  });
  await page.waitForFunction(() => document.querySelector('[data-loop-field="h"]').value === '8');
  await page.getByRole('link', { name: 'Results', exact: true }).click();
  assert.equal(await at(install).inputValue(), '');
  await tab('config');
  assert.equal(await page.getByLabel('Design Factor').count(), 0);
  await change('[data-bundle-global="ambientTemp"]', '35');
  await tab('loop');
  await attribute(install, 'placeholder', 'Ambient 35');
  await change(install, '30');
  assert.equal(await at(install).inputValue(), '30');
  await change(install, '');
  assert.equal(await at(install).inputValue(), '');
  await change('[data-loop-field="h"]', '-1');
  await text('#module-stage', 'Loop leg (Y) must be zero or positive');
  await text('#solver-results', 'Physical U');

  await tab('rack');
  await page.waitForFunction(() => window.solverDrawingAudit.rackCircleTops.length);
  assert.ok(await page.evaluate(() => window.solverDrawingAudit.rackCircleTops.every(top => top > 30)), 'rack circles fit below their labels');
  await at('[data-n3-section^="rack-advanced-"] > summary').click();
  await at('[data-rack-legacy-g][readonly]').waitFor();
  assert.equal(await at('#rack_btn_run').count(), 0);
  await change('[data-rack-field="spacing"]', '0.0000000001');
  await attribute('[data-rack-field="spacing"]', 'aria-invalid', 'true');
  await text('#module-stage', '10,000 stations per line');
  assert.equal(await at('[data-n3-section^="rack-advanced-"]').evaluate(el => el.open), true);

  await tab('screening2d');
  await text('#module-stage', 'Leg A (m)');
  assert.equal(await at('[data-scr-field="legA_ft"]').inputValue(), '6.096');
  await at('[data-bundle-unit-toggle]').click();
  await text('#module-stage', 'Leg A (ft)');
  assert.equal(await at('[data-scr-field="legA_ft"]').inputValue(), '20');
  await at('[data-scr-field="mode"]').selectOption('CANTILEVER_END_LOAD');
  await change('[data-scr-field="load_lbf"]', '100000');
  await change('[data-scr-field="allowablePsi"]', '20000');
  await text('#module-stage .bundle-status-pill', 'FAILED');
  await text('#module-stage', 'Exceeds allowable');
  await change('[data-scr-field="allowablePsi"]', '');
  await text('#module-stage .bundle-status-pill', 'UNASSESSED');
  await change('[data-scr-field="legB_ft"]', '0');
  await text('#module-stage', 'Cantilever requires finite P and positive L');
  await at('[data-scr-field="mode"]').selectOption('RACK_LINKED_STATIC');
  await text('#module-stage', 'Reaction (lbf)');
  await at('[data-bundle-unit-toggle]').click();
  await text('#module-stage', 'Reaction (N)');

  await tab('simp');
  await at('#simp_out_max_se').waitFor();
  const foregroundStress = await at('#simp_out_max_se').textContent();
  assert.equal(await at('#simp_btn_run').count(), 0);
  const lastLeg = page.locator('[data-simp-seg-id]').last();
  assert.equal(await lastLeg.locator('[data-simp-seg-field="endSupport"]').isDisabled(), true);
  assert.equal(await lastLeg.locator('[data-simp-seg-field="moveXMm"]').isDisabled(), true);
  assert.equal(await lastLeg.locator('[data-simp-seg-field="forceXN"]').isEnabled(), true);
  assert.equal(await lastLeg.locator('[data-simp-seg-field="pointMassKg"]').isEnabled(), true);
  await page.getByText('Execution settings', { exact: true }).click();
  const policy=at('[data-workspace-policy="workerFallback"]');
  const previousPolicy=await policy.elementHandle();
  await policy.selectOption('report');
  // The application replaces the workspace after a settings change. Wait for the committed render,
  // not the immediate value of the old select, before changing execution on the new control.
  await page.waitForFunction(el=>!el.isConnected,previousPolicy);
  await previousPolicy.dispose();
  assert.equal(await policy.inputValue(),'report');
  const execution=at('[data-workspace-execution]');
  const previousExecution=await execution.elementHandle();
  await execution.selectOption('worker');
  await page.waitForFunction(el=>!el.isConnected,previousExecution);
  await previousExecution.dispose();
  assert.equal(await execution.inputValue(),'worker');
  await text('#simp_out_status', 'CALCULATING');
  unblockWorker();
  await at('[data-workspace-retry]').waitFor();
  await text('#simp_out_status', 'UNAVAILABLE');
  failWorker = false;
  await at('[data-workspace-retry]').click();
  await at('#simp_out_max_se').waitFor();
  await text('[data-workspace-execution-status]', 'Execution: worker');
  assert.equal(await at('#simp_out_max_se').textContent(), foregroundStress);
  assert.equal(workerFailures,1,'actual worker HTTP failure');
  assert.ok(workerRequests>=2,'actual worker script retried');

  await page.setViewportSize({ width: 538, height: 677 });
  for (const [tool, field] of [['loop', 'data-loop-field'], ['rack', 'data-rack-field'], ['simp', 'data-simp-seg-field'], ['screening2d', 'data-scr-field']]) {
    await tab(tool);
    await attribute('.bundle-shell', 'data-bundle-active', tool);
    assert.equal(await page.getByRole('navigation', { name: 'Analysis tools' }).count(), 1);
    assert.equal(await page.locator(`table [${field}]`).count(), 0, `${tool} inputs do not require a scrolling grid`);
    await page.getByRole('link', { name: 'Inputs', exact: true }).click();
    assert.equal(await page.locator(':focus').getAttribute('id'), 'solver-inputs');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('link', { name: 'Results', exact: true }).click();
    assert.equal(await page.locator(':focus').getAttribute('id'), 'solver-results');
  }
  await tab('simp');
  const previousLegCount = await page.locator('[data-simp-seg-id]').count();
  const addLeg=at('#simp_btn_add_seg');await addLeg.scrollIntoViewIfNeeded();
  const witness=await addLeg.evaluate(el=>{const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return {rect:r.toJSON(),hit:hit?.outerHTML.slice(0,240),receivesPointer:hit===el||el.contains(hit),active:document.querySelector('.bundle-shell')?.dataset.bundleActive,disabled:el.disabled,legs:document.querySelectorAll('[data-simp-seg-id]').length};});
  await page.evaluate(()=>{window.__addLegEvents=[];document.addEventListener('click',e=>{window.__addLegEvents.push({id:e.target.id,target:e.target.outerHTML?.slice(0,240),connected:e.target.isConnected});},true);});
  await addLeg.click();
  try{await page.waitForFunction(count => document.querySelectorAll('[data-simp-seg-id]').length === count, previousLegCount + 1);}catch(error){console.error('EB20_ADD_LEG_WITNESS '+JSON.stringify({before:witness,after:await page.evaluate(()=>({events:window.__addLegEvents,active:document.querySelector('.bundle-shell')?.dataset.bundleActive,legs:document.querySelectorAll('[data-simp-seg-id]').length,addButton:document.querySelector('#simp_btn_add_seg')?.outerHTML}))}));throw error;}
  assert.equal(await page.locator('[data-simp-seg-id]').last().evaluate(editor => editor.open), true);
  await module('Section Designer');
  await page.getByRole('link', { name: 'Preview', exact: true }).click();
  assert.equal(await page.locator(':focus').getAttribute('id'), 'sd-preview');
  await at('[data-sd-whole-rack]').click();
  await at('[data-bundle-whole-rack-panel]').waitFor();
  await at('[data-bundle-open-rack-source]').click();
  await at('#sd-preview').waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS solver audit Chromium workflows for 2D, Rack, Section, Loop and Simplified 3D');
} catch (error) {
  const statuses = await page.locator('#module-stage .bundle-status-pill').allTextContents();
  console.error(JSON.stringify({ statuses, pageErrors: errors,workerRequests,workerFailures,execution:await at('[data-workspace-execution]').inputValue().catch(()=>null),executionStatus:await at('[data-workspace-execution-status]').textContent().catch(()=>null) }));
  throw error;
} finally {
  unblockWorker();
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
