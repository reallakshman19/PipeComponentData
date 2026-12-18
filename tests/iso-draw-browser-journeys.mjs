import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseIsoUxmlGraph } from '../src/iso3d/isoUxmlCodec.js';

const fixture = fileURLToPath(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url));
const near = (value,expected) => assert.ok(Math.abs(value-expected)<0.001,`${value} != ${expected}`);
const banner = (page,text) => page.locator('.iso-banner').filter({hasText:text}).waitFor();
const press = async (page,selector) => {
  const control = page.locator(selector);
  if ((await page.viewportSize()).width < 480) await control.tap();
  else await control.click();
};

export async function openIsoHudMore(page) {
  if (await page.locator('[data-iso-hud-more][aria-expanded="false"]').count()) await press(page,'[data-iso-hud-more]');
}

export async function openIsoHudSlider(page) {
  if (await page.locator('[data-iso-bottom-hud][data-iso-hud-state="resize"]').count()) return;
  await openIsoHudMore(page);
  await press(page,'[data-iso-hud-slider]');
}

async function importFile(page,file) {
  const chooser = page.waitForEvent('filechooser');
  await press(page,'[data-iso-action="import-uxml"]');
  await (await chooser).setFiles(file);
  await banner(page,'Imported UXML');
}

async function exportUxml(page,file) {
  const pending = page.waitForEvent('download');
  await press(page,'[data-iso-action="export-uxml"]');
  await (await pending).saveAs(file);
  return parseIsoUxmlGraph(await readFile(file,'utf8'));
}

export async function exerciseWt01FileJourney(page,out) {
  const original = parseIsoUxmlGraph(await readFile(fixture,'utf8'));
  const keys = ['components','anchors','ports','segments','supports'];
  assert.deepEqual(keys.map(k=>original[k].length),[36,69,55,32,11]);
  await importFile(page,fixture);
  await page.locator('[data-iso-solver-panel]').getByText(/S-06.*enter Z spring stiffness/).waitFor();
  assert.equal(await page.locator('[data-iso-run-solve]').isDisabled(),true);
  await press(page,'[data-iso-strip] [data-iso-toggle-edit-mode]');
  if (await page.locator('[data-iso-close-drawer]').isVisible()) await press(page,'[data-iso-close-drawer]');
  await page.locator('#iso3d-canvas-host').scrollIntoViewIfNeeded();
  const point = await (await page.waitForFunction(()=>{
    const line=document.querySelector('#iso3d-svg [data-seg-id="S1"] line');
    if (!line) return null;
    for (const fraction of [.5,.45,.55,.4,.6,.35,.65]) {
      const {x,y}=line.getPointAtLength(line.getTotalLength()*fraction).matrixTransform(line.getScreenCTM());
      const target=document.elementFromPoint(x,y)?.closest('[data-iso-hit]')?.dataset;
      if (target?.isoHit==='segment' && target.isoHitId==='S1') return [x,y];
    }
    return null;
  })).jsonValue();
  await page.touchscreen.tap(...point);
  await page.locator('[data-seg-id="S1"].is-selected').waitFor({state:'attached'});
  await page.locator('[data-iso-gesture-editor="length"]').waitFor();
  await openIsoHudSlider(page);
  const len = page.locator('[data-iso-range-len]');
  near(Number(await len.inputValue()),750.8);
  const fixed = page.locator('[data-iso-resize-anchor]');
  if (!(await fixed.textContent()).includes('N2 fixed')) {
    await press(page,'[data-iso-resize-anchor]');
  }
  assert.match(await fixed.textContent(),/N2 fixed/);
  await len.fill('1000.125');
  await page.locator('#iso3d-svg .iso-rubber').waitFor();
  const preview = await exportUxml(page,path.join(out,'wt01-preview.uxml'));
  for (const key of keys) assert.deepEqual(preview[key],original[key],`preview ${key}`);
  await screenshot(page,out,'wt01-field-preview');
  await press(page,'[data-iso-bottom-resize]');
  await banner(page,'Resized S1');
  await press(page,'[data-iso-action="undo"]');
  await banner(page,'Undone last edit');
  await openIsoHudSlider(page);
  near(Number(await len.inputValue()),750.8);
  assert.match(await fixed.textContent(),/N2 fixed/);
  await len.fill('1000.125');
  await press(page,'[data-iso-bottom-resize]');
  await banner(page,'Resized S1');
  let previous;
  for (let i=1;i<=2;i++) {
    const file = path.join(out,`wt01-export-${i}.uxml`);
    const exported = await exportUxml(page,file);
    for (const key of keys) assert.deepEqual(exported[key].map(x=>x.id),original[key].map(x=>x.id),key);
    assert.deepEqual(exported.ports,original.ports);
    assert.deepEqual(exported.lossContract,[]);
    near(exported.segments[0].length,1000.125);
    const endpoint = id => exported.anchors.find(a=>a.id===id).point;
    assert.deepEqual(endpoint(original.segments[0].startAnchorId),{x:-249.325,y:0,z:1000});
    assert.deepEqual(endpoint(original.segments[0].endAnchorId),{x:750.8,y:0,z:1000});
    for (const key of keys) if (previous) assert.deepEqual(exported[key],previous[key],key);
    previous = exported;
    await importFile(page,file);
  }
  if (await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode][aria-pressed="true"]').count()) {
    await press(page,'[data-iso-strip] [data-iso-toggle-edit-mode]');
  }
}

function screenshot(page,out,name) {
  return page.screenshot({path:path.join(out,`${name}.png`)});
}

export async function exerciseRackSolve(page) {
  const snapshot = () => page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('pipetools.session.v1'))?.engineering;
    return {sectionDesigner:session?.sectionDesigner,network3d:session?.network3d,spanInput:session?.spanInput};
  });
  const sharedBefore = await snapshot();
  assert.ok(sharedBefore.sectionDesigner?.lines?.some(line=>line.id==='L1'));
  assert.ok(sharedBefore.spanInput);
  await openIsoHudSlider(page);
  const len = page.locator('[data-iso-range-len]');
  const original = Number(await len.inputValue());
  await len.fill(String(original+100));
  await press(page,'[data-iso-bottom-resize]');
  await banner(page,'Resized S1');
  await openIsoHudSlider(page);
  near(Number(await len.inputValue()),original+100);
  if (!await page.locator('[data-iso-run-solve]').count()) await press(page,'[data-iso-open="solver"]');
  await page.locator('[data-iso-solver-select]').selectOption('spatial-frame-3d');
  await press(page,'[data-iso-run-solve]');
  await page.locator('.iso-result-summary [role="status"]').filter({hasText:'Current · spatial-frame-3d'}).waitFor();
  await openIsoHudSlider(page);
  near(Number(await len.inputValue()),original+100);
  assert.deepEqual(await snapshot(),sharedBefore);
}

export async function exerciseBlankSketch(page,out) {
  await press(page,'[data-iso-strip] [data-iso-toggle-edit-mode]');
  await press(page,'[data-iso-action="clear"]');
  await banner(page,'Cleared 3D isometric sketch');
  await press(page,'[data-iso-canvas-command="extend"]');
  if (await page.locator('[data-iso-toggle-autofit].active').count()) await press(page,'[data-iso-toggle-autofit]');
  for (const [axis,length] of [['+X','1111.125'],['+Z','800.375']]) {
    await page.locator('[data-iso-route-direction]').selectOption(axis);
    await page.locator('[data-iso-range-len]').fill(length);
    await press(page,'[data-iso-add-leg]');
  }
  await press(page,'[data-iso-action="undo"]');
  await banner(page,'Undone last edit');
  assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(),1);
  await press(page,'[data-iso-action="redo"]');
  await banner(page,'Redone edit');
  const file=path.join(out,'iso-blank-sketch.uxml');
  const exchange=await exportUxml(page,file);
  const pipes=exchange.segments.filter(s=>s.type==='PIPE_AXIS');
  assert.equal(pipes.length,2);
  const position=id=>exchange.anchors.find(a=>a.id===id).point;
  assert.deepEqual(position(pipes[0].endAnchorId),position(pipes[1].startAnchorId));
  for (const [s,axis,length] of [[pipes[0],'x',1111.125],[pipes[1],'z',800.375]]) {
    const a=position(s.startAnchorId),b=position(s.endAnchorId);
    for (const key of ['x','y','z']) near(b[key]-a[key],key===axis?length:0);
  }
  await importFile(page,file);
  assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(),2);
}
