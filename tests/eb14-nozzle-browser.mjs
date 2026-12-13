import {readNozzleDeclaredInputs} from './eb14-declared-inputs.mjs';
import {prepareProjectImport,awaitPhysicalProject,capturePhysicalInputs,calculatePhysicalBenchmark} from './benchmark-physical-workspace.mjs';
import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {nozzleCases,nozzleComparison} from './fixtures/eb14-nozzle-reference.mjs';
import {inspectRecordTable} from './eb13-record-capture.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const dir=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.eb14-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),all=[];
const near=(actual,expected,tol)=>Number.isFinite(actual)&&Math.abs(actual-expected)<=Math.max(tol,Math.abs(expected)*1e-7);
const nums=s=>String(s??'').split(' / ').map(x=>x.trim()===''?NaN:Number(x));
function compareDom(b,tab,info){
 const h=b.hand,rows=[],add=(key,expected,actual,tol=1e-7)=>rows.push({key,expected,actual:Number.isFinite(actual)?actual:null,passed:near(actual,expected,tol)}),vec=(key,expected,actual,tol)=>expected.forEach((v,i)=>add(key+'/'+i,v,actual[i],tol));
 if(tab==='calc-junction'){const r=info.rows.find(x=>x[1]==='NZ');if(!r)throw Error('NZ missing');vec('local DOF',h.jointLocalMotion,nums(r[2]));vec('local wrench',h.jointLocalWrench,nums(r[3]),1e-5);add('energy',h.jointEnergyNmm,Number(r[4]));add('signed hotspot',h.hotspotMPa,Number(r[5]));if(r[6]!=='H')throw Error('Governing hotspot identity mismatch');}
 if(tab==='frame-motion')for(const [id,expected] of [['J',h.jointGlobal],['B',h.tipMotion]]){const r=info.rows.find(x=>x[1]===id);if(!r)throw Error(id+' missing');vec(id,expected,[...nums(r[2]),...nums(r[3])]);}
 if(tab==='frame-reactions')for(const [id,expected] of [['A',h.rootReaction],['B',h.endReaction]]){const r=info.rows.find(x=>x[1]===id);if(!r)throw Error(id+' missing');vec(id,expected,[...nums(r[3]),...nums(r[4])],1e-5);}
 if(tab==='equipment')for(const id of ['ANCHOR','PORT']){const r=info.rows.find(x=>x[0]===id&&x[1]==='BENCH');if(!r)throw Error(id+' missing');vec(id+' global',h.nozzleGlobal,[...nums(r[2]),...nums(r[3])],.00051);vec(id+' local',h.nozzleLocal,[...nums(r[4]),...nums(r[5])],.00051);add(id+' ratio',h.ratio,Number(r[6]),.00051);}
 return rows;
}
try{
 const ctx=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await ctx.newPage();await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();
 const open=async loc=>{await loc.waitFor({state:'attached'});await loc.evaluate(el=>el.open=true);};
 for(const method of ['piping-load-cases','physical-flexibility-cases'])for(const b of nozzleCases){
  const id=b.id+'-'+(method==='piping-load-cases'?'NATIVE':'FORCE'),ev={id,method,sha:process.env.GITHUB_SHA??'local',rows:[],dom:[],captures:[]};
  const shot=async(key,loc)=>{try{await loc.waitFor({state:'visible',timeout:12000});await loc.scrollIntoViewIfNeeded();await loc.evaluate(async el=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});const file=id+'-'+key+'.png';await loc.screenshot({path:path.join(dir,file),timeout:12000});ev.captures.push({key,file});}catch(e){ev.captures.push({key,error:e.message});}};
  const exportResult=async(panel,suffix)=>{const pending=page.waitForEvent('download',{timeout:30000});await panel.locator('[data-engineering-export="json"]').click();const d=await pending,p=path.join(dir,id+suffix+'-actual.json');await d.saveAs(p);return JSON.parse(await readFile(p,'utf8'));};
  const awaitSolve=async()=>page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false','Independent '+id,{timeout:90000});
  try{
   await prepareProjectImport(page);const project=benchmarkProject({...b,id});project.settings.candidateNetwork.solverId=method;await writeFile(path.join(dir,id+'-project.engineering.json'),JSON.stringify(project,null,2));await page.locator('[data-portable-file]').setInputFiles({name:id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});const isPhysical=method==='physical-flexibility-cases';if(isPhysical){await awaitPhysicalProject(page,'Independent '+id);await capturePhysicalInputs(page,b,shot,open,{nozzle:true});ev.inputRows=await readNozzleDeclaredInputs(page,b,open,true);await calculatePhysicalBenchmark(page);}else{await awaitSolve();ev.inputRows=await readNozzleDeclaredInputs(page,b,open,false);}
   const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);const actual=await exportResult(panel,'');if(actual.sourceId!==project.id||actual.selectedCaseId!=='BENCH')throw Error('Source/case identity mismatch');const frame=actual.result.results.cases.BENCH.frame,physical=frame.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D';if(physical!==(method==='physical-flexibility-cases'))throw Error('Achieved method mismatch '+frame.methodId);ev.rows=nozzleComparison(b,actual.result);ev.achievedMethod=frame.methodId;
   if(!isPhysical){await shot('geometry',page.locator('#n3d-svg'));const route=page.locator('[data-n3-section="route-editor"]');await open(route);await shot('nodes',route.locator('table').first());await shot('members',route.locator('table').nth(1));
   const adv=page.locator('[data-n3-section="advanced"]');await open(adv);await shot('declared-junction',adv.locator('[data-n3-imported-junction="NZ"]'));
   const cases=page.locator('[data-n3-section="cases"]');await open(cases);await shot('case-input',cases.locator('[data-n3-captured-case-basis]'));await shot('nodal-input',cases.locator('[data-n3-declared-nodal-actions]'));const noz=cases.locator('[data-network-nozzle-definitions]');await open(noz);await shot('nozzle-input',noz.locator('[data-network-nozzles]'));}
   await open(panel);
   for(const tab of [physical?'calc-force-section':'calc-section','calc-junction','frame-motion','frame-reactions','equipment']){
    try{const info=await inspectRecordTable(page,panel,tab,'BENCH');(ev.domTables??={})[tab]=info;ev.dom.push(...compareDom(b,tab,info));await shot(tab,panel.locator('[data-record-rows]'));}catch(e){ev.captures.push({key:tab,error:e.message});}
   }
   if(b.id==='EB14-COUPLED-D1'){try{await prepareProjectImport(page);await open(page.locator('[data-n3-section="portable-project"]'));const save=page.locator('[data-portable-save]');await save.waitFor({state:'visible'});const pending=page.waitForEvent('download',{timeout:30000});await save.click();const dl=await pending,file=path.join(dir,id+'-saved.engineering.json');await dl.saveAs(file);await page.locator('[data-portable-file]').setInputFiles(file);if(isPhysical){await awaitPhysicalProject(page,'Independent '+id);await calculatePhysicalBenchmark(page);}else await awaitSolve();await open(panel);const reopened=await exportResult(panel,'-reopened');ev.reopen={sourceId:reopened.sourceId,caseId:reopened.selectedCaseId,method:reopened.result.results.cases.BENCH.frame.methodId,rows:nozzleComparison(b,reopened.result)};}catch(e){ev.reopen={error:e.message};}}
  }catch(e){ev.error=e.message;}
  all.push(ev);await writeFile(path.join(dir,'EB14-browser-evidence.json'),JSON.stringify(all,null,2));console.log('EB14_BROWSER '+JSON.stringify({id,method:ev.achievedMethod,matched:ev.rows.filter(x=>x.passed).length,total:ev.rows.length,domMatched:ev.dom.filter(x=>x.passed).length,domTotal:ev.dom.length,inputMatched:ev.inputRows?.filter(x=>x.passed).length,inputTotal:ev.inputRows?.length,missing:ev.captures.filter(x=>x.error),reopen:ev.reopen?{matched:ev.reopen.rows?.filter(x=>x.passed).length,total:ev.reopen.rows?.length,error:ev.reopen.error}:undefined,error:ev.error}));
 }
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
