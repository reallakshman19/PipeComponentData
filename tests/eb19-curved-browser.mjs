import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {curvedCases,curvedComparisons} from './fixtures/eb19-curved-project.mjs';
import {inspectRecordTable} from './eb13-record-capture.mjs';
import {integratedCases,integratedComparisons} from './fixtures/eb20-multicontact-project.mjs';
import {integratedInputs,integratedHistory} from './eb20-browser-readbacks.mjs';
import {captureVisibleHistory} from './visible-history-capture.mjs';
import {branchCases,checkBranchPath} from './fixtures/eb20-branch-paths.mjs';
import {reversalCases} from './fixtures/eb20-reversal-paths.mjs';
import {liveHistoryEdits} from './eb20-live-history-edits.mjs';
const reversal=process.argv.includes('--eb20-reversal'),branch=reversal||process.argv.includes('--eb20-branch'),integrated=branch||process.argv.includes('--eb20'),tag=reversal?'EB20-REVERSAL':branch?'EB20-BRANCH':integrated?'EB20':'EB19',compare=integrated?integratedComparisons:curvedComparisons;
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
const dir=process.env.PIPE_SPAN_TEST_DIR??(reversal?'.eb20-reversal-browser':branch?'.eb20-branch-browser':integrated?'.eb20-browser':'.eb19-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),all=[];
const read=p=>readFile(p,'utf8').then(JSON.parse);
try{for(const c of (reversal?reversalCases().filter(c=>!c.reorder):branch?branchCases():integrated?integratedCases():curvedCases([1]))){
 const {b,continuum}=c;let expected=branch?c.history.map((h,i)=>({step:'STEP'+(i+1),P:h.P,thermal:h.t})):c.expected;
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true}),ev={id:b.id,sha:process.env.GITHUB_SHA,expected,continuum,checks:[],captures:[],...(branch?{planned:{stages:c.history.length,ui:c.history.length*60,exports:c.history.length*38,reopen:c.history.length*38}}:{})};
 const add=(key,w,a,tol=0)=>ev.checks.push({key,expected:w,actual:a,passed:typeof w==='string'?w===a:Number.isFinite(a)&&Math.abs(a-w)<=Math.max(tol,Math.abs(w)*1e-8)});
 const num=(v,i=0)=>v==null||v==='—'||v===''?NaN:Number(String(v).split(' / ')[i]);
 const settled=()=>page.waitForFunction(()=>document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',null,{timeout:90000});
 const open=async loc=>{await loc.waitFor({state:'attached'});await loc.evaluate(el=>el.open=true);};
 const shot=async(key,loc)=>{let error;for(let i=0;i<3;i++)try{await settled();await loc.waitFor({state:'visible',timeout:10000});await loc.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const el=await loc.elementHandle();if(!el)throw Error('Capture detached');const snapshot=()=>el.evaluate(e=>({text:e instanceof SVGElement?e.outerHTML:e.innerText,rect:e.getBoundingClientRect().toJSON(),connected:e.isConnected,hit:(()=>{const r=e.getBoundingClientRect(),x=Math.max(0,Math.min(innerWidth-1,r.left+Math.min(r.width,innerWidth)/2)),y=Math.max(0,Math.min(innerHeight-1,r.top+Math.min(r.height,innerHeight)/2)),n=document.elementFromPoint(x,y);return !!n&&(n===e||e.contains(n));})()}));const before=await snapshot(),file=b.id+'-'+key+'.png';if(key==='results'){const receipt=await captureVisibleHistory(page,loc,path.join(dir,file));ev.captures.push({key,file,receipt});return;}if(!before.connected||!before.hit)throw Error('Capture target obscured');await el.screenshot({path:path.join(dir,file),timeout:10000});const after=await snapshot();if(!after.connected||!after.hit||JSON.stringify(before)!==JSON.stringify(after))throw Error('Capture changed');ev.captures.push({key,file});return;}catch(e){error=e.message;}ev.captures.push({key,error});};
 const download=async(loc,name)=>{const pending=page.waitForEvent('download',{timeout:30000});await loc.click();const dl=await pending,file=path.join(dir,b.id+'-'+name+'.json');await dl.saveAs(file);return file;};
 try{
  await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();
  const project=benchmarkProject(b);project.settings.candidateNetwork.displayCaseId='LOAD1';const raw=path.join(dir,b.id+'-project.engineering.json');await writeFile(raw,JSON.stringify(project,null,2));
  await page.locator('[data-portable-file]').setInputFiles(raw);await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name,'Independent '+b.id);await settled();
  await shot('geometry',page.locator('#n3d-svg'));const component=page.locator('[data-n3-section="components"]');await open(component);await component.locator('[data-n3-setting="selectedComponentId"]').selectOption('E');await open(component);await shot('elbow-input',component.locator('[data-n3-declared-member]'));if(integrated){await component.locator('[data-n3-setting="selectedComponentId"]').selectOption('Q');await open(component);await shot('straight-input',component.locator('[data-n3-declared-member]'));}
  const cases=page.locator('[data-n3-section="cases"]');await open(cases);for(const [key,sel] of [['case-input','[data-n3-captured-case-basis]'],['loads','[data-n3-declared-nodal-actions]'],['supports','[data-n3-declared-supports]']])await shot(key,cases.locator(sel));
  const declared=await cases.locator('[data-n3-captured-case-table] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));
  expected.forEach((e,i)=>{const r=declared.find(r=>r[0]==='LOAD'+(i+1));add(e.step+'/input pressure',e.P,num(r?.[7]));add(e.step+'/input thermal',e.thermal?'Enabled':'Disabled',r?.[4]);add(e.step+'/input basis',b.caseDefinitions[i].settings.pressure.axialBasis,r?.[8]);});
  ev.declared=declared;if(integrated)ev.declaredActions=await integratedInputs(cases,b,expected,add,num);
  const adv=page.locator('[data-n3-section="advanced"]');for(let i=0;i<expected.length;i++){await open(adv);await adv.locator('[data-n3-add-history]').click();await open(adv);await adv.locator('[data-n3-history="'+i+'"]').selectOption('LOAD'+(i+1));}await open(adv);await shot('history',adv.locator('table').last());await page.locator('#n3d-solver').selectOption('contact-history');await settled();
  const table=page.locator('[data-contact-history-results]');await table.waitFor({state:'visible',timeout:90000});ev.rows=await table.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.innerText.trim())));
  await shot('results',table);const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);
  const actual=await read(await download(panel.locator('[data-engineering-export="json"]'),'actual'));if(actual.sourceId!==project.id||actual.result?.methodId!=='QUASISTATIC_COULOMB_HISTORY')throw Error('Source/method mismatch');
  if(branch){
   const q=checkBranchPath(c,actual.result);ev.branchMatch={matched:q.matched,total:q.total,complete:q.complete,trace:q.trace,matchedPaths:q.matchedPaths?.length??0};
   if(actual.result.status!=='CALCULATED'||!q.complete||q.matched!==q.total||q.matchedPaths?.length!==1)throw Error('No single fully matched reference history for achieved export; inspect branchMatch');
   expected=q.matchedPaths[0];ev.expected=expected;
  }
  ev.exports=compare(actual.result,expected);
  for(const e of expected){if(integrated){integratedHistory(e,ev.rows,add,num);continue;}const r=ev.rows.find(r=>r[0]===e.step&&r[1]==='B'),p=e.step+'/';add(p+'mode',e.mode,r?.[2]?.split(' → ').at(-1));for(const [name,w,a,t] of [['N',e.N,num(r?.[3]),.00051],['Fx',e.friction,num(r?.[4]),.00051],['ux',e.motion[0],num(r?.[6]),1e-8],['uy',e.motion[1],num(r?.[6],1),1e-8],['plastic',e.plastic,num(r?.[9]),1e-8],['increment',e.increment,num(r?.[5]),1e-7],['work',e.work,num(r?.[7]),1e-7],['spring',e.energy,num(r?.[10]),1e-7]])add(p+name,w,a,t);}
  for(const e of expected){const s=actual.result.results.steps.find(s=>s.id===e.step),id=s?.frame?.results?.componentMesh?.E?.children?.[0];for(const tab of ['calc-pressure','calc-bend','frame-motion','frame-reactions']){
   await open(panel);try{const info=await inspectRecordTable(page,panel,tab,e.step),r=info.rows.find(r=>r[1]===(tab==='frame-motion'?'B':tab==='frame-reactions'?'A':id));(ev.domTables??={})[e.step+'/'+tab]=info;
    if(tab==='calc-pressure'){add(e.step+'/pressure basis',b.caseDefinitions[Number(e.step.slice(4))-1].settings.pressure.axialBasis,r?.[2]);add(e.step+'/pressure strain',e.pressure,num(r?.[8]),1e-12);}
    if(tab==='calc-bend')add(e.step+'/k',e.k,num(r?.[6]),1e-7);
    if(tab==='frame-motion'){if(integrated)for(const [j,node] of ['B','C'].entries()){const row=info.rows.find(r=>r[1]===node);add(e.step+'/'+node+'/rotation',e.rotation[j],num(row?.[3],2),1e-9);}else add(e.step+'/rotation',e.motion[5],num(r?.[3],2),1e-9);}
    if(tab==='frame-reactions')(integrated?e.anchor:e.root).forEach((v,j)=>add(e.step+'/root/'+j,v,num(r?.[j<3?3:4],j%3),1e-4));
    if(e.step===(integrated?expected.at(-1).step:'STEP4'))await shot(tab,panel.locator('[data-record-rows]'));
   }catch(err){(ev.tableErrors??=[]).push({step:e.step,tab,error:err.message});}
  }}
  const save=page.locator('[data-n3-section="portable-project"]');await open(save);const file=await download(save.locator('[data-portable-save]'),'saved.engineering'),saved=await read(file),n=saved.settings.candidateNetwork;
  const basis=p=>p.settings.candidateNetwork.projectCaseSpec.cases.map(c=>[c.id,c.settings.pressure,c.settings.thermalEnabled,c.settings.contacts,c.settings.nodeOverrides]);if(JSON.stringify(basis(saved))!==JSON.stringify(basis(project))||JSON.stringify(n.historySteps.map(s=>s.caseId))!==JSON.stringify(b.caseDefinitions.map(c=>c.id)))throw Error('Saved history input mismatch');
  await page.locator('[data-portable-file]').setInputFiles(file);await settled();await table.waitFor({state:'visible',timeout:90000});await open(panel);const replay=await read(await download(panel.locator('[data-engineering-export="json"]'),'reopened-actual'));ev.reopen=compare(replay.result,expected);if(branch){const q=checkBranchPath(c,replay.result);ev.reopenBranchMatch={matched:q.matched,total:q.total,complete:q.complete,matchedPaths:q.matchedPaths?.length??0};if(replay.result.status!=='CALCULATED'||!q.complete||q.matched!==q.total||q.matchedPaths?.length!==1)throw Error('Reopened branch evidence incomplete');}if(replay.sourceId!==actual.sourceId||JSON.stringify(replay.result.results.steps.map(s=>s.transitions))!==JSON.stringify(actual.result.results.steps.map(s=>s.transitions)))throw Error('Reopen differs');
  if(b.id==='EB20-BRANCH-1'){
   ev.liveEdits=await liveHistoryEdits({c,page,adv,panel,table,open,settled,download,read,num,project});
  }
 }catch(e){ev.error=e.message;}finally{await page.close();all.push(ev);await writeFile(path.join(dir,tag+'-browser-evidence.json'),JSON.stringify(all,null,2));console.log(tag+'_BROWSER '+JSON.stringify({id:ev.id,ui:ev.checks.filter(x=>x.passed).length,total:ev.checks.length,exports:ev.exports?.filter(x=>x.passed).length,exportTotal:ev.exports?.length,reopen:ev.reopen?.filter(x=>x.passed).length,captureErrors:ev.captures.filter(c=>c.error),tableErrors:ev.tableErrors,error:ev.error,planned:ev.planned,branchMatch:ev.branchMatch&&{matched:ev.branchMatch.matched,total:ev.branchMatch.total,complete:ev.branchMatch.complete,matchedPaths:ev.branchMatch.matchedPaths},reopenBranchMatch:ev.reopenBranchMatch,liveEdits:ev.liveEdits?.map(x=>({id:x.id,passed:x.passed,error:x.error,selectionMatch:x.selectionMatch,reference:x.reference&&{matched:x.reference.matched,total:x.reference.total,complete:x.reference.complete},baseline:x.baseline,ui:x.ui?.filter(r=>r.passed).length,uiTotal:x.planned.ui}))}));}
}}finally{await browser.close();await new Promise(r=>server.close(r));}
