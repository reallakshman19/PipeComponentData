import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { pressIsoControl } from './iso-hud-browser-controls.mjs';

const [origin,out,commit]=process.argv.slice(2);
const entry=origin+'/pipetools/';
if (commit) assert.equal((await fetch(entry+'build-info.json').then(r=>r.json())).sourceCommit,commit);
if (out) await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const svg='#iso3d-svg';
const circle=id=>svg+` circle[data-iso-hit="node"][data-iso-hit-id="${id}"]`;
const bubble=id=>`[data-iso-bubble="${id}"]`;
const action='[data-iso-compact-apply]';
const hud='[data-iso-compact-hud]';
const fixture=(axis='+X')=>{
  const base=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:1800});
  const doc=extricateRouteFromNode(base,{axis,lengthMm:1200});
  doc.segments=doc.segments.map(seg=>({...seg,diameter:273.05,thickness:15.09,material:'Carbon Steel',
    meta:{schedule:'80',pipe:{od_mm:273.05,wall_mm:15.09}}}));
  return {name:'compact-picker.uxml',mimeType:'application/xml',buffer:Buffer.from(toIsoPipingAdapterUxmlXml(doc))};
};

try {
  for (const [width,height,touch] of [[1440,900,false],[390,844,true],[844,390,true]]) {
    const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch});
    const page=await context.newPage();
    const loc=selector=>page.locator(selector).first();
    const press=selector=>pressIsoControl(page,selector,touch);
    const screenshot=name=>out && page.screenshot({path:path.join(out,`${name}-${width}.png`)});
    const snapshot=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pipetools.session.v1')).engineering.iso3d);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.setDefaultTimeout(14000);
    const settings=async (rating,up)=>{
      if (!await loc('[data-iso-open="settings"]').isVisible()) await press('[data-iso-side-toggle]');
      await press('[data-iso-open="settings"]');
      await loc('[data-iso-default-pipe-class]').selectOption(rating);
      if (up) await loc('[data-iso-drawing-up]').selectOption(up);
      if (touch) await press('[data-iso-close-drawer]');
    };
    const pick=async id=>{
      await press('[data-iso-mode="PICK"]');
      await press('[data-iso-action="fit"]');
      await press(circle(id));
    };
    const reset=async axis=>{
      await page.setInputFiles('[data-iso-uxml-file]',fixture(axis));
      await page.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===2);
    };
    const fitting=async (id,type,span)=>{
      await pick(id);
      await press(bubble('rigids'));
      await press(`[data-iso-bubble-type="${type}"]`);
      if (span) await press(`[data-iso-bubble-span="${span}"]`);
      await loc(hud+' [data-iso-compact-type]').waitFor();
      assert.match(await loc(hud+' strong').innerText(),/10″ CL 600/);
      assert.equal(await loc('[data-iso-placement]').count(),0);
    };
    const selectType=async type=>{
      const selector=`button[data-iso-compact-type="${type}"]`;
      if (await loc(selector).count()) await press(selector);
      else await loc('select[data-iso-compact-type]').selectOption(type);
    };
    const chooseRow=async (id,label)=>{
      const selector=`button[data-iso-compact-row="${id}"]`;
      if (await loc(selector).count()) await press(selector);
      else await loc('select[data-iso-compact-row]').selectOption(id);
      await loc(svg+' [data-iso-placement-preview]').waitFor();
      assert.equal(await loc(action).getAttribute('aria-label'),label);
      assert.equal(await loc(action).isEnabled(),true);
      const box=await loc(hud).boundingBox(), canvas=await loc('#iso3d-canvas-host').boundingBox();
      assert.ok(box.x>=canvas.x && box.x+box.width<=canvas.x+canvas.width+.5);
      assert.ok(box.y>=canvas.y && box.y+box.height<=canvas.y+canvas.height+.5);
      const confirm=await loc(action).boundingBox();
      assert.ok(confirm.y>=box.y && confirm.y+confirm.height<=box.y+box.height+.5,'Confirmation must stay visible in the picker');
      const endpoints=await page.locator(svg+' [data-iso-placement-preview] circle').evaluateAll(items=>items.map(el=>{
        const point=new DOMPoint(el.cx.baseVal.value,el.cy.baseVal.value).matrixTransform(el.getScreenCTM());
        return {x:point.x,y:point.y};
      }));
      assert.ok(endpoints.some(point=>point.x>=canvas.x && point.x<=canvas.x+canvas.width &&
        point.y>=canvas.y && point.y<=canvas.y+canvas.height && (point.x<box.x || point.x>box.x+box.width ||
        point.y<box.y || point.y>box.y+box.height)),'The fitting preview must remain visible beside the picker');
    };
    const commitPart=async (type,label,rowId)=>{
      await chooseRow(rowId,label);
      const old=(await snapshot()).doc.segments.length;
      await screenshot(label.toLowerCase().replace(' ','-'));
      assert.equal((await snapshot()).doc.segments.length,old);
      await press(action);
      await loc(hud).waitFor({state:'hidden'});
      const model=(await snapshot()).doc;
      assert.equal(model.segments.length,old+1);
      const seg=model.segments.find(segment=>segment.id===model.selectedSegmentId);
      assert.equal(seg.type,type);
      assert.equal(seg.meta.classRating,'600');
      assert.equal(seg.meta.catalogRowId,rowId);
      return seg;
    };
    try {
      await page.goto(entry+'?fresh=1',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]'));
      if (!await loc('[data-module="3D Iso Draw"]').isVisible()) await press('#mobile-module-trigger');
      await press('[data-module="3D Iso Draw"]');
      await loc(svg).waitFor();
      await settings('600','Y');
      await press('[data-iso-strip] [data-iso-toggle-edit-mode]');
      await reset();
      await pick('N2');
      await press(bubble('support'));
      assert.deepEqual(await page.locator('[data-iso-compact-support]').evaluateAll(items=>items.map(it=>it.dataset.isoCompactSupport)),['REST','REST_GUIDE']);
      await press('[data-iso-compact-support="REST"]');
      await loc(svg+' [data-iso-support-preview="N2"]').waitFor();
      await press(action);
      assert.equal((await snapshot()).doc.nodes.find(n=>n.id==='N2').meta.isoSupport.preset,'REST');
      await press(bubble('support'));
      await press('[data-iso-compact-support="REST_GUIDE"]');
      await loc(svg+' [data-iso-support-preview="N2"][data-iso-support-kind="REST_GUIDE"]').waitFor();
      await screenshot('rest-guide');
      await press(action);
      assert.equal((await snapshot()).doc.nodes.find(n=>n.id==='N2').meta.isoSupport.preset,'REST_GUIDE');

      await fitting('N3','VALVE');
      await selectType('GATE');
      const valve=await commitPart('VALVE','Add valve','VALVE|GATE|FLANGED|NPS10|CL600|RF');
      assert.equal((await snapshot()).fittingPreferences.VALVE.placedSubtype,'GATE');
      await fitting(valve.endNodeId,'FLANGE');
      await selectType('WN');
      assert.equal(await page.locator('[data-iso-compact-row]').filter({hasText:'RTJ'}).count(),0);
      await commitPart('FLANGE','Add flange','FLANGE|WN|NPS10|CL600|METRIC');
      assert.equal((await snapshot()).fittingPreferences.FLANGE.placedSubtype,'WN');

      await reset();
      await fitting('N2','VALVE','S2');
      assert.equal(await loc('button[data-iso-compact-type="GATE"]').getAttribute('aria-pressed'),'true');
      await commitPart('VALVE','Insert valve','VALVE|GATE|FLANGED|NPS10|CL600|RF');
      assert.equal((await snapshot()).doc.nodes.find(n=>n.id==='N3').x,3000);
      await press('[data-iso-action="undo"]');
      assert.equal((await snapshot()).doc.segments.length,2);
      await fitting('N2','FLANGE','S2');
      assert.equal(await loc('button[data-iso-compact-type="WN"]').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[data-iso-compact-type="BLIND"]').count(),0);
      await commitPart('FLANGE','Insert flange','FLANGE|WN|NPS10|CL600|RTJ');
      assert.equal((await snapshot()).doc.nodes.find(n=>n.id==='N3').x,3000);
      assert.deepEqual(errors,[]);
      console.log(`${width}×${height} PASS: Rest, Rest + Guide, Add and Insert for valve and flange, Class, remembered types and Undo`);
    } catch(error) {
      await screenshot('failure')?.catch(()=>{});
      throw error;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
