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
  await writeFile(path.join(out,'R82-release-identity.json'),JSON.stringify({info,requests:appRequests},null,2));
 }finally{await ctx.close();}
}
