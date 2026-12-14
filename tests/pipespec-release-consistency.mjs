import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
// Real packaged document, actual module requests; not merely a source regex.
export async function runReleaseConsistencyReview(browser,origin,out){
 if(!process.env.PIPESPEC_SITE_ROOT)return;
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage(),requests=[];
 page.on('request',req=>{if(req.resourceType()==='script')requests.push(req.url());});
 try{
  const info=await(await ctx.request.get(origin+'/pipetools/build-info.json')).json();
  assert.match(info.revision,/^[a-f0-9]{64}$/);
  await page.goto(origin+'/pipetools/index.html?fresh=1');
  await page.locator('#table-frame tr[data-row-id]').first().waitFor();
  await page.waitForFunction(()=>!!document.querySelector('[data-dxf-symbol-svg]'));
  assert.equal(await page.locator('meta[name="pipetools-build"]').getAttribute('content'),info.revision);
  const map=JSON.parse(await page.locator('[data-runtime-import-map]').textContent()).imports;
  for(const file of ['app.js','svg/dxfSymbolEngine.js','svg/nativeDimensionLayout.js','svg/nativeWeightPresentation.js']){
   const key='./js/'+file;
   assert.equal(new URL(map[key],origin+'/pipetools/').searchParams.get('rev'),info.revision,key);
   const actual=requests.filter(url=>new URL(url).pathname.endsWith('/js/'+file));
   assert.ok(actual.length>0,key+' loaded');
   assert.ok(actual.every(url=>new URL(url).searchParams.get('rev')===info.revision),key+' actual release');
  }
  const appRequests=requests.filter(url=>new URL(url).pathname.startsWith(new URL(origin+'/pipetools/js/').pathname));
  assert.ok(appRequests.every(url=>new URL(url).searchParams.get('rev')===info.revision),'No mixed unversioned document modules');
  await page.locator('[data-drawing-more] summary').click();
  assert.equal(await page.locator('[data-runtime-build]').textContent(),'Build '+info.revision.slice(0,12));
  await page.screenshot({path:path.join(out,'R82-release-identity.png')});
  await page.locator('[data-drawing-more] summary').click();
  const receipts=[];
  for(const fixture of [
   {family:'FLANGE',subtype:'BLIND',cls:'1500',id:'FLANGE|BLIND|NPS1+1/4|CL1500|METRIC',mass:'4.1',texts:['160 mm','28.6 mm','63.5 mm','7 mm','111.1 mm','4 bolts','24 mm'],name:'blind'},
   {family:'LINE_BLANK',subtype:'FIGURE_8_BLANK',cls:'150',id:'LINE_BLANK|FIGURE_8_BLANK|NPS14|CL150|RF',mass:'32.94',texts:['475 mm','448 mm','356 mm','19.1 mm','108 mm','15 mm'],name:'figure8'}
  ]){
   const family=page.locator('#dashboard-zone .card-btn[data-group="component"][data-card="'+fixture.family+'"]');
   await family.click();await page.locator('#dashboard-zone .subtype-chip[data-group="subtype"][data-card="'+fixture.subtype+'"]').click();
   await page.locator('#dashboard-zone [data-group="classRating"][data-card="'+fixture.cls+'"]').first().click();
   const row=page.locator('#table-frame tr[data-row-id='+JSON.stringify(fixture.id)+']');
   if(!await row.count()){const all=page.locator('[data-table-toggle="show-all"]');if(await all.isVisible())await all.click();}
   await row.click();
   await page.waitForFunction(id=>document.querySelector('[data-dxf-symbol-svg]')?.dataset.selectedRowId===id,fixture.id);
   const panel=page.locator('#source-svg-panel');
   await panel.locator('[data-drawing-more] summary').click();
   await panel.locator('[data-native-dimension-size]').selectOption('auto');
   await panel.locator('[data-drawing-more] summary').click();
   await panel.locator('[data-detail-action="svg-fit"]').click();
   const receipt=await panel.evaluate(p=>{
    const svg=p.querySelector('[data-dxf-symbol-svg]');
    const all=[...svg.querySelectorAll('text')].filter(n=>!n.closest('[data-selected-drawing-identity]')&&n.textContent.trim()&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden'&&getComputedStyle(n).opacity!=='0');
    const labels=all.filter(n=>/\d/.test(n.textContent)).map(n=>({text:n.textContent.trim(),px:parseFloat(getComputedStyle(n).fontSize)*Math.hypot(n.getScreenCTM().c,n.getScreenCTM().d),family:getComputedStyle(n).fontFamily,weight:getComputedStyle(n).fontWeight}));
    return {labels,heading:svg.querySelector('[data-selected-drawing-weight]')?.textContent.trim(),massInBody:all.filter(n=>/\b(?:kg|lb)(?:\/m|\/ft)?\b/i.test(n.textContent)).map(n=>n.textContent)};
   });
   receipts.push({row:fixture.id,...receipt});
   await page.screenshot({path:path.join(out,'R82-app-'+fixture.name+'.png')});
   assert.equal(receipt.heading,'Weight: '+fixture.mass+' kg');assert.deepEqual(receipt.massInBody,[]);
   for(const value of fixture.texts)assert.ok(receipt.labels.some(l=>l.text.includes(value)),fixture.id+' '+value);
   const sizes=receipt.labels.map(l=>l.px);
   assert.ok(Math.max(...sizes)-Math.min(...sizes)<.15,fixture.id+' all visible numeric body text must share the font');
  }
  await writeFile(path.join(out,'R82-release-identity.json'),JSON.stringify({info,requests:appRequests,receipts},null,2));
 }finally{await ctx.close();}
}
