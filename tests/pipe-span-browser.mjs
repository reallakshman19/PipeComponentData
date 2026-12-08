import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,stat,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.cwd(),workspace=process.env.PIPE_SPAN_TEST_DIR??path.join(root,'.pipe-span-browser');
await mkdir(workspace,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
  try{
    let file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return;}
    if((await stat(file)).isDirectory())file=path.join(file,'index.html');
    const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[path.extname(file)]??'application/octet-stream'});res.end(bytes);
  }catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=path.join(workspace,'chromium-profile');
const ctx=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1500,height:1050},acceptDownloads:true});
const page=ctx.pages()[0]??await ctx.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
const drawing=page.locator('.pipe-span-physical-drawing svg');
const wait=async()=>{await page.waitForTimeout(150);};
async function edit(id,value){const el=page.locator(id);await el.fill(String(value));await el.press('Tab');await wait();}
async function select(id,value){await page.locator(id).selectOption(value);await wait();}
try{
  console.log('Browser profile:',profile);
  await page.goto('http://127.0.0.1:'+server.address().port+'/pipetools/index.html?fresh=1');
  await page.locator('[data-module="Pipe Span"]').click();
  await drawing.waitFor({state:'visible',timeout:30000});
  await select('#span-geometrySource','DB');
  await page.waitForFunction(()=>Number(document.querySelector('#span-geometrySource')?.dataset.catalogCount)>0&&Array.from(document.querySelectorAll('#span-nps option')).some(x=>x.value==='12'),null,{timeout:30000});
  await select('#span-nps','12');
  await page.waitForFunction(()=>document.querySelector('#span-nps')?.value==='12'&&Array.from(document.querySelectorAll('#span-schedule option')).some(x=>x.value==='40'),null,{timeout:30000});
  await select('#span-schedule','40');
  await page.waitForFunction(()=>Number(document.querySelector('#span-thicknessMm')?.value)===10.31);
  assert.equal(Number(await page.locator('#span-thicknessMm').inputValue()),10.31);
  await edit('#span-odMm',200);await edit('#span-thicknessMm',10);
  await select('#span-service','WATER');await select('#span-insulation','INSULATED');
  await edit('#span-insulationThicknessMm',40);
  await edit('#span-cont-csv','6');await edit('#span-cont-overhang',0);
  await drawing.waitFor({state:'visible'});
  const A=Math.PI/4*(200**2-180**2),I=Math.PI/64*(200**4-180**4),w=9.81*(A*.00785+Math.PI/4*180**2*.001+Math.PI/4*(280**2-200**2)*.00015),q=w/1000,L=6000;
  const extreme=async(k,which)=>Number(await drawing.locator('[data-series="'+k+'"][data-extreme="'+which+'"]').getAttribute('data-value'));
  assert.ok(Math.abs(await extreme('momentNmm','max')-q*L**2/8)<1e-4);
  assert.ok(Math.abs(await extreme('displacementMm','min')+5*q*L**4/(384*210000*I))<1e-8);
  assert.ok(Math.abs(await extreme('shearN','max')-q*L/2)<1e-6);
  await drawing.screenshot({path:path.join(workspace,'pipe-span-actual.svg.png')});
  const downloadEvent=page.waitForEvent('download');
  await page.locator('#span-export-svg').click();
  const download=await downloadEvent;await download.saveAs(path.join(workspace,'pipe-span-engineering.svg'));
  const bytes=await readFile(path.join(workspace,'pipe-span-engineering.svg'),'utf8');assert.match(bytes,/xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  await page.setViewportSize({width:420,height:900});await drawing.scrollIntoViewIfNeeded();
  await page.screenshot({path:path.join(workspace,'pipe-span-mobile.png')});
  const scrollable=await page.locator('.pipe-span-physical-drawing').evaluate(el=>({w:el.clientWidth,scroll:el.scrollWidth}));assert.ok(scrollable.scroll>=scrollable.w);
  await page.setViewportSize({width:1500,height:1050});
  await edit('#span-cont-csv','6,-2,4');await page.waitForFunction(()=>!document.querySelector('.pipe-span-physical-drawing svg'));
  assert.equal(await page.locator('#span-cont-csv').inputValue(),'6,-2,4');
  await edit('#span-cont-csv','6');await drawing.waitFor({state:'visible'});
  await page.locator('#span-section-add').click();await wait();
  await edit('[data-section-index="0"][data-section-field="startM"]',3);
  await edit('[data-section-index="0"][data-section-field="odMm"]',100);
  await edit('[data-section-index="0"][data-section-field="wallMm"]',5);
  await drawing.waitFor({state:'visible'});
  assert.equal(await drawing.locator('[data-section-id][data-od-mm="100"]').count(),1);
  await page.locator('#span-component-add').click();await wait();
  await edit('[data-component-index="0"][data-component-field="chainageM"]',4);
  await edit('[data-component-index="0"][data-component-field="massKg"]',100);
  await drawing.waitFor({state:'visible'});
  assert.equal(await drawing.locator('[data-component-kind="VALVE"][data-force-n="981"]').count(),1);
  assert.ok(await drawing.locator('[data-series="stressMPa"]').count()>0);
  await drawing.screenshot({path:path.join(workspace,'pipe-span-variable.png')});
  const dl2=page.waitForEvent('download');await page.locator('#span-export-svg').click();await (await dl2).saveAs(path.join(workspace,'pipe-span-variable.svg'));
  await edit('#span-support-positions','1,5');await drawing.waitFor({state:'visible'});
  assert.equal(await drawing.locator('[data-support-id]').count(),2);
  await edit('#span-support-positions','5,1');await page.waitForFunction(()=>!document.querySelector('.pipe-span-physical-drawing svg'));
  await edit('#span-support-positions','0,6');await drawing.waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({status:'PASS',profile,checks:13,variableSections:true,componentLoads:true,independentSupports:true,weightNPerM:w,desktop:true,mobile:true,download:true,invalidGeometryNoStaleSvg:true}));
}catch(e){console.error('Pipe Span UI state',await page.evaluate(()=>({nps:document.querySelector('#span-nps')?.value,geometry:document.querySelector('#span-geometrySource')?.value,catalogCount:document.querySelector('#span-geometrySource')?.dataset.catalogCount,schedules:[...document.querySelectorAll('#span-schedule option')].map(x=>x.value),warning:[...document.querySelectorAll('.pipe-span-scroll .warn')].map(x=>x.textContent)})),errors);await page.screenshot({path:path.join(workspace,'pipe-span-failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{await ctx.close();await new Promise(resolve=>server.close(resolve));}
