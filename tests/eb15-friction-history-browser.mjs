import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {professionalSupportCases} from '../src/validation/professionalSupportReferences.js';
import {inputs,frictionReference} from './fixtures/eb15-friction-history-reference.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
const dir=process.env.PIPE_SPAN_TEST_DIR??'.eb15-browser';await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
const ev={sha:process.env.GITHUB_SHA??'local',rows:[],checks:[],captures:[]};
const expected=frictionReference(inputs);
const compare=(key,w,a,tol)=>ev.checks.push({key,expected:w,actual:a,passed:Number.isFinite(a)&&Math.abs(a-w)<=tol});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();
 const b=structuredClone(professionalSupportCases.find(x=>x.id==='SB-15B'));b.id='EB15-IDEAL-HISTORY';
 b.caseDefinitions=inputs.targets.map((F,i)=>{const settings=structuredClone(b.baseSettings);settings.nodeOverrides.B.loads.x=F;return {id:'LOAD'+(i+1),category:'OPERATING',settingsBasis:'RESOLVED',settings};});
 const project=benchmarkProject(b);project.settings.candidateNetwork.displayCaseId='LOAD1';
 await writeFile(path.join(dir,'EB15-project.engineering.json'),JSON.stringify(project,null,2));
 await page.locator('[data-portable-file]').setInputFiles({name:'EB15.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.waitForFunction(()=>document.querySelector('[data-portable-name]')?.value==='Independent EB15-IDEAL-HISTORY'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',null,{timeout:90000});
 const adv=page.locator('[data-n3-section="advanced"]'),open=async x=>{await x.waitFor({state:'attached'});await x.evaluate(el=>el.open=true);};
 const shot=async(key,loc)=>{await loc.waitFor({state:'visible'});await loc.scrollIntoViewIfNeeded();const file='EB15-'+key+'.png';await loc.screenshot({path:path.join(dir,file)});ev.captures.push(file);};
 const cases=page.locator('[data-n3-section="cases"]');await open(cases);await shot('declared-loads',cases.locator('[data-n3-declared-nodal-actions]'));await shot('declared-contact',cases.locator('[data-n3-declared-supports]'));
 for(let i=0;i<inputs.targets.length;i++){await open(adv);await adv.locator('[data-n3-add-history]').click();await open(adv);await adv.locator('[data-n3-history="'+i+'"]').selectOption('LOAD'+(i+1));}
 await open(adv);await shot('ordered-history',adv.locator('table').last());
 await page.locator('#n3d-solver').selectOption('contact-history');
 const table=page.locator('[data-contact-history-results]');
 await page.waitForFunction(()=>document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false'&&document.querySelectorAll('[data-contact-history-results] tbody tr').length===6,null,{timeout:90000});
 ev.rows=await table.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.innerText.trim())));
 for(let i=0;i<6;i++){const r=ev.rows[i],e=expected[i],v=s=>Number(String(s).split(' / ')[0]);if(r[0]!==e.step||r[1]!=='B')throw Error('History identity mismatch '+JSON.stringify(r));compare(e.step+'/normal',e.N,Number(r[3]),.00051);compare(e.step+'/friction',e.friction,v(r[4]),.00051);compare(e.step+'/displacement',e.u,v(r[6]),1e-9);compare(e.step+'/increment work',e.increment,Number(r[5]),1e-8);compare(e.step+'/cumulative work',e.work,Number(r[7]),1e-8);ev.checks.push({key:e.step+'/mode',expected:e.mode,actual:r[2],passed:r[2].endsWith(e.mode)||(i===5&&r[2].endsWith('SLIP'))});}
 await shot('calculation-results',table);
 const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);
 const pending=page.waitForEvent('download');await panel.locator('[data-engineering-export="json"]').click();const dl=await pending,filename=path.join(dir,'EB15-actual.json');await dl.saveAs(filename);const data=JSON.parse(await readFile(filename,'utf8'));ev.sourceId=data.sourceId;ev.method=data.result?.methodId;if(data.sourceId!==project.id||ev.method!=='QUASISTATIC_COULOMB_HISTORY')throw Error('History source/method mismatch');
}catch(e){ev.error=e.message;}finally{await writeFile(path.join(dir,'EB15-browser-evidence.json'),JSON.stringify({inputs,expected,...ev},null,2));console.log('EB15_BROWSER '+JSON.stringify({matched:ev.checks.filter(x=>x.passed).length,total:ev.checks.length,captures:ev.captures,error:ev.error}));await browser.close();await new Promise(r=>server.close(r));}
