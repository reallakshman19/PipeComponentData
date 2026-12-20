import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pressIsoControl } from './iso-hud-browser-controls.mjs';
import { fromIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { isoFittingRows } from '../src/iso3d/isoFittingRows.js';
import { isoLineNo } from '../src/iso3d/isoDesignations.js';

const elbowRow='FITTING|ELBOW_45|NPS3|SCH40|METRIC';

export async function runIsoElbowPlacementBrowser(browser,origin,sourceText) {
  const before=fromIsoUxmlXml(sourceText);
  const owner=before.segments.find(s=>s.id==='S45');
  for (const width of [1440,390]) {
    const touch=width===390;
    const context=await browser.newContext({viewport:{width,height:touch?844:900},hasTouch:touch,acceptDownloads:true});
    try {
      const page=await context.newPage();
      const press=selector=>pressIsoControl(page,selector,touch);
      await page.goto(origin+'/pipetools/index.html?fresh=1');
      await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]'));
      if (!await page.locator('[data-module="3D Iso Draw"]').isVisible()) await press('#mobile-module-trigger');
      await press('[data-module="3D Iso Draw"]');
      await press('[data-iso-toggle-edit-mode]');
      await page.locator('[data-iso-uxml-file]').setInputFiles({name:'elbow-review.uxml',mimeType:'text/xml',buffer:Buffer.from(sourceText)});
      await page.locator('.iso-banner',{hasText:/Imported/}).waitFor();
      await press('[data-iso-drawer-tabs] [data-iso-open="edit"]');
      await press('[data-iso-bulk-open="topology"]');
      const bulk=page.locator('[data-iso-bulk-form]');
      assert.match(await bulk.locator('[name="part:N44"] option').first().textContent(),/From pipe directions · 45°/);
      await press('[data-iso-bulk-skip-elbow="N44"]');
      assert.equal(await bulk.locator('[name="corner:N44"]').count(),0);
      assert.equal(await page.locator('[data-iso-missing-elbow="N44"]').count(),0);
      await press('[data-iso-bulk-form] [name="corner:N45"]');
      await bulk.locator('[name="owner:N45"]').selectOption('S45');
      await press('[data-iso-bulk-form] button[type="submit"]');
      assert.match(await bulk.locator('[data-iso-bulk-review]').textContent(),/N45.*45°.*C2E/s);
      await press('[data-iso-bulk-close]');
      await press('[data-iso-table-toggle]');
      await press('[data-iso-table-view="fittings"]');
      await press('[data-iso-table-select="N45"]');
      await press('[data-iso-table-action="show"]');
      if (await page.locator('[data-iso-model-table]').isVisible()) await press('[data-iso-table-close]');
      await press('[data-iso-comp="ELBOW"]');
      const target='[data-iso-hit="node"][data-iso-hit-id="N45"]';
      const hitTest=()=>page.locator(target).evaluate(node=>{
        const bounds=node.getBoundingClientRect();
        return document.elementFromPoint(bounds.x+bounds.width/2,bounds.y+bounds.height/2)===node;
      });
      for (let step=0;step<18 && !await hitTest();step++) await press('[data-iso-zoom="in"]');
      assert.ok(await hitTest(),'N45 is clear of neighboring node markers at the selected zoom');
      await press(target);
      await page.locator(`[data-iso-fit-node-row="${elbowRow}"]`).waitFor();
      assert.equal(await page.locator('[data-iso-fit-node-row*="ELBOW_90"]').count(),0);
      await press(`[data-iso-fit-node-row="${elbowRow}"]`);
      const ownerSelect=page.locator('[data-iso-elbow-owner]');
      assert.equal(await ownerSelect.inputValue(),'');
      assert.match(await page.locator('[data-iso-placement-message]').textContent(),/Choose the elbow’s Line No/);
      await ownerSelect.selectOption('S45');
      assert.match(await page.locator('[data-iso-placement-message]').textContent(),/45°.*C2E 51 mm/);
      assert.equal(await page.locator('[data-iso-preview-elbow]').count(),1);
      await press('[data-iso-placement-apply]');
      const [download]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
      const result=fromIsoUxmlXml(await readFile(await download.path(),'utf8'));
      const elbow=result.segments.find(s=>s.meta?.catalogRowId===elbowRow);
      assert.ok(Math.abs(elbow.meta.arc.sweepRad-Math.PI/4)<1e-8);
      assert.equal(isoLineNo(elbow),isoLineNo(owner));
      await press('[data-iso-action="undo"]');
      assert.equal(await page.locator('[data-iso-missing-elbow="N45"]').count(),1);
      assert.equal(isoFittingRows(before).find(row=>row.id==='N44').status,'Needs review');
      console.log(`Elbow direction, direct Skip, line owner, canvas Apply, Undo and UXML passed at ${width}px.`);
    } finally { await context.close(); }
  }
}
