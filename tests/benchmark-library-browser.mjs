import {chromium} from 'playwright';
import assert from 'node:assert/strict';import {mkdir,writeFile,rm} from 'node:fs/promises';import path from 'node:path';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {buildPages} from '../scripts/build-pages.mjs';
const output=path.resolve(process.env.PIPE_SPAN_TEST_DIR??'.benchmark-library-browser','benchmark-library');
const site=path.join(output,'project');await mkdir(output,{recursive:true});buildPages(site);
const root=await startStaticServer(site),nested=await startStaticServer(output),browser=await chromium.launch({headless:true}),receipts=[];
try{for(const [server,prefix] of [[root,''],[nested,'/project']]){
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await ctx.newPage();
 const base='http://127.0.0.1:'+server.port+prefix+'/pipetools/';const errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await enableAdvancedWorkspace(page);
 const nav=async name=>{await page.locator('[data-module="'+name+'"]').click();};
 const access=page.locator('[data-benchmark-access]'),pass=async word=>{await access.locator('input[type=password]').fill(word);await access.locator('button[type=submit]').click();};
 await nav('Pipe Span');await page.locator('#span-validation-library').click();await access.waitFor();
 await pass('incorrect');assert.match(await access.locator('[data-benchmark-access-message]').textContent(),/Incorrect/);assert.equal(await page.locator('[data-span-benchmark-library]').count(),0);
 await access.locator('[data-benchmark-cancel]').click();assert.equal(await page.locator('[data-span-benchmark-library]').count(),0);
 await page.locator('#span-validation-library').click();await pass('PSV');const span=page.locator('[data-span-benchmark-library]');await span.waitFor();await span.locator('[data-benchmark-scope="all"]').click();assert.equal(await span.locator('[data-benchmark-id]').count(),8);
 const links=await span.locator('a[href]').evaluateAll(a=>a.map(x=>({href:x.href,title:x.title})));assert.ok(links.every(x=>x.href.startsWith(base+'data/validation/')&&!/github|PSV/i.test(x.title)));
 for(const x of links){const r=await page.request.get(x.href);assert.equal(r.status(),200,x.href);}
 await page.screenshot({path:path.join(output,'pipe-span-'+(prefix?'nested':'root')+'.png')});
 await span.locator('[data-benchmark-close]').click();
 await nav('Reports');await page.locator('#rep-professional-library').click();const library=page.locator('[data-professional-benchmarks]');await library.waitFor();await library.locator('[data-prof-family="EB20"]').waitFor();assert.equal(await library.locator('[data-prof-family^="EB"]').count(),20);
 await library.locator('[data-prof-family="EB20"]').click();const card=library.locator('[data-prof-case]').first();await card.waitFor();const projectLink=card.locator('a[download]').first();const url=await projectLink.getAttribute('href');assert.ok(url.startsWith(base+'data/validation/'));const p=await(await page.request.get(url)).json();assert.equal(p.settings.candidateNetwork.solverId,'contact-history');
 await card.locator('[data-prof-run]').click();await card.locator('[data-prof-result] table').waitFor({timeout:90000});assert.ok(await card.locator('[data-prof-result] tbody tr').count()>0);
 assert.equal(await card.locator('[data-prof-result] tbody tr').filter({hasText:'DIFFERENCE'}).count(),0);
 await page.screenshot({path:path.join(output,'professional-'+(prefix?'nested':'root')+'.png')});
 await card.locator('[data-prof-open]').click();await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name,p.name,{timeout:90000});assert.equal(await page.locator('#n3d-solver').inputValue(),'contact-history');
 receipts.push({prefix,spanLinks:links.length,families:20,project:p.id,passwordRejected:true,cancel:true,kernelCompared:true,nativeOpen:true,pageErrors:errors});assert.deepEqual(errors,[]);
 await ctx.close();
 }}finally{await browser.close();for(const s of [root,nested])await new Promise(r=>s.server.close(r));await writeFile(path.join(output,'receipt.json'),JSON.stringify(receipts,null,2));await rm(site,{recursive:true,force:true});}
 console.log('BENCHMARK_LIBRARY_BROWSER '+JSON.stringify(receipts));
