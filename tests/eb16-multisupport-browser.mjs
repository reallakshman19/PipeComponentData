import {chromium} from 'playwright';import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {multisupportCases,exportComparisons} from './fixtures/eb16-multisupport-project.mjs';
import {coupledCases,coupledExportComparisons} from './fixtures/eb17-coupled-project.mjs';
import {compareCoupledUI} from './eb17-coupled-ui.mjs';
const coupled=process.argv.includes('--eb17');
import {mkdir,writeFile,readFile} from 'node:fs/promises';import path from 'node:path';
const dir=process.env.PIPE_SPAN_TEST_DIR??(coupled?'.eb17-browser':'.eb16-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true}),all=[];
try{for(const {b,expected,mu} of (coupled?coupledCases():multisupportCases())){
 const ev={id:b.id,mu,expected,checks:[],captures:[]},page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
 try{
  await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();
  const project=benchmarkProject(b);project.settings.candidateNetwork.displayCaseId='LOAD1';
  await writeFile(path.join(dir,b.id+'-project.engineering.json'),JSON.stringify(project,null,2));
  await page.locator('[data-portable-file]').setInputFiles({name:b.id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
  const settled=()=>page.waitForFunction(()=>document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',null,{timeout:90000});
  await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name,'Independent '+b.id);await settled();
  const open=async x=>{await x.waitFor({state:'attached'});await x.evaluate(el=>el.open=true);};
  const shot=async(key,loc)=>{try{await settled();await loc.waitFor({state:'visible',timeout:10000});await loc.scrollIntoViewIfNeeded();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const snapshot=()=>loc.evaluate(el=>el instanceof SVGElement?el.outerHTML:el.innerText);const before=await snapshot();await loc.screenshot({path:path.join(dir,b.id+'-'+key+'.png'),timeout:10000});const after=await snapshot();if(before!==after)throw Error('Capture DOM changed');ev.captures.push({key,text:after});}catch(e){(ev.captureErrors??=[]).push({key,error:e.message});}};
  await shot('geometry',page.locator('#n3d-svg'));const cases=page.locator('[data-n3-section="cases"]');await open(cases);await shot('loads',cases.locator('[data-n3-declared-nodal-actions]'));await shot('supports',cases.locator('[data-n3-declared-supports]'));let declared=[];if(coupled){declared=await cases.locator('[data-n3-captured-case-table] tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.textContent.trim())));await shot('declared-case-basis',cases.locator('[data-n3-captured-case-basis]'));}
  const adv=page.locator('[data-n3-section="advanced"]');for(let i=0;i<6;i++){await open(adv);await adv.locator('[data-n3-add-history]').click();await open(adv);await adv.locator('[data-n3-history="'+i+'"]').selectOption('LOAD'+(i+1));}await open(adv);await shot('history',adv.locator('table').last());
  await page.locator('#n3d-solver').selectOption('contact-history');await settled();
  const table=page.locator('[data-contact-history-results]');await table.waitFor({state:'visible',timeout:90000});
  ev.rows=await table.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.innerText.trim())));
  const add=(key,w,a,tol)=>ev.checks.push({key,expected:w,actual:a,passed:typeof w==='string'?w===a:Number.isFinite(a)&&Math.abs(a-w)<=tol}),number=(s,j=0)=>s==null?NaN:Number(s.split(' / ')[j]);
  for(const e of expected)for(const [j,n] of ['B','C'].entries()){
   const r=ev.rows.find(r=>r[0]===e.step&&r[1]===n),p=e.step+'/'+n+'/';
   add(p+'mode',e.mode[j],r?.[2]?.split(' → ').at(-1),0);
   for(const [key,w,a,tol] of [['N',e.normal[j],number(r?.[3]),.00051],['Fx',e.friction[j],number(r?.[4]),.00051],['ux',e.u[j],number(r?.[6]),1e-9],['uz',e.z[j],number(r?.[6],2),1e-9],['plastic',e.plastic[j],number(r?.[9]),1e-9],['work',e.increment[j],number(r?.[5]),1e-8],['cumulative',e.work,number(r?.[7]),1e-8],['energy',e.energy[j],number(r?.[10]),1e-8]])add(p+key,w,a,tol);
  }
  await shot('results',table);
  const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);const pending=page.waitForEvent('download');await panel.locator('[data-engineering-export="json"]').click();const dl=await pending,filename=path.join(dir,b.id+'-actual.json');await dl.saveAs(filename);const data=JSON.parse(await readFile(filename,'utf8'));if(data.sourceId!==project.id||data.result?.methodId!=='QUASISTATIC_COULOMB_HISTORY')throw Error('Source/method mismatch');
  ev.exports=(coupled?coupledExportComparisons:exportComparisons)(data.result,expected);if(coupled)ev.checks.push(...await compareCoupledUI(page,panel,declared,expected,shot,open));
  const save=page.locator('[data-n3-section="portable-project"]');await open(save);const savedPending=page.waitForEvent('download');await save.locator('[data-portable-save]').click();const saved=await savedPending,savePath=path.join(dir,b.id+'-saved.engineering.json');await saved.saveAs(savePath);const savedProject=JSON.parse(await readFile(savePath,'utf8')),n=savedProject.settings.candidateNetwork;
  const wanted=b.caseDefinitions.map(c=>c.settings.contacts.map(t=>[t.id,t.frictionCoefficient,t.tangentialStiffnessNPerMm]));if(JSON.stringify(n.projectCaseSpec?.cases.map(c=>c.settings.contacts.map(t=>[t.id,t.frictionCoefficient,t.tangentialStiffnessNPerMm])))!==JSON.stringify(wanted)||JSON.stringify(n.historySteps?.map(s=>s.caseId))!==JSON.stringify(b.caseDefinitions.map(c=>c.id)))throw Error('Saved contact/history identity differs');
  await page.locator('[data-portable-file]').setInputFiles(savePath);await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false'&&document.querySelectorAll('[data-contact-history-results] tbody tr').length===12,'Independent '+b.id,{timeout:90000});
  const reopenedRows=await table.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.innerText.trim())));ev.reopen={exact:JSON.stringify(reopenedRows)===JSON.stringify(ev.rows)};await open(panel);const rePending=page.waitForEvent('download');await panel.locator('[data-engineering-export="json"]').click();const reDl=await rePending,rePath=path.join(dir,b.id+'-reopened-actual.json');await reDl.saveAs(rePath);const re=JSON.parse(await readFile(rePath,'utf8'));ev.reopen.exactExport=JSON.stringify(re.result.results.steps.map(s=>s.transitions))===JSON.stringify(data.result.results.steps.map(s=>s.transitions));if(!ev.reopen.exact||!ev.reopen.exactExport)throw Error('Reopened history differs');
 }catch(e){ev.error=e.message;}finally{await page.close();all.push(ev);await writeFile(path.join(dir,(coupled?'EB17':'EB16')+'-browser-evidence.json'),JSON.stringify(all,null,2));console.log((coupled?'EB17_BROWSER ':'EB16_BROWSER ')+JSON.stringify({id:ev.id,dom:ev.checks.filter(x=>x.passed).length,total:ev.checks.length,exports:ev.exports?.filter(x=>x.passed).length,exportTotal:ev.exports?.length,first:ev.checks.find(x=>!x.passed),captures:ev.captures.map(c=>c.key),captureErrors:ev.captureErrors,reopen:ev.reopen,error:ev.error}));}
}}finally{await browser.close();await new Promise(r=>server.close(r));}
