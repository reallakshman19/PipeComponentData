import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';

// Evaluate the mounted source and the actual downloaded SVG in the same browser.
// Compare source coordinates, source facts, weight, and computed label typography.
// Use eight catalog families, with second actual rows for valves and flanges.
export async function runCrossFamilyExportReview(browser,origin,out){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});
 const page=await ctx.newPage(),receipts=[],failures=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const cases=[['PIPE',0],['VALVE',0],['VALVE',1],['FLANGE',0],['FLANGE',1],['FITTING',0],['GASKET',0],['LINE_BLANK',0],['REDUCER',0],['OLET',0]];
 const mount=page.locator('#source-svg-body .source-svg-viewport > svg[data-selected-row-id]');
 const menu=page.locator('[data-drawing-more]');
 try{
  await page.goto(origin+'/pipetools/index.html');await page.locator('#table-frame tr[data-row-id]').first().waitFor();
  for(const [family,index] of cases){
   try{
    if(await menu.evaluate(n=>n.open))await menu.locator('summary').click();
    const card=page.locator('#dashboard-zone .card-btn[data-card="'+family+'"]');
    if(!await card.evaluate(n=>n.classList.contains('active')))await card.click();
    await page.waitForFunction(f=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith(f+'|'),family);
    const row=page.locator('#table-frame tr[data-row-id]').nth(index),id=await row.getAttribute('data-row-id');
    await row.click();
    await page.waitForFunction(id=>{const p=document.querySelector('#source-svg-panel'),s=p.querySelector('.source-svg-viewport > svg[data-selected-row-id]');return s?.dataset.selectedRowId===id&&!p.querySelector('[data-detail-action="svg-fit"]').disabled;},id);
    await page.locator('[data-detail-action="svg-fit"]').click();
    await menu.locator('summary').click();
    const size=page.locator('[data-native-dimension-size]');
    await size.selectOption('uniform');
    await page.locator('[data-native-dimension-family]').selectOption('Verdana');
    await page.locator('[data-native-dimension-weight]').selectOption('400');
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const receipt=await mount.evaluate(s=>{
     const shapeAttrs=['d','points','x','y','x1','y1','x2','y2','r','rx','ry','cx','cy','width','height','transform','display'];
     const geometry=[...s.querySelectorAll('path,line,rect,circle,ellipse,polygon,polyline')].map(n=>[n.localName,...shapeAttrs.map(k=>n.getAttribute(k))]);
     const labels=[...s.querySelectorAll('text,tspan')].map(n=>{const c=getComputedStyle(n);return {text:n.textContent,path:n.dataset.pipetoolsFactPath??null,weight:n.dataset.selectedDrawingWeight??null,styles:['font-family','font-size','font-weight','font-style'].map(k=>{const x=document.createElement('span');x.style.setProperty(k,c.getPropertyValue(k));return x.style.getPropertyValue(k);})};});
     const paint=[...s.querySelectorAll('g,path,line,rect,circle,ellipse,polygon,polyline,text,tspan')].map(n=>{const c=getComputedStyle(n);return ['display','visibility','opacity','fill','stroke','stroke-width','stroke-opacity','vector-effect','paint-order'].map(k=>{const x=document.createElement('span');x.style.setProperty(k,c.getPropertyValue(k));return x.style.getPropertyValue(k);});});
     return {id:s.dataset.selectedRowId,profile:s.dataset.activeDrawingProfile??null,viewBox:s.getAttribute('viewBox'),geometry,labels,paint};
    });
    assert.ok(receipt.labels.length>0,'Actual drawing has text');
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-detail-action="download-svg"]').click()]);
    const xml=await readFile(await download.path(),'utf8');
    const exported=await page.evaluate(xml=>{
     const doc=new DOMParser().parseFromString(xml,'image/svg+xml'),s=doc.documentElement;
     if(s.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid SVG export');
     const shapeAttrs=['d','points','x','y','x1','y1','x2','y2','r','rx','ry','cx','cy','width','height','transform','display'];
     const geometry=[...s.querySelectorAll('path,line,rect,circle,ellipse,polygon,polyline')].map(n=>[n.localName,...shapeAttrs.map(k=>n.getAttribute(k))]);
     const labels=[...s.querySelectorAll('text,tspan')].map(n=>({text:n.textContent,path:n.dataset.pipetoolsFactPath??null,weight:n.dataset.selectedDrawingWeight??null,styles:['font-family','font-size','font-weight','font-style'].map(k=>n.style.getPropertyValue(k))}));
     const paint=[...s.querySelectorAll('g,path,line,rect,circle,ellipse,polygon,polyline,text,tspan')].map(n=>['display','visibility','opacity','fill','stroke','stroke-width','stroke-opacity','vector-effect','paint-order'].map(k=>n.style.getPropertyValue(k)));
     return {id:s.dataset.selectedRowId,profile:s.dataset.activeDrawingProfile??null,viewBox:s.getAttribute('viewBox'),geometry,labels,paint};
    },xml);
    const normalizePaint=a=>a.map(row=>row.map(v=>v.replace(/url\(["']?[^#)]*#([^"')]+)["']?\)/g,'url("#$1")')));
    assert.deepEqual({...exported,paint:normalizePaint(exported.paint)},{...receipt,paint:normalizePaint(receipt.paint)},'Source geometry, labels, typography and paint must survive SVG export');
    if(!await menu.evaluate(n=>n.open))await menu.locator('summary').click();
    const [popup]=await Promise.all([page.waitForEvent('popup'),page.locator('[data-detail-action="open-svg-preview"]').click()]);
    try{
     await popup.locator('svg[data-selected-row-id]').waitFor();
     const preview=await popup.locator('svg[data-selected-row-id]').evaluate(s=>({id:s.dataset.selectedRowId,profile:s.dataset.activeDrawingProfile??null,viewBox:s.getAttribute('viewBox'),geometry:[...s.querySelectorAll('path,line,rect,circle,ellipse,polygon,polyline')].length,labels:[...s.querySelectorAll('text,tspan')].map(n=>n.textContent)}));
     assert.deepEqual(preview,{id:receipt.id,profile:receipt.profile,viewBox:receipt.viewBox,geometry:receipt.geometry.length,labels:receipt.labels.map(n=>n.text)},'Popup must show the same selected drawing');
    }finally{await popup.close();}
    receipts.push({family,row:id,profile:receipt.profile,geometry:receipt.geometry.length,labels:receipt.labels.length,typography:true,paint:true,preview:true});
    if(!await menu.evaluate(n=>n.open))await menu.locator('summary').click();
    await size.selectOption('auto');
   }catch(error){failures.push({family,index,error:String(error)});console.error('R06_EXPORT_FAILURE',family,index,error);}
  }
  assert.deepEqual(failures,[]);assert.equal(receipts.length,10);assert.equal(new Set(receipts.map(r=>r.family)).size,8);assert.deepEqual(errors,[]);
 }finally{console.log('R06_CROSS_FAMILY_EXPORT '+JSON.stringify({receipts,failures,errors}));await writeFile(path.join(out,'R06-cross-family-export.json'),JSON.stringify({receipts,failures,errors},null,2));await ctx.close();}
}
