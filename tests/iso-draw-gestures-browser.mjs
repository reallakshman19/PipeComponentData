import assert from 'node:assert/strict';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const svg = '#iso3d-svg';
const edit = '[data-iso-strip] [data-iso-toggle-edit-mode]';
const form = '[data-iso-gesture-editor]';
const geom = key => `${form} [data-iso-gesture-field="${key}"]`;
const command = key => `[data-iso-canvas-command="${key}"]`;
const pointNode = id => `${svg} circle[data-iso-hit="node"][data-iso-hit-id="${id}"]`;
const pipePath = id => `${svg} [data-seg-id="${id}"] line`;
const hud = '[data-iso-bottom-hud]';

export async function runIsoGestureBrowser(browser, origin, output) {
  for (const width of [1440,390]) {
    const touch = width < 500;
    const context = await browser.newContext({ viewport:{width,height:touch?844:900},isMobile:touch,hasTouch:touch });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    const cdp = touch && await context.newCDPSession(page);
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    const loc = selector=>page.locator(selector).first();
    const press = selector=>pressIsoControl(page,selector,touch);
    const axis = value=>loc('[data-iso-route-direction]').selectOption(value);
    const more = async()=>{ if (await loc('[data-iso-hud-more][aria-expanded="false"]').count()) await press('[data-iso-hud-more]'); };
    const count = ()=>page.locator(`${svg} [data-seg-id]`).count();
    const point = async (selector,fraction=.5) => {
      await loc('#iso3d-canvas-host').scrollIntoViewIfNeeded();
      return loc(selector).evaluate((el,t)=>{
        const matrix = el.getScreenCTM();
        const point = el.tagName==='circle' ? new DOMPoint(el.cx.baseVal.value,el.cy.baseVal.value)
          : el.tagName==='rect' ? new DOMPoint(el.x.baseVal.value+el.width.baseVal.value/2,el.y.baseVal.value+el.height.baseVal.value/2)
            : el.getPointAtLength(el.getTotalLength()*t);
        const {x,y} = point.matrixTransform(matrix);
        return {x,y};
      },fraction);
    };
    const tap = p=>touch ? page.touchscreen.tap(p.x,p.y) : page.mouse.click(p.x,p.y);
    const double = async p=>{ if (touch) { await tap(p); await tap(p); } else await page.mouse.dblclick(p.x,p.y); };
    const showing = async kind=>{
      await loc(`${hud} ${form}[data-iso-gesture-editor="${kind}"]`).waitFor({state:'visible',timeout:5000});
      assert.equal(await page.locator(form).count(),1);
      assert.equal(await page.locator('[data-iso-add-leg], [data-iso-placement]').count(),0);
    };
    const touchEvent = (type,points)=>cdp.send('Input.dispatchTouchEvent',{ type,touchPoints:points.map((p,id)=>({x:p.x,y:p.y,id})) });
    const drag = async (p, dx, pinch = false) => {
      const end = { x:p.x+dx,y:p.y };
      if (touch) {
        await touchEvent('touchStart',[p]);
        await touchEvent('touchMove',[end]);
        if (pinch) {
          await touchEvent('touchStart',[end,{x:end.x,y:end.y+65}]);
          await touchEvent('touchMove',[end,{x:end.x,y:end.y+82}]);
        }
        await touchEvent('touchEnd',[]);
      } else {
        await page.mouse.move(p.x,p.y);
        await page.mouse.down();
        await page.mouse.move(end.x,end.y,{steps:6});
        await page.mouse.up();
      }
    };
    try {
      await page.goto(`${origin}/pipetools/?fresh=1`,{waitUntil:'domcontentloaded'});
      await loc('[data-module="3D Iso Draw"]').waitFor({state:'attached'});
      await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0);
      if (!await loc('[data-module="3D Iso Draw"]').isVisible() && await loc('#mobile-module-trigger').isVisible()) await press('#mobile-module-trigger');
      await press('[data-module="3D Iso Draw"]');
      await press(edit);
      assert.equal(await loc(hud).getAttribute('data-iso-hud-state'),'route');
      await axis('+X');
      await loc('[data-iso-range-len]').fill('2000');
      await press('[data-iso-add-leg]');
      assert.equal(await count(),1);
      assert.match(await loc('[data-iso-route-origin]').textContent(),/From N2/);
      await more();
      await press('[data-iso-end-open]');
      assert.equal(await page.locator('[data-iso-step-dir="1"]').count(),0);
      assert.deepEqual(await page.locator('[data-iso-end-type]').allTextContents(),['Pipe','Elbow','Tee','Reducer','Valve','Flange','Olet','Support']);
      await press('[data-iso-mode="PICK"]');
      await loc('[data-iso-color-mode]').selectOption('length');
      const center = await point(pipePath('S1'));
      await tap(center);
      await loc(hud+'[data-iso-hud-state="selection"]').waitFor();
      await press('[data-iso-bubble="length"]');
      await showing('length');
      assert.equal(await loc(geom('length')).inputValue(),'2000');
      await loc(geom('length')).fill('2300');
      await loc('[data-iso-gesture-motion="length"]').waitFor({state:'attached'});
      await page.screenshot({path:path.join(output,`iso-hud-length-${width}.png`),fullPage:true});
      if (touch) {
        await drag(await point(pointNode('N2')),-35,true);
        assert.equal(await loc(geom('length')).inputValue(),'2300','pinch preserves the active editor');
        await press('[data-iso-action="fit"]');
      }
      await press('[data-iso-gesture-close]');
      assert.equal(await count(),1);

      const dimension = `${svg} rect[data-iso-hit="length"][data-iso-hit-id="S1"]`;
      await tap(await point(dimension));
      await loc(`${hud}[data-iso-hud-state="readout"]`).waitFor();
      assert.match(await loc(hud).textContent(),/2000 mm/);
      await double(await point(dimension));
      await showing('length');
      await loc(geom('length')).fill('2100');
      await loc(geom('length')).press('Enter');
      await loc(form).waitFor({state:'detached'});
      await press('[data-iso-action="undo"]');
      const viewport=page.viewportSize();
      await page.setViewportSize({...viewport,height:680});
      await page.evaluate(()=>window.scrollTo(0,0));
      await double(await point(pipePath('S1'),.325));
      await showing('split');
      await page.waitForFunction(()=>{
        const footer=document.querySelector('[data-iso-gesture-apply]')?.getBoundingClientRect();
        return footer && footer.top>=0 && footer.bottom<=window.innerHeight+1;
      },null,{timeout:3000});
      await page.setViewportSize(viewport);
      await loc(geom('station')).fill('650');
      assert.match(await loc('[data-iso-gesture-summary]').textContent(),/650 mm \+ 1350 mm/);
      assert.equal(await count(),1);
      await loc('[data-iso-gesture-split-mark]').waitFor({state:'attached'});
      await page.screenshot({path:path.join(output,`iso-gestures-${width}.png`)});
      await press('[data-iso-gesture-apply]');
      assert.equal(await count(),2);
      await press('[data-iso-action="undo"]');
      assert.equal(await count(),1);

      await press('[data-iso-action="fit"]');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const start = await point(pointNode('N1')), tip = await point(pointNode('N2'));
      const screenLength = Math.hypot(start.x-tip.x,start.y-tip.y);
      const nearTip = {x:tip.x+(start.x-tip.x)*13/screenLength,y:tip.y+(start.y-tip.y)*13/screenLength};
      await tap(nearTip);
      await tap(tip);
      await loc('[data-iso-bottom-hud]').getByText('Node N2',{exact:true}).waitFor();
      await more();
      await press(command('node'));
      if (touch) {
        await loc('[data-iso-edit-drawer] [data-iso-node-x]').waitFor();
        assert.equal(await page.locator(form).count(),0,'nearby taps on two targets are separate actions');
        assert.equal(await loc('[data-iso-node-x]').inputValue(),'2000');
      } else {
        await showing('node');
        assert.equal(await loc(geom('x')).inputValue(),'2000');
        await press('[data-iso-gesture-close]');
      }

      const end = await point(pointNode('N2'));
      if (touch) {
        await drag(end,-35,true);
        assert.equal(await count(),1);
        await double(await point(pipePath('S1')));
        await showing('split');
        await loc(geom('station')).fill('650');
        assert.match(await loc('[data-iso-gesture-summary]').textContent(),/1350 mm/,'pinch leaves the original node in place');
        await press('[data-iso-gesture-close]');
        await press('[data-iso-action="fit"]');
      }
      await drag(await point(pointNode('N2')),-32);
      await loc('.iso-banner').filter({hasText:'Moved N2'}).waitFor({state:'visible'});
      assert.equal(await count(),1);
      await press('[data-iso-action="undo"]');
      const node = await point(pointNode('N2'));
      await double(node);
      await showing('addSupport');
      await loc(`${form} [data-iso-gap-value="Z-neg"]`).fill('2');
      await press(`${form} [data-iso-apply-gaps]`);
      const rest = `${svg} [data-node-support="N2"] [data-iso-restraint-role="rest"] path`;
      await loc(rest).waitFor({state:'attached'});
      const supportPoint = await point(rest,.25);
      if (touch) await touchEvent('touchStart',[supportPoint]);
      else await page.mouse.click(supportPoint.x,supportPoint.y,{button:'right'});
      await loc('[data-iso-choose-target]').last().waitFor();
      if (touch) await touchEvent('touchEnd',[]);
      assert.deepEqual(await page.locator('[data-iso-choose-target]').allTextContents(),['Node N2','N2 · Rest']);
      await press('[data-iso-choose-target="1"]');
      await showing('editSupport');
      await press('[data-iso-gesture-close]');
      await tap(await point(rest,.25));
      await showing('editSupport');
      assert.equal(await loc(`${form} [data-iso-gap-value="Z-neg"]`).inputValue(),'2');
      await press('[data-iso-gesture-close]');
      await double(await point(rest,.25));
      await showing('addSupport');
      if (!touch) await more();
      const clearanceScope = touch ? form : '[data-iso-detail-panel]';
      await loc(`${clearanceScope} [data-iso-gap-value="Y-neg"]`).fill('3');
      await loc(`${clearanceScope} [data-iso-gap-value="Y-pos"]`).fill('5');
      await press(`${form} [data-iso-apply-gaps]`);
      const guide = `${svg} [data-node-support="N2"] [data-iso-restraint-role="guide"] path`;
      await loc(guide).waitFor({state:'attached'});
      assert.equal(await loc(`${svg} [data-node-support="N2"] [data-iso-gap="2"]`).count(),1);
      await tap(await point(guide,.22));
      await showing('editSupport');
      if (touch) { await more(); await press(command('removeSupport')); }
      else await page.keyboard.press('Delete');
      await showing('removeSupport');
      assert.equal(await loc('[data-iso-gesture-support-choice]').inputValue(),'GUIDE');
      await press(`${form} button[type="submit"]`);
      assert.equal(await page.locator(guide).count(),0);
      assert.equal(await loc(`${svg} [data-node-support="N2"] [data-iso-gap="2"]`).count(),1);

      await press(edit);
      await double(await point(pipePath('S1')));
      await page.waitForTimeout(415);
      assert.equal(await page.locator(form).count(),0);
      assert.equal(await count(),1);

      await press(edit);
      await press('[data-iso-action="clear"]');
      await press('[data-iso-mode="DRAW"]');
      await axis('+Y');
      await loc('[data-iso-range-len]').fill('1000');
      await press('[data-iso-add-leg]');
      await press('[data-iso-comp="VALVE"]');
      await double(await point(pipePath('S1')));
      await loc('[data-iso-placement]').waitFor();
      assert.equal(await page.locator(form).count(),0,'armed fitting takes priority over split');
      await press('[data-iso-placement-snap="replace"]');
      await loc('[data-iso-placement-length]').fill('500');
      await press('[data-iso-placement-apply]');
      const body = `${svg} .iso-cad-valve > rect`;
      await loc(body).waitFor();
      await press('[data-iso-action="fit"]');
      await tap(await point(body));
      await loc('[data-iso-open="spec"].active').waitFor();
      assert.match(await loc('[data-iso-spec-drawer] strong').textContent(),/VALVE/);
      await double(await point(body));
      await showing('hardware');
      assert.equal(await loc(geom('length')).inputValue(),'500');
      await loc(geom('length')).fill('450');
      await loc(geom('mass')).fill('42');
      await press('[data-iso-gesture-apply]');
      assert.match(await loc(`${svg} [data-iso-label-for="S1"]`).textContent(),/450 mm.*42 kg/);
      assert.match(await loc('[data-iso-bottom-context="component"]').textContent(),/S1.*VALVE.*450 mm.*42 kg/s);
      assert.equal(await page.locator(`${svg} [data-seg-id="S1"] line`).count(),0);
      assert.equal(await page.locator('[data-iso-add-leg]').count(),0);
      await more();
      await press('[data-iso-bottom-continue]');
      assert.match(await loc('[data-iso-route-origin]').textContent(),/From N2/);
      await more();
      assert.match(await loc('.iso-stepper-pill').textContent(),/^N2/);
      assert.match(await loc('[data-iso-add-leg]').textContent(),/Add PIPE/);

      // A flange uses the valve face, even after a different axis was used for the pipe console.
      await axis('+X');
      await press('[data-iso-mode="PICK"]');
      await tap(await point(body));
      await loc('[data-iso-spec-od]').fill('273.05');
      await loc('[data-iso-spec-wt]').fill('9.27');
      await loc('[data-iso-spec-sch]').fill('40');
      await press('[data-iso-apply-manual-spec]');
      await press('[data-iso-comp="FLANGE"]');
      assert.match(await loc('[data-iso-add-leg]').textContent(),/Add flange at N2/);
      assert.equal(await page.locator('[data-iso-range-len]').count(),0);
      await tap(await point(pointNode('N2')));
      await loc('[data-iso-placement]').waitFor();
      assert.equal(await loc('[data-iso-placement-apply]').isDisabled(),true);
      assert.equal(await page.locator('[data-iso-placement-length]').count(),0);
      const chooseWn = async () => {
        await loc('[data-iso-catalog-filter="classRating"]').selectOption('150');
        const rf = page.locator('[data-iso-pick-row]').filter({hasText:/WN · 10" CL 150.*RF · L 100 mm/s}).first();
        await revealIsoControl(rf,touch);
        if (touch) await rf.tap(); else await rf.click();
      };
      await chooseWn();
      assert.match(await loc('[data-iso-placement-message]').textContent(),/100 mm flange at S1/);
      await page.screenshot({path:path.join(output,`iso-hud-flange-${width}.png`),fullPage:true});
      await press('[data-iso-placement-apply]');
      assert.match(await loc('[data-iso-bottom-context="component"]').textContent(),/FLANGE.*100 mm.*24 kg/s);
      assert.equal(await count(),2);
      const [inlet,face,outlet] = await Promise.all(['N1','N2','N3'].map(id=>point(pointNode(id))));
      const v = [face.x-inlet.x,face.y-inlet.y], f = [outlet.x-face.x,outlet.y-face.y];
      assert.ok(v[0]*f[0]+v[1]*f[1]>0 && Math.abs(v[0]*f[1]-v[1]*f[0])/(Math.hypot(...v)*Math.hypot(...f))<.01,'Flange continues along the valve centreline');
      await page.screenshot({path:path.join(output,`iso-valve-flange-${width}.png`),fullPage:true});

      if (!touch) {
        await press('[data-iso-action="undo"]');
        await tap(await point(body));
        await loc('[data-iso-bottom-context="component"]').filter({hasText:'VALVE'}).waitFor();
        await press('[data-iso-mode="DRAW"]');
        await axis('+Y');
        await loc('[data-iso-range-len]').fill('350');
        await press('[data-iso-add-leg]');
        await tap(await point(body));
        await loc('[data-iso-bottom-context="component"]').filter({hasText:'VALVE'}).waitFor();
        await press('[data-iso-comp="FLANGE"]');
        await press('[data-iso-add-leg]');
        await chooseWn();
        assert.match(await loc('[data-iso-placement-message]').textContent(),/100 mm flange at S1 · fitted into S2/);
        await press('[data-iso-placement-apply]');
        assert.equal(await count(),3);
        assert.equal(await page.locator(`${svg} [data-seg-id="S2"] .iso-cad-flange`).count(),1);
      }

      await press('[data-iso-action="clear"]');
      await press('[data-iso-mode="DRAW"]');
      await loc('[data-iso-range-len]').fill('1200');
      await press('[data-iso-add-leg]');
      await press('[data-iso-comp="FLANGE"]');
      assert.match(await loc('[data-iso-bottom-context="placement"]').textContent(),/S1.*Place FLANGE/s);
      await press('[data-iso-bottom-place]');
      await loc('[data-iso-placement-length]').fill('500');
      await press('[data-iso-placement-apply]');
      const flange = `${svg} [data-seg-id]:has(.iso-cad-flange)`;
      await loc(flange).waitFor();
      assert.equal(await page.locator(`${flange} line`).count(),0);
      assert.equal(await page.locator(`${svg} [data-seg-id]:not(:has(.iso-cad-flange)) line`).count()>0,true);
      assert.match(await loc('[data-iso-bottom-context="component"]').textContent(),/FLANGE.*500 mm/s);
      await page.screenshot({path:path.join(output,`iso-fitting-controls-${width}.png`),fullPage:true});

      if (!touch) {
        await press('[data-iso-action="clear"]');
        await press('[data-iso-mode="DRAW"]');
        await axis('AUTO');
        await (await revealIsoControl(loc('[data-iso-view]'),touch)).selectOption('PLAN_XY');
        await press('[data-iso-open="settings"]');
        await loc('[data-iso-gesture="stepMm"]').fill('1000');
        await press('[data-iso-apply-gestures]');
        await loc('#iso3d-canvas-host').scrollIntoViewIfNeeded();
        const host = await loc('#iso3d-canvas-host').boundingBox();
        const canvasPoint = {x:host.x+host.width*.7,y:host.y+host.height*.54};
        const mouseDrag = async (p,dx,dy) => {
          await page.mouse.move(p.x,p.y);
          await page.mouse.down();
          await page.mouse.move(p.x+dx,p.y+dy,{steps:8});
          await page.mouse.up();
        };
        await page.keyboard.down('Control');
        try {
          await tap(canvasPoint);
          assert.equal(await count(),0,'Ctrl+click alone creates no leg');
          await mouseDrag(canvasPoint,100,0);
          assert.equal(await count(),1);
          await mouseDrag(await point(pointNode('N2')),0,-110);
          assert.equal(await count(),3,'The next Ctrl+drag continues from N2 and adds a pipe and elbow');
          assert.equal(await page.locator(`${svg} .iso-elbow-arc`).count(),1);
          assert.match(await loc('.iso-banner').textContent(),/1\.5D Elbow/);
        } finally { await page.keyboard.up('Control'); }
        await press('[data-iso-action="undo"]');
        assert.equal(await count(),1,'A continued leg and generated elbow undo together');
        await press(edit);
        await page.keyboard.down('Control');
        try { await mouseDrag(await point(pointNode('N2')),0,-60); }
        finally { await page.keyboard.up('Control'); }
        assert.equal(await count(),1,'Ctrl+drag respects View Mode');
      } else {
        await press('[data-iso-action="clear"]');
        await press(command('extend'));
        await axis('+X');
        await loc('[data-iso-range-len]').fill('2000');
        await press('[data-iso-add-leg]');
        await (await revealIsoControl(loc('[data-iso-view]'),touch)).selectOption('PLAN_XY');
        const from = await point(pointNode('N1')), to = await point(pointNode('N2'));
        const length = Math.hypot(to.x-from.x,to.y-from.y);
        const handle = await loc('[data-iso-bubble="pipe"]').evaluate(el=>{
          const b=el.getBoundingClientRect(); return {x:b.x+b.width/2,y:b.y+b.height/2};
        });
        const next={x:handle.x+45*(to.x-from.x)/length,y:handle.y+45*(to.y-from.y)/length};
        await touchEvent('touchStart',[handle]);
        await touchEvent('touchMove',[next]);
        assert.match(await loc('[data-iso-hud-drag]').textContent(),/Route from N2 · \+X · [\d.]+ mm/);
        assert.equal(await count(),1,'touch drag remains a preview before release');
        await touchEvent('touchEnd',[]);
        assert.equal(await count(),2);
        assert.match(await loc('[data-iso-route-origin]').textContent(),/From N3/);
        await loc('[data-iso-hud-undo]').scrollIntoViewIfNeeded();
        const undo=await loc('[data-iso-hud-undo]').boundingBox();
        const undoPoint={x:undo.x+undo.width/2,y:undo.y+undo.height/2};
        await touchEvent('touchStart',[undoPoint]);
        await touchEvent('touchMove',[{x:undoPoint.x-35,y:undoPoint.y}]);
        await touchEvent('touchEnd',[]);
        assert.equal(await count(),2,'a swipe starting over Undo leaves history alone');
        await tap(undoPoint);
        await loc('.iso-banner').filter({hasText:'Undone last edit'}).waitFor();
        assert.equal(await count(),1);
      }
      assert.deepEqual(errors,[]);
      console.log(`ISO edit gestures passed at ${width}px (${touch?'touch':'mouse'})`);
    } catch (error) {
      await page.screenshot({path:path.join(output,`iso-gestures-failure-${width}.png`)}).catch(()=>{});
      throw error;
    } finally { await context.close(); }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
  try { await runIsoGestureBrowser(browser,process.argv[2],process.argv[3]); }
  finally { await browser.close(); }
}
