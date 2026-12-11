import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { startStaticServer } from './browserHarness.mjs';
import { rackCantileverFixture, cantileverReference } from './fixtures/rackCantileverReference.mjs';

const { server, port, failedRequests } = await startStaticServer();
const origin = 'http://127.0.0.1:' + port;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1460, height: 930 } });
const page = await context.newPage();
page.setDefaultTimeout(15000);
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
const errors = [];
page.on('pageerror', error => errors.push(error.message));

const expected = cantileverReference();
const section = '#sd-section-svg', plan = '#sd-loop-plan-svg';
const at = selector => page.locator(selector).first();
const click = selector => at(selector).click();
const near = (actual, value, tolerance = 0.005) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - value) < tolerance, `Expected ${value}, received ${actual}`);
const number = async (selector, attr) => {
  const value = await at(selector).getAttribute(attr);
  assert.notEqual(value, null, `${selector} requires ${attr}`);
  return Number(value);
};

async function field(selector, value, select = false) {
  const control = at(selector);
  if (await control.inputValue() === value) return;
  const previous = await control.elementHandle();
  if (select) await control.selectOption(value);
  else { await control.fill(value); await control.press('Tab'); }
  await page.waitForFunction(element => !element.isConnected, previous);
  await previous.dispose();
}

async function openFiles() {
  if (await at('[data-sd-files]').getAttribute('open') === null) await click('[data-sd-files] > summary');
}

async function loadProject(project) {
  await at('[data-sd-import]').setInputFiles({ name: 'cantilever-benchmark.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ inputSchema: 'rack-project-input/v1', ...project })) });
}

async function download(selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), click(selector)]);
  return readFile(await file.path(), 'utf8');
}

const input = key => `[data-sd-cantilever-row="7"][data-sd-cantilever-field="${key}"]`;
const plot = async (selector, label) => {
  if (process.env.PIPETOOLS_BENCHMARK_SHOTS) await at(selector).screenshot({ path: resolve(process.env.PIPETOOLS_BENCHMARK_SHOTS, label + '.png') });
};

try {
  await page.goto(origin + '/pipetools/index.html?fresh=1');
  await click('[data-module="Section Designer"]');
  const before = rackCantileverFixture();
  before.lines.at(-1).rackSupportZone = 'main';
  delete before.structuralSettings.cantilevers;
  await loadProject(before);
  await at(`${section} [data-pipe-drag-id="L4"]`).waitFor();
  const priorWidth = await number(section, 'data-section-width-mm');
  near(priorWidth, 2 * (expected.pipeYmm + expected.odMm / 2 + 100));
  assert.equal(await page.locator('[data-section-cantilever-id]').count(), 0);
  await plot(section, 'cantilever-before');

  const project = rackCantileverFixture();
  project.lines.at(-1).rackSupportZone = 'main';
  project.structuralSettings.cantilevers.pop();
  await loadProject(project);
  await click('[data-sd-edit-toggle="L4"]');
  await field('[data-sd-line-field="L4"][data-field="rackSupportZone"]','Y+',true);
  await click('[data-sd-cantilever-open]');
  await click('[data-sd-cantilever-add]');
  await field(input('stationMm'),'30480');
  await field(input('reachMm'),'3200');
  await field(input('restraint'),'PIN',true);
  near(await number(section,'data-section-width-mm'), expected.columnWidthMm);
  assert.match(await at('.sd-cantilever-settings').textContent(), /Maximum steel span 7,700 mm/);

  await click('[data-sd-bottom-tab="loops"]');
  assert.match(await at('.sd-loop-summary').textContent(), /Loop leg \(Y\), m/);
  await click('[data-sd-center-tab="loopPlan"]');
  await at(plan).waitFor();
  assert.equal(await page.locator('[data-plan-cantilever-id]').count(), 8);
  assert.equal(await page.locator('[data-loop-line-id="L4"] [data-plan-bearing-id]').count(), 8);
  await plot(plan, 'cantilever-plan');

  const first = expected.supports[1], bay = expected.supports[3];
  const planBracket = id => `[data-plan-cantilever-id="${id}"]`;
  async function inspectCut(reference, id, columnWidth) {
    const shape = `[data-section-cantilever-id="${id}"][data-exact-support="true"]`;
    await at(shape).waitFor();
    near(await number(section,'data-section-width-mm'), columnWidth);
    near(await number(shape,'data-root-y-mm'), reference.rootYmm);
    near(await number(shape,'data-tip-y-mm'), reference.tipYmm);
    near(await number(shape,'data-steel-z-mm'), expected.steelZmm);
    const bearing = `[data-section-route-line="L4"] [data-section-bearing-id="${id}"]`;
    near(await number(bearing,'data-cut-y-mm'),expected.pipeYmm);
    near(await number(bearing,'data-cut-z-mm'),expected.centerZmm);
    near(await number(bearing+' [data-pipe-bottom-mm]','data-pipe-bottom-mm'),expected.steelZmm);
  }
  await at(planBracket('C2')).focus();
  await at(planBracket('C2')).press('Enter');
  await inspectCut(first,'C2',2400);
  await plot(section,'cantilever-section');
  await field('[data-rack-section-support]',String(bay.stationMm),true);
  await inspectCut(bay,'C4',6600);
  await plot(section,'cantilever-bay-section');

  await openFiles();
  const snapshot = JSON.parse(await download('[data-sd-action="export-json"]'));
  assert.equal(snapshot.cantileverSupports.connections.length,8);
  await click('[data-sd-whole-rack]');
  const solved = JSON.parse(await download('[data-rack-shared-export="json"]'));
  const signed = solved.rows.filter(row => row.caseId === 'BASE' && row.supportKind === 'CANTILEVER');
  assert.equal(signed.length,8);
  for (const reference of expected.supports) {
    const row = signed.find(value => value.groupId === reference.id);
    near(row.referenceYmm,reference.rootYmm);
    near(row.contributions[0].leverArmMm[1],reference.armMm);
    near(row.forceN[2],reference.fzN);
    near(row.momentNmm[0],reference.mxNmm);
  }
  const net = signed.reduce((value,row)=>value+row.forceN[2],0);
  near(net,-expected.weightN);
  assert.match(await download('[data-rack-shared-export="schedule"]'),/,3300,"CANTILEVER"/);

  await click('[data-module="Section Designer"]');
  await field('[data-sd-cantilever-row="1"][data-sd-cantilever-field="reachMm"]','2700');
  await field('[data-rack-section-support]',String(first.stationMm),true);
  await at('[data-section-route-line="L4"]').waitFor();
  assert.equal(await page.locator('[data-section-bearing-id="C2"]').count(),0);
  await click('[data-sd-whole-rack]');
  const invalid = JSON.parse(await download('[data-rack-shared-export="json"]'));
  assert.deepEqual(invalid.cantileverSupports.blockedLineIds,['L4']);
  assert.equal(invalid.rows.filter(row=>row.supportKind==='CANTILEVER').length,0);
  assert.equal(invalid.baseLineResponses.length,3);
  assert.match(invalid.cantileverSupports.diagnostics[0].message,/outside the cantilever reach/);
  assert.deepEqual(errors,[]);
  assert.deepEqual(failedRequests,[]);
  console.log('Cantilever browser benchmark', JSON.stringify({beforeColumnWidthMm:priorWidth,afterColumnWidthMm:solved.spacingCalculation.widthMm,
    maxSteelSpanMm:solved.cantileverSupports.overallSteelWidthMm,bearings:signed.length,netFzN:net,
    loads:signed.filter(row=>[first.id,bay.id].includes(row.groupId)),invalidBlockedLineIds:invalid.cantileverSupports.blockedLineIds}));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
