import assert from 'node:assert/strict';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { assertDocked, openIso, pickCanvas } from './iso-draw-hud-review.mjs';

const dock = '[data-iso-bottom-hud]';
const details = '[data-iso-detail-panel]';
const editForm = '[data-iso-gesture-editor]';
const saved = page => page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering.iso3d.doc);

export async function exerciseDesktopCommandDock(page,url,out) {
  const loc = selector=>page.locator(selector);
  const click = selector=>loc(selector).click();
  const edit = '[data-iso-strip] [data-iso-toggle-edit-mode]';
  const more = '[data-iso-hud-more]';
  const apply = `${dock} button[type="submit"]`;
  const view = page.viewportSize();
  const undo = async()=>{
    await click('[data-iso-action="undo"]');
    await loc('.iso-banner').filter({hasText:'Undone last edit'}).waitFor();
  };
  const checkLayout = async()=>{
    const canvas = await loc('#iso3d-canvas-host').boundingBox();
    const hud = await loc(dock).boundingBox();
    const inspector = await loc('.iso-side-col').boundingBox();
    assert.ok(canvas.height>=390, `Canvas height ${canvas.height} at ${view.width}x${view.height}`);
    assert.ok(hud.height<=112, `HUD height ${hud.height} at ${view.width}x${view.height}`);
    assert.ok(hud.y >= inspector.y+inspector.height-1 && hud.width>canvas.width);
    assert.deepEqual(await loc(dock).evaluate(el=>[el,...el.querySelectorAll('form,.iso-hud-body,.iso-hud-more-panel')]
      .filter(box=>box.scrollHeight>box.clientHeight+1 && ['auto','scroll'].includes(getComputedStyle(box).overflowY)).map(box=>box.className)),[]);
    await assertDocked(page,`${dock} :is(input,button,select):not([data-iso-hud-extra] *)`);
  };

  await openIso(page,url,false);
  await click(edit);
  await click('[data-iso-mode="DRAW"]');
  await loc('[data-iso-range-len]').fill('2000');
  await click('[data-iso-add-leg]');
  await click('[data-iso-mode="PICK"]');
  const before = await saved(page);
  await pickCanvas(page,'node','N2',false,true);
  await loc('[data-iso-gesture-editor="addSupport"]').waitFor();
  const gap = loc(`${editForm} [data-iso-gap-value="Z-neg"]`);
  await gap.fill('-1');
  assert.equal(await loc(apply).isDisabled(),true,'negative clearance must block the commit');
  assert.deepEqual((await saved(page)).nodes,before.nodes);
  await gap.fill('2');
  await loc('[data-iso-support-preview="N2"] [data-iso-side="−Z"][data-iso-gap="2"]').waitFor({state:'attached'});
  await checkLayout();
  await click(more);
  await loc(`${details} [data-iso-gesture-normal]`).fill('1250');
  await click(more);
  await click(more);
  assert.equal(await loc(`${details} [data-iso-gesture-normal]`).inputValue(),'1250');
  assert.equal(await gap.inputValue(),'2');
  await checkLayout();
  await page.screenshot({path:path.join(out,`iso-desktop-restraint-${view.width}.png`)});
  await click(apply);
  const after = await saved(page);
  const rest = after.nodes.find(node=>node.id==='N2');
  assert.equal(rest.meta.contacts[0].normalStiffnessNPerMm,1250);
  assert.equal(rest.meta.isoSupport.clearances[0].neg,2);
  await click('[data-iso-open="settings"]');
  await loc('[data-iso-drawing-up]').selectOption('Y');
  await loc('[data-node-support="N2"] [data-iso-side="−Y"][data-iso-gap="2"]').waitFor({state:'attached'});
  await click('[data-iso-open="solver"]');
  const download = page.waitForEvent('download');
  await click('[data-iso-export-svg]');
  assert.match(await readFile(await (await download).path(),'utf8'),/data-iso-side="−Y" data-iso-gap="2"/u);
  await undo();
  assert.deepEqual((await saved(page)).nodes,before.nodes);

  await pickCanvas(page,'segment','S1',false);
  await click('[data-iso-bubble="length"]');
  await loc('[data-iso-gesture-editor="length"]').waitFor();
  await loc('[data-iso-gesture-field="length"]').press('Escape');
  await loc(editForm).waitFor({state:'detached'});
  await click(more);
  await click('[data-iso-canvas-command="jog"]');
  await loc('[data-iso-gesture-editor="jog"]').waitFor();
  await loc('[data-iso-gesture-field="axis"]').selectOption('X');
  assert.equal(await loc(apply).isDisabled(),true,'jog along the pipe axis must be blocked');
  await loc('[data-iso-gesture-field="axis"]').selectOption('Z');
  await loc('[data-iso-jog-preview]').waitFor({state:'attached'});
  await checkLayout();
  await click('[data-iso-gesture-close]');
  await pickCanvas(page,'node','N2',false);
  await click(`${dock} [data-iso-canvas-command="node"]`);
  await loc('[data-iso-gesture-field="x"]').fill('2200');
  await checkLayout();
  await click(apply);
  assert.equal((await saved(page)).nodes.find(node=>node.id==='N2').x,2200);
  await undo();
  assert.deepEqual((await saved(page)).nodes,before.nodes);
  console.log(`Desktop command dock passed at ${view.width}x${view.height}`);
}
