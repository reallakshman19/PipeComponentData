import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {benchmarkProject} from './fixtures/static-engineering-benchmarks.mjs';
import {professionalSupportCases} from '../src/validation/professionalSupportReferences.js';
import {inputs,frictionReference} from './fixtures/eb15-friction-history-reference.mjs';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
const dir=process.env.PIPE_SPAN_TEST_DIR??'.eb15-browser';await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
const all=[];
for(const kt of [null,50000,175000,1000000]){
const caseInputs={...inputs,targets:kt==null?inputs.targets:[100,900,400,-900,-400,0]},id='EB15-'+(kt==null?'IDEAL':String(kt))+'-HISTORY';
const ev={id,kt,sha:process.env.GITHUB_SHA??'local',rows:[],checks:[],captures:[]};
const expected=frictionReference(caseInputs,kt);
const compare=(key,w,a,tol)=>ev.checks.push({key,expected:w,actual:a,passed:Number.isFinite(a)&&Math.abs(a-w)<=tol});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
 await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();
 const b=structuredClone(professionalSupportCases.find(x=>x.id==='SB-15B'));b.id=id;if(kt!=null)b.baseSettings.contacts[0].tangentialStiffnessNPerMm=kt;
 b.caseDefinitions=caseInputs.targets.map((F,i)=>{const settings=structuredClone(b.baseSettings);settings.nodeOverrides.B.loads.x=F;return {id:'LOAD'+(i+1),category:'OPERATING',settingsBasis:'RESOLVED',settings};});
 const project=benchmarkProject(b);project.settings.candidateNetwork.displayCaseId='LOAD1';
 await writeFile(path.join(dir,id+'-project.engineering.json'),JSON.stringify(project,null,2));
 await page.locator('[data-portable-file]').setInputFiles({name:id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(project))});
 await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false','Independent '+id,{timeout:90000});
 const adv=page.locator('[data-n3-section="advanced"]'),open=async x=>{await x.waitFor({state:'attached'});await x.evaluate(el=>el.open=true);};
 const shot=async(key,loc)=>{await loc.waitFor({state:'visible'});await loc.scrollIntoViewIfNeeded();const file=id+'-'+key+'.png';await loc.screenshot({path:path.join(dir,file)});ev.captures.push(file);};
 const cases=page.locator('[data-n3-section="cases"]');await open(cases);await shot('declared-loads',cases.locator('[data-n3-declared-nodal-actions]'));await shot('declared-contact',cases.locator('[data-n3-declared-supports]'));
 for(let i=0;i<caseInputs.targets.length;i++){await open(adv);await adv.locator('[data-n3-add-history]').click();await open(adv);await adv.locator('[data-n3-history="'+i+'"]').selectOption('LOAD'+(i+1));}
 await open(adv);await shot('ordered-history',adv.locator('table').last());
 await page.locator('#n3d-solver').selectOption('contact-history');
 const table=page.locator('[data-contact-history-results]');
 await page.waitForFunction(()=>document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false'&&document.querySelectorAll('[data-contact-history-results] tbody tr').length===6,null,{timeout:90000});
 ev.rows=await table.locator('tbody tr').evaluateAll(rs=>rs.map(r=>[...r.cells].map(c=>c.innerText.trim())));
 for(let i=0;i<6;i++){const r=ev.rows[i],e=expected[i],v=s=>Number(String(s).split(' / ')[0]);if(r[0]!==e.step||r[1]!=='B')throw Error('History identity mismatch '+JSON.stringify(r));compare(e.step+'/normal',e.N,Number(r[3]),.00051);compare(e.step+'/friction',e.friction,v(r[4]),.00051);compare(e.step+'/displacement',e.u,v(r[6]),1e-9);compare(e.step+'/increment work',e.increment,Number(r[5]),1e-8);compare(e.step+'/cumulative work',e.work,Number(r[7]),1e-8);ev.checks.push({key:e.step+'/mode',expected:e.mode,actual:r[2],passed:r[2].endsWith(e.mode)});if(kt!=null){compare(e.step+'/stiffness',kt,Number(r[8]),.00051);compare(e.step+'/plastic reference',e.plastic,v(r[9]),1e-9);compare(e.step+'/spring energy',e.energy,Number(r[10]),1e-8);}}
 await shot('calculation-results',table);
 const panel=page.locator('[data-n3-section="engineering-record"]');await open(panel);
 const pending=page.waitForEvent('download');await panel.locator('[data-engineering-export="json"]').click();const dl=await pending,filename=path.join(dir,id+'-actual.json');await dl.saveAs(filename);const data=JSON.parse(await readFile(filename,'utf8'));ev.sourceId=data.sourceId;ev.method=data.result?.methodId;if(data.sourceId!==project.id||ev.method!=='QUASISTATIC_COULOMB_HISTORY'||data.selectedCaseId!=='STEP6')throw Error('History source/method/selected step mismatch');
 ev.exports=[];for(let i=0;i<6;i++){const s=data.result.results.steps[i],e=expected[i],t=s.transitions.find(t=>t.nodeId==='B');if(s.id!==e.step||!t)throw Error('Export step identity mismatch');const values=[['normal',e.N,t.normalReactionN],['friction',e.friction,t.frictionGlobalN[0]],['movement',e.u,t.displacementMm[0]],['increment',e.increment,t.incrementalDissipationNmm],['cumulative',e.work,s.totalDissipationNmm],...(kt!=null?[['plastic',e.plastic,t.plasticReferenceMm?.[0]],['energy',e.energy,t.tangentialSpringEnergyNmm]]:[])];for(const [key,w,a] of values)ev.exports.push({key:e.step+'/'+key,expected:w,actual:a,passed:Number.isFinite(a)&&Math.abs(w-a)<=1e-7});}
 const save=page.locator('[data-n3-section="portable-project"]');await open(save);const pendingSave=page.waitForEvent('download');await save.locator('[data-portable-save]').click();const saved=await pendingSave,savePath=path.join(dir,id+'-saved.engineering.json');await saved.saveAs(savePath);const savedProject=JSON.parse(await readFile(savePath,'utf8')),n=savedProject.settings.candidateNetwork;ev.persistence={orderedSteps:n.historySteps?.map(x=>x.caseId),stiffness:n.projectCaseSpec?.cases?.map(c=>c.settings.contacts?.[0]?.tangentialStiffnessNPerMm??null)};if(JSON.stringify(ev.persistence.orderedSteps)!==JSON.stringify(caseInputs.targets.map((_,i)=>'LOAD'+(i+1)))||JSON.stringify(ev.persistence.stiffness)!==JSON.stringify(caseInputs.targets.map(()=>kt)))throw Error('Saved project history inputs differ');
 await page.close();
}catch(e){ev.error=e.message;}finally{all.push({inputs:caseInputs,expected,...ev});await writeFile(path.join(dir,'EB15-browser-evidence.json'),JSON.stringify(all,null,2));console.log('EB15_BROWSER '+JSON.stringify({id,matched:ev.checks.filter(x=>x.passed).length,total:ev.checks.length,exportMatched:ev.exports?.filter(x=>x.passed).length,exportTotal:ev.exports?.length,captures:ev.captures,error:ev.error}));}
}
await browser.close();await new Promise(r=>server.close(r));
