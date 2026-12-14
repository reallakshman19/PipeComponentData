import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startStaticServer } from './browserHarness.mjs';
import { mixedRackLineReference, REVISED_SUPPORTS_FT } from './fixtures/mixedRackReference.mjs';

const { server, port } = await startStaticServer();
const origin = `http://127.0.0.1:${port}`;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 920 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(15_000);
await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());

const at = selector => page.locator(selector).first();
const click = selector => at(selector).click();
const select = (selector, value) => at(selector).selectOption(value);
const selectPreset=async key=>{await page.evaluate(()=>{window.__rackPresetWitness=[];if(window.__rackPresetObserver)return;window.__rackPresetObserver=true;for(const name of ['input','change'])document.addEventListener(name,e=>{if(e.target.matches?.('[data-sd-preset]'))window.__rackPresetWitness.push({event:name,value:e.target.value,connected:e.target.isConnected,time:performance.now()});},true);});await select('[data-sd-preset]',key);try{await page.waitForFunction(key=>{const s=JSON.parse(localStorage.getItem('pipetools.session.v1')??'{}').engineering?.sectionDesigner;return s?.presetKey===key&&document.querySelector('[data-sd-preset]')?.value===key;},key);}catch(err){console.log('EB19_PRESET_FAILURE '+JSON.stringify(await page.evaluate(key=>({wanted:key,events:window.__rackPresetWitness,controls:[...document.querySelectorAll('[data-sd-preset]')].map(e=>({value:e.value,connected:e.isConnected,selected:e.selectedOptions[0]?.textContent})),stored:JSON.parse(localStorage.getItem('pipetools.session.v1')??'{}').engineering?.sectionDesigner?.presetKey,ownerLog:JSON.parse(localStorage.getItem('pipetools.session.v1')??'{}').engineering?.sectionDesigner?.log}),key)));throw err;}};
const near = (actual, expected, tolerance = 0.02) => assert.ok(Math.abs(actual - expected) < tolerance, `Expected ${expected}, received ${actual}`);
const plan = '#sd-loop-plan-svg', section = '#sd-section-svg';
const cut = id => `${section} [data-section-route-line="${id}"]`;
const bearing = id => `${cut(id)} [data-pipe-beam-top-mm]`;

async function readRackResult() {
  await click('[data-sd-whole-rack]');
  const [download] = await Promise.all([page.waitForEvent('download'), click('[data-rack-shared-export="json"]')]);
  const result = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(result.status, 'PARTIAL');
  await click('[data-bundle-open-rack-source]');
  return result;
}

async function planStations() {
  return page.locator(`${plan} [data-rack-support-station]`).evaluateAll(items => items.map(el => +el.dataset.rackSupportStation));
}

async function checkBearing(id, beamTop, center, shoe, insulation) {
  const body = await at(bearing(id)).evaluate(el => {
    const radii = [...el.querySelectorAll('circle')].map(node => node.r.baseVal.value);
    return { beamTop: +el.dataset.pipeBeamTopMm, bottom: +el.dataset.pipeBottomMm,
      shoe: +el.dataset.pipeShoeHeightMm, cy: el.querySelector('circle').cy.baseVal.value, outerRadius: Math.max(...radii) };
  });
  const top = -Number(await at(`${section} [data-tier-beam-top-mm="${beamTop}"]`).getAttribute('y'));
  near(body.beamTop, top);
  near(top, beamTop);
  near(-body.cy, center);
  near(-body.cy - body.outerRadius - top, shoe);
  near(body.bottom - top, shoe);
  near(body.shoe, shoe);
  near(body.outerRadius, mixedRackLineReference(id).od / 2 + insulation);
}

function compareSolver(result, revised) {
  const refs = ['L1','L2','L3'].map(id => mixedRackLineReference(id, revised ? { supportsFt: REVISED_SUPPORTS_FT, ...(id === 'L2' ? { depthFt: 7 } : {}) } : {}));
  near(result.meaning.mass.knownMassKg, refs.reduce((sum, reference) => sum + reference.massKg, 0));
  near(result.rows.reduce((sum, row) => sum + row.forceN[2], 0), -refs.reduce((sum, line) => sum + line.weightN, 0));
  for (const [i,row] of result.baseLineResponses.entries()) {
    near(row.peakStressMPa, refs[i].peakStressMPa);
    near(row.minimumNodeDzMm, refs[i].minimumNodeDzMm);
  }
  assert.equal(result.rows.length, revised ? 16 : 8);
  if (revised) {
    const support = result.rows.find(r => r.groupId === 'S-12192-T1');
    near(support.elevationMm, 4600);
    const rz = refs.slice(0,2).map(r => r.reactions[r.points.findIndex(p => p[0] === 12192)][2]);
    near(support.forceN[2], -(rz[0]+rz[1]));
    near(support.momentNmm[0], -rz[0]*refs[0].y-rz[1]*refs[1].y);
  }
}

async function checkSmartTierPreview() {
  const owner = () => page.evaluate(() => JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering.sectionDesigner.lines);
  const designed = await owner();
  await click('[data-sd-toggle="smartWeights"]');
  await click('[data-sd-action="smart-tier-fix"]');
  assert.match(await at('[data-smart-tier-preview]').innerText(), /No automatic changes available/);
  assert.equal(await at('[data-sd-apply-tier-plan]').isEnabled(), false);
  assert.deepEqual(await owner(), designed);
  await at('[data-minimap-reserve="2"]').waitFor();

  await selectPreset('default');
  await click('[data-sd-edit-toggle="L1"]');
  await select('[data-sd-line-field="L1"][data-field="service"]', 'Flare');
  await at('[data-smart-tier-line="L1"]').filter({ hasText: /1 → 3/ }).waitFor();
  assert.equal((await owner())[0].tier, 1);
  await click('[data-sd-apply-tier-plan]');
  await at('[data-smart-tier-line="L1"]').filter({ hasText: /3 → 3/ }).waitFor();
  assert.equal((await owner())[0].tier, 3);
  near((await owner())[0].loop_order, 0.437037);
  assert.equal(await at('[data-sd-apply-tier-plan]').isEnabled(), false);
}

try {
  await page.goto(`${origin}/pipetools/index.html?fresh=1`);
  await click('[data-module="Section Designer"]');
  await selectPreset('mixed3Tier');
  await click('[data-sd-center-tab="loopPlan"]');
  await at(plan).waitFor();
  const stationWitness=await planStations();const ownerWitness=await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('pipetools.session.v1')??'{}').engineering?.sectionDesigner;return {presetKey:s?.presetKey,anchorDistanceFt:s?.globalSettings?.anchorDistanceFt,supportStationsFt:s?.globalSettings?.supportStationsFt,bays:s?.globalSettings?.bays};});console.log('EB15_RACK_STATION_WITNESS '+JSON.stringify({owner:ownerWitness,stationsMm:stationWitness,viewport:page.viewportSize()}));
  assert.deepEqual(stationWitness, [0,3048,27432,30480]);
  const before = await readRackResult();
  compareSolver(before, false);
  assert.equal(before.loopBay, null);

  await selectPreset('mixed3TierSupported');
  await at(`${plan} [data-plan-loop-bay-width-mm="6600"]`).waitFor();
  const xs = await planStations();
  assert.deepEqual(xs, [0,3048,7620,12192,18288,22860,27432,30480]);
  assert.equal(Math.max(...xs.slice(1).map((value,i)=>value-xs[i])),6096);
  const outline = await at(`${plan} [data-plan-loop-bay-width-mm]`).evaluate(el => [...el.points].map(p => [p.x,p.y]));
  near(Math.max(...outline.map(p=>p[1]))-Math.min(...outline.map(p=>p[1])),6600);
  near(Math.max(...outline.map(p=>p[0]))-Math.min(...outline.map(p=>p[0])),6096);
  assert.ok(await page.locator('[data-minimap-loop-bay="6600"]').count()>0);
  await click('[data-sd-center-tab="section"]');
  await select('[data-rack-section-mode]', 'route');
  await at(bearing('L1')).waitFor();
  await checkBearing('L1', 4600, 4736.5, 0, 0);
  await checkBearing('L2', 4600, 4709.55, 0, 0);
  await checkBearing('L3', 10600, 10684.15, 0, 0);

  await click('[data-sd-edit-toggle="L1"]');
  const insulate = async value => {
    const field = at('[data-sd-line-field="L1"][data-field="insulationThk"]');
    await field.fill(String(value));
    await field.press('Tab');
    await at(`${bearing('L1')}[data-pipe-shoe-height-mm="${value > 0 ? 100 : 0}"]`).waitFor();
  };
  await insulate(25);
  await checkBearing('L1', 4600, 4861.5, 100, 25);
  await insulate(0);
  await click('[data-rack-section-midbay]');
  await at(`${section}[data-section-width-mm="6600"]`).waitFor();
  assert.equal(await at(`${section} [data-sd-loop-bay-top-mm]`).getAttribute('data-sd-loop-bay-top-mm'), '12900');
  for (const id of ['L1','L2','L3']) near(+(await at(cut(id)).getAttribute('data-cut-outside-column-mm')), 0);
  assert.match(await at('[data-rack-cut-support="false"]').innerText(), /6\.096 m apart/);

  const after = await readRackResult();
  compareSolver(after, true);
  const tierOnePair = after.clearances.find(pair => pair.a === 'L1' && pair.b === 'L2');
  near(tierOnePair.states.static.clearanceMm, Math.hypot(900, (273 - 219.1) / 2) - (273 + 219.1) / 2);
  near(tierOnePair.states.operating.clearanceMm, 654.314);
  assert.equal(after.loopBay.status, 'FITS');
  assert.equal(after.loopBay.operating.status, 'FITS');
  near(after.loopBay.operating.lines.find(line=>line.id==='L1').margin.sideMm,29.71,0.1);
  await checkSmartTierPreview();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await at(section).isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // Repeated actual preset ownership transitions, including narrow navigation layouts.
  for(const width of [390,412,768,1024,1440]){await page.setViewportSize({width,height:920});await selectPreset('default');await selectPreset('mixed3Tier');await click('[data-sd-center-tab="loopPlan"]');await page.waitForFunction(()=>Array.from(document.querySelectorAll('#sd-loop-plan-svg [data-rack-support-station]')).map(n=>Number(n.dataset.rackSupportStation)).join(',')==='0,3048,27432,30480');console.log('EB16_PRESET_TRANSITION '+JSON.stringify({width,stations:await planStations()}));} 
  assert.deepEqual(errors, []);
  console.log('Original and revised 3-tier browser benchmark and Smart Tier Fix preview passed. Peak MPa and lowest node Z mm', JSON.stringify([before.baseLineResponses,after.baseLineResponses]));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
