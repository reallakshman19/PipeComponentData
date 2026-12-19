import assert from 'node:assert/strict';
import path from 'node:path';
import { pressIsoControl } from './iso-hud-browser-controls.mjs';

const lengthForm = '[data-iso-gesture-editor="length"]';
const banner = (page, text) => page.locator('.iso-banner').filter({hasText:text}).waitFor();
const drawing = '#iso3d-canvas-host';

export async function openIso(page, url, touch) {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const tab = page.locator('[data-module="3D Iso Draw"]');
  const menu = page.locator('#mobile-module-trigger[data-bound="true"]');
  await tab.or(menu).filter({visible:true}).first().waitFor();
  if (!await tab.isVisible()) await pressIsoControl(page,'#mobile-module-trigger',touch);
  await pressIsoControl(page,'[data-module="3D Iso Draw"]',touch);
  await page.locator('#iso3d-svg').waitFor();
}

export async function pickCanvas(page, kind, id, touch, double = false) {
  await page.locator(drawing).scrollIntoViewIfNeeded();
  const position = await (await page.waitForFunction(({kind,id})=>{
    const marks = [...document.querySelectorAll('#iso3d-svg [data-iso-hit]')];
    const mark = marks.find(el=>el.dataset.isoHit===kind && el.dataset.isoHitId===id);
    const shape = kind==='node' ? mark : mark?.querySelector('line');
    if (!shape) return null;
    const points = kind==='node' ? [new DOMPoint(shape.cx.baseVal.value,shape.cy.baseVal.value)]
      : [.5,.45,.55,.4,.6,.35,.65].map(ratio=>shape.getPointAtLength(shape.getTotalLength()*ratio));
    return points.map(point=>point.matrixTransform(shape.getScreenCTM())).map(({x,y})=>({x,y})).find(({x,y})=>{
      const target = document.elementFromPoint(x,y)?.closest('[data-iso-hit]');
      return target?.dataset.isoHitId===id && (kind==='node' || target.dataset.isoHit==='segment');
    }) ?? null;
  },{kind,id},{timeout:5000})).jsonValue();
  if (touch) {
    await page.touchscreen.tap(position.x,position.y);
    if (double) await page.touchscreen.tap(position.x,position.y);
  }
  else if (double) await page.mouse.dblclick(position.x,position.y);
  else await page.mouse.click(position.x,position.y);
}

const savedSketch = page=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering.iso3d.doc);

export async function exerciseIsoHudReview(page, url, out, width) {
  const touch = width<500;
  const press = selector=>pressIsoControl(page,selector,touch);
  const loc = selector=>page.locator(selector);
  const tab = key=>`[data-iso-open="${key}"]`;
  const length = loc(`${lengthForm} [data-iso-gesture-field="length"]`);
  const fixed = loc(`${lengthForm} [data-iso-gesture-field="fixedEnd"]`);
  const summary = loc('[data-iso-gesture-summary]');
  const apply = loc('[data-iso-gesture-apply]');
  const overlay = loc('[data-iso-color-mode]');
  await openIso(page,url,touch);
  await assertDocked(page,'.iso-tool-group :is(button,select), [data-iso-hud-slot] :is(button,select,input)');
  assert.deepEqual(await loc('[data-iso-tool-group]').evaluateAll(groups=>groups.map(group=>group.dataset.isoToolGroup)),
    ['mode','fittings','edit','sketch']);
  assert.equal(await loc('[data-iso-tool-group="fittings"] button:disabled').count(),6);
  assert.equal(await loc('[data-iso-menu]').count(),0);
  assert.equal(await loc('[data-iso-strip] [data-iso-toggle-edit-mode]').getAttribute('aria-label'),'Start drawing');
  await press('[data-iso-action="sample"]');
  await banner(page,'Loaded Sample');
  assert.equal(await loc('[data-iso-solver-panel]').count(),0);
  await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
  await press(tab('edit'));
  await press('[data-iso-open-length]');
  assert.equal(await loc(lengthForm).count(),1);
  assert.equal(await length.inputValue(),'2695.2');
  assert.equal(await apply.isDisabled(),true);
  assert.equal(await loc('[data-iso-hud-slider], [data-iso-resize-len]').count(),0);

  await pickCanvas(page,'segment','S4',touch);
  await loc('#iso3d-svg [data-seg-id="S4"].is-selected').waitFor({state:'attached'});
  assert.match(await loc(tab('spec')).textContent(),/S4/);
  assert.match(await loc('[data-iso-edit-drawer] .iso-edit-title').first().textContent(),/S4/);
  await press('[data-iso-bubble="length"]');
  await loc(lengthForm).getByText('Edit length · S4').waitFor();
  await overlay.selectOption('thickness');
  await press(tab('process'));
  assert.equal(await overlay.inputValue(),'thickness','showing Process preserves the chosen map');
  assert.equal(await loc('[data-iso-process-sheet]').getAttribute('data-iso-process-sheet'),'S4');
  await press('[data-iso-process-map="temp"]');
  await loc('[data-iso-legend="temp"]').waitFor();
  await press('[data-iso-action="sample"]');
  await banner(page,'Loaded Sample');
  assert.equal(await loc('[data-iso-process-sheet]').getAttribute('data-iso-process-sheet'),'S1');
  assert.equal(await overlay.inputValue(),'temp');

  await press(tab('edit'));
  await press('[data-iso-open-length]');
  const before = await savedSketch(page);
  if (touch) await length.tap();
  else await length.click();
  assert.equal(await length.getAttribute('inputmode'),'decimal');
  await length.press('ControlOrMeta+a');
  await page.keyboard.type('3500');
  assert.equal(await length.inputValue(),'3500');
  assert.match(await summary.textContent(),/5 nodes move.*Supports move at N5/);
  const preview = await savedSketch(page);
  assert.deepEqual(preview.nodes,before.nodes,'typing only previews the model');
  await fixed.selectOption('end');
  assert.match(await summary.textContent(),/N1 is fixed/);
  assert.equal(await apply.isDisabled(),true);
  await fixed.selectOption('start');
  assert.equal(await apply.isDisabled(),false);
  await page.waitForFunction(()=>{
    const rect = document.querySelector('[data-iso-gesture-apply]').getBoundingClientRect();
    return rect.top>=0 && rect.bottom<=window.innerHeight+1;
  });
  await page.screenshot({path:path.join(out,`iso-hud-resize-${width}.png`)});
  if (touch) {
    const viewport = page.viewportSize();
    await length.tap();
    await page.setViewportSize({...viewport,height:516});
    await page.waitForFunction(()=>{
      const field = document.activeElement?.getBoundingClientRect();
      const apply = document.querySelector('[data-iso-gesture-apply]')?.getBoundingClientRect();
      return document.activeElement?.matches('[data-iso-gesture-field="length"]') &&
        field.top>=0 && apply.bottom<=visualViewport.height+1;
    });
    assert.equal(await length.inputValue(),'3500');
    await page.setViewportSize(viewport);
  }
  await length.press('Enter');
  await banner(page,'Resized S1 to 3500 mm');
  const after = await savedSketch(page);
  assert.deepEqual(after.nodes.find(n=>n.id==='N1'),before.nodes.find(n=>n.id==='N1'));
  assert.equal(after.nodes.filter(n=>{
    const old = before.nodes.find(row=>row.id===n.id);
    return n.x!==old.x || n.y!==old.y || n.z!==old.z;
  }).length,5);
  await press('[data-iso-action="undo"]');
  await banner(page,'Undone last edit');
  assert.deepEqual((await savedSketch(page)).nodes,before.nodes);
  assert.equal(await loc(`${tab('edit')}.active`).count(),1);
  assert.equal(await overlay.inputValue(),'temp');

  const pipes = ()=>loc('#iso3d-svg [data-seg-id]').count();
  const count = await pipes();
  await press('[data-iso-mode="DRAW"]');
  await pickCanvas(page,'node','N5',touch);
  assert.match(await loc('[data-iso-route-origin]').textContent(),/From N5/);
  await loc('[data-iso-route-preview="N5"]').waitFor({state:'attached'});
  assert.equal(await pipes(),count);
  assert.equal(await loc('[data-iso-gesture-editor="editSupport"]').count(),0);
  await press('[data-iso-mode="SUPPORT"]');
  await pickCanvas(page,'node','N5',touch);
  await loc('[data-iso-gesture-editor="editSupport"]').waitFor();
  assert.equal(await pipes(),count);
  await press('[data-iso-gesture-close]');
  await press(tab('support'));
  assert.equal(await loc('[data-iso-sup-node]').inputValue(),'N5');
  assert.match(await loc('[data-iso-support-preset="ANCHOR"]').textContent(),/Anchor/);
  await press('[data-iso-process-map="support"]');
  assert.equal(await overlay.inputValue(),'support');

  if (touch) {
    const metrics = await page.evaluate(()=>{
      const nav = document.querySelector('.module-nav-row');
      const badge = nav.querySelector('.preview-only-label').getBoundingClientRect();
      const modules = [...nav.querySelectorAll('.tab-btn')].filter(el=>el.getClientRects().length);
      const controls = [...document.querySelectorAll('.iso-strip button, .iso-view-controls button, .iso-view-controls select')]
        .filter(el=>el.getClientRects().length).map(el=>el.getBoundingClientRect().height);
      return { scrollWidth:document.documentElement.scrollWidth, width:innerWidth, badge:badge.height,
        navVisible:modules.length, minTarget:Math.min(...controls) };
    });
    assert.ok(metrics.scrollWidth<=metrics.width+1,JSON.stringify(metrics));
    assert.ok(metrics.badge>0 && metrics.badge<=26,JSON.stringify(metrics));
    assert.equal(metrics.navVisible,0);
    assert.ok(metrics.minTarget>=44,JSON.stringify(metrics));
  }
  await assertDocked(page,'.iso-drawer-tabs button');
  await openIso(page,url,touch);
  await exerciseSplitHud(page,out,width,touch);
}

export async function exerciseIsoLandscape(page,url,out) {
  await openIso(page,url,true);
  await pressIsoControl(page,'[data-iso-action="sample"]',true);
  await banner(page,'Loaded Sample');
  const canvas = await page.locator(drawing).boundingBox();
  const panel = await page.locator('.iso-side-col').boundingBox();
  assert.ok(panel.x>=canvas.x+canvas.width-1);
  assert.ok(canvas.width>panel.width);
  await assertDocked(page,'.iso-tool-group :is(button,select), [data-iso-hud-slot] :is(button,select,input)');
  await page.screenshot({path:path.join(out,'iso-hud-landscape-844.png')});
  await exerciseSplitHud(page,out,844,true);
}

export async function assertDocked(page, selector) {
  const layout = await page.evaluate(selector=>{
    window.scrollTo(0,document.documentElement.scrollHeight);
    const root = document.documentElement;
    const clipped = [...document.querySelectorAll(selector)].flatMap(el=>{
      const {x,y,width,height,right,bottom} = el.getBoundingClientRect();
      const hit = document.elementFromPoint(x+width/2,y+height/2);
      if (width && height && x>=-1 && right<=innerWidth+1 && y>=-1 && bottom<=innerHeight+1 && el.contains(hit)) return [];
      return [{ label:el.getAttribute('aria-label') || el.textContent.trim() || el.outerHTML.slice(0,120),x,y,width,height }];
    });
    return { scrollY, overflow:root.scrollHeight-root.clientHeight, clipped };
  },selector);
  assert.deepEqual(layout,{scrollY:0,overflow:0,clipped:[]});
}

async function dragSplitPoint(page,point,touch) {
  const marker=page.locator('[data-iso-split-handle]');
  await marker.waitFor();
  const box=await marker.boundingBox(), start={x:box.x+box.width/2,y:box.y+box.height/2};
  assert.equal(await marker.evaluate((handle,{x,y})=>handle.contains(document.elementFromPoint(x,y)),start),true,
    'The split handle must stay exposed during the preview');
  if (!touch) {
    await page.mouse.move(start.x,start.y);
    await page.mouse.down();
    await page.mouse.move(point.x,point.y,{steps:6});
    await page.mouse.up();
    return;
  }
  const cdp=await page.context().newCDPSession(page);
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
  await send('touchStart',[start]);
  for (let i=1;i<=6;i++) await send('touchMove',[{x:start.x+(point.x-start.x)*i/6,y:start.y+(point.y-start.y)*i/6}]);
  await send('touchEnd',[]);
  await cdp.detach();
}

export async function exerciseSplitHud(page,out,width,touch) {
  const press = selector=>pressIsoControl(page,selector,touch);
  const form = page.locator('[data-iso-gesture-editor="split"]');
  const field = form.locator('[data-iso-gesture-field="station"]');
  const apply = form.locator('[data-iso-gesture-apply]');
  await press('[data-iso-action="sample"]');
  await banner(page,'Loaded Sample');
  if ((await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').getAttribute('aria-pressed'))!=='true') {
    await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
  }
  await press('[data-iso-mode="PICK"]');
  const before = await savedSketch(page);
  await pickCanvas(page,'segment','S1',touch,true);
  await form.getByText('Split pipe · S1').waitFor();
  const splitControls = '[data-iso-gesture-editor="split"] :is(input,output,button)';
  await assertDocked(page,splitControls);
  assert.equal(await page.locator('[data-iso-bottom-hud] [data-iso-gesture-editor="split"]').count(),0);
  const canvas = await page.locator(drawing).boundingBox();
  const card=await form.boundingBox();
  assert.ok(card.x>=canvas.x && card.y>=canvas.y && card.x+card.width<=canvas.x+canvas.width+.5 && card.y+card.height<=canvas.y+canvas.height+.5);
  const start=Number(await field.inputValue());
  const fraction=.7;
  const point=await page.locator('#iso3d-svg [data-seg-id="S1"] line').first().evaluate((line,t)=>{
    const p=line.getPointAtLength(line.getTotalLength()*t).matrixTransform(line.getScreenCTM());
    return {x:p.x,y:p.y};
  },fraction);
  await dragSplitPoint(page,point,touch);
  const moved=Number(await field.inputValue());
  assert.ok(Math.abs(moved-2695.2*fraction)<35,`Split dragged from ${start} to ${moved} mm`);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const marker=await page.locator('[data-iso-split-handle]').boundingBox();
  await press('[data-iso-split-flip]');
  const endId=before.segments.find(seg=>seg.id==='S1').endNodeId;
  await form.getByText(`From ${endId} (mm)`,{exact:true}).waitFor();
  assert.ok(Math.abs(Number(await field.inputValue())+moved-2695.2)<.002);
  const flipped=await page.locator('[data-iso-split-handle]').boundingBox();
  assert.ok(Math.hypot(flipped.x-marker.x,flipped.y-marker.y)<1,'Flip end must keep the split point fixed');
  await press('[data-iso-split-midpoint]');
  assert.equal(await field.inputValue(),'1347.6');
  await press('[data-iso-split-flip]');
  await page.screenshot({path:path.join(out,`iso-hud-split-${width}.png`)});
  if (touch) await field.tap();
  else await field.click();
  assert.equal(await field.getAttribute('inputmode'),'decimal');
  await field.fill('0');
  assert.equal(await apply.isDisabled(),true);
  await field.press('ControlOrMeta+a');
  await page.keyboard.type('1000.125');
  assert.match(await form.locator('output').textContent(),/1000.125 mm.*1695.075 mm.*one new node/);
  assert.deepEqual((await savedSketch(page)).nodes,before.nodes);
  if (width===390) {
    const viewport = page.viewportSize();
    await page.setViewportSize({...viewport,height:516});
    await page.locator('.app-shell[data-iso-keyboard="hud"]').waitFor({state:'attached'});
    await assertDocked(page,splitControls);
    await page.screenshot({path:path.join(out,'iso-hud-split-keyboard-390.png')});
    await field.press('Enter');
    await page.setViewportSize(viewport);
  } else {
    await press('[data-iso-gesture-apply]');
  }
  await form.waitFor({state:'detached'});
  const after=await savedSketch(page);
  assert.equal(after.nodes.length,before.nodes.length+1);
  const original=before.segments.find(seg=>seg.id==='S1');
  const a=before.nodes.find(node=>node.id===original.startNodeId), b=before.nodes.find(node=>node.id===original.endNodeId);
  const added=after.nodes.find(node=>!before.nodes.some(old=>old.id===node.id));
  const expected=['x','y','z'].map(axis=>a[axis]+(b[axis]-a[axis])*1000.125/2695.2);
  assert.ok(Math.hypot(...['x','y','z'].map((axis,i)=>added[axis]-expected[i]))<.001);
  assert.equal(after.segments.length,before.segments.length+1);
  await press('[data-iso-action="undo"]');
  await banner(page,'Undone last edit');
  assert.deepEqual((await savedSketch(page)).nodes,before.nodes);
  assert.deepEqual((await savedSketch(page)).segments,before.segments);
}
