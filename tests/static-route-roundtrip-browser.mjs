import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {supportExtremaCsv} from '../src/engine/frame/supportExtrema.js';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.static-route-browser');
await mkdir(work,{recursive:true});
const {server,port}=await startStaticServer();
const base='http://127.0.0.1:'+port+'/pipetools/index.html',report=[],errors=[];
const browser=await chromium.launch({headless:true});
const handoffs=[],extremaDeliveryFailures=[];
const L=6096,D=114.3,t=6.02,A=Math.PI*(D*D-(D-2*t)**2)/4,mass=A*L*7850e-9,tip='R-B-N1',anchor='R-B-N0';
// Export convention is pipe-on-support: F and M + r cross F.
const expected={BASE:[1000,-200,300,40000,-50000-L*300,60000-L*200],OPE:[1000,-200,300-mass*10,40000,-50000-L*300+L/2*mass*10,60000-L*200]};
const near=(a,b,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b)),label+': '+a+' != '+b);
const assertRows=(record,workspace,caseId)=>{
 assert.equal(record.schema,'piping-calculation-record/v1');assert.equal(record.workspace,workspace);assert.equal(record.sourceId,'R');assert.equal(record.selectedCaseId,caseId);
 assert.equal(record.signConvention.exportedWrench,'PIPE_ON_SUPPORT_OR_EQUIPMENT');assert.ok(record.geometry.nodes.some(n=>n.id===anchor));
 const rows=record.outputs.reactions.filter(r=>r.nodeId===anchor);
 for(const id of ['BASE','OPE']){const row=rows.find(r=>r.caseId===id);assert.ok(row,workspace+' '+id);[...row.forceN,...row.momentNmm].forEach((v,i)=>near(v,expected[id][i],workspace+'/'+id+'/'+i));}
 return rows.map(r=>({caseId:r.caseId,nodeId:r.nodeId,forceN:r.forceN,momentNmm:r.momentNmm}));
};
async function download(page,selector,name){
 const [d]=await Promise.all([page.waitForEvent('download',{timeout:20000}),page.locator(selector).click({timeout:12000})]);const dest=path.join(work,name);await d.saveAs(dest);return readFile(dest,'utf8');
}
async function openRecord(page,workspace,sourceId,revision){
 const selector='details[data-n3-section="engineering-record"]'+(workspace?'[data-record-workspace="'+workspace+'"]':'')+(sourceId?'[data-record-source="'+sourceId+'"]':'')+(revision!=null?'[data-record-revision="'+revision+'"]':'');
 const el=page.locator(selector);await el.waitFor({state:'visible',timeout:30000});
 if(!await el.evaluate(n=>n.open))await el.locator('summary').click();
 await el.locator('[data-engineering-export="json"]').waitFor({state:'visible'});return el;
}
async function extremaDelivery(page,record,label){
 const panel=await openRecord(page,record.workspace,record.sourceId,record.projectRevision),link=panel.locator('[data-engineering-export="support-extrema"]');await link.waitFor({state:'visible'});
 const witness=await link.evaluate(async el=>({href:el.getAttribute('href')?.split(':')[0],bytes:Number(el.dataset.exportBytes),fetchBytes:el.href.startsWith('blob:')?(await (await fetch(el.href)).blob()).size:0,download:el.download,connected:el.isConnected,visible:el.getClientRects().length>0}));assert.ok(witness.visible&&witness.bytes>0&&witness.bytes===witness.fetchBytes&&witness.download);
 await panel.locator('[data-extrema-text]').click();const text=await panel.locator('[data-extrema-copy-text]').inputValue(),expected=supportExtremaCsv(record.outputs.supportExtrema);assert.equal(text,expected.replace(/\r\n/g,'\n'));console.log('D25_EXTREMA_TEXT '+JSON.stringify({label,textBytes:Buffer.byteLength(text),recordsExact:true,newlineNormalization:'LF in textarea; CRLF in file',...witness}));
 try{await link.scrollIntoViewIfNeeded();const hit=await link.evaluate(el=>{const r=el.getBoundingClientRect(),n=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);const rect=x=>{const b=x.getBoundingClientRect();return {x:b.x,y:b.y,w:b.width,h:b.height};};const chain=[];for(let p=el;p;p=p.parentElement){const s=getComputedStyle(p);if(p.scrollHeight>p.clientHeight||s.position==='sticky'||s.position==='fixed')chain.push({tag:p.tagName,id:p.id,cls:String(p.className),rect:rect(p),overflow:s.overflowY,position:s.position,scrollTop:p.scrollTop,scrollHeight:p.scrollHeight,clientHeight:p.clientHeight});}return {receivesPointer:el===n||el.contains(n),interceptor:n?.closest('[data-n3-section]')?.dataset.n3Section??n?.tagName,link:rect(el),hit:n?{tag:n.tagName,id:n.id,cls:String(n.className),rect:rect(n),position:getComputedStyle(n).position,zIndex:getComputedStyle(n).zIndex}:null,viewport:{w:innerWidth,h:innerHeight},chain};});console.log('D28_EXTREMA_HIT '+JSON.stringify({label,...hit}));if(!hit.receivesPointer)await page.screenshot({path:path.join(work,label+'-extrema-intercepted.png')});assert.ok(hit.receivesPointer,JSON.stringify(hit));const downloaded=await download(page,'[data-engineering-export="support-extrema"]',label+'-extrema.csv');assert.equal(downloaded,expected);console.log('D25_EXTREMA_DOWNLOAD '+JSON.stringify({label,bytes:Buffer.byteLength(downloaded),status:'PASS'}));return downloaded;}catch(e){if(e.name!=='TimeoutError')throw e;extremaDeliveryFailures.push({label,error:e.message});console.error('D25_EXTREMA_DELIVERY_FAILURE '+JSON.stringify({label,error:e.message}));return text;}
}
async function handoffAndReview(page,before,label,viewport){
 const beforePanel=await openRecord(page,before.workspace,before.sourceId,before.projectRevision);await beforePanel.locator('[data-engineering-project-handoff]').click();
 await page.waitForFunction(old=>{const r=document.querySelector('[data-record-workspace="NETWORK_3D"]');return document.querySelector('#n3d-source')?.value==='editableRoute'&&r?.dataset.recordSource?.startsWith('P-')&&r.dataset.recordSource!==old&&r.dataset.recordRevision!=='';},before.sourceId,{timeout:30000});
 await openRecord(page,'NETWORK_3D');const captured=JSON.parse(await download(page,'[data-record-workspace="NETWORK_3D"] [data-engineering-export="json"]',label+'-handoff.json'));
 assert.ok(captured.projectRevision!=null);assert.equal(captured.selectedCaseId,before.selectedCaseId);
 const compare=(a,b)=>{assert.equal(a.length,b.length);for(const row of a){const x=b.find(v=>v.caseId===row.caseId&&v.nodeId===row.nodeId);assert.ok(x);[...x.forceN,...x.momentNmm].forEach((v,i)=>near(v,[...row.forceN,...row.momentNmm][i],label+' handoff '+i));}};
 compare(before.outputs.reactions,captured.outputs.reactions);
 for(const [module,selector,workspace] of [['Section Designer','[data-sd-center-tab="sharedProject"]','RACK_SHARED_PROJECT'],['2D Bundle Calc','[data-bundle-nav="project"]','BUNDLE_SHARED_PROJECT']]){
  await page.locator('[data-module="'+module+'"]').click();await page.locator(selector).click();await openRecord(page,workspace,captured.sourceId,captured.projectRevision);
  const reviewed=JSON.parse(await download(page,'[data-record-workspace="'+workspace+'"] [data-engineering-export="json"]',label+'-'+workspace+'.json'));assert.equal(reviewed.workspace,workspace);assert.equal(reviewed.sourceId,captured.sourceId);assert.equal(reviewed.projectRevision,captured.projectRevision);compare(captured.outputs.reactions,reviewed.outputs.reactions);
 }
 handoffs.push({source:before.workspace,viewport,project:captured.sourceId,revision:captured.projectRevision,status:'PASS'});console.log('E01 HANDOFF '+JSON.stringify(handoffs.at(-1)));
}
async function seed(page){
 await page.goto(base+'?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="Section Designer"]').waitFor({state:'attached',timeout:30000});
 await page.evaluate(async()=>{
  const {createInitialSectionDesignerState}=await import('/pipetools/js/sectionDesigner/state.js'),{createInitialBundleState}=await import('/pipetools/js/bundle/bundleState.js'),{saveSessionState}=await import('/pipetools/js/storage/hudStateStore.js'),{engineeringSnapshot}=await import('/pipetools/js/storage/engineeringSession.js');
  const sd=createInitialSectionDesignerState('default'),line={...sd.lines[0],id:'R',sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,material:'Custom grade',modulusPsi:200000/.006894757293168,expansionInPer100ft:1.2,allowFamilyScreening:false,densityKgM3:7850,fluidDensityKgM3:0,insulationThk:0,loopOverrides:{W_ft:4,H_ft:0}};
  sd.lines=[line];sd.selectedLineId='R';sd.ui={...sd.ui,centerTab:'structural3d'};sd.structuralSettings={...sd.structuralSettings,numTiers:1};
  sd.globalSettings={...sd.globalSettings,anchorDistanceFt:20,bays:[{id:'B',spanFt:20,supportStationsFt:[],startPreset:'ANCHOR',endPreset:'FREE'}],frameSettings:{modulusMPa:200000,shearModulusMPa:80000,thermalEnabled:false,accelerationMmS2:[0,0,0],nodeOverrides:{'R-B-N1':{loads:{x:1000,y:-200,z:300,rx:40000,ry:-50000,rz:60000}}}},rackCases:[{id:'OPE',category:'OPERATING',settings:{thermalEnabled:true,thermalStrain:.001,accelerationMmS2:[0,0,-10000]}}],rackRanges:[]};
  const bundleState=createInitialBundleState({bundleUnits:'SI'});bundleState.activeSubTab='screening2d';bundleState.screening2d={...bundleState.screening2d,mode:'RACK_LINKED_STATIC',rackCaseId:'OPE'};
  const network3d={sourceMode:'sectionLine',sourceRackCaseId:'OPE',rackInputMode:'linked',solverId:'piping-load-cases',executionMode:'foreground'};
  saveSessionState({activeModule:'Section Designer',component:'PIPE',engineering:engineeringSnapshot({sectionDesigner:sd,bundleState,network3d})});
 });
 await page.goto(base);
}
try{
 for(const viewport of [{width:1440,height:1000},{width:412,height:915}]){
  const ctx=await browser.newContext({viewport,acceptDownloads:true,isMobile:viewport.width<500,hasTouch:viewport.width<500,deviceScaleFactor:1});
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push({width:viewport.width,message:e.message}));
  try{
   await seed(page);
   for(const route of [{module:'Section Designer',workspace:'PIPE_RACK',caseId:'BASE'},{module:'3D Stress & Network',workspace:'NETWORK_3D',caseId:'OPE'},{module:'2D Bundle Calc',workspace:'LINKED_SIMPLIFIED',caseId:'OPE'}]){
    const label=route.workspace+'-'+viewport.width;
    await page.locator('[data-module="'+route.module+'"]').click();
    if(route.workspace==='PIPE_RACK')await page.locator('[data-sd-center-tab="structural3d"]').click();
    if(route.workspace==='NETWORK_3D'){await page.locator('#n3d-source').waitFor();await page.locator('#n3d-source').selectOption('sectionLine');await page.locator('#n3d-rack-case').selectOption('OPE');await page.locator('#n3d-solver').selectOption('piping-load-cases');}
    if(route.workspace==='LINKED_SIMPLIFIED'){await page.locator('[data-bundle-nav="screening2d"]').click();await page.locator('[data-scr-field="mode"]').selectOption('RACK_LINKED_STATIC');await page.locator('[data-scr-field="rackCaseId"]').selectOption('OPE');}
    let panel=await openRecord(page,route.workspace);
    const before=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'.json')),rows=assertRows(before,route.workspace,route.caseId);
    const extremes=before.outputs.supportExtrema.find(g=>g.id===anchor);assert.ok(extremes);near(extremes.axes.Fz.min.value,expected.OPE[2],label+' minimum');near(extremes.axes.Fz.max.value,expected.BASE[2],label+' maximum');
    const massPanel=page.locator('[data-n3-section="mass-schedule"]');if(!await massPanel.evaluate(n=>n.open))await massPanel.locator('summary').click();await massPanel.locator('[data-mass-case]').selectOption('OPE');const massCsv=await download(page,'[data-engineering-export="mass-schedule"]',label+'-mass.csv');assert.match(massCsv,/Developed length mm/);near(before.outputs.massCases.OPE.deltaKg,0,label+' mass audit');near(before.outputs.massCases.OPE.knownMassKg,mass,label+' operating mass');
    const ext=await extremaDelivery(page,before,label);assert.match(ext,/Simultaneous|Fx N/);
    const stations=page.locator('[data-n3-section="station-results"]');if(!await stations.evaluate(n=>n.open))await stations.locator(':scope > summary').click();await stations.locator('[data-station-case]').selectOption('OPE');await stations.locator('[data-station-quantity]').selectOption('bendingYNmm');await stations.locator('[data-station-chart] svg').waitFor({state:'visible'});assert.ok(before.outputs.stationCases.OPE.members.length);
    const csv=await download(page,'[data-engineering-export="csv"]',label+'.csv');assert.match(csv,/"BASE","R-B-N0"/);assert.match(csv,/"OPE","R-B-N0"/);
    for(const row of rows){const line=csv.split(/\r?\n/).find(l=>l.startsWith('"'+row.caseId+'","'+anchor+'"'));assert.ok(line);const cells=line.split(',');[...row.forceN,...row.momentNmm].forEach((v,i)=>near(Number(cells[6+i]),v,label+' CSV '+i));}
    await panel.locator('[data-engineering-archive="save"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-engineering-history]')?.textContent.startsWith('Saved '));
    const id=(await panel.locator('[data-engineering-history]').textContent()).slice(6);
    await page.reload();panel=await openRecord(page);
    const after=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'-reload.json'));assert.deepEqual(assertRows(after,route.workspace,route.caseId),rows);
    await panel.locator('[data-engineering-archive="list"]').click();
    const history=panel.locator('[data-engineering-history] button');await history.first().waitFor({state:'visible'});
    const saved=JSON.parse(await download(page,'[data-engineering-history] button',label+'-archive.json'));assert.equal(saved.id,id);assert.deepEqual(saved.outputs.reactions,before.outputs.reactions);assert.deepEqual(saved.geometry,before.geometry);
    await page.screenshot({path:path.join(work,label+'.png')});
    if(route.workspace==='NETWORK_3D'){
     await page.locator('#n3d-execution').selectOption('worker');await page.waitForFunction(()=>{const x=document.querySelector('[data-static-execution]');return x?.dataset.staticExecution==='worker'&&x.dataset.staticPending==='false'&&document.querySelector('[data-engineering-export="json"]');},null,{timeout:30000});
     panel=await openRecord(page);const worker=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'-worker.json'));assert.deepEqual(worker.outputs.reactions,after.outputs.reactions);
     await page.locator('#n3d-execution').selectOption('foreground');
     const portable=page.locator('details[data-n3-section="portable-project"]');if(!await portable.evaluate(n=>n.open))await portable.locator('summary').click();
     await portable.locator('[data-portable-capture]').click();await page.locator('[data-portable-save]').waitFor({state:'visible'});
     const json=portable.locator('[data-portable-cases]');await json.waitFor({state:'visible'});const originalSpec=JSON.parse(await json.inputValue()),copy=originalSpec.cases.find(c=>c.id==='OPE');assert.ok(copy);await json.fill(JSON.stringify({...originalSpec,cases:[...originalSpec.cases,{...copy,id:'R04_TEMP'}]}));await json.press('Tab');await portable.locator('[data-portable-remove-case="R04_TEMP"]').waitFor({state:'visible'});await portable.locator('[data-portable-remove-case="R04_TEMP"]').click();await portable.locator('[data-portable-remove-case="R04_TEMP"]').waitFor({state:'detached'});assert.deepEqual(JSON.parse(await json.inputValue()),originalSpec);console.log('R04_M3_CAPTURE_CASE_LIFECYCLE '+viewport.width+' PASS add/remove exact copied case');
     const projectFile=path.join(work,label+'-project.json');await download(page,'[data-portable-save]',path.basename(projectFile));await page.locator('[data-portable-file]').setInputFiles(projectFile);
     await page.locator('[data-portable-save]').waitFor({state:'visible'});await page.waitForFunction(()=>document.querySelector('#n3d-source')?.value==='editableRoute');await openRecord(page);
     const reopened=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'-portable-reopen.json'));assert.deepEqual(reopened.outputs.reactions,after.outputs.reactions);assert.ok(reopened.projectRevision!=null);assert.equal(reopened.selectedCaseId,'OPE');
     const casesPanel=page.locator('details[data-n3-section="cases"]');await casesPanel.waitFor({state:'attached'});{await casesPanel.evaluate(el=>el.open=true);const equipment=casesPanel.locator('[data-network-nozzle-definitions]');await equipment.evaluate(el=>el.open=true);const defs=equipment.locator('[data-network-nozzles]'),prior=JSON.parse(await defs.inputValue()),nozzle={id:'R04_BROWSER',nodeId:anchor,pointMm:[0,0,0],combinations:[]};await defs.fill(JSON.stringify([...prior,nozzle]));await equipment.locator('[data-network-nozzles-apply]').click();const form=casesPanel.locator('[data-native-recipe="combination"]');for(const family of ['SINGLE','SUM','DIFFERENCE','WEIGHTED']){await casesPanel.evaluate(el=>el.open=true);await form.evaluate(el=>el.open=true);await form.locator('[data-recipe-field="nozzleId"]').selectOption(nozzle.id);await form.locator('[data-recipe-field="id"]').fill(family);await form.locator('[data-recipe-field="family"]').selectOption(family);await form.locator('[data-recipe-field="from"]').selectOption('BASE');if(family!=='SINGLE')await form.locator('[data-recipe-field="to"]').selectOption('OPE');if(family==='WEIGHTED'){await form.locator('[data-recipe-field="factorA"]').fill('-2');await form.locator('[data-recipe-field="factorB"]').fill('.5');}await form.locator('[data-recipe-apply]').click();await form.locator('[data-recipe-remove-combination="'+family+'"]').waitFor({state:'attached'});}await casesPanel.evaluate(el=>el.open=true);await form.evaluate(el=>el.open=true);const edit=form.locator('p').filter({has:page.locator('[data-recipe-remove-combination="DIFFERENCE"][data-recipe-nozzle="R04_BROWSER"]')}).locator('[data-recipe-edit-combination]');await edit.click();assert.equal(await form.locator('[data-recipe-field="operation"]').inputValue(),'REPLACE');assert.equal(await form.locator('[data-recipe-field="family"]').inputValue(),'DIFFERENCE');await form.locator('[data-recipe-field="from"]').selectOption('OPE');await form.locator('[data-recipe-field="to"]').selectOption('BASE');await form.locator('[data-recipe-apply]').click();await casesPanel.evaluate(el=>el.open=true);await equipment.evaluate(el=>el.open=true);const savedDefs=JSON.parse(await defs.inputValue()),d=savedDefs.find(x=>x.id===nozzle.id);assert.equal(d.combinations.length,4);assert.deepEqual(d.combinations.find(x=>x.id==='DIFFERENCE').terms,[{caseId:'OPE',factor:1},{caseId:'BASE',factor:-1}]);const signedFile=path.join(work,label+'-signed-project.json');await portable.evaluate(el=>el.open=true);const signed=JSON.parse(await download(page,'[data-portable-save]',path.basename(signedFile)));assert.deepEqual(signed.settings.candidateNetwork.frameSettings.nozzleDefinitions,savedDefs);await page.locator('[data-portable-file]').setInputFiles(signedFile);await page.waitForFunction(()=>document.querySelector('#n3d-source')?.value==='editableRoute');await casesPanel.evaluate(el=>el.open=true);await equipment.evaluate(el=>el.open=true);assert.deepEqual(JSON.parse(await defs.inputValue()),savedDefs);console.log('R04_M8_SIGNED_UI '+viewport.width+' PASS four families replacement export/reopen');await portable.evaluate(el=>el.open=true);const allowance=portable.locator('[data-captured-allowable="OPE"]'),applyAllowance=portable.locator('[data-captured-allowable-apply="OPE"]'),priorAllowance=originalSpec.cases.find(c=>c.id==='OPE').allowableMPa;await allowance.fill('-1');await applyAllowance.click();assert.match(await portable.locator('[data-captured-allowable-status="OPE"]').textContent(),/positive/);assert.equal(await allowance.inputValue(),'-1');await allowance.fill('35');await applyAllowance.click();await portable.evaluate(el=>el.open=true);assert.equal(JSON.parse(await json.inputValue()).cases.find(c=>c.id==='OPE').allowableMPa,35);const allowanceFile=path.join(work,label+'-allowance-project.json'),allowanceExport=JSON.parse(await download(page,'[data-portable-save]',path.basename(allowanceFile)));assert.equal(allowanceExport.settings.candidateNetwork.projectCaseSpec.cases.find(c=>c.id==='OPE').allowableMPa,35);await page.locator('[data-portable-file]').setInputFiles(allowanceFile);await page.waitForFunction(()=>document.querySelector('#n3d-source')?.value==='editableRoute');await portable.evaluate(el=>el.open=true);assert.equal(await allowance.inputValue(),'35');await allowance.fill(priorAllowance==null?'':String(priorAllowance));await applyAllowance.click();await portable.evaluate(el=>el.open=true);assert.deepEqual(JSON.parse(await json.inputValue()),originalSpec);console.log('R04_M10_ALLOWABLE_UI '+viewport.width+' PASS invalid retained, edit, export, reopen, restore');const rangeId='R04_BROWSER_RANGE',rangeSpec={...originalSpec,ranges:[...(originalSpec.ranges??[]),{id:rangeId,from:'BASE',to:'OPE'}]};await json.fill(JSON.stringify(rangeSpec));await json.press('Tab');const rf=portable.locator('[data-captured-range-from="'+rangeId+'"]'),rt=portable.locator('[data-captured-range-to="'+rangeId+'"]'),ra=portable.locator('[data-captured-range-allowable="'+rangeId+'"]');await rf.waitFor({state:'visible'});await rf.selectOption('OPE');await rt.selectOption('BASE');await portable.locator('[data-captured-range-endpoints="'+rangeId+'"]').click();await portable.evaluate(el=>el.open=true);await ra.fill('15');await portable.locator('[data-captured-range-apply="'+rangeId+'"]').click();await portable.evaluate(el=>el.open=true);const rangeFile=path.join(work,label+'-range-project.json'),rangeExport=JSON.parse(await download(page,'[data-portable-save]',path.basename(rangeFile)));assert.deepEqual(rangeExport.settings.candidateNetwork.projectCaseSpec.ranges.find(r=>r.id===rangeId),{id:rangeId,from:'OPE',to:'BASE',allowableMPa:15});await page.locator('[data-portable-file]').setInputFiles(rangeFile);await page.waitForFunction(()=>document.querySelector('#n3d-source')?.value==='editableRoute');await portable.evaluate(el=>el.open=true);assert.equal(await rf.inputValue(),'OPE');assert.equal(await rt.inputValue(),'BASE');assert.equal(await ra.inputValue(),'15');await ra.fill('');await portable.locator('[data-captured-range-apply="'+rangeId+'"]').click();await portable.evaluate(el=>el.open=true);assert.equal(JSON.parse(await json.inputValue()).ranges.find(r=>r.id===rangeId).allowableMPa,undefined);await json.fill(JSON.stringify(originalSpec));await json.press('Tab');console.log('R04_M12_RANGE_UI '+viewport.width+' PASS endpoints, allowance, export/reopen, clear, restore');await casesPanel.evaluate(el=>el.open=true);await equipment.evaluate(el=>el.open=true);await defs.fill(JSON.stringify(prior));await equipment.locator('[data-network-nozzles-apply]').click();}
     // Return to linked rack before later workspace interactions.
     await page.locator('#n3d-source').selectOption('sectionLine');
    }
    report.push({route:route.workspace,viewport:viewport.width,archiveId:id,rows,worker:route.workspace==='NETWORK_3D',status:'PASS'});
    console.log('C2 ROUTE '+JSON.stringify(report.at(-1)));
   }
   // Actual standalone route, downloads and history on both viewports.
   await page.locator('[data-module="2D Bundle Calc"]').click();await page.locator('[data-bundle-nav="simp"]').click();
   const panel=await openRecord(page,'STANDALONE_SIMPLIFIED'),label='STANDALONE_SIMPLIFIED-'+viewport.width;
   const before=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'.json'));
   const massPanel=page.locator('[data-n3-section="mass-schedule"]');if(!await massPanel.evaluate(n=>n.open))await massPanel.locator('summary').click();const massCsv=await download(page,'[data-engineering-export="mass-schedule"]',label+'-mass.csv');assert.match(massCsv,/"THERMAL"/);near(before.outputs.massCases.THERMAL.deltaKg,0,label+' mass audit');
   const extrema=await extremaDelivery(page,before,label);assert.match(extrema,/"THERMAL"/);const stationPanel=page.locator('[data-n3-section="station-results"]');if(!await stationPanel.evaluate(n=>n.open))await stationPanel.locator(':scope > summary').click();await stationPanel.locator('[data-station-quantity]').selectOption('axialN');await stationPanel.locator('[data-station-chart] svg').waitFor({state:'visible'});
   assert.equal(before.workspace,'STANDALONE_SIMPLIFIED');assert.equal(before.selectedCaseId,'THERMAL');assert.ok(before.geometry.segments.length);assert.ok(before.outputs.reactions.length);
   for(const row of before.outputs.reactions){const reaction=before.result.results.nodeResults[row.nodeId].reaction;[...row.forceN,...row.momentNmm].forEach((v,i)=>near(v,-reaction[i],label+' signed '+i));}
   const csv=await download(page,'[data-engineering-export="csv"]',label+'.csv');assert.match(csv,/"THERMAL"/);
   await panel.locator('[data-engineering-archive="save"]').click();await page.waitForFunction(()=>document.querySelector('[data-engineering-history]')?.textContent.startsWith('Saved '));
   const id=(await panel.locator('[data-engineering-history]').textContent()).slice(6);await page.reload();const reloaded=await openRecord(page);
   const after=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'-reload.json'));assert.deepEqual(after.outputs.reactions,before.outputs.reactions);
   await reloaded.locator('[data-engineering-archive="list"]').click();await reloaded.locator('[data-engineering-history] button').first().waitFor({state:'visible'});
   const saved=JSON.parse(await download(page,'[data-engineering-history] button',label+'-archive.json'));assert.equal(saved.id,id);assert.deepEqual(saved.outputs.reactions,before.outputs.reactions);
   report.push({route:'STANDALONE_SIMPLIFIED',viewport:viewport.width,archiveId:id,rows:before.outputs.reactions,status:'PASS'});
   console.log('D3 ROUTE '+JSON.stringify(report.at(-1)));
   // All four source routes use the actual handoff button; shared review uses the same revision.
   await handoffAndReview(page,before,label,viewport.width);
   for(const route of [{module:'Section Designer',workspace:'PIPE_RACK',caseId:'BASE'},{module:'3D Stress & Network',workspace:'NETWORK_3D',caseId:'OPE'},{module:'2D Bundle Calc',workspace:'LINKED_SIMPLIFIED',caseId:'OPE'}]){
    await page.locator('[data-module="'+route.module+'"]').click();
    if(route.workspace==='PIPE_RACK')await page.locator('[data-sd-center-tab="structural3d"]').click();
    if(route.workspace==='NETWORK_3D'){await page.locator('#n3d-source').selectOption('sectionLine');await page.locator('#n3d-rack-case').selectOption('OPE');await page.locator('#n3d-solver').selectOption('piping-load-cases');}
    if(route.workspace==='LINKED_SIMPLIFIED'){await page.locator('[data-bundle-nav="screening2d"]').click();await page.locator('[data-scr-field="mode"]').selectOption('RACK_LINKED_STATIC');await page.locator('[data-scr-field="rackCaseId"]').selectOption('OPE');}
    await openRecord(page,route.workspace);const label=route.workspace+'-'+viewport.width,source=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'-source.json'));assertRows(source,route.workspace,route.caseId);await handoffAndReview(page,source,label,viewport.width);
   }
   // Exercise real browser quota, not an emulated localStorage exception.
   const recovery=await page.evaluate(async()=>{const {persistEngineeringSession}=await import('/pipetools/js/storage/sessionRestore.js'),{loadRecoverySession}=await import('/pipetools/js/storage/sessionRecovery.js');const text='x'.repeat(6*1024*1024);const state={activeModule:'2D Bundle Calc',network3d:{largeEngineeringInput:text}};const statuses=[];const saved=await persistEngineeringSession(state,{filters:{component:'PIPE'}},s=>statuses.push({persisted:s.persisted,pending:s.pending,medium:s.medium}));const stored=await loadRecoverySession();return {medium:saved.medium,persisted:saved.persisted,bytes:stored?.engineering?.network3d?.largeEngineeringInput?.length,statuses};});
   assert.equal(recovery.medium,'IndexedDB');assert.equal(recovery.persisted,true);assert.equal(recovery.bytes,6*1024*1024);console.log('D3 QUOTA '+JSON.stringify(recovery));
   // Reload the actual app: the restored overflow input must survive its next autosave.
   await page.reload();await page.locator('[data-module="2D Bundle Calc"]').waitFor({state:'attached'});
   await page.locator('[data-module="2D Bundle Calc"]').click();
   await page.waitForFunction(async()=>{const {loadRecoverySession}=await import('/pipetools/js/storage/sessionRecovery.js');const v=await loadRecoverySession();return v?.engineering?.network3d?.largeEngineeringInput?.length===6*1024*1024&&document.querySelector('#engineering-session-status')?.textContent.includes('Session saved in browser recovery storage');},null,{timeout:30000});
   console.log('D3 QUOTA RELOAD '+JSON.stringify({viewport:viewport.width,bytes:6*1024*1024,status:'PASS'}));
  }finally{await ctx.close();}
 }
 for(const viewport of [{width:390,height:844},{width:768,height:1024},{width:1024,height:768}]){
  const ctx=await browser.newContext({viewport,acceptDownloads:true,isMobile:viewport.width<500,hasTouch:viewport.width<500,deviceScaleFactor:1});
  try{const page=await ctx.newPage();await seed(page);await page.locator('[data-module="2D Bundle Calc"]').click();await page.locator('[data-bundle-nav="simp"]').click();await openRecord(page,'STANDALONE_SIMPLIFIED');const label='STANDALONE_SIMPLIFIED-'+viewport.width;const before=JSON.parse(await download(page,'[data-engineering-export="json"]',label+'.json'));const massPanel=page.locator('[data-n3-section="mass-schedule"]');if(!await massPanel.evaluate(n=>n.open))await massPanel.locator('summary').click();await download(page,'[data-engineering-export="mass-schedule"]',label+'-mass.csv');await extremaDelivery(page,before,label);await page.screenshot({path:path.join(work,label+'-extrema.png')});}finally{await ctx.close();}
 }
 assert.equal(report.length,8);assert.equal(handoffs.length,8);assert.deepEqual(errors,[]);assert.deepEqual(extremaDeliveryFailures,[],'Browser download failed for listed extrema records; exact visible CSV fallback was checked separately.');
}finally{
 await writeFile(path.join(work,'static-route-roundtrip.json'),JSON.stringify({report,handoffs,errors,extremaDeliveryFailures},null,2));await browser.close();await new Promise(resolve=>server.close(resolve));
}
