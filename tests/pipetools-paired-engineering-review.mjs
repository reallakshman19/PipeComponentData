import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
const BASE='38bb08c62d9f40ce5161e96215ac0ddc95ed1372';
const MIME={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.css':'text/css','.png':'image/png'};
const git=(root,args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const norm=t=>String(t??'').replace(/\s+/g,' ').trim();
const numberCount=v=>typeof v==='number'&&Number.isFinite(v)?1:Array.isArray(v)?v.reduce((n,x)=>n+numberCount(x),0):v&&typeof v==='object'?Object.values(v).reduce((n,x)=>n+numberCount(x),0):0;
// Compare every numerical leaf and all identities/statuses in the selected source-owned
// records. Exclude only the volatile fields explicitly identified here.
const volatile=new Set(['createdAt','updatedAt','generatedAt','exportedAt','savedAt','elapsedMs','durationMs','executionMs','computeMs','timingMs','startedAt','finishedAt']);
function canonical(v){
 if(Array.isArray(v))return v.map(canonical);
 if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().filter(k=>!volatile.has(k)).map(k=>[k,canonical(v[k])]));
 return v;
}
function diffs(a,b,at='$',out=[]){
 if(typeof a==='number'&&typeof b==='number'){if(Math.abs(a-b)>1e-9*Math.max(1,Math.abs(a),Math.abs(b)))out.push({at,base:a,candidate:b});return out;}
 if(a===b)return out;
 if(a&&b&&typeof a==='object'&&typeof b==='object'&&Array.isArray(a)===Array.isArray(b)){
  for(const key of new Set([...Object.keys(a),...Object.keys(b)]))diffs(a[key],b[key],at+'.'+key,out);
 }else out.push({at,base:a??null,candidate:b??null});
 return out;
}
async function serve(root){
 const server=createServer(async(req,res)=>{try{
  const u=new URL(req.url,'http://localhost'),prefix='/PipeComponentData/';
  if(!u.pathname.startsWith(prefix))throw Error('outside mount');
  let file=path.resolve(root,decodeURIComponent(u.pathname.slice(prefix.length)));
  if(!file.startsWith(root+path.sep))throw Error('outside root');
  if(u.pathname.endsWith('/'))file=path.join(file,'index.html');
  const bytes=await readFile(file);res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not Found');}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {server,origin:'http://127.0.0.1:'+server.address().port+'/PipeComponentData'};
}
async function download(page,selector){
 const trigger=typeof selector==='string'?page.locator(selector):selector;
 const [d]=await Promise.all([page.waitForEvent('download'),trigger.click()]);
 return JSON.parse(await readFile(await d.path(),'utf8'));
}
async function fresh(browser,origin,fn){
 const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{await page.goto(origin+'/pipetools/index.html?fresh=1');await page.locator('#table-frame tr[data-row-id]').first().waitFor();const result=await fn(page);assert.deepEqual(errors,[]);return result;}
 finally{await ctx.close();}
}
async function select(page,selector,value){
 await page.locator(selector).selectOption(value);
 await page.waitForFunction(({selector,value})=>document.querySelector(selector)?.value===value,{selector,value:String(value)});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function edit(page,selector,value){
 const el=page.locator(selector);await el.fill(String(value));await el.press('Tab');
 await page.waitForFunction(({selector,value})=>document.querySelector(selector)?.value===value,{selector,value:String(value)});
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
}
async function module(page,name){await page.locator('[data-module='+JSON.stringify(name)+']').click();}
async function spanCases(browser,origin){
 return fresh(browser,origin,async page=>{
  await module(page,'Pipe Span');
  const drawing=page.locator('.pipe-span-physical-drawing svg');
  await drawing.waitFor();
  await page.waitForFunction(()=>Number(document.querySelector('#span-geometrySource')?.dataset.catalogCount)>0);
  await page.locator('[data-span-mode="analysis"]').click();
  await page.locator('[data-span-editor="pipe"]').click();
  await edit(page,'#span-odMm',200);await edit(page,'#span-thicknessMm',10);
  await select(page,'#span-service','WATER');await select(page,'#span-insulation','INSULATED');
  await edit(page,'#span-insulationThicknessMm',40);
  await page.locator('[data-span-editor="supports"]').click();
  await edit(page,'#span-cont-csv','6');await edit(page,'#span-cont-overhang',0);
  const cases=[];
  for(const name of ['OPERATING','HYDROTEST','EMPTY']){
   await select(page,'#span-gravityCase',name);
   await page.waitForFunction(()=>document.querySelector('.pipe-span-physical-drawing svg')?.dataset.solution==='CALCULATED');
   const extrema=await drawing.locator('[data-series][data-extreme][data-value]').evaluateAll(ns=>ns.map(n=>({series:n.dataset.series,extreme:n.dataset.extreme,value:Number(n.dataset.value)})));
   assert.ok(extrema.length>=3,'actual mounted numerical extrema');
   const menu=page.locator('#span-export-menu');if(!await menu.evaluate(n=>n.open))await menu.locator('summary').click();
   const record=await download(page,'#span-export-results');
   assert.equal(record.status,'CALCULATED');assert.equal(record.project.input.gravityCase,name);
   assert.equal(record.lengthMm,6000);assert.ok(record.supports.length>=2);assert.ok(Number.isFinite(record.result.totalForceN));
   const payload={input:record.project.input,status:record.status,basis:record.basis,sections:record.sections,supports:record.supports,loads:record.loads,result:record.result,stress:record.stress,thermal:record.thermal,stability:record.stability,extrema};
   // Confirm the UI really displays the gravity case rather than a stale record.
   assert.equal(await page.locator('#span-gravityCase').inputValue(),name);
   cases.push({id:'SPAN-'+name,data:canonical(payload)});
  }
  return cases;
 });
}
async function bundleCases(browser,origin){
 return fresh(browser,origin,async page=>{
  await module(page,'2D Bundle Calc');
  // Complete real data acquisition before measuring.
  await page.locator('[data-loop-field="shape"]').waitFor();
  await page.waitForFunction(()=>!document.querySelector('#module-stage')?.textContent.includes('Loading rack catalog'));
  const cases=[];
  for(const tab of ['loop','rack','simp']){
   const nav=page.locator('[data-bundle-nav="'+tab+'"]');
   if(await nav.getAttribute('aria-current')!=='page')await nav.click();
   await page.locator('[data-bundle-active="'+tab+'"]').waitFor();
   const key=tab==='loop'?'#loop_out_stress_a':tab==='rack'?'[data-n3-section="rack-screening-table"] tbody tr':'#simp_out_max_se';
   await page.locator(key).first().waitFor({state:'attached'});
   const fields=await page.locator('#module-stage [data-'+tab+'-field],#module-stage [data-bundle-global]').evaluateAll((ns,tab)=>ns.map(n=>({field:n.getAttribute('data-'+(n.hasAttribute('data-bundle-global')?'bundle-global':tab+'-field')),value:n.type==='checkbox'?n.checked:n.value})),tab);
   const ui=tab==='rack'?await page.locator('[data-n3-section="rack-screening-table"] tbody tr').evaluateAll(ns=>ns.map(n=>[...n.cells].map(c=>c.textContent.trim()))):await page.locator('[id^="'+(tab==='loop'?'loop_out_':'simp_out_')+'"]').evaluateAll(ns=>ns.map(n=>({id:n.id,text:n.textContent.trim()})));
   assert.ok(ui.length>0);assert.ok(JSON.stringify(ui).match(/\d/),'actual numeric UI results');
   // Loop has no calculation-record export in the shipped app. Retain every
   // displayed result, including collapsed engineering details. For rack and
   // simplified collect all existing signed records, not a fabricated export.
   const records=[];
   const panels=page.locator('#module-stage [data-n3-section="engineering-record"]');
   if(tab==='simp')await panels.first().waitFor({state:'attached'});
   for(let i=0;i<await panels.count();i++){
    const details=panels.nth(i);
    if(!await details.evaluate(n=>n.open))await details.locator('summary').first().click();
    const record=await download(page,details.locator('[data-engineering-export="json"]'));
    assert.ok(numberCount(record)>10,'actual calculation record');
    records.push(record);
   }
   // Parse only numerical tokens from displayed result cells (not IDs), while
   // retaining exact UI text and units for comparison. Do not invent decimals.
   const numberTokens=text=>String(text).match(/[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][-+]?\d+)?/g)?.map(v=>Number(v.replaceAll(',','')))??[];
   const uiNumbers=tab==='rack'?ui.map(row=>row.slice(1).map(numberTokens)):ui.filter(r=>!r.id.endsWith('_status')).map(r=>({id:r.id,values:numberTokens(r.text)}));
   assert.ok(numberCount(uiNumbers)>0,'actual numeric Bundle result values');
   cases.push({id:'BUNDLE-'+tab,data:canonical({fields,ui,uiNumbers,records})});
  }
  return cases;
 });
}
async function rackCases(browser,origin){
 return fresh(browser,origin,async page=>{
  await module(page,'Section Designer');
  await page.waitForFunction(()=>Number(document.querySelector('.sd-workbench')?.dataset.sectionPipeCount)>0);
  const cases=[];
  for(const key of ['default','mixed3Tier','mixed3TierSupported']){
   await select(page,'[data-sd-preset]',key);
   await page.locator('#sd-section-svg').waitFor();
   const menu=page.locator('[data-sd-files]');if(!await menu.evaluate(n=>n.open))await menu.locator('summary').click();
   const record=await download(page,'[data-sd-action="export-json"]');
   assert.ok(record.sectionLayout?.layout?.length>0);assert.ok(Number.isFinite(record.sectionLayout.width_mm));
   const ui={width:norm(await page.locator('.section-width').textContent()),status:norm(await page.locator('#table-kicker').textContent()),lines:await page.locator('#sd-section-svg [data-pipe-drag-id]').evaluateAll(ns=>ns.map(n=>n.dataset.pipeDragId).sort())};
   assert.ok(ui.lines.length>0);
   cases.push({id:'SECTION-'+key,data:canonical({ui,record})});
  }
  return cases;
 });
}
export async function runPairedEngineeringReview(browser,candidateOrigin,out,root){
 const candidate=git(root,['rev-parse','HEAD']),pairs=[],failures=[],raw={baseline:BASE,candidate,baseCases:[],candidateCases:[]};
 let temp,worktree,server;
 const log=async()=>{await writeFile(path.join(out,'R07-B5-paired-engineering.json'),JSON.stringify({...raw,pairs,failures},null,2));console.log('R07_B5_PAIRED '+JSON.stringify({baseline:BASE,candidate,pairs,failures}));};
 try{
  try{git(root,['cat-file','-e',BASE+'^{commit}']);}catch{git(root,['fetch','--no-tags','--depth=1','origin',BASE]);}
  // The existing browser harness has already created out on the writable D: drive.
  // Creating path.dirname(out) can attempt mkdir D:\\ itself and fail on Windows.
  await mkdir(out,{recursive:true});temp=await mkdtemp(path.join(out,'PR52-baseline-'));worktree=path.join(temp,'checkout');
  git(root,['worktree','add','--detach',worktree,BASE]);assert.equal(git(worktree,['rev-parse','HEAD']),BASE);
  execFileSync(process.execPath,['--experimental-vm-modules','scripts/build-pages.mjs','_site'],{cwd:worktree,stdio:'inherit'});
  const served=await serve(path.join(worktree,'_site'));server=served.server;
  for(const [name,run] of [['span',spanCases],['bundle',bundleCases],['section',rackCases]]){
   try{
    const a=await run(browser,served.origin);raw.baseCases.push(...a);
    const b=await run(browser,candidateOrigin);raw.candidateCases.push(...b);
    assert.deepEqual(a.map(c=>c.id),b.map(c=>c.id));
    for(let i=0;i<a.length;i++){const differences=diffs(a[i].data,b[i].data);pairs.push({id:a[i].id,numericalLeaves:numberCount(a[i].data),status:differences.length?'DIFFERENT':'MATCH',differenceCount:differences.length,differences:differences.slice(0,40)});}
   }catch(error){failures.push({module:name,error:String(error)});}
  }
 }catch(error){failures.push({setup:String(error)});}
 finally{
  if(server)await new Promise(resolve=>server.close(resolve));
  if(worktree)try{git(root,['worktree','remove','--force',worktree]);}catch(error){failures.push({cleanup:String(error)});}
  if(temp)await rm(temp,{recursive:true,force:true}).catch(()=>{});
  await log();
 }
 if(pairs.length!==9||pairs.some(p=>p.status!=='MATCH')||failures.length)throw Error('Paired numerical comparison incomplete or divergent; see advisory receipt.');
}
