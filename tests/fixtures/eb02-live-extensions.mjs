// Real application imports, worker calculation, exports and physical comparisons.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {benchmarkProject} from './static-engineering-benchmarks.mjs';
import {independentStraightFrame} from './eb01-independent-straight-frame.mjs';
const near=(a,b,t=1e-6)=>Number.isFinite(a)&&Math.abs(a-b)<=Math.max(t,Math.abs(b)*1e-6);
const open=async l=>{await l.waitFor({state:'visible',timeout:30000});if(!await l.evaluate(n=>n.open))await l.locator(':scope > summary').click();};
async function load(page,p){
 await page.locator('[data-portable-file]').setInputFiles({name:p.id+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
 await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',p.name,{timeout:60000});
}
async function result(page,dir,id){
 const panel=page.locator('details[data-record-workspace="NETWORK_3D"]');await open(panel);
 const [d]=await Promise.all([page.waitForEvent('download'),panel.locator('[data-engineering-export="json"]').click()]);
 const f=path.join(dir,id+'-actual.json');await d.saveAs(f);return JSON.parse(await readFile(f,'utf8'));
}
function compare(b,actual,caseId,p){
 const expected=independentStraightFrame({...b,geometry:p.geometry,baseSettings:p.settings.candidateNetwork.projectCaseSpec.cases[0].settings}).results;
 const r=actual.result.results.cases[caseId]?.frame?.results;
 if(!r)return {passed:false,reason:'Case results unavailable'};
 const rows=Object.entries(expected.nodeResults).flatMap(([id,n])=>['reaction','displacement'].flatMap(k=>n[k].map((v,i)=>({id,key:k,i,expected:v,actual:r.nodeResults?.[id]?.[k]?.[i],match:near(r.nodeResults?.[id]?.[k]?.[i],v,k==='reaction'?1e-4:1e-7)}))));
 rows.push({key:'mass',expected:expected.totalMassKg,actual:r.totalMassKg,match:near(r.totalMassKg,expected.totalMassKg)});
 return {passed:actual.sourceId===p.id&&actual.selectedCaseId===caseId&&rows.every(x=>x.match),matched:rows.filter(x=>x.match).length,total:rows.length,differences:rows.filter(x=>!x.match)};
}
export async function runFundamentalLiveFalsifiers(page,b,project,baseline,dir){
 const rows=[],settings=p=>p.settings.candidateNetwork.projectCaseSpec.cases[0].settings;
 const free=b.geometry.nodes.find(n=>n.restraint!=='ANCHOR'&&!b.baseSettings.nodeOverrides?.[n.id]?.restraint?.z)?.id;
 const variants=[
 ['CF1-gravity-sign',p=>{settings(p).accelerationMmS2[2]*=-1;}],
 ['CF2-wall-thickness',p=>{p.geometry.segments[0].thickness*=1.1;}],
 ['CF3-restraint',p=>{const o=settings(p).nodeOverrides[free]??={};o.restraint={...o.restraint,z:true};}],
 ['CF4-length',p=>p.geometry.nodes.forEach(n=>{n.x*=1.25;})],
 ['CF5-case-id',p=>{p.settings.candidateNetwork.projectCaseSpec.cases[0].id='ALT';p.settings.candidateNetwork.displayCaseId='ALT';}],
 ['GF1-node-order',p=>p.geometry.nodes.reverse()]
 ];
 const record=async()=>writeFile(path.join(dir,b.id+'-live-falsifiers.json'),JSON.stringify({id:b.id,baselineId:baseline.sourceId,rows},null,2));
 for(const [id,edit] of variants){const p=structuredClone(project);p.id=project.id+'-'+id;p.name=b.id+' live '+id;try{edit(p);await load(page,p);const a=await result(page,dir,b.id+'-'+id);rows.push({id,...compare(b,a,p.settings.candidateNetwork.displayCaseId,p)});}catch(e){rows.push({id,passed:false,reason:e.message});}await record();}
 try{await load(page,project);const panel=page.locator('[data-n3-section="portable-project"]');await open(panel);const [d]=await Promise.all([page.waitForEvent('download'),panel.locator('[data-portable-save]').click()]);const f=path.join(dir,b.id+'-saved.engineering.json');await d.saveAs(f);const saved=JSON.parse(await readFile(f,'utf8'));await load(page,saved);rows.push({id:'GF2-save-reopen',...compare(b,await result(page,dir,b.id+'-reopened'),'BENCH',saved)});}catch(e){rows.push({id:'GF2-save-reopen',passed:false,reason:e.message});}await record();return rows;
}
export async function runSB02Transitions(page,other,b,dir){
 const rows=[];
 for(let i=0;i<20;i++){
  try{
   const previous=benchmarkProject(other);previous.name='Transition other '+i;previous.id+='-'+i;await load(page,previous);
   const p=benchmarkProject(b);p.name='Transition SB02 '+i;p.id+='-'+i;await load(page,p);
   await page.locator('[data-route-view]').selectOption('XZ');
   const toggle=page.locator('[data-route-deformed]');if(!await toggle.isChecked())await toggle.check();
   for(const [sel,value] of [['[data-route-deform-scale]','20'],['input[data-route-samples]','16']]){const l=page.locator(sel);if(await l.inputValue()!==value){await l.fill(value);await l.press('Tab');}await page.waitForFunction(({sel,value})=>document.querySelector(sel)?.value===value,{sel,value});}
   await page.waitForFunction(()=>{const s=document.querySelector('#n3d-svg'),h=document.querySelector('[data-static-execution]');return s?.dataset.routeProjection==='XZ'&&s.dataset.routeScale==='20'&&s.dataset.routeResultSamples==='16'&&s.dataset.routeResultCase==='BENCH'&&s.dataset.routeResultRevision===h?.dataset.staticProjectRevision&&s.dataset.routeRecoveredCount==='2'&&h?.dataset.staticPending==='false';});
   const pts=await page.locator('#n3d-svg [data-deformed-member]').evaluateAll(ns=>ns.flatMap(n=>Array.from(n.points,v=>[v.x,v.y])));
   const {L,q,EI}=b.hand,comparisons=pts.map(([x,y])=>{const expected=20*q*x*(L**3-2*L*x*x+x**3)/(24*EI);return {x,y,expected,match:near(y,expected,.001)};});
   rows.push({i,passed:comparisons.length===34&&comparisons.every(v=>v.match),matched:comparisons.filter(v=>v.match).length,total:comparisons.length,comparisons});
  }catch(e){rows.push({i,passed:false,reason:e.message});}
  await writeFile(path.join(dir,'SB02-transitions.json'),JSON.stringify(rows,null,2));
 }return rows;
}
