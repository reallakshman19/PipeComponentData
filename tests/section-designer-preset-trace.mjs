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
 // Advisory on the PipeSpec workflow: the existing Section Designer benchmark
 // retains the independent three-pipe engineering assertions.
}
