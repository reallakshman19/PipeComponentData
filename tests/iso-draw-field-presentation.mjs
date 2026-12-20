import assert from 'node:assert/strict';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';
import path from 'node:path';
import { openIsoHudMore } from './iso-draw-browser-journeys.mjs';

export async function exerciseIsoFieldPresentation(page, out, width) {
  const loc = selector => page.locator(selector);
  const press = selector => pressIsoControl(page,selector,width<480);
  const drawer = loc('[data-iso-drawer-host]');
  const edit = loc('[data-iso-strip] [data-iso-toggle-edit-mode]');
  const add = async (axis, length) => {
    await loc('[data-iso-route-direction]').selectOption(axis);
    await loc('[data-iso-range-len]').fill(String(length));
    await press('[data-iso-add-leg]');
  };
  const showLegend = mode => loc(`[data-iso-legend="${mode}"]`).waitFor();

  if (width < 480) {
    await loc('.topbar').waitFor();
    await loc('#iso3d-svg').tap({ position:{ x:24,y:130 } });
    await loc('#mobile-module-trigger').waitFor();
    assert.equal(await loc('#module-tabs').isVisible(),false);
    await press('#mobile-module-trigger');
    await loc('#module-tabs [data-module="3D Iso Draw"]').waitFor();
    await press('#mobile-module-trigger');
  } else {
    await drawer.waitFor();
    assert.equal(await loc('[data-iso-side-toggle]').getAttribute('aria-expanded'), 'true');
    const canvas = await loc('#iso3d-svg').boundingBox();
    const inspector = await drawer.boundingBox();
    assert.ok(inspector.x >= canvas.x + canvas.width, 'the desktop inspector should sit beside the canvas');
    await press('[data-iso-side-toggle]');
    await drawer.waitFor({ state: 'hidden' });
    await loc('#iso3d-svg').click({ position: { x: 24, y: 130 } });
    assert.equal(await loc('[data-iso-side-toggle]').getAttribute('aria-expanded'), 'false');
    await press('[data-iso-side-toggle]');
    await drawer.waitFor();
  }

  if (await edit.getAttribute('aria-pressed') !== 'true') await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
  await press('[data-iso-action="clear"]');
  await press('[data-iso-mode="DRAW"]');
  if (await loc('[data-iso-toggle-autofit].active').count()) await press('[data-iso-toggle-autofit]');
  await add('+X', 1500);
  await add('+Y', 1500);
  await loc('#iso3d-svg [data-iso-missing-elbow="N2"]').waitFor({ state: 'attached' });
  if (!await loc('[data-iso-solver-panel]').count()) await press('[data-iso-open="solver"]');
  const missing = loc('[data-iso-solver-panel]').getByText(/Missing elbow at N2: 90°/).first();
  await revealIsoControl(missing,width<480);
  await missing.waitFor();

  await openIsoHudMore(page);
  await press('[data-iso-quick-open="process"]');
  await press('[data-iso-process-map="temp"]');
  await showLegend('temp');
  await loc('[data-proc="tOperate"]').fill('120');
  await press('[data-iso-apply-process]');
  await loc('#iso3d-svg [data-iso-label-for="S2"]').filter({hasText: /120 °F/}).waitFor({ state:'attached' });
  await press('[data-iso-process-map="pressure"]');
  await showLegend('pressure');

  await openIsoHudMore(page);
  await press('[data-iso-end-open]');
  const choices = loc('#iso-end-tools');
  assert.equal(await choices.locator('[data-iso-end-type]').count(), 8);
  assert.match(await loc('.iso-stepper-pill').textContent(), /^S2\b/);
  await press('[data-iso-end-type="SUPPORT"]');
  assert.equal(await loc('[data-iso-color-mode]').inputValue(),'pressure');
  await loc('[data-iso-gesture-editor="addSupport"]').waitFor();
  await press('[data-iso-apply-gaps]');
  await press('[data-iso-open="support"]');
  await press('[data-iso-process-map="support"]');
  await showLegend('support');
  const rest = loc('[data-iso-support-preset="REST"]');
  assert.equal(await rest.getAttribute('aria-label'), 'Rest');
  assert.equal(await rest.locator('svg').count(), 1);
  await loc('#iso3d-svg [data-iso-label-for="N3"]').filter({hasText:'Rest'}).waitFor({ state:'attached' });

  await openIsoHudMore(page);
  await press('[data-iso-end-open]');
  await press('[data-iso-end-type="VALVE"]');
  await loc('[data-iso-color-mode]').selectOption('type');
  await showLegend('type');
  await openIsoHudMore(page);
  await loc('[data-iso-route-direction]').selectOption('+Y');
  await press('[data-iso-bottom-place]');
  await loc('[data-iso-placement-length]').fill('400');
  await press('[data-iso-placement-apply]');
  const valve = loc('#iso3d-svg [data-iso-label-for="S3"]').filter({ hasText: /L 400 mm · Weight unset/ });
  await valve.waitFor({ state: 'attached' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, `iso-field-layout-${width}.png`) });
  const bounds = await valve.evaluate(label => {
    const legend = document.querySelector('[data-iso-legend="type"]');
    return [label, legend].map(el => el.getBoundingClientRect().toJSON());
  });
  const [label, legend] = bounds;
  assert.ok(label.top >= legend.bottom || label.bottom <= legend.top || label.left >= legend.right || label.right <= legend.left,
    `the hardware annotation should clear the legend: ${JSON.stringify(bounds)}`);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth + 2), false);
  await openIsoHudMore(page);
  assert.equal(await loc('[data-iso-step-dir="1"]').count(), 0);
  await press('[data-iso-step-dir="-1"]');
  await press('[data-iso-step-dir="-1"]');
  assert.match(await loc('.iso-stepper-pill').textContent(), /^S1\b/);
  assert.equal(await loc('[data-iso-step-dir="-1"]').isDisabled(), true);
  await press('[data-iso-step-dir="1"]');
  await press('[data-iso-step-dir="1"]');
  await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
  await openIsoHudMore(page);
  assert.equal(await loc('[data-iso-end-open]').count(), 0);
  assert.equal(await loc('[data-iso-step-dir="1"]').isDisabled(), true);
}
