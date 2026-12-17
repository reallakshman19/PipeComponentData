import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
import {selectDxfSymbol} from '../pipetools/js/svg/dxfManifestLookup.js';
const json=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const rows=json('data/normalized/flanges-specialty-source-expanded.json').rows;
const normal=json('pipetools/data/db-index.json').families.find(f=>f.family==='FLANGE').repositoryPaths.flatMap(p=>json(p).rows);
const manifest=json('pipetools/symbols/dxf/dxf-symbol-manifest.json');
const witness=Object.values(json('pipetools/data/flange-plan-witnesses.json').entries)[0];
const planRow=normal.find(r=>r.source===witness.source&&r.sourceRow===witness.sourceRow&&r.subtype==='BLIND');
const host='[data-pipespec-source-svg-host]';
const picker=page=>page.getByRole('combobox',{name:'Drawing view',exact:true});
const menu=page=>page.locator('[data-drawing-more]');
async function openMenu(page){if(!await menu(page).evaluate(n=>n.open))await menu(page).locator('summary').click();}
async function closeMenu(page){if(await menu(page).evaluate(n=>n.open))await menu(page).locator('summary').click();}
async function hitTarget(locator){
 await locator.scrollIntoViewIfNeeded();
 assert.ok(await locator.evaluate(n=>{const r=n.getBoundingClientRect(),p=n.ownerDocument.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return p===n||n.contains(p);}), 'Visible control must receive actual pointer events');
}
async function selected(page,rowId,profile){
 await page.waitForFunction(({rowId,profile})=>{const h=document.querySelector('[data-pipespec-source-svg-host]'),s=h?.querySelector('svg[data-selected-row-id]');return s?.dataset.selectedRowId===rowId&&!!h.dataset.activeDrawingProfile&&(!profile||h.dataset.activeDrawingProfile===profile)&&s.dataset.activeDrawingProfile===h.dataset.activeDrawingProfile;},{rowId,profile});
}
async function chooseRow(page,type,rowId){
 const mobileRows=page.locator('[data-mobile-stage-btn="rows"]');
 const mobile=await mobileRows.isVisible();
 const family=page.locator((mobile?'#mobile-component-ribbon':'#dashboard-zone .component-type-strip')+' [data-card="FLANGE"]');
 if(!await family.evaluate(n=>n.classList.contains('active')))await family.click();
 await page.waitForFunction(()=>document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId.startsWith('FLANGE|'));
 if(mobile){
  const tick=page.locator('#mobile-left-dial [data-dial-value="'+type+'"]');
  if(await tick.count())await tick.first().click();
  else{
   await page.locator('#mobile-left-dial').focus();await page.keyboard.press('Home');
   for(let i=0;i<15;i++){if(await page.locator('#mobile-left-dial').getAttribute('data-active-value')===type)break;await page.keyboard.press('ArrowDown');await page.waitForTimeout(40);}
  }
 }else{
  const chip=page.locator('#dashboard-zone .subtype-chip[data-group="subtype"][data-card="'+type+'"]');
  await chip.waitFor();await chip.click();
 }
 const allowed=normal.filter(r=>r.subtype===type).map(r=>r.id);
 assert.ok(allowed.length,'Source catalogue must contain '+type);
 await page.waitForFunction((allowed)=>allowed.includes(document.querySelector('#table-frame tr[data-row-id]')?.dataset.rowId),allowed);
 if(mobile)await mobileRows.click();
 let row=page.locator('#table-frame tr[data-row-id]').first();
 if(rowId){row=page.locator('#table-frame tr[data-row-id='+JSON.stringify(rowId)+']');if(!await row.count()){const all=page.locator('[data-table-toggle="show-all"]');if(await all.isVisible())await all.click();} }
 await row.waitFor();return row;
}
async function selectType(page,type,rowId){
 const row=await chooseRow(page,type,rowId),id=await row.getAttribute('data-row-id');
 await row.click();await selected(page,id);await openMenu(page);await picker(page).waitFor();
 return id;
}
async function load(page,origin){await page.goto(origin+'/pipetools/index.html?fresh=1');await page.locator('#table-frame tr[data-row-id]').first().waitFor({state:'attached'});}
async function readState(page){return page.evaluate(()=>{const h=document.querySelector('[data-pipespec-source-svg-host]'),s=h?.querySelector('svg[data-selected-row-id]'),a=document.querySelector('[data-original-drawing-link]');return {row:s?.dataset.selectedRowId,profile:h?.dataset.activeDrawingProfile,source:s?.dataset.originalDxf,description:h?.dataset.sourceDrawingDescription,exportProfile:s?.dataset.activeDrawingProfile,href:a?.href};});}
async function assertProfile(page,origin,row,code){
 await selected(page,row.id,code);
 const state=await readState(page),symbol=selectDxfSymbol(manifest,row),alt=symbol.sourceAlternatives?.find(x=>x.code===code);
 assert.equal(state.href,new URL(origin+'/pipetools/symbols/dxf/'+(alt?.svg??symbol.svg)).href);
 assert.equal(state.exportProfile,code);assert.ok(state.description);assert.equal(state.row,row.id);
 if(alt){assert.equal(state.source,alt.path.split('/').at(-1));}
 return state;
}
async function exportProfile(page,profile,rowId){
 await openMenu(page);const download=page.waitForEvent('download');
 await page.locator('[data-detail-action="download-svg"]').click();
 const file=await (await download).path(),svg=readFileSync(file,'utf8');
 assert.ok(svg.includes('data-active-drawing-profile="'+profile+'"'));assert.ok(svg.includes('data-selected-row-id="'+rowId+'"'));
}
async function startup(browser,origin,evidence){
 if(!process.env.PIPESPEC_SITE_ROOT)return;
 const ctx=await browser.newContext(),page=await ctx.newPage();
 try{
  const html=await(await ctx.request.get(origin+'/')).text();
  assert.doesNotMatch(html,/<h1|Open Pipe Component Studio/);assert.match(html,/location\.replace/);
  await page.goto(origin+'/?fresh=1#workspace',{waitUntil:'commit'}).catch(e=>{if(!String(e).includes('ERR_ABORTED'))throw e;});
  await page.waitForURL(u=>u.pathname.endsWith('/pipetools/')&&u.search==='?fresh=1'&&u.hash==='#workspace');
  await page.locator('#table-frame tr[data-row-id]').first().waitFor();
  evidence.push({case:'root entry',url:page.url()});
 }finally{await ctx.close();}
}
async function allProfiles(browser,origin,out,evidence){
 const failures=[];
 for(const width of [320,375,390,430,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<=768}),page=await ctx.newPage();
  try{
   await load(page,origin);
   for(const type of ['BS10_TABLE','API6B_WN','COMPACT_SOURCE']){
    const id=await selectType(page,type),row=rows.find(r=>r.id===id);assert.ok(row,id);
    const symbol=selectDxfSymbol(manifest,row);assert.ok(symbol.sourceAlternatives?.length>1,type);
    for(const alt of symbol.sourceAlternatives){
     if(await picker(page).inputValue()!==alt.code)await picker(page).selectOption(alt.code);
     evidence.push({case:'actual profile',width,...await assertProfile(page,origin,row,alt.code)});
    }
   }
   await page.screenshot({path:path.join(out,'R67-profiles-'+width+'.png')});
   const id=await selectType(page,'BLIND',planRow.id);assert.equal(id,planRow.id);
   await picker(page).selectOption('FLANGE_PLAN');
   await assertProfile(page,origin,planRow,'FLANGE_PLAN');
   await closeMenu(page);
   await page.locator('[data-detail-action="svg-focus-dimension"]').click();
   const readout=page.locator('[data-drawing-readout]');
   assert.ok(await readout.isVisible());assert.match(await readout.textContent(),/Dimension \d+\/\d+.*mm/);
   assert.ok(await readout.evaluate(n=>parseFloat(getComputedStyle(n).fontSize)>=parseFloat(getComputedStyle(document.documentElement).fontSize)));
   const fit=page.locator('[data-detail-action="svg-fit"]');
   await hitTarget(fit);await fit.click();assert.equal(await readout.isVisible(),false);
   if(width===320||width===1440)await exportProfile(page,'FLANGE_PLAN',id);
   evidence.push({case:'plan and Read',width,row:id});
  }catch(error){failures.push({width,error:String(error)});evidence.push({case:'viewport failure',width,error:String(error)});await page.screenshot({path:path.join(out,'R71-profile-failure-'+width+'.png')}).catch(()=>{});}
  finally{await ctx.close();}
 }
 assert.deepEqual(failures,[],'Each actual profile viewport must complete');
 assert.equal(evidence.filter(x=>x.case==='actual profile').length,48,'Eight source profiles at each of six widths');
}
async function faultScenario(browser,origin,evidence){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage();
 try{
  await load(page,origin);const id=await selectType(page,'API6B_WN'),row=rows.find(r=>r.id===id);
  const [a,b,c]=selectDxfSymbol(manifest,row).sourceAlternatives;assert.ok(c);
  await assertProfile(page,origin,row,a.code);
  const uri=new URL(origin+'/pipetools/symbols/dxf/'+b.svg).href;
  // Actual request failure, then real source retry. No substitute geometry.
  await page.route(uri,route=>route.abort('failed'),{times:1});
  await picker(page).selectOption(b.code);
  await page.waitForFunction(()=>document.querySelector('[data-drawing-request-status]')?.textContent.startsWith('Could not load'));
  assert.equal((await readState(page)).profile,a.code);assert.equal(await picker(page).inputValue(),a.code);
  await assertProfile(page,origin,row,a.code);evidence.push({case:'failed fetch retained',row:id});
  let release;const hold=new Promise(resolve=>release=resolve);
  await page.route(uri,async route=>{await hold;await route.continue();},{times:1});
  try{
   const entered=page.waitForRequest(req=>req.url()===uri,{timeout:15000});await picker(page).selectOption(b.code);await entered;
   // Export actual mounted A while B is pending, then switch to C on the same persistent control.
   await exportProfile(page,a.code,id);await openMenu(page);await picker(page).selectOption(c.code);
   await assertProfile(page,origin,row,c.code);
   const response=page.waitForResponse(res=>res.url()===uri);release();await (await response).finished();
   await page.waitForTimeout(200);
   await assertProfile(page,origin,row,c.code);evidence.push({case:'latest intent and pending export',row:id});
   await openMenu(page);await picker(page).selectOption(b.code);await assertProfile(page,origin,row,b.code);
   evidence.push({case:'retry succeeded',row:id});
  }finally{release();}
 }finally{await ctx.close();}
}
async function supersession(browser,origin,evidence,leaveModule){
 const ctx=await browser.newContext({viewport:{width:1440,height:900}}),page=await ctx.newPage();
 try{
  await load(page,origin);const id=await selectType(page,'API6B_WN'),row=rows.find(r=>r.id===id);
  const b=selectDxfSymbol(manifest,row).sourceAlternatives[1],uri=new URL(origin+'/pipetools/symbols/dxf/'+b.svg).href;
  let release;const hold=new Promise(resolve=>release=resolve);
  await page.route(uri,async route=>{await hold;await route.continue();},{times:1});
  try{
   const entered=page.waitForRequest(req=>req.url()===uri,{timeout:15000});await picker(page).selectOption(b.code);await entered;
   if(leaveModule){
    await page.locator('[data-module="Settings"]').click();
    await page.locator('[data-module="Settings"].active').waitFor();
   }else{
    const other=page.locator('#table-frame tr[data-row-id]').nth(1),otherId=await other.getAttribute('data-row-id');
    assert.notEqual(otherId,id);await other.click();await selected(page,otherId);
   }
   const response=page.waitForResponse(res=>res.url()===uri);release();await(await response).finished();await page.waitForTimeout(200);
   if(leaveModule){assert.equal(await page.locator('#pipespec-workspace').isVisible(),false);assert.notEqual((await readState(page)).profile,b.code);}
   else{assert.notEqual((await readState(page)).row,id);assert.notEqual((await readState(page)).profile,b.code);}
   evidence.push({case:leaveModule?'module supersession':'row supersession',row:id});
  }finally{release();}
 }finally{await ctx.close();}
}
export async function runProductionProfileReview(browser,origin,out){
 const evidence=[];
 const failures=[];
 for(const [name,run] of [
  ['startup',()=>startup(browser,origin,evidence)],
  ['overlapping profile requests',()=>faultScenario(browser,origin,evidence)],
  ['row supersession',()=>supersession(browser,origin,evidence,false)],
  ['module supersession',()=>supersession(browser,origin,evidence,true)],
  ['actual viewport profile matrix',()=>allProfiles(browser,origin,out,evidence)]]){
  try{await run();}catch(error){failures.push({name,error:String(error)});console.error(name,error);}
 }
 await writeFile(path.join(out,'R67-production-profile-review.json'),JSON.stringify({evidence,failures},null,2));
 assert.deepEqual(failures,[],'Actual production profile scenarios must all complete');
}

// Exercise recovery from an actual failing HTTP request; no synthetic geometry or application stubs.
export async function runRetryReview(browser,origin,out){
 const evidence=[],failures=[];
 for(const width of [320,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<=768}),page=await ctx.newPage();
  try{
   await load(page,origin);
   let id,row,a,b;
   if(width===320){
    const seed=rows.find(r=>r.subtype==='API6B_WN');
    assert.ok(seed);[a,b]=selectDxfSymbol(manifest,seed).sourceAlternatives;
    const url=new URL(origin+'/pipetools/symbols/dxf/'+a.svg).href;
    let blockInitial=true;
    await page.route(url,route=>blockInitial?route.abort('failed'):route.continue());
    const target=await chooseRow(page,'API6B_WN');id=await target.getAttribute('data-row-id');row=rows.find(r=>r.id===id);
    assert.ok(row,id);[a,b]=selectDxfSymbol(manifest,row).sourceAlternatives;
    await target.click();
    const retry=page.getByRole('button',{name:'Retry drawing',exact:true});
    await retry.waitFor();
    assert.equal(await page.locator(host+' svg[data-selected-row-id]').count(),0);
    assert.equal(await page.locator('[data-original-drawing-link]').isVisible(),false);
    blockInitial=false;await page.unroute(url);
    await hitTarget(retry);await retry.click();await assertProfile(page,origin,row,a.code);
    assert.equal(await retry.count(),0);
    evidence.push({case:'initial request recovered',width,row:id});
    await openMenu(page);
   }else{
    id=await selectType(page,'API6B_WN');row=rows.find(r=>r.id===id);
    [a,b]=selectDxfSymbol(manifest,row).sourceAlternatives;
   }
   const url=new URL(origin+'/pipetools/symbols/dxf/'+b.svg).href;
   await page.route(url,route=>route.abort('failed'),{times:1});
   await picker(page).selectOption(b.code);
   const retry=page.getByRole('button',{name:'Retry drawing',exact:true});
   await retry.waitFor();await assertProfile(page,origin,row,a.code);
   assert.equal(await picker(page).inputValue(),a.code);
   await closeMenu(page);
   await hitTarget(retry);await retry.focus();await retry.press('Enter');await assertProfile(page,origin,row,b.code);
   assert.equal(await retry.count(),0);
   await exportProfile(page,b.code,id);
   evidence.push({case:'alternative keyboard retry and consistent export',width,row:id,profile:b.code});
   await page.screenshot({path:path.join(out,'R68-drawing-retry-'+width+'.png')});
  }catch(error){failures.push({width,error:String(error)});await page.screenshot({path:path.join(out,'R71-retry-failure-'+width+'.png')}).catch(()=>{});}
  finally{await ctx.close();await writeFile(path.join(out,'R68-drawing-retry.json'),JSON.stringify({evidence,failures},null,2));}
 }
 assert.deepEqual(failures,[],'Actual retry scenarios must all complete');
}

// Actual packaged application: owner flange at four widths, existing 12px preference,
// whole-sheet zoom (not per-label resizing), then Fit restores the overview.
export async function runReadableDrawingReview(browser,origin,out){
 const evidence=[],failures=[],id='FLANGE|WN|NPS3|CL600|METRIC';
 for(const width of [320,390,768,1440]){
  const ctx=await browser.newContext({viewport:{width,height:900},hasTouch:width<=768}),page=await ctx.newPage();
  try{
   await load(page,origin);await chooseRow(page,'WN');
   const mobileHoriz=page.locator('#mobile-horiz-dial');
   if(await mobileHoriz.isVisible()){
    await page.locator('[data-mobile-stage-btn="drawing"]').click();
    await mobileHoriz.focus();await page.keyboard.press('Home');
    for(let i=0;i<10;i++){if(await mobileHoriz.getAttribute('data-active-value')==='600')break;await page.keyboard.press('ArrowRight');await page.waitForTimeout(40);}
    await page.waitForFunction(()=>document.querySelector('#mobile-horiz-dial')?.dataset.activeValue==='600');
    await page.locator('[data-mobile-stage-btn="rows"]').click();
   }else{
    const cls=page.locator('[data-group="classRating"][data-card="600"]:visible').first();
    await cls.click();
    await page.waitForFunction(()=>[...document.querySelectorAll('[data-group="classRating"][data-card="600"]')].some(n=>n.classList.contains('active')));
   }
   let target=page.locator('#table-frame tr[data-row-id='+JSON.stringify(id)+']');
   if(!await target.count()){const all=page.locator('[data-table-toggle="show-all"]');if(await all.isVisible())await all.click();}
   await hitTarget(target);await target.click();await selected(page,id);
   const panel=page.locator('#source-svg-panel');
   await openMenu(page);await panel.locator('[data-native-dimension-size]').selectOption('12');await closeMenu(page);
   await panel.locator('[data-detail-action="svg-fit"]').click();
   const snapshot=()=>panel.evaluate(async p=>{
    const {glyphScreenHeight}=await import(new URL('js/svg/nativeDimensionLayout.js',location.href).href);
    const svg=p.querySelector('[data-dxf-symbol-svg]');
    const nodes=[...svg.querySelectorAll('text[data-pipetools-source-backed="true"]')].filter(n=>getComputedStyle(n).display!=='none');
    const labels=nodes.map(n=>({text:n.textContent,path:n.dataset.pipetoolsFactPath,font:getComputedStyle(n).fontSize,family:getComputedStyle(n).fontFamily,weight:getComputedStyle(n).fontWeight,height:glyphScreenHeight(n),em:parseFloat(getComputedStyle(n).fontSize)*Math.hypot(n.getScreenCTM().c,n.getScreenCTM().d)}));
    return {scale:Number(p.dataset.svgScale),mode:p.dataset.svgViewMode,labels,viewBox:svg.getAttribute('viewBox'),geometry:[...svg.querySelectorAll('path,line,rect,circle,ellipse,polygon,polyline')].map(n=>[n.tagName,...['d','points','x','y','x1','y1','x2','y2','r','cx','cy','transform','display'].map(k=>n.getAttribute(k))]),weight:[...svg.querySelectorAll('[data-selected-drawing-weight]')].map(n=>n.textContent).join(' ').trim()};
   });
   const before=await snapshot();await openMenu(page);
   const action=panel.locator('[data-detail-action="svg-read-drawing"]');await hitTarget(action);await action.click();
   await page.waitForFunction(()=>document.querySelector('#source-svg-panel')?.dataset.svgViewMode==='manual');
   const read=await snapshot();
   await page.screenshot({path:path.join(out,'R81-WN3-read-drawing-'+width+'.png')});
   assert.ok(read.labels.length>=10);assert.equal(read.weight,'Weight: 10.5 kg');
   assert.ok(Math.min(...read.labels.map(l=>l.height))>=11.95,'minimum 12px glyph target '+width);
   assert.ok(Math.max(...read.labels.map(l=>l.em))-Math.min(...read.labels.map(l=>l.em))<.15,'one font size after zoom');
   const stable=s=>s.labels.map(({em,height,...l})=>l);
   assert.deepEqual(stable(read),stable(before),'zoom must not alter font settings or source values');
   assert.deepEqual(read.geometry,before.geometry);assert.equal(read.viewBox,before.viewBox);
   await panel.locator('[data-detail-action="svg-fit"]').click();const fit=await snapshot();
   assert.equal(fit.mode,'auto');assert.ok(Math.abs(fit.scale-before.scale)<.01);assert.deepEqual(fit.geometry,before.geometry);
   evidence.push({width,before:Math.min(...before.labels.map(l=>l.height)),read:Math.min(...read.labels.map(l=>l.height)),fit:Math.min(...fit.labels.map(l=>l.height)),scale:read.scale,weight:read.weight,labels:read.labels.length});
  }catch(error){failures.push({width,error:String(error)});console.error('R81_READ_DRAWING',width,error);await page.screenshot({path:path.join(out,'R81-WN3-read-failure-'+width+'.png')}).catch(()=>{});}
  finally{await ctx.close();await writeFile(path.join(out,'R81-read-drawing.json'),JSON.stringify({evidence,failures},null,2));}
 }
 console.log('R81_READ_DRAWING '+JSON.stringify({evidence,failures}));
 assert.deepEqual(failures,[],'Whole drawing readability and Fit recovery');
}
