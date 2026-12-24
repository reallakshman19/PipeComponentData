/** Actual source authoring and named concurrent receipt from packaged or source UI. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {writeIsoEnvironmentalFixture} from './iso-environmental-source-fixture.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),site=path.resolve(root,process.env.PIPESPEC_SITE_ROOT||'.'),mount=process.env.PIPESPEC_SITE_ROOT?'/PipeComponentData':'';
const out=process.env.PIPESPEC_ENV_TEST_DIR||path.join(root,'artifacts','iso-environmental');
await mkdir(out,{recursive:true});writeIsoEnvironmentalFixture(out);
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.css':'text/css'};
const server=createServer(async(req,res)=>{try{
 const u=new URL(req.url,'http://localhost'),name=decodeURIComponent(u.pathname.slice(mount.length));
 let file=path.resolve(site,'.'+name);if(u.pathname.endsWith('/'))file=path.join(file,'index.html');
 if(!file.startsWith(site+path.sep))throw Error('Path outside test site');
 const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(bytes);
}catch{res.writeHead(404);res.end('Not found');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox','--disable-dev-shm-usage']}:{})});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});page.on('pageerror',e=>errors.push(String(e)));
 const origin='http://127.0.0.1:'+server.address().port+mount;
 await page.goto(origin+'/pipetools/index.html?fresh=1');await page.waitForFunction(()=>document.querySelectorAll('#table-frame tr[data-row-id]').length>0,{},{timeout:120000});
 await page.locator('[data-module="3D Iso Draw"]').click();await page.locator('[data-iso3d-workbench]').waitFor();
 await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').click();await page.locator('[data-iso-uxml-file]').setInputFiles(path.join(out,'synthetic-ope1-input.uxml'));
 await page.locator('[data-iso-open="solver"]').click();await page.locator('[data-iso-solver-select]').selectOption('ISO_CASES');
 await page.locator('[data-iso-case-detail="case-inputs"] > summary').click();await page.locator('[data-iso-case-detail="environmental"] > summary').click();
 const f=page.locator('[data-iso-environmental-case-form]');const field=k=>f.locator('[name="'+k+'"]');
 const add=async(hazard,suffix,unit,magnitude,drag)=>{
  await field('hazard').selectOption(hazard);await field('suffix').fill(suffix);await field('direction').selectOption('+Y');await field('load_level').selectOption('CHARACTERISTIC');await field('magnitude').fill(magnitude);await field('unit').selectOption(unit);await field('drag').fill(drag);await field('source_ref').fill('Synthetic approved physical input');await field('operating_state_ref').fill('Synthetic OPE1 unchanged');await field('review_note').fill('Synthetic browser case only');await field('confirmed').check();
  assert.ok(await f.locator('[data-iso-env-apply]').isDisabled());await f.locator('[data-iso-env-preview]').click();assert.ok(await f.locator('[data-iso-env-apply]').isEnabled());await page.screenshot({path:path.join(out,'preview-'+suffix+'.png')});
  await f.locator('[data-iso-env-apply]').click();await page.locator('[data-iso-env-remove="ENV_'+(hazard==='WIND'?'W_':'Q_')+suffix+'"]').waitFor();
 };
 await add('WIND','UIW','kPa','1.25','1.2');await add('SEISMIC','UIQ','m/s²','2','');
 await page.locator('[data-iso-run-solve]').click();await page.locator('[data-iso-result-case]').waitFor({timeout:180000});
 await page.locator('[data-iso-result-case]').selectOption('ENV_W_UIW');await page.screenshot({path:path.join(out,'named-wind-result.png')});
 const dl=page.waitForEvent('download');await page.locator('[data-iso-export-results]').click();await (await dl).saveAs(path.join(out,'actual-browser-environmental-source.json'));
 const result=JSON.parse(await readFile(path.join(out,'actual-browser-environmental-source.json'),'utf8')),baseline=result.cases.OPE1.nodeReactions.N1;
 const checks=[];
 for(const [id,F] of [['ENV_W_UIW',360],['ENV_Q_UIQ',57.78519863306922*2]]){
  const c=result.cases[id],r=c.nodeReactions.N1;assert.equal(c.environmentalTransfer.status,'CALCULATED',JSON.stringify(c.environmentalTransfer));assert.equal(c.environmentalTransfer.qualification,'PROJECT_INPUT_STATIC_ACTION_ONLY_NOT_CODE_QUALIFIED');assert.equal(c.maxRatio,null);assert.equal(c.environmentalStressAssessment,'NOT_EVALUATED');
  assert.ok(Math.abs(r[1]-baseline[1]+F)<1e-6);assert.ok(Math.abs(r[5]-baseline[5]+F*1000)<1e-3);checks.push({id,expected_environmental_force_N:F,actual_reaction_delta_N:r[1]-baseline[1],actual_moment_delta_Nmm:r[5]-baseline[5],transfer:c.environmentalTransfer});
 }
 assert.deepEqual(errors,[]);
 await writeFile(path.join(out,'iso-environmental-browser-receipt.json'),JSON.stringify({source_identity:result.identity,source_case_ids:Object.keys(result.cases),checks,errors},null,2));
 console.log('ISO_ENVIRONMENTAL_BROWSER',JSON.stringify({source_identity:result.identity,checks:checks.map(({id,actual_reaction_delta_N})=>({id,actual_reaction_delta_N})),errors}));
}catch(e){await writeFile(path.join(out,'iso-environmental-browser-failure.json'),JSON.stringify({message:String(e),errors},null,2));throw e;}
finally{await browser.close();await new Promise(r=>server.close(r));}
