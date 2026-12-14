import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { startStaticServer } from './browserHarness.mjs';
import { mixedRackLineReference } from './fixtures/mixedRackReference.mjs';
import {verifyRackPreset,verifyPresetDuringCatalogRefresh} from './section-designer-preset-trace.mjs';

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
const persist = () => page.evaluate(() => JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering.sectionDesigner);
const section = '#sd-section-svg';
const plan = '#sd-loop-plan-svg';
const route = id => `${plan} [data-loop-line-id="${id}"]`;
const supportOffset = async id => -Number(await at(`${route(id)} circle`).getAttribute('cy'));
const routePoints = id => page.locator(`${route(id)} polyline`).evaluateAll(lines =>
  lines.flatMap(line => Array.from(line.points, point => [point.x, point.y])));
const span = values => Math.max(...values) - Math.min(...values);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `Expected ${expected}, received ${actual}`);
const spacing = '[data-sd-spacing-pair="L1 L2"]';

async function setField(selector, value, select = false) {
  const field = at(selector);
  if (await field.inputValue() === value) return;
  const original = await field.elementHandle();
  if (select) await field.selectOption(value);
  else {
    await field.fill(value);
    await field.press('Tab');
  }
  await page.waitForFunction(element => !element.isConnected, original);
  await original.dispose();
}

async function assertCanvasFits(selector) {
  const dimensions = await page.waitForFunction(selector => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box?.width > 0 && box.height > 0 && { width: box.width, height: box.height };
  }, selector);
  const { width, height } = await dimensions.jsonValue();
  await dimensions.dispose();
  assert.ok(width >= 290 && height >= 250, `Canvas size ${width} × ${height}`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function dragPipe(id, toMm, expectedPreview) {
  const pipe = at(`${section} [data-pipe-drag-id="${id}"]`);
  await pipe.scrollIntoViewIfNeeded();
  const { start, end, hit } = await pipe.evaluate((el, to) => {
    const svg = el.ownerSVGElement;
    const point = x => {
      const { x: px, y: py } = new DOMPoint(x, -Number(el.dataset.pipeY)).matrixTransform(svg.getScreenCTM());
      return { x: px, y: py };
    };
    const start = point(+el.dataset.pipeX);
    return { start, end: point(to), hit: document.elementFromPoint(start.x, start.y)?.closest('[data-pipe-drag-id]')?.dataset.pipeDragId };
  }, toMm);
  assert.equal(hit, id, 'The visible pipe must receive pointer input');
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 7 });
  await at(`${section} #sd-drag-overlay`).locator(':scope > *').first().waitFor({ state: 'attached' });
  if (expectedPreview) assert.equal(await at(`${section} [data-drag-spacing]`).textContent(), expectedPreview);
  await page.mouse.up();
  await page.waitForFunction(([line, x]) => Number(document.querySelector(`[data-pipe-drag-id="${line}"]`)?.dataset.pipeX) === x, [id, toMm]);
}

async function checkWholeRack(l1Patch = {}) {
  const refs = [mixedRackLineReference('L1', l1Patch), mixedRackLineReference('L2'), mixedRackLineReference('L3')];
  await click('[data-sd-whole-rack]');
  const exportButton = at('[data-rack-shared-export="json"]');
  await exportButton.waitFor();
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()]);
  const result = JSON.parse(await readFile(await download.path(), 'utf8'));
  assert.equal(result.status, 'PARTIAL');
  assert.equal(result.signConvention, 'PIPE_ON_RACK');
  near(result.envelope.requiredCenteredWidthMm, 2400);
  near(result.meaning.mass.knownMassKg, refs.reduce((sum, line) => sum + line.massKg, 0));
  const bent = result.rows.find(row => row.groupId === 'S-3048-T1');
  assert.equal(bent.contributors, 2);
  const [left, right] = refs;
  near(bent.forceN[2], -(left.reactions[1][2] + right.reactions[1][2]));
  near(bent.momentNmm[0], -(left.y * left.reactions[1][2] + right.y * right.reactions[1][2]));
  near(result.clearances.find(pair => pair.a === 'L1' && pair.b === 'L2').states.static.clearanceMm, Math.hypot(right.y - left.y, right.z - left.z) - (left.od + right.od) / 2);
  await click('[data-bundle-open-rack-source]');
  await at('[data-sd-whole-rack]').waitFor();
}

async function checkSpacingAllowances() {
  await page.setViewportSize({ width: 1440, height: 920 });
  await setField('[data-sd-preset]', 'mixed3TierSupported', true);
  await click('[data-sd-center-tab="section"]');
  if (await at('[data-rack-section-mode]').inputValue() !== 'layout') await setField('[data-rack-section-mode]', 'layout', true);
  await click('[data-sd-bottom-tab="spacing"]');
  await click('[data-sd-select="L1"]');
  const pipe = at(`${section} [data-pipe-drag-id="L1"]`);
  const input = '[data-sd-line-field="L1"]';
  const insulation = `${input}[data-field="insulationThk"]`;
  const guide = `${input}[data-field="guide_mm"]`;
  const stagger = at(`${input}[data-field="stagger"]`);
  const method = '[data-sd-struct="spacingMethod"]';
  const base = '[data-sd-struct="rackSpacingMargin"]';
  const allowanceCells = page.locator('[data-sd-spacing-allowance-pair="L1 L2"] [data-spacing-mm]');
  const required = async expected => {
    await page.waitForFunction(({ selector, expected }) => {
      const actual = Number(document.querySelector(selector)?.dataset.sdSpacingRequired);
      return Math.abs(actual - expected) < 0.02;
    }, { selector: `${spacing} [data-sd-spacing-required]`, expected });
    near(+(await at(`${spacing} [data-sd-spacing-required]`).getAttribute('data-sd-spacing-required')), expected);
    near(await allowanceCells.evaluateAll(cells => cells.reduce((sum, cell) => sum + Number(cell.dataset.spacingMm), 0)), expected);
  };

  if (!(await at(insulation).isVisible())) await click('[data-sd-edit-toggle="L1"]');
  await setField(insulation, '25');
  await required(577.7171);
  near(+(await pipe.locator('[data-section-insulation]').getAttribute('r')), 161.5);
  assert.equal(await pipe.locator('[data-pipe-insulation-mm]').getAttribute('data-pipe-shoe-height-mm'), '100');
  await setField(insulation, '0');
  await required(552.7171);
  assert.equal(await pipe.locator('[data-pipe-insulation-mm="0"]').getAttribute('data-pipe-bottom-mm'), '4600');
  assert.equal(await pipe.locator('circle[stroke-dasharray], [data-section-insulation]').count(), 0);
  near(+(await pipe.locator('[data-section-flange-od-mm]').getAttribute('data-section-flange-od-mm')), 406.4);

  await setField(guide, '200');
  await required(602.7171);
  if (!(await at(method).isVisible())) await click('[data-sd-toggle="spacingRuleset"]');
  await setField(base, '0');
  await setField(guide, '');
  assert.equal(await at(guide).inputValue(), '');
  assert.equal(await at(guide).getAttribute('placeholder'), '50');
  await required(527.7171);
  await setField(guide, '0');
  await required(502.7171);
  await setField(base, '75');
  await stagger.click();
  await required(724.1671);
  await setField(method, 'envelope', true);
  assert.equal(await stagger.isDisabled(), true);
  await required(453.1171);
  await dragPipe('L1', -50, '500mm (req 453)');
  near(+(await at(`${spacing} [data-sd-spacing-actual]`).getAttribute('data-sd-spacing-actual')), 500);
  await required(453.1171);
  await setField(method, 'standard', true);
  assert.equal(await stagger.isChecked(), false);
  await required(724.1671);
  await page.setViewportSize({ width: 390, height: 844 });
  await assertCanvasFits(section);
}

try {
  console.log('R74 rack catalogue race',JSON.stringify(await verifyPresetDuringCatalogRefresh(browser,origin,1440,'mixed3Tier')));
  await page.goto(`${origin}/pipetools/index.html?fresh=1`);
  await click('[data-module="Section Designer"]');
  await setField('[data-sd-preset]', 'mixed3Tier', true);
  console.log('R72 Section Designer owner/layout/SVG',JSON.stringify(await verifyRackPreset(page,'mixed3Tier')));
  await assertCanvasFits(section);
  assert.equal(await page.locator(`${section} [data-pipe-drag-id]`).count(), 3);
  await click('[data-sd-bottom-tab="spacing"]');
  near(+(await at(`${spacing} [data-sd-spacing-actual]`).getAttribute('data-sd-spacing-actual')), 900);
  near(+(await at(`${spacing} [data-sd-spacing-required]`).getAttribute('data-sd-spacing-required')), 552.7171);
  await setField('[data-rack-section-mode]', 'route', true);
  assert.equal(await at('[data-rack-section-support]').inputValue(), '3048');
  assert.equal(await at('[data-rack-cut-support]').getAttribute('data-rack-cut-support'), 'true');
  await click('[data-rack-section-midbay]');
  await at('[data-rack-cut-support="false"]').waitFor();
  assert.match(await at('[data-rack-cut-support]').innerText(), /24\.384 m apart/);
  assert.equal(await at(`${section} [data-sd-section-reference]`).getAttribute('data-sd-section-reference'), 'true');
  near(+(await at('[data-section-route-line="L1"]').getAttribute('data-cut-outside-column-mm')), 1688.4);
  await setField('[data-rack-section-support]', '3048', true);
  near(+(await at('[data-section-route-line="L1"]').getAttribute('data-cut-outside-column-mm')), 0);
  await setField('[data-rack-section-mode]', 'layout', true);
  await checkWholeRack();

  await click('[data-minimap-chip="L2"]');
  await at(`${route('L2')}[aria-pressed="true"]`).waitFor({ state: 'visible' });
  assert.equal(await at('[data-loop-tier-filter]').inputValue(), '1');
  assert.equal((await persist()).selectedLineId, 'L2');
  assert.equal(await page.locator(`${plan} [data-loop-line-id]`).count(), 2);
  assert.equal(await supportOffset('L1'), -450);
  assert.equal(await page.locator(`${plan} [data-rack-support-station]`).count(), 4);

  await click('[data-sd-center-tab="section"]');
  await dragPipe('L1', -700);
  const dropped = (await persist()).lines;
  assert.equal(dropped.find(line => line.id === 'L1').spacing_override, -700);
  assert.equal(dropped.find(line => line.id === 'L2').spacing_override, 450);
  near(+(await at(`${spacing} [data-sd-spacing-actual]`).getAttribute('data-sd-spacing-actual')), 1150);
  await checkWholeRack({ y: -700 });
  await click('[data-sd-center-tab="loopPlan"]');
  assert.equal(await supportOffset('L1'), -700);

  await click('[data-sd-bottom-tab="loops"]');
  const depth = '[data-sd-summary-line="L1"][data-sd-summary-dim="H_ft"]';
  const summary = await at(depth).evaluate(field => {
    const pane = field.closest('.sd-table-body');
    const { top, height } = pane.getBoundingClientRect();
    return {
      height,
      scroll: pane.scrollTop,
      spaceBelowField: top + pane.clientHeight - field.getBoundingClientRect().bottom,
    };
  });
  assert.ok(summary.height >= 100 && summary.scroll === 0 && summary.spaceBelowField >= 0,
    `The first editable row must fit in the Summary without internal scrolling: ${JSON.stringify(summary)}`);
  const before = span((await routePoints('L1')).map(([, y]) => y));
  near(before, 8 * 304.8);
  await setField(depth, '3.048');
  near((await persist()).lines.find(line => line.id === 'L1').loopOverrides.H_ft, 10);
  near(span((await routePoints('L1')).map(([, y]) => y)), 3048);
  await checkWholeRack({ y: -700, depthFt: -10 });

  await click('[data-minimap-open-tier="2"]');
  await at(`${plan} [data-plan-reserve-tier="2"]`).waitFor({ state: 'visible' });
  assert.equal(await page.locator(`${plan} [data-loop-line-id]`).count(), 0);
  await setField('[data-loop-tier-filter]', '3', true);
  await setField('[data-rack-plan-projection]', 'XZ', true);
  assert.equal(await at(plan).getAttribute('data-rack-plan-projection'), 'XZ');
  near(span((await routePoints('L3')).map(([, y]) => y)), 1828.8);
  await at(route('L3')).press('Enter');
  assert.equal((await persist()).selectedLineId, 'L3');

  await page.setViewportSize({ width: 390, height: 844 });
  await assertCanvasFits(plan);
  await click('[data-sd-center-tab="section"]');
  await assertCanvasFits(section);
  await setField('[data-rack-section-mode]', 'route', true);
  await click('[data-rack-section-midbay]');
  const raised = '[data-section-route-line="L3"] [data-cut-z-mm]';
  await page.waitForFunction(selector => Math.abs(+document.querySelector(selector)?.dataset.cutZMm - 12512.95) < 0.01, raised);
  near(+(await at(raised).getAttribute('data-cut-z-mm')), 12512.95);
  await setField('[data-rack-section-station]', '0');
  await at(`${raised}[data-cut-z-mm="10684.15"]`).waitFor();
  near(+(await at(raised).getAttribute('data-cut-z-mm')), 10684.15);
  await click('[data-sd-center-tab="loopPlan"]');
  const station = at(`${plan} [data-rack-cut-station="0"]`);
  const marker = await station.evaluate(el => ({
    points: Array.from(el.points, point => [point.x, point.y]),
    stroke: getComputedStyle(el).stroke,
  }));
  assert.equal(marker.points.length, 2);
  assert.ok(marker.points.every(([x]) => x === 0));
  assert.ok(span(marker.points.map(([, y]) => y)) > 1000);
  assert.notEqual(marker.stroke, 'none');
  await checkSpacingAllowances();
  assert.deepEqual(errors, []);
  console.log('Section Designer Chromium benchmark passed at 1440 and 390 px');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
