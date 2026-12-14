import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const rows=json('data/normalized/flanges-specialty-source-expanded.json').rows;
const witness=Object.values(json('pipetools/data/flange-plan-witnesses.json').entries)[0];
const planRow=json('data/normalized/flanges.json').rows.find(r=>r.source===witness.source&&r.sourceRow===witness.sourceRow&&r.subtype==='BLIND');
export async function runMountedProfileReview(browser,origin,out){
 const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),evidence=[];
 try{
  await page.goto(origin+'/tests/pipespec-symbol-matrix.html');
  const distinct=[...new Map(rows.map(r=>[selectDxfSymbol(manifest,r)?.sourceCode,r])).values()];
  for(const row of [...distinct,planRow]){
   assert.ok(row);
   const symbol=selectDxfSymbol(manifest,row);
   const first=await page.evaluate(async row=>{
    const {mountDxfSymbolSvg}=await import(new URL('js/svg/dxfSymbolEngine.js',document.baseURI).href);
    return (await mountDxfSymbolSvg(row,document.querySelector('[data-pipespec-source-svg-host]'))).status;
   },row);assert.equal(first,'OK');
   const picker=page.getByRole('combobox',{name:'Drawing view',exact:true});
   assert.ok(await picker.isVisible(),'profile selector mounted');
   const options=await picker.locator('option').evaluateAll(ns=>ns.map(n=>n.value));
   for(const code of symbol.sourceAlternatives?.map(p=>p.code)??[])assert.ok(options.includes(code),code);
   if(row===planRow)assert.ok(options.includes('FLANGE_PLAN'));
   for(const code of options){
    await picker.selectOption(code);
    await page.waitForFunction(code=>{const host=document.querySelector('[data-pipespec-source-svg-host]');return host?.dataset.activeDrawingProfile===code&&!!host.querySelector('[data-selected-drawing-identity]');},code);
    const receipt=await page.evaluate(()=>{
     const host=document.querySelector('[data-pipespec-source-svg-host]'),svg=host.querySelector('svg'),link=document.querySelector('[data-original-drawing-link]');
     return {rowId:svg?.dataset.selectedRowId,mode:svg?.querySelector('[data-selected-drawing-identity]')?.dataset.sourceMode,profile:host.dataset.activeDrawingProfile,description:host.dataset.sourceDrawingDescription,href:link?.href,holes:svg?.querySelectorAll('[data-flange-hole]').length,original:svg?.getAttribute('data-original-dxf')};
    });
    assert.equal(receipt.rowId,row.id);assert.equal(receipt.profile,code);assert.ok(receipt.mode&&receipt.description&&receipt.href);
    assert.equal((await context.request.get(receipt.href)).status(),200);
    if(code==='FLANGE_PLAN'){assert.match(receipt.mode,/illustrative clocking/);assert.ok(receipt.holes>0);}
    else assert.ok(receipt.original,'original source SVG retained');
    evidence.push(receipt);
   }
  }
  await page.setViewportSize({width:320,height:844});await page.goto(origin+'/pipetools/index.html');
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
