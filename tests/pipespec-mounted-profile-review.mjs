import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const rows=json('data/normalized/flanges-specialty-source-expanded.json').rows;
const ledger=json('pipetools/symbols/dxf/specialty-profile-sources.json');
const witness=Object.values(json('pipetools/data/flange-plan-witnesses.json').entries)[0];
const planRow=json('data/normalized/flanges.json').rows.find(r=>r.source===witness.source&&r.sourceRow===witness.sourceRow&&r.subtype==='BLIND');
const close=(a,b)=>Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b));
async function readMounted(page){
 return page.evaluate(async()=>{
  const host=document.querySelector('[data-pipespec-source-svg-host]'),svg=host.querySelector('svg'),link=document.querySelector('[data-original-drawing-link]');
  const attrs=['x1','y1','x2','y2','cx','cy','r','rx','ry','x','y','width','height','d','points','transform'];
  const signature=ns=>[...ns].map(n=>[n.localName,...attrs.map(k=>n.getAttribute(k))]);
  const sourceEntities=svg.querySelectorAll('[data-source-entity]');
  const original=await(await fetch(link.href)).text();
  const source=new DOMParser().parseFromString(original,'image/svg+xml');
  const expected=source.querySelectorAll('[data-source-entity]');
  const circle=n=>n&&['cx','cy','r'].map(k=>Number(n.getAttribute(k)));
  return {rowId:svg.dataset.selectedRowId,mode:svg.querySelector('[data-selected-drawing-identity]')?.dataset.sourceMode,
   profile:host.dataset.activeDrawingProfile,description:host.dataset.sourceDrawingDescription,href:link.href,
   original:svg.getAttribute('data-original-dxf'),entityCount:sourceEntities.length,
   sourceGeometry:expected.length>0&&JSON.stringify(signature(expected))===JSON.stringify(signature(sourceEntities)),
   geometry:signature(svg.querySelectorAll('line,path,polyline,polygon,circle,ellipse,rect')),
   plan:svg.hasAttribute('data-flange-plan'),holeCell:svg.getAttribute('data-source-hole-cell'),
   od:circle(svg.querySelector('[data-flange-od]')),pcd:circle(svg.querySelector('[data-flange-pcd]')),
   holes:[...svg.querySelectorAll('[data-flange-hole]')].map(circle),bore:!!svg.querySelector('[data-flange-bore]')};
 });
}
export async function runMountedProfileReview(browser,origin,out){
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),evidence=[];
 try{
  await page.goto(origin+'/tests/pipespec-symbol-matrix.html');
  const distinct=[...new Map(rows.map(r=>[selectDxfSymbol(manifest,r)?.sourceCode,r])).values()];
  for(const row of [...distinct,planRow]){
   assert.ok(row);const symbol=selectDxfSymbol(manifest,row);
   const first=await page.evaluate(async row=>{
    const {mountDxfSymbolSvg}=await import(new URL('js/svg/dxfSymbolEngine.js',document.baseURI).href);
    return (await mountDxfSymbolSvg(row,document.querySelector('[data-pipespec-source-svg-host]'))).status;
   },row);assert.equal(first,'OK');
   const picker=page.getByRole('combobox',{name:'Drawing view',exact:true});
   assert.ok(await picker.isVisible(),'profile selector mounted');
   const options=await picker.locator('option').evaluateAll(ns=>ns.map(n=>n.value));
   for(const code of symbol.sourceAlternatives?.map(p=>p.code)??[])assert.ok(options.includes(code),code);
   const baseline=await readMounted(page);
   if(row===planRow)assert.ok(options.includes('FLANGE_PLAN'));
   for(const code of row===planRow?[...options,baseline.profile]:options){
    if(await picker.inputValue()!==code)await picker.selectOption(code);
    await page.waitForFunction(code=>{const host=document.querySelector('[data-pipespec-source-svg-host]');return host?.dataset.activeDrawingProfile===code&&!!host.querySelector('[data-selected-drawing-identity]');},code);
    const receipt=await readMounted(page);
    assert.equal(receipt.rowId,row.id);assert.equal(receipt.profile,code);assert.ok(receipt.mode&&receipt.description);
    const sourceProfile=symbol.sourceAlternatives?.find(p=>p.code===code);
    assert.equal(receipt.href,new URL(origin+'/pipetools/symbols/dxf/'+(sourceProfile?.svg??symbol.svg)).href);
    assert.equal((await context.request.get(receipt.href)).status(),200);
    if(code==='FLANGE_PLAN'){
     assert.ok(receipt.plan);assert.match(receipt.mode,/illustrative clocking/);
     assert.equal(receipt.holeCell,witness.holeCell);assert.equal(receipt.holes.length,witness.boltCount);
     assert.ok(receipt.od&&receipt.pcd);const scale=2*receipt.od[2]/witness.odMm;
     assert.ok(close(2*receipt.pcd[2]/scale,witness.pcdMm));
     for(const [x,y,r] of receipt.holes){assert.ok(close(2*r/scale,witness.holeDiaMm));assert.ok(close(2*Math.hypot(x-receipt.od[0],y-receipt.od[1])/scale,witness.pcdMm));}
     assert.equal(receipt.bore,false,'blind flange has no invented bore');
     await page.screenshot({path:path.join(out,'R65-flange-plan.png')});
    }else if(sourceProfile){
     const entry=ledger.find(p=>p.code===code);assert.ok(entry);
     assert.equal(receipt.original,entry.source.split('/').at(-1));
     assert.equal(receipt.entityCount,Object.values(entry.entities).reduce((a,b)=>a+b,0));
     assert.equal(receipt.sourceGeometry,true,'exact original specialty source geometry');
    }else{
     // Legacy Flan3 asset predates data-original-dxf. Require actual source link,
     // nonempty mounted geometry and identical geometry after returning from plan.
     assert.equal(receipt.plan,false);assert.ok(receipt.geometry.length>0);
     assert.deepEqual(receipt.geometry,baseline.geometry,'legacy source view round-trip geometry');
    }
    const {geometry,...compact}=receipt;evidence.push({...compact,geometryCount:geometry.length});
   }
  }
  await page.setViewportSize({width:320,height:844});await page.goto(origin+'/pipetools/index.html');
  await page.locator('[data-mobile-stage-btn="rows"]').click();
  await page.locator('#table-frame tr[data-row-id]').first().click();
  await page.locator('[data-selected-drawing-identity]').waitFor();
  await page.locator('[data-drawing-more] summary').click();
  const control=page.locator('[data-native-dimension-size]');await control.scrollIntoViewIfNeeded();
  const hit=await control.evaluate(n=>{const b=n.getBoundingClientRect(),p=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);return b.left>=0&&b.right<=innerWidth&&(p===n||n.contains(p));});
  assert.ok(hit,'actual narrow menu hit target');
  await control.selectOption('original');
  await page.screenshot({path:path.join(out,'R63-mounted-menu-320.png')});
  await control.press('Escape');assert.equal(await page.locator('[data-drawing-more]').evaluate(n=>n.open),false);
 }finally{await writeFile(path.join(out,'R63-mounted-profile-review.json'),JSON.stringify({evidence},null,2));await context.close();}
}
