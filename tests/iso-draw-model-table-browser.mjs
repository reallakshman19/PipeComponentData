import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { parseIsoUxmlGraph } from '../src/iso3d/isoUxmlCodec.js';
import { pressIsoControl, revealIsoControl } from './iso-hud-browser-controls.mjs';

const [origin,output] = process.argv.slice(2);
const browser=await chromium.launch({ headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
const table='[data-iso-model-table]';
const edit='[data-iso-strip] [data-iso-toggle-edit-mode]';
const row=id=>'[data-iso-table-row="'+id+'"]';
const group=key=>'[data-iso-table-group="'+key+'"]';
const cell=(id,key)=>row(id)+' [data-field="'+key+'"]';
const canvas='#iso3d-svg';
const isSelected=(id)=>canvas+' [data-seg-id="'+id+'"].is-selected';
const reports=[];
const wt=await fs.readFile(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const source=parseIsoUxmlGraph(wt);
if (output) await fs.mkdir(output,{recursive:true});

try {
  for (const touch of [false,true]) {
    const context=await browser.newContext({ viewport:touch?{width:390,height:844}:{width:1440,height:900},
      isMobile:touch,hasTouch:touch,acceptDownloads:true });
    const page=await context.newPage(), errors=[];
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    const press=selector=>pressIsoControl(page,selector,touch);
    const loc=selector=>page.locator(selector).first();
    await page.goto(origin+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0);
    if (!await loc('[data-module="3D Iso Draw"]').isVisible() && await loc('#mobile-module-trigger').isVisible()) await press('#mobile-module-trigger');
    await press('[data-module="3D Iso Draw"]');
    await press(edit);
    await press('[data-iso-action="wt01"]');
    await page.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===39);
    await press('[data-iso-table-toggle]');
    await loc(table).waitFor({state:'visible'});
    assert.equal(await page.locator(table+' tbody tr').count(),39);
    if (!touch) {
      await press('[data-iso-table-select="S1"]');
      await loc(isSelected('S1')).waitFor({state:'attached'});
      await press('[data-iso-table-action="show"]');
      await press('[data-iso-action="fit"]');
      await loc(canvas).waitFor({state:'visible'});
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const p=await loc(canvas+' [data-seg-id="S2"] line:visible').evaluate(el=>{
        const x=el.x1.baseVal.value + (el.x2.baseVal.value-el.x1.baseVal.value)*.56;
        const y=el.y1.baseVal.value + (el.y2.baseVal.value-el.y1.baseVal.value)*.56;
        const point=new DOMPoint(x,y).matrixTransform(el.getScreenCTM());
        return {x:point.x,y:point.y};
      });
      await page.mouse.click(p.x,p.y);
      await loc(row('S2')+'[aria-current="true"]').waitFor({state:'visible'});
      await press('[data-iso-table-expand]');
      assert.equal(await loc(canvas).isVisible(),false);
      await press('[data-iso-table-expand]');
      assert.equal(await loc(canvas).isVisible(),true);
      await loc('[data-iso-table-query]').fill('S2');
      assert.equal(await loc(row('S1')).count(),0);
      assert.ok(await loc(row('S2')).count());
      await loc('[data-iso-table-query]').fill('');
    }
    await press(group('process'));
    const temp=()=>loc(cell('S1','tOperate')).innerText();
    assert.equal((await temp()).trim(),'482');
    await press(cell('S1','tOperate')+' button');
    await loc('[data-iso-table-input]').fill('392');
    if (touch) {
      await page.evaluate(()=>{
        Object.defineProperty(window.visualViewport,'height',{configurable:true,value:505});
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
      await loc('.app-shell[data-iso-keyboard="table"]').waitFor({state:'attached'});
      const rect=await loc('[data-iso-table-apply]').boundingBox();
      assert.ok(rect && rect.y+rect.height<=506);
      if (output) await page.screenshot({path:path.join(output,'table-keyboard-390.png')});
      await page.evaluate(()=>{
        delete window.visualViewport.height;
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
    }
    await loc('[data-iso-table-field]').selectOption('internalMPa');
    await loc('[data-iso-table-input]').fill('0');
    await loc('[data-iso-table-field]').selectOption('corrosionMm');
    await loc('[data-iso-table-input]').fill('-1');
    assert.equal(await loc('[data-iso-table-apply]').isDisabled(),true);
    await loc('[data-iso-table-input]').fill('1.4');
    await press('[data-iso-table-apply]');
    assert.equal((await temp()).trim(),'392');
    if (touch) await press('[data-iso-table-close]');
    await press('[data-iso-action="undo"]');
    if (touch) await press('[data-iso-table-toggle]');
    assert.equal((await temp()).trim(),'482');
    if (touch) await press('[data-iso-table-close]');
    await press('[data-iso-action="redo"]');
    if (touch) await press('[data-iso-table-toggle]');
    assert.equal((await temp()).trim(),'392');
    await press(group('wall'));
    assert.equal((await loc(cell('S1','corrosionMm')).innerText()).trim(),'1.4');
    if (output) await page.screenshot({path:path.join(output,touch?'table-390.png':'table-1440.png')});
    await press('[data-iso-table-close]');
    const [download]=await Promise.all([page.waitForEvent('download'),press('[data-iso-action="export-uxml"]')]);
    const filename=await download.path();
    const graph=parseIsoUxmlGraph(await fs.readFile(filename,'utf8'));
    assert.equal(graph.header.axes.version,'uxml-axes/1');
    const edited=graph.components.find(c=>c.rawAttributes?.['TEMPERATURE-1']===200 && c.rawAttributes?.['CORROSION-ALLOWANCE']===1.4);
    assert.ok(edited);
    assert.equal(edited.rawAttributes['PRESSURE-1'],0);
    assert.deepEqual(graph.components.filter(c=>c.id!==edited.id),source.components.filter(c=>c.id!==edited.id));
    assert.deepEqual(graph.supports,source.supports);
    await press('[data-iso-action="clear"]');
    await page.setInputFiles('[data-iso-uxml-file]',filename);
    await page.waitForFunction(()=>document.querySelectorAll('#iso3d-svg [data-seg-id]').length===39);
    await press('[data-iso-table-toggle]');
    await press(group('process'));
    assert.equal((await temp()).trim(),'392');
    assert.equal((await loc(cell('S1','internalMPa')).innerText()).trim(),'0');
    if (!touch) {
      const rack=await revealIsoControl(loc('[data-iso-rack-import]'));
      await rack.selectOption('L1');
      await page.waitForFunction(()=>document.querySelectorAll('#iso3d-svg path.iso-elbow-arc').length===4);
      await press(group('geometry'));
      assert.equal((await loc(cell('S1','line')).innerText()).trim(),'L1');
      await press('[data-iso-table-select="S1"]');
      await loc(isSelected('S1')).waitFor({state:'attached'});
    }
    assert.deepEqual(errors,[]);
    reports.push({ viewport:touch?'390×844':'1440×900',touch,status:'PASS' });
    await context.close();
  }
  console.log(JSON.stringify(reports));
} finally { await browser.close(); }
