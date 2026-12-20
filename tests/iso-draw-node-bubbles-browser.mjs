import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { fromIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { pressIsoControl,revealIsoControl } from './iso-hud-browser-controls.mjs';

const [origin,output]=process.argv.slice(2);
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const pipe='[data-iso-bubble="pipe"]', support='[data-iso-bubble="support"]', rigids='[data-iso-bubble="rigids"]';
const canvas='#iso3d-svg';
const action=key=>'[data-iso-action="'+key+'"]';
const leaf=key=>'[data-iso-bubble-type="'+key+'"]';
const placement='[data-iso-placement-apply]';
const node=id=>canvas+' circle[data-iso-hit="node"][data-iso-hit-id="'+id+'"]';
const edit='[data-iso-strip] [data-iso-toggle-edit-mode]';
const sizes=[[1440,900,false],[390,844,true],[844,390,true]];

async function drag(page,x,y,touch) {
  if (!touch) {
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+76,y-33,{steps:8});
    await page.mouse.up();
    return;
  }
  const cdp=await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let step=1;step<=8;step++) {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+9.5*step,y:y-4*step}]});
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  } finally { await cdp.detach(); }
}

if (output) await fs.mkdir(output,{recursive:true});
try {
  for(const [width,height,touch] of sizes) {
    const context=await browser.newContext({viewport:{width,height},isMobile:touch,hasTouch:touch,acceptDownloads:true});
    const page=await context.newPage(), errors=[];
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>errors.push(error.message));
    const loc=s=>page.locator(s).first(), press=s=>pressIsoControl(page,s,touch);
    const count=()=>page.locator(canvas+' [data-seg-id]').count();
    await page.goto(origin+'/pipetools/?fresh=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0);
    if (!await loc('[data-module="3D Iso Draw"]').isVisible()) await press('#mobile-module-trigger');
    await press('[data-module="3D Iso Draw"]');
    assert.equal(await loc(pipe).isVisible(),false);
    await press(edit);
    await loc(pipe).waitFor();
    if (output) await page.screenshot({path:path.join(output,'pipe-'+width+'.png')});
    await press(pipe);
    assert.equal(await count(),0);
    await loc('[data-iso-route-direction]').selectOption('+X');
    const bounds=await loc(pipe).boundingBox();
    assert.ok(bounds.width>=44 && bounds.height>=44);
    await drag(page,bounds.x+bounds.width/2,bounds.y+bounds.height/2,touch);
    await loc(canvas+' [data-seg-id="S1"]').waitFor();
    assert.equal(await count(),1);
    assert.equal(await loc(pipe).getAttribute('data-iso-hit-id'),'N2');

    if (output) await page.screenshot({path:path.join(output,'draw-'+width+'.png')});
    await press(support);
    if (output) await page.screenshot({path:path.join(output,'support-'+width+'.png')});
    await loc('[data-iso-gesture-editor="addSupport"]').waitFor();
    await press('[data-iso-support-quick="REST"]');
    await press('[data-iso-gesture-editor] button[type="submit"]');
    await loc(canvas+' [data-node-support="N2"]').waitFor();
    await press(support);
    await loc('[data-iso-gesture-editor="editSupport"]').waitFor();
    await press('[data-iso-support-quick="ANCHOR"]');
    await press('[data-iso-gesture-close]');
    await press(support);
    assert.equal(await loc('[data-iso-gesture-support-choice]').inputValue(),'REST');
    await press('[data-iso-support-add-another]');
    await press('[data-iso-support-quick="GUIDE"]');
    await press('[data-iso-gesture-editor] button[type="submit"]');
    await press(support);
    assert.equal(await loc('[data-iso-gesture-support-choice]').inputValue(),'REST_GUIDE');
    await press('[data-iso-gesture-close]');

    await press('[data-iso-table-toggle]');
    await press('[data-iso-table-view="pieces"]');
    await press('[data-iso-table-group="section"]');
    await press('[data-iso-table-row="S1"] [data-iso-table-cell="odMm"]');
    await loc('[data-iso-table-input]').fill('273.05');
    await loc('[data-iso-table-field]').selectOption('wallMm');
    await loc('[data-iso-table-input]').fill('9.27');
    await press('[data-iso-table-apply]');
    await press('[data-iso-table-close]');
    await press(node('N2'));
    await loc(pipe).waitFor();
    await press(rigids);
    for (const [type,label] of [['FLANGE','Flange'],['VALVE','Valve'],['REDUCER','Reducer'],['RIGID','Custom rigid']]) {
      const icon=loc(leaf(type));
      assert.equal(await icon.getAttribute('aria-label'),label);
      assert.equal((await icon.innerText()).trim(),'');
      assert.equal(await icon.locator('svg path').count(),1);
    }
    if (output) await page.screenshot({path:path.join(output,'rigids-'+width+'.png')});
    await press(leaf('VALVE'));
    await loc('[data-iso-placement-length]').fill('500');
    await press(placement);
    await loc(canvas+' .iso-cad-valve').waitFor();
    assert.equal(await count(),2);
    assert.equal(await loc(pipe).getAttribute('data-iso-hit-id'),'N3');
    await press(rigids);
    await press(leaf('FLANGE'));
    assert.equal(await loc(placement).isDisabled(),true);
    await loc('[data-iso-catalog-filter="classRating"]').selectOption('150');
    const row=page.locator('[data-iso-pick-row]').filter({hasText:/WN · 10" CL 150.*RF · L 100 mm/s}).first();
    await revealIsoControl(row,touch);
    if (touch) await row.tap(); else await row.click();
    assert.match(await loc('[data-iso-placement-message]').textContent(),/100 mm flange at S2/);
    await press(placement);
    await loc(canvas+' .iso-cad-flange').waitFor();
    assert.equal(await count(),3);
    assert.equal(await loc(pipe).getAttribute('data-iso-hit-id'),'N4');
    const xyz=await Promise.all(['N2','N3','N4'].map(id=>loc(node(id)).evaluate(el=>[+el.getAttribute('cx'),+el.getAttribute('cy')])));
    const [a,b,c]=xyz, u=[b[0]-a[0],b[1]-a[1]],v=[c[0]-b[0],c[1]-b[1]];
    assert.ok(u[0]*v[0]+u[1]*v[1]>0 && Math.abs(u[0]*v[1]-u[1]*v[0])/(Math.hypot(...u)*Math.hypot(...v))<.03);
    if (output) await page.screenshot({path:path.join(output,'flange-'+width+'.png')});

    await press(rigids);
    await press(leaf('RIGID'));
    await loc('[data-iso-custom-field="customName"]').fill('Meter & spool');
    await loc('[data-iso-custom-field="customMass"]').fill('-3');
    await loc('[data-iso-placement-length]').fill('650');
    assert.equal(await loc(placement).isDisabled(),true);
    await loc('[data-iso-custom-field="customMass"]').fill('12');
    await press(placement);
    assert.equal(await count(),4);
    await loc(canvas+' .iso-cad-rigid').waitFor();
    const [download]=await Promise.all([page.waitForEvent('download'),press(action('export-uxml'))]);
    const doc=fromIsoUxmlXml(await fs.readFile(await download.path(),'utf8'));
    const custom=doc.segments.find(seg=>seg.type==='RIGID');
    assert.ok(custom?.meta.rigid);
    assert.deepEqual([custom.meta.customRigidName,custom.meta.massKg,custom.meta.faceToFaceMm],['Meter & spool',12,650]);
    await press(action('undo'));
    assert.equal(await count(),3);
    assert.deepEqual(errors,[]);
    console.log(width+'×'+height+' PASS');
    await context.close();
  }
} finally { await browser.close(); }
