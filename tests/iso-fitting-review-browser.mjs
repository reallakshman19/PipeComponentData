import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { reviewedCornerDoc,junctionDoc } from './iso-fitting-review-fixture.mjs';
import { pressIsoControl } from './iso-hud-browser-controls.mjs';
import { isoFittingRows } from '../src/iso3d/isoFittingRows.js';
import { fromIsoUxmlXml,toIsoPipingAdapterUxmlXml,toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';

const table='[data-iso-model-table]';
const openTable='[data-iso-table-toggle]';
const fitView='[data-iso-table-view="fittings"]';
const form='[data-iso-bulk-form]';
const preview='[data-iso-bulk-review]';
const apply='[data-iso-bulk-apply]';
const toolbar=action=>'[data-iso-action="'+action+'"]';

async function inSketch(browser,origin,width,xml,run) {
  const touch=width===390, viewport={width,height:touch?844:900};
  const context=await browser.newContext({viewport,hasTouch:touch,acceptDownloads:true});
  const page=await context.newPage();
  page.setDefaultTimeout(25000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const press=selector=>pressIsoControl(page,selector,touch);
  const importXml=async (text,replacing=false)=>{
    const confirmation=replacing?page.waitForEvent('dialog').then(async dialog=>{
      const message=dialog.message();
      await dialog.accept();
      assert.match(message,/unsaved/i);
    }):null;
    await page.locator('[data-iso-uxml-file]').setInputFiles({name:'fitting-review.uxml',mimeType:'text/xml',buffer:Buffer.from(text)});
    await confirmation;
    await page.locator('.iso-banner',{hasText:/Imported/}).waitFor();
  };
  try {
    await page.goto(origin+'/pipetools/index.html?fresh=1');
    await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]'));
    const tab=page.locator('[data-module="3D Iso Draw"]');
    if (!await tab.isVisible()) await press('#mobile-module-trigger');
    await press('[data-module="3D Iso Draw"]');
    await press('[data-iso-toggle-edit-mode]');
    await importXml(xml);
    await run({page,press,importXml});
    assert.deepEqual(errors,[]);
  } catch (error) {
    const state=await page.locator('body').innerText().catch(()=> '');
    throw Error(`${width}px browser: ${error.message}\n${state.slice(-1800)}\n${errors.join('\n')}`,{cause:error});
  } finally { await context.close(); }
}

async function exportXml(page,press) {
  const [download]=await Promise.all([page.waitForEvent('download'),press(toolbar('export-uxml'))]);
  return readFile(await download.path(),'utf8');
}

export async function runIsoFittingReviewBrowser(browser,origin,out,wswText) {
  const cornerXml=wswText??toIsoPipingAdapterUxmlXml(reviewedCornerDoc());
  const cornerId=wswText?'N45':isoFittingRows(fromIsoUxmlXml(cornerXml)).find(r=>r.action==='corner').id;
  const idRow=id=>`[data-iso-table-row="${id}"]`;
  const missing=`#iso3d-svg [data-iso-missing-elbow="${cornerId}"]`;
  for (const width of [1440,390]) {
    await inSketch(browser,origin,width,cornerXml,async ({page,press,importXml})=>{
      await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
      await press(`[data-iso-topology-audit] [data-record="${cornerId}"]`);
      const row=page.locator(idRow(cornerId));
      await row.waitFor();
      assert.equal(await row.getAttribute('aria-current'),'true');
      assert.match(await row.textContent(),/Needs review/);
      await press('[data-iso-table-action="show"]');
      if (!await page.locator(table).isVisible()) await press(openTable);
      assert.equal(await row.getAttribute('aria-current'),'true');
      await press('[data-iso-fit-open="keep"]');
      await page.locator(form+' [name="note"]').fill('Intentional corner from drawing');
      await press(form+' button[type="submit"]');
      assert.match(await page.locator(preview).textContent(),/1 ready · 0 skipped/);
      assert.equal(await page.locator(missing).count(),1);
      await press(apply);
      assert.equal(await page.locator(missing).count(),0);
      assert.match(await page.locator('[data-iso-solver-panel]').textContent(),/Corner kept as drawn.*Local fitting stress is unassessed/);
      await press(toolbar('undo'));
      assert.equal(await page.locator(missing).count(),1);
      await press(toolbar('redo'));
      assert.equal(await page.locator(missing).count(),0);
      const exported=await exportXml(page,press);
      assert.equal(isoFittingRows(fromIsoUxmlXml(exported)).find(r=>r.id===cornerId).status,'Kept as drawn');
      await importXml(exported,true);
      await press(openTable);
      if (await page.locator(fitView).getAttribute('aria-pressed')!=='true') await press(fitView);
      await press(`[data-iso-table-select="${cornerId}"]`);
      assert.match(await row.textContent(),/Kept as drawn.*Intentional corner/s);
      if (width===390) {
        const review=await row.locator('td[data-field="status"]').boundingBox();
        const grid=await page.locator('[data-iso-table-grid]').boundingBox();
        assert.ok(review.x+review.width<=grid.x+grid.width+1,'Saved review text fits before horizontal scrolling');
      }
      await page.screenshot({path:path.join(out,`iso-fitting-review-${width}.png`)});
      await press('[data-iso-fit-open="reopen"]');
      await press(form+' button[type="submit"]');
      await press(apply);
      assert.equal(await page.locator(missing).count(),1);
    });

    await inSketch(browser,origin,width,toIsoUxmlXml(reviewedCornerDoc()),async ({page,press})=>{
      await press('[data-iso-drawer-tabs] [data-iso-open="solver"]');
      await press('[data-iso-run-solve]');
      const current=page.locator('.iso-result-summary [role="status"]').filter({hasText:/^Current/});
      await current.waitFor();
      const identity=await current.first().textContent();
      await press(openTable);
      await press(fitView);
      await press(idRow('N2')+' [data-iso-fit-review="skip"]');
      assert.match(await page.locator(idRow('N2')).textContent(),/Kept as drawn/);
      await press(openTable);
      assert.equal(await current.first().textContent(),identity);
      assert.match(await page.locator('[data-iso-solver-panel]').textContent(),/Local fitting stress is unassessed/);
    });

    await inSketch(browser,origin,width,toIsoUxmlXml(junctionDoc({branch:false})),async ({page,press,importXml})=>{
      await press(openTable);
      await press(fitView);
      await press(idRow('N2')+' [data-iso-fit-review="skip"]');
      assert.match(await page.locator(idRow('N2')).textContent(),/Skipped/);
      await press(idRow('N2')+' [data-iso-fit-review="reopen"]');
      await press('[data-iso-table-select="N2"]');
      await press('[data-iso-fit-open="branches"]');
      await page.locator('[name="part:N2"] option[value="FITTING|TEE_REDUCING|NPS8x6|SCH40|METRIC"]').waitFor({state:'attached'});
      await page.locator('[name="part:N2"]').selectOption('FITTING|TEE_REDUCING|NPS8x6|SCH40|METRIC');
      await page.locator('[name="axis:N2"]').selectOption('+Y');
      await page.locator('[name="reach:N2"]').fill('1000');
      await press(form+' button[type="submit"]');
      assert.match(await page.locator(preview).textContent(),/1 ready.*EP1.*EP2.*BP.*168\.3 × 7\.11 mm/s);
      await press(apply);
      const exported=await exportXml(page,press);
      const fitting=isoFittingRows(fromIsoUxmlXml(exported)).find(r=>r.type==='TEE');
      assert.equal(fitting.branch,'168.3 × 7.11');
      await importXml(exported,true);
      await press(openTable);
      await page.locator('[data-iso-fitting-filter="fitType"]').selectOption('TEE');
      const tee=page.locator(idRow(fitting.id));
      await tee.waitFor();
      assert.equal(await page.locator(table+' tbody tr').count(),1);
      await press(`[data-iso-table-select="${fitting.id}"]`);
      assert.equal(await tee.getAttribute('aria-current'),'true');
    });

    const outletDoc=junctionDoc();
    outletDoc.segments[2].meta.schedule='STD';
    await inSketch(browser,origin,width,toIsoUxmlXml(outletDoc),async ({page,press})=>{
      await press(openTable);
      await press(fitView);
      await press('[data-iso-table-select="N2"]');
      await press('[data-iso-fit-open="branches"]');
      const catalogId='OLET|WELDOLET|NPS6|SCHSTD';
      await page.locator(`[name="part:N2"] option[value="${catalogId}"]`).waitFor({state:'attached'});
      await page.locator('[name="part:N2"]').selectOption(catalogId);
      await page.locator('[name="host:N2"]').selectOption('S1');
      await press(form+' button[type="submit"]');
      assert.match(await page.locator(preview).textContent(),/verified header/);
      await page.locator('[name="header:N2"]').fill('8');
      await page.locator('[name="reference:N2"]').fill('Browser acceptance fixture');
      await press('[name="weld:N2"]');
      await press(form+' button[type="submit"]');
      assert.match(await page.locator(preview).textContent(),/1 ready.*host S1 at 1000 mm.*body 60\.33 mm.*6\.44 kg/s);
      await press(apply);
      const reopened=fromIsoUxmlXml(await exportXml(page,press));
      const outlet=isoFittingRows(reopened).find(row=>row.type==='OLET')?.node?.meta?.branchFitting;
      assert.equal(outlet?.hostStationMm,1000);
      assert.equal(outlet.massKg,6.44);
      assert.equal(outlet.verificationReference,'Browser acceptance fixture');
    });
  }
}
