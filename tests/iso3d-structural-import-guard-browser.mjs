import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { rich,native,wt01,mixedUxml } from './fixtures/iso-structural-import-fixtures.mjs';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const site=path.resolve(repo,process.env.PIPESPEC_SITE_ROOT??'_site');
const evidence=path.resolve(repo,process.env.GUARD_EVIDENCE??'guard-browser-evidence');
await mkdir(evidence,{recursive:true});
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.css':'text/css','.uxml':'application/xml'};
const server=createServer(async(req,res)=>{try{let file=path.resolve(site,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(site+path.sep))throw Error('path');if(file.endsWith(path.sep))file=path.join(file,'index.html');const b=await readFile(file);res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE});
const errors=[],dialogs=[],cases=[];
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true,serviceWorkers:'block'});
 page.on('pageerror',err=>errors.push(err.message));page.on('dialog',d=>{dialogs.push(d.message());d.dismiss();});
 await page.goto('http://127.0.0.1:'+server.address().port+'/pipetools/index.html?fresh=1',{waitUntil:'domcontentloaded'});
 await page.locator('[data-module="3D Iso Draw"]').click();await page.locator('#iso3d-svg').waitFor();
 let i=0;
 const save=async(name)=>{const d=page.waitForEvent('download');await page.locator('[data-iso-action="save-project"]').click();const download=await d;const f=path.join(evidence,name+'.json');await download.saveAs(f);const bytes=await readFile(f);return {bytes,doc:JSON.parse(bytes)};};
 const upload=async(text,name)=>page.locator('[data-iso-uxml-file]').setInputFiles({name:name+'.uxml',mimeType:'application/xml',buffer:Buffer.from(text)});
 await upload(wt01,'genuine-wt01');await page.locator('.iso-banner').filter({hasText:'Imported UXML (40 nodes, 39 seg)'}).waitFor({timeout:30000});
 const clean=await save('valid-before');assert.equal(clean.doc.doc.segments.length,39);assert.equal(clean.doc.doc.nodes.length,40);
 await page.locator('[data-iso-strip] [data-iso-toggle-edit-mode]').click();
 await page.locator('[data-iso-open="process"]').click();
 const field=page.locator('[data-proc="tOperate"]');await field.waitFor({state:'visible'});const oldDisplay=Number(await field.inputValue());assert.ok(Number.isFinite(oldDisplay));await field.fill(String(oldDisplay+13));
 await page.locator('[data-iso-apply-process]').click();
 const initial=await save('edited-prior-model');assert.notEqual(initial.doc.doc.segments[0].meta.tOperate,clean.doc.doc.segments[0].meta.tOperate);
 const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
 const prior=sha(initial.bytes);
 for(const [name,text,expected] of [['rich-steel-v1',rich,'STEEL-MEMBER'],['native-structural-v21',native,'UXML_SCHEMA_UNSUPPORTED'],['mixed-pipe-steel',mixedUxml(),'Mixed piping and unsupported data']]){
  await upload(text,name);const banner=page.locator('.iso-banner.is-err');await banner.filter({hasText:expected}).waitFor({timeout:30000});
  const msg=await banner.innerText();assert.match(msg,/UXML_DOMAIN_UNSUPPORTED/);assert.match(msg,/Existing sketch unchanged/);
  assert.equal(await page.locator('#iso3d-svg [data-seg-id]').count(),39);
  await page.screenshot({path:path.join(evidence,name+'.png')});
  const after=await save('after-reject-'+(++i));assert.equal(sha(after.bytes),prior);assert.deepEqual(after.doc,initial.doc);
  cases.push({name,message:msg,sourceSha256:sha(Buffer.from(text)),sameExistingProjectSha256:sha(after.bytes),sameSegments:39});
 }
 await upload(wt01,'wt01-reimport');await page.locator('.iso-banner').filter({hasText:'Imported UXML (40 nodes, 39 seg)'}).waitFor({timeout:30000});
 const after=await save('valid-after');assert.equal(sha(after.bytes),sha(clean.bytes));await page.screenshot({path:path.join(evidence,'valid-wt01-after.png')});
 assert.deepEqual(errors,[]);assert.deepEqual(dialogs,[]);
 const receipt={actualDesktopChromium:true,initialCleanProjectSha256:sha(clean.bytes),editedPriorProjectSha256:prior,editedOperTempBefore:clean.doc.doc.segments[0].meta.tOperate,editedOperTempAfter:initial.doc.doc.segments[0].meta.tOperate,finalPipingProjectSha256:sha(after.bytes),cases,validPipeNodes:40,validPipeSegments:39,pageErrors:errors,dialogs};
 await import('node:fs/promises').then(fs=>fs.writeFile(path.join(evidence,'receipt.json'),JSON.stringify(receipt,null,2)));console.log(JSON.stringify(receipt,null,2));
}finally{await browser.close();server.close();}