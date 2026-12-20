import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { BEND_ID, REST_IDS,frictionRestXml,tangentElbowXml } from './iso-import-repair-fixture.mjs';
import { pressIsoControl } from './iso-hud-browser-controls.mjs';
import { fromIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';

async function open(browser,origin,width,xml) {
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},hasTouch:width===390,acceptDownloads:true});
  const page=await context.newPage();
  try {
    await page.goto(origin+'/pipetools/index.html?fresh=1');
    await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]'));
    const tab=page.locator('[data-module="3D Iso Draw"]');
    if (!await tab.isVisible()) await page.locator('#mobile-module-trigger').click();
    await tab.click();
    const press=selector=>pressIsoControl(page,selector,width===390);
    await press('[data-iso-toggle-edit-mode]');
    await page.locator('[data-iso-uxml-file]').setInputFiles({name:'source-repair.uxml',mimeType:'text/xml',buffer:Buffer.from(xml)});
    await page.locator('.iso-banner',{hasText:/Imported/}).waitFor();
    return {context,page,press};
  } catch (error) {
    await context.close();
    throw error;
  }
}

export async function runIsoImportRepairBrowser(browser,origin,out) {
  for (const width of [1440,390]) {
    const map=await open(browser,origin,width,frictionRestXml());
    try {
      const {page,press}=map;
      await press('[data-iso-table-toggle]');
      await press('[data-iso-table-view="restraints"]');
      const row=page.locator(`[data-iso-table-row="${REST_IDS[2]}"]`);
      assert.match(await row.textContent(),/Needs mapping/);
      await page.locator('[data-iso-table-rest-status]').selectOption('Needs mapping');
      await press(`[data-iso-source-rest-map="${REST_IDS[2]}"]`);
      const form=page.locator('[data-iso-source-rest-form]');
      assert.equal(await form.locator('[name="friction"]').inputValue(),'0.3');
      await form.locator('[name="mode"]').selectOption('ideal');
      await press('[data-iso-source-rest-form] button[type="submit"]');
      assert.match(await form.locator('output').textContent(),/Confirm a nonnegative clearance/);
      await form.locator('[name="guideNeg"]').fill('3');
      await form.locator('[name="guidePos"]').fill('1');
      await press('[data-iso-source-rest-form] button[type="submit"]');
      await form.waitFor({state:'detached'});
      await page.locator('[data-iso-table-rest-status]').selectOption('Applied');
      assert.match(await row.textContent(),/Applied/);
      await press(`[data-iso-source-rest-focus="${REST_IDS[2]}"]`);
      await page.locator('[data-iso-support-sheet]').waitFor();
      await page.locator('#iso3d-svg [data-node-support]').waitFor();
      await page.screenshot({path:path.join(out,`iso-import-rest-${width}.png`)});
      const [download]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
      const reopened=fromIsoUxmlXml(await readFile(await download.path(),'utf8'));
      assert.ok(reopened.nodes.some(node=>node.meta?.isoSupport?.sourceSupportId===REST_IDS[2]));
      await press('[data-iso-action="undo"]');
      await press('[data-iso-table-toggle]');
      await press('[data-iso-table-view="restraints"]');
      await page.locator('[data-iso-table-rest-status]').selectOption('Needs mapping');
      assert.match(await row.textContent(),/Needs mapping/);
    } finally { await map.context.close(); }

    const elbows=await open(browser,origin,width,tangentElbowXml());
    try {
      const {page,press}=elbows;
      await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
      await press('[data-iso-topology-preview="elbows"]');
      const preview=page.locator('[data-iso-topology-plan]');
      assert.match(await preview.textContent(),/152\.4 mm \/ C2E 152\.4 mm/);
      assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),0);
      assert.equal(await preview.locator(`[data-iso-topology-elbow="${BEND_ID}"]`).isChecked(),true);
      await press('[data-iso-topology-apply]');
      assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),1);
      await page.screenshot({path:path.join(out,`iso-import-elbow-${width}.png`)});
      await press('[data-iso-drawer-tabs] [data-iso-open="process"]');
      assert.equal(await page.locator('[data-proc="tInstall"]').getAttribute('placeholder'),'69.8');
      await press('[data-iso-unit="temp"]');
      assert.equal(await page.locator('[data-proc="tInstall"]').getAttribute('placeholder'),'21');
      await press('[data-iso-action="undo"]');
      assert.equal(await page.locator('#iso3d-svg .iso-elbow-arc').count(),0);
    } finally { await elbows.context.close(); }
  }
}
