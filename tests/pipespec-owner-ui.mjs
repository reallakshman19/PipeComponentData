import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
export async function runOwnerUiReview(browser,origin,out){
 const evidence=[],failures=[];
 for(const width of [320,375,390,430,1024,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<=768});
  try{
   const page=await ctx.newPage();await page.goto(origin+'/pipetools/index.html');
   const row=page.locator('#table-frame tr[data-row-id]').first();await row.waitFor();
   if(width<=768){assert.equal(await page.locator('#source-svg-panel').isVisible(),false);assert.equal(await page.locator('#source-svg-body svg').count(),0);}
   await row.click();await page.locator('#source-svg-body [data-selected-drawing-identity]').waitFor();
   const selected=await row.getAttribute('data-row-id');
   assert.equal(await page.locator('#source-svg-body [data-selected-drawing-identity]').getAttribute('data-row-id'),selected);
   const bounds=await page.evaluate(()=>{
    const box=n=>n.getBoundingClientRect(),panel=document.querySelector('#source-svg-panel'),table=document.querySelector('.table-panel');
    const controls=[...panel.querySelectorAll('.source-svg-tools>:is(button,details)')].filter(n=>box(n).height>0).map(n=>box(n).toJSON());
    const rows=[...document.querySelectorAll('#inspector-body .detail-row')].filter(n=>box(n).height>0);
    const overlap=rows.slice(1).filter((n,i)=>box(n).top<box(rows[i]).bottom-1).length;
    const textOverflow=rows.filter(n=>n.scrollHeight>n.clientHeight+2||n.scrollWidth>n.clientWidth+2).length;
    return {controls,overlap,textOverflow,tableBottom:box(table).bottom,drawingTop:box(panel).top,rows:rows.length,identityLines:panel.querySelector('[data-selected-drawing-identity]').textContent};
   });
   assert.equal(bounds.overlap,0);assert.equal(bounds.textOverflow,0);
   assert.ok(!bounds.identityLines.includes('source dimensions · NTS'));
   if(width<=768){assert.equal(bounds.controls.length,6);assert.ok(bounds.controls.every(c=>Math.abs(c.top-bounds.controls[0].top)<1&&c.height>=43));assert.ok(bounds.drawingTop>=bounds.tableBottom-1);}
   await page.locator('[data-drawing-more] summary').click();
   for(const sel of ['[data-native-dimension-size]','[data-native-dimension-family]','[data-native-dimension-weight]','[data-native-dimension-boost]','[data-detail-action="svg-pan-home"]','[data-detail-action="svg-fix-offset"]','[data-detail-action="open-svg-preview"]'])assert.ok(await page.locator(sel).isVisible(),sel);
   await page.locator('[data-drawing-more] summary').click();
   await page.screenshot({path:path.join(out,'R05-owner-'+width+'.png'),fullPage:true});
   evidence.push({width,selected,...bounds});
  }catch(e){failures.push({width,error:String(e)});}finally{await ctx.close();}
 }
 await writeFile(path.join(out,'R05-owner-ui.json'),JSON.stringify({evidence,failures},null,2));console.log('R05_OWNER_UI',JSON.stringify({tested:evidence.length,failures}));assert.deepEqual(failures,[]);
}
