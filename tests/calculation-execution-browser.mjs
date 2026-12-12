import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import assert from 'node:assert/strict';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
const work=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.execution-browser');
await mkdir(work,{recursive:true});const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');
 const evidence=await page.evaluate(async()=>{
  const {workspaceCalculations:c}=await import('/pipetools/js/common/workspaceExecution.js');
  const {immutableCatalogSnapshot}=await import('/pipetools/js/network3d/solveCache.js');
  const method='physical-flexibility-cases',records=[],races=[],lifecycle=[],owners={foreground:{},worker:{},auto:{}},rows=immutableCatalogSnapshot([]);
  const check=(v,msg)=>{if(!v)throw Error(msg);};
  function input(n,k,scale=1){const nodes=Array.from({length:n+1},(_,i)=>({id:'N'+i,x:i*100,y:0,z:0,restraint:i===0?'ANCHOR':'FREE'})),segments=Array.from({length:n},(_,i)=>({id:'P'+i,startNodeId:'N'+i,endNodeId:'N'+(i+1),type:'PIPE',diameter:100,thickness:5,material:'Explicit',meta:{massKg:0}}));return {geometry:{unit:'mm',nodes,segments},baseSettings:{modulusMPa:200000,shearModulusMPa:80000,poisson:.25,thermalEnabled:false,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0]},cases:Array.from({length:k},(_,i)=>({id:'C'+i,category:'OPERATING',settings:{nodeOverrides:{['N'+n]:{loads:{x:1000*(i+1)*scale}}}}}))};}
  async function solve(owner,p,mode,source=rows){let notify;const done=new Promise(r=>notify=r),start=performance.now();let run=c.run(owner,method,p,source,notify,{mode});const startedFresh=run.pending&&!run.reused;if(run.pending){await done;run=c.run(owner,method,p,source,notify,{mode});}check(run.result?.results?.cases?.C0?.frame?.results?.nodeResults,'Actual solved results absent: '+run.warning);return {...run,startedFresh,observedWallMs:performance.now()-start};}
  const signed=(run,n,k)=>Array.from({length:k},(_,i)=>{const q=run.result.results.cases['C'+i].frame.results.nodeResults;return [...q.N0.reaction,...q['N'+n].displacement,...q['N'+n].rotation];});
  for(const n of [10,100,500,1000])for(const k of [1,3,10]){
   const p=input(n,k);let ref;
   for(const mode of ['foreground','worker','auto']){
    const a=await solve(owners[mode],p,mode),vectors=signed(a,n,k);
    if(mode==='foreground')ref=vectors;else check(JSON.stringify(ref)===JSON.stringify(vectors),'Execution changed signed results '+n+'/'+k+'/'+mode);
    for(let i=0;i<k;i++)check(Math.abs(vectors[i][0]+1000*(i+1))<1e-5,'Independent axial reaction');
    records.push({members:n,cases:k,requested:mode,actual:a.execution,kernelMs:a.elapsedMs,wallMs:a.observedWallMs,estimatedMs:a.plan.estimatedMs,worker:a.worker});
   }
  }
  for(const owner of Object.values(owners))c.dispose(owner);
  const o={},other={},p1=input(10,1),p2=input(10,1,2),p3=input(10,1,3);
  try{
   const a=await solve(o,p1,'worker'),again=await solve(o,p1,'worker');check(again.reused&&again.worker.workerStarts===1,'same revision reuse');races.push('same-revision reuse');
   const b=await solve(o,p2,'worker');check(b.worker.workerStarts===1&&b.worker.catalogTransfers===1&&Math.abs(signed(b,10,1)[0][0]+2000)<1e-6,'idle worker/catalog reuse');races.push('idle worker and catalog reuse');
   c.run(o,method,input(1000,3),rows,()=>{},{mode:'worker'});const latest=await solve(o,p3,'worker');check(latest.worker.cancellations===1&&Math.abs(signed(latest,10,1)[0][0]+3000)<1e-6,'supersession');races.push('superseded in-flight revision');
   c.run(o,method,input(1000,10),rows,()=>{},{mode:'worker'});c.cancelPending(o);check(!c.diagnostics(o).pending&&!c.diagnostics(o).workerAlive,'cancel termination');const restored=await solve(o,p1,'worker');check(Math.abs(signed(restored,10,1)[0][0]+1000)<1e-6,'cancel restart');races.push('cancel and restart');
   const p=input(10,1),catalogA=immutableCatalogSnapshot([{id:'PIPE|TEST',componentType:'PIPE',odMm:100,wallMm:5,weightKgPerM:10,valueBasis:{weightKgPerM:'SOURCE_VALUE'}}]),catalogB=immutableCatalogSnapshot([{...catalogA[0],wallMm:6}]);
   p.geometry.segments[0].meta={catalogRowId:'PIPE|TEST',useCatalogSection:true,massKg:0};p.baseSettings.catalogAuthority='LIVE';p.baseSettings.componentRows=catalogA;
   const ca=await solve(o,p,'worker',catalogA),pNew={...p,baseSettings:{...p.baseSettings,componentRows:catalogB}},cb=await solve(o,pNew,'worker',catalogB);
   const wa=ca.result.results.cases.C0.frame.results.inputRecords.P0.section.wall,wb=cb.result.results.cases.C0.frame.results.inputRecords.P0.section.wall;
   check(wa===5&&wb===6&&cb.worker.catalogTransfers===ca.worker.catalogTransfers+1,'catalog source revision actually reaches mechanics');races.push('catalog content change');
   const isolated=await solve(other,p2,'worker');check(isolated.worker.workerStarts===1&&Math.abs(signed(isolated,10,1)[0][0]+2000)<1e-6&&c.diagnostics(o).workerAlive,'workspace isolation');races.push('owner isolation');
   // Actual worker supersession and cancellation; no mock transport.
   for(let i=0;i<5;i++){const pending=c.run(o,method,input(1000,10,i+1),rows,()=>{},{mode:'worker'});check(pending.pending&&!pending.reused,'new cancellable job '+i);c.cancelPending(o);check(!c.diagnostics(o).pending&&!c.diagnostics(o).workerAlive,'cancel '+i);const next=await solve(o,input(10,1,i+5),'worker');check(Math.abs(signed(next,10,1)[0][0]+1000*(i+5))<1e-6,'cancel recovery '+i);}
   for(let i=0;i<20;i++){const p=input(10,1,i+11),next=await solve(o,p,'worker');check(Math.abs(signed(next,10,1)[0][0]+1000*(i+11))<1e-6,'physical invalidation '+i);const repeated=await solve(o,p,'worker');check(repeated.reused,'same physical revision '+i);}
   // V3: actual different geometry/material/section/restraint/load edits, not only load scale.
   for(let i=0;i<20;i++){
    const p=input(10,1),kind=['length','modulus','wall','support','load'][i%5];
    if(kind==='length')p.geometry.nodes[10].x+=50+i;
    if(kind==='modulus')p.baseSettings.modulusMPa=190000+i*100;
    if(kind==='wall')p.geometry.segments[9].thickness=6+i/10;
    if(kind==='support')p.baseSettings.nodeOverrides={['N'+(2+Math.floor(i/5))]:{restraint:{x:true}}};
    if(kind==='load')p.cases[0].settings.nodeOverrides.N10.loads.x=1000+100*i;
    const direct=await solve(other,p,'foreground'),actual=await solve(o,p,'worker'),q=signed(actual,10,1),ref=signed(direct,10,1);
    check(JSON.stringify(q)===JSON.stringify(ref),'changed physical revision parity '+i);
    check(actual.startedFresh&&actual.execution==='worker','changed revision must start a new worker job '+i);
    const force=p.cases[0].settings.nodeOverrides.N10.loads.x,area=t=>Math.PI*t*(100-t),startNode=kind==='support'?2+Math.floor(i/5):0;
    const expected=p.geometry.segments.slice(startNode).reduce((sum,m,j)=>sum+force*(p.geometry.nodes[startNode+j+1].x-p.geometry.nodes[startNode+j].x)/(p.baseSettings.modulusMPa*area(m.thickness)),0);
    check(Math.abs(q[0][6]-expected)<1e-8*Math.max(1,Math.abs(expected)),'independent changed-input displacement '+i);
    check((await solve(o,p,'worker')).reused,'unchanged revision reuse '+i);
    lifecycle.push({kind,iteration:i,reaction:q[0][0],displacement:q[0][6]});
   }
   console.log('EMP_V3_EXECUTION_LIFECYCLE PASS 20 changed-input invalidations; 5 cancel/restart journeys');
  }finally{c.dispose(o);c.dispose(other);}
  return {records,races,lifecycle,cancelRestartJourneys:5};
 });
 assert.equal(evidence.records.length,36);assert.equal(evidence.races.length,6);assert.equal(evidence.lifecycle.length,20);assert.equal(evidence.cancelRestartJourneys,5);console.log('EMP_V3_EXECUTION_LIFECYCLE PASS '+JSON.stringify({invalidations:evidence.lifecycle,cancellations:evidence.cancelRestartJourneys}));
 await writeFile(path.join(work,'r02-c2-execution-benchmarks.json'),JSON.stringify(evidence,null,2));
 console.log('R02_C2_MATRIX PASS '+JSON.stringify(evidence));
 // Actual coupled owner Network worker versus foreground result, both methods.
 const linked=await page.evaluate(async()=>{
  const {fixture}=await import('/tests/e7-rack-fixture.mjs'),{solveSectionStructural3d}=await import('/pipetools/js/sectionDesigner/structuralFrameView.js'),{prepareNetworkStaticInput,runNetworkForeground,runNetworkStatic}=await import('/pipetools/js/network3d/ui.js'),{workspaceCalculations}=await import('/pipetools/js/common/workspaceExecution.js');
  const checks=[];
  for(const method of ['physical-flexibility-cases','piping-load-cases']){
   const sd=fixture();sd.globalSettings.frameSettings.staticAnalysisMethod=method;const assets={pipeRows:[],flangeRows:[]},base=solveSectionStructural3d(sd,assets),group=Object.keys(base.results.supportGroups)[2];sd.globalSettings.rackCouplingJson=JSON.stringify([{groupId:group,axis:'z',stiffnessNPerMm:10000}]);
   const make=()=>({sectionDesigner:structuredClone(sd),network3d:{sourceMode:'sectionLine',rackInputMode:'linked',solverId:'inherit-rack-static',sourceRackCaseId:'BASE',executionMode:'worker'},pipeCatalogRows:[],flangeCatalogRows:[]}),fg=make(),bg=make();
   try{const a=runNetworkForeground(fg,prepareNetworkStaticInput(fg));let notify;const done=new Promise(r=>notify=r),input=prepareNetworkStaticInput(bg);let b=runNetworkStatic(bg,input,notify);if(b.pending){await done;b=runNetworkStatic(bg,input,notify);}if(b.execution!=='worker'||!a.result||!b.result)throw Error('Coupled worker did not execute: '+b.warning);
    for(const id of ['BASE','FILLED','UP']){const x=a.result.results.cases[id],y=b.result.results.cases[id];if(JSON.stringify(x.frame.results.nodeResults)!==JSON.stringify(y.frame.results.nodeResults)||x.coupling?.basis!==y.coupling?.basis)throw Error('Coupled result mismatch '+method+' '+id);checks.push({method,id,basis:y.coupling?.basis});}
   }finally{workspaceCalculations.dispose(fg);workspaceCalculations.dispose(bg);}
  }
  return checks;
 });assert.equal(linked.length,6);console.log('K3_COUPLED_WORKER_PARITY '+JSON.stringify(linked));
 // Exercise actual execution selectors in three other consumer surfaces.
 await enableAdvancedWorkspace(page);
 const nav=async name=>page.locator('[data-module="'+name+'"]').click();
 const selectWorker=async()=>{await page.locator('[data-workspace-execution]').selectOption('worker');await page.getByText(/^Execution: worker ·/).waitFor({timeout:120000});};
 await nav('Section Designer');await page.locator('[data-sd-center-tab="structural3d"]').click();await selectWorker();
 await nav('2D Bundle Calc');await page.locator('[data-bundle-nav="simp"]').click();await selectWorker();
 await page.locator('[data-bundle-nav="screening2d"]').click();await page.locator('[data-scr-field="mode"]').selectOption('RACK_LINKED_STATIC');await selectWorker();
 assert.deepEqual(errors,[]);console.log('R02_C2_CONSUMER_UI PASS rack/simplified/linked');
 // Real Bundle controls and record delivery, through the existing production view.
 await page.locator('[data-bundle-nav="rack"]').click();
 const rackRow=page.locator('[data-rack-row-id]').first();
 const advanced=rackRow.locator('details.solver-disclosure');
 if(!await advanced.evaluate(el=>el.open))await advanced.locator(':scope > summary').click();
 const rackField=k=>rackRow.locator('[data-rack-field="'+k+'"]');
 await rackField('loadCaseMode').selectOption('COMBINED');
 await rackField('pressureMPa').fill('0');await rackField('pressureMPa').press('Tab');
 const editor=page.locator('[data-rack-code-spec]').first();
 const outer=editor.locator('xpath=..');if(await outer.getAttribute('open')===null)await outer.locator(':scope > summary').click();
 await editor.fill(JSON.stringify({edition:'NOMINAL_LINEAR_STATIC',cases:[{id:'OPE',category:'OPERATING',pressureMPa:0},{id:'HYD',category:'HYDROTEST',pressureMPa:1,pressureAxialBasis:'MEMBRANE',settings:{thermalEnabled:false,fluidDensityOverrideKgM3:1000}}]}));await editor.press('Tab');
 for(const [mode,caseId] of [['COMBINED','OPERATING'],['AUTHORED','HYD']]){
  const record=page.locator('[data-bundle-line-record]').filter({has:page.locator('[data-record-workspace="BUNDLE_'+mode+'"]')}).first();
  await record.locator('[data-n3-section="engineering-record"] > summary').click();
  const download=page.waitForEvent('download');await record.locator('[data-engineering-export="json"]').click();const saved=await download;const data=JSON.parse(await readFile(await saved.path(),'utf8'));
  assert.equal(data.workspace,'BUNDLE_'+mode);assert.ok(data.result.results.cases[caseId].frame.results.nodeResults);assert.ok(data.outputs.reactions.some(r=>r.caseId===caseId));
  await record.locator('[data-engineering-archive-delivery]').selectOption('download');const compact=page.waitForEvent('download');await record.locator('[data-engineering-compact]').click();const archive=await compact;const file=await archive.path();await record.locator('[data-engineering-compact-open]').setInputFiles({name:'record.pcalc',mimeType:'application/octet-stream',buffer:await readFile(file)});
  await record.locator('[data-engineering-compact-status]').filter({hasText:/Reopened/}).waitFor();
  console.log('K2_BUNDLE_RECORD_UI PASS '+JSON.stringify({mode,caseId,rows:data.outputs.reactions.length}));
 }
 // Actual structured case-family generation on the same native Bundle record.
 if(await outer.getAttribute('open')===null)await outer.locator(':scope > summary').click();
 const family=outer.locator('[data-code-group="family"]');
 await family.locator(':scope > summary').click();
 await family.locator('[data-code-field="id"]').fill('R04_EMPTY');
 await family.locator('[data-code-field="family"]').selectOption('EMPTY');
 await family.locator('[data-code-field="pressureMPa"]').fill('0');
 await family.locator('[data-code-apply]').click();
 const generated=JSON.parse(await editor.inputValue());
 const empty=generated.cases.find(c=>c.id==='R04_EMPTY');
 assert.equal(empty.settings.fluidDensityOverrideKgM3,0);assert.equal(empty.pressureMPa,0);
 const authored=page.locator('[data-bundle-line-record]').filter({has:page.locator('[data-record-workspace="BUNDLE_AUTHORED"]')}).first();
 const details=authored.locator('[data-n3-section="engineering-record"]');
 if(await details.getAttribute('open')===null)await details.locator(':scope > summary').click();
 const caseDownload=page.waitForEvent('download');await authored.locator('[data-engineering-export="json"]').click();const caseFile=await caseDownload;
 const caseRecord=JSON.parse(await readFile(await caseFile.path(),'utf8'));
 assert.ok(caseRecord.result.results.cases.R04_EMPTY.frame.results.nodeResults);
 assert.equal(caseRecord.result.results.cases.R04_EMPTY.effectiveSettings.fluidDensityOverrideKgM3,0);
 console.log('R04_CASE_FAMILY_UI PASS generated EMPTY native solve and exported record');
 assert.deepEqual(errors,[]);
}finally{await browser.close();await new Promise(r=>server.close(r));}
