import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';

// Inspect real owner persistence, owner cards, solver-derived minimap and the mounted section.
export async function rackPresetReceipt(page){
 return page.evaluate(()=>{
  let owner=null;
  try{owner=JSON.parse(localStorage.getItem('pipetools.session.v1')||'null')?.engineering?.sectionDesigner??null;}catch{}
  const ids=(selector,key)=>Array.from(document.querySelectorAll(selector),n=>n.dataset[key]).sort();
  const layout=Array.from(document.querySelectorAll('#sd-plan-dock [data-minimap-line]'),n=>({id:n.dataset.minimapLine,tier:Number(n.dataset.minimapTier)})).sort((a,b)=>a.id.localeCompare(b.id));
  return {selectedPreset:document.querySelector('[data-sd-preset]')?.value??null,ownerPreset:owner?.presetKey??null,
   ownerLines:(owner?.lines??[]).map(n=>({id:n.id,tier:Number(n.tier),nps:Number(n.sizeNps)})).sort((a,b)=>a.id.localeCompare(b.id)),
   ownerCards:ids('[data-sd-line]','sdLine'),layout,draggable:ids('#sd-section-svg [data-pipe-drag-id]','pipeDragId'),
   canvasLabel:document.querySelector('#sd-section-svg')?.getAttribute('aria-label')??null,
   layoutStatus:document.querySelector('#table-kicker')?.textContent??null,
   catalogNotice:document.querySelector('[data-section-catalog-status]')?.textContent??null};
 });
}
const ids=['L1','L2','L3'];
export async function verifyRackPreset(page,preset){
 try{
  await page.waitForFunction(({preset,ids})=>{
   let owner;try{owner=JSON.parse(localStorage.getItem('pipetools.session.v1')||'null')?.engineering?.sectionDesigner;}catch{return false;}
   const list=(sel,key)=>Array.from(document.querySelectorAll(sel),n=>n.dataset[key]).sort().join('|');
   return document.querySelector('[data-sd-preset]')?.value===preset&&owner?.presetKey===preset&&
    (owner.lines??[]).map(n=>n.id).sort().join('|')===ids.join('|')&&
    list('[data-sd-line]','sdLine')===ids.join('|')&&
    list('#sd-plan-dock [data-minimap-line]','minimapLine')===ids.join('|')&&
    list('#sd-section-svg [data-pipe-drag-id]','pipeDragId')===ids.join('|');
  },{preset,ids},{timeout:15000});
 }catch(error){console.error('R72 rack preset incomplete',JSON.stringify(await rackPresetReceipt(page)));throw error;}
 const receipt=await rackPresetReceipt(page);
 assert.equal(receipt.selectedPreset,preset);
 assert.equal(receipt.ownerPreset,preset);
 assert.deepEqual(receipt.ownerLines,[{id:'L1',tier:1,nps:10},{id:'L2',tier:1,nps:8},{id:'L3',tier:3,nps:6}]);
 assert.deepEqual(receipt.ownerCards,ids);
 assert.deepEqual(receipt.layout,[{id:'L1',tier:1},{id:'L2',tier:1},{id:'L3',tier:3}]);
 assert.deepEqual(receipt.draggable,ids);
 return receipt;
}
// Release the real catalogue responses while a native select is focused. No substitute
// data, synthetic events or application hooks: check the original node and actual owner.
export async function verifyPresetDuringCatalogRefresh(browser,origin,width,presetKey){
 const ctx=await browser.newContext({viewport:{width,height:920}}),page=await ctx.newPage();
 let release;const held=new Promise(resolve=>release=resolve);
 const catalogUrl=/\/data\/normalized\/(?:pipes|flanges)[^/]*\.json(?:\?.*)?$/;
 try{
  await page.goto(origin+'/pipetools/index.html?fresh=1');
  await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});
  await page.route(catalogUrl,async route=>{await held;await route.continue();});
  const requested=page.waitForRequest(req=>catalogUrl.test(req.url()),{timeout:15000});
  if(width<=768)await page.locator('#mobile-module-trigger').click();
  await page.locator('[data-module="Section Designer"]').click();await requested;
  const preset=page.locator('[data-sd-preset]');await preset.waitFor();await preset.focus();
  const original=await preset.elementHandle();
  try{
   await page.waitForFunction(()=>document.querySelector('.sd-workbench')?.dataset.sectionPipeCount==='0');
   release();
   await page.waitForFunction(()=>Number(document.querySelector('.sd-workbench')?.dataset.sectionPipeCount)>0);
   const retained=await original.evaluate(el=>({connected:el.isConnected,same:el===document.querySelector('[data-sd-preset]'),focused:document.activeElement===el}));
   assert.deepEqual(retained,{connected:true,same:true,focused:true},'Catalogue completion must preserve the active native preset control');
   await preset.selectOption(presetKey);
   const receipt=await verifyRackPreset(page,presetKey);
   return {width,preset:presetKey,retained,receipt};
  }finally{await original.dispose();}
 }finally{release();await ctx.close();}
}
export async function runRackPresetTrace(browser,origin,out){
 const context=await browser.newContext({viewport:{width:1440,height:920}}),page=await context.newPage();
 const receipts=[];
 try{
  await page.goto(origin+'/pipetools/index.html?fresh=1');
  await page.locator('[data-module="Section Designer"]').click();
  const preset=page.locator('[data-sd-preset]');
  for(const key of ['mixed3Tier','mixed3TierSupported']){
   try{
    await preset.selectOption(key);
    const receipt=await verifyRackPreset(page,key);
    receipts.push({preset:key,status:'passed',receipt});
   }catch(error){
    receipts.push({preset:key,status:'failed',error:String(error),receipt:await rackPresetReceipt(page)});
   }
   await page.screenshot({path:path.join(out,'R72-rack-'+key+'.png')}).catch(()=>{});
  }
 }finally{
  await writeFile(path.join(out,'R72-rack-preset-trace.json'),JSON.stringify(receipts,null,2));
  console.log('R72_RACK_PRESET_TRACE '+JSON.stringify(receipts));
  await context.close();
 }
 const races=[];
 for(const width of [390,1440])for(const preset of ['mixed3Tier','mixed3TierSupported']){
  try{races.push({status:'passed',...await verifyPresetDuringCatalogRefresh(browser,origin,width,preset)});}
  catch(error){races.push({status:'failed',width,preset,error:String(error)});}
 }
 await writeFile(path.join(out,'R74-rack-catalog-race.json'),JSON.stringify(races,null,2));
 console.log('R74_RACK_CATALOG_RACE '+JSON.stringify(races));
 // Advisory on the PipeSpec workflow: the existing Section Designer benchmark
 // retains the independent three-pipe engineering assertions.
}
