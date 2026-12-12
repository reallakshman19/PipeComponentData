// Actual browser import / worker / export witness. Independent closed-form reference; no production imports.
import path from 'node:path';
import {readFile,writeFile} from 'node:fs/promises';
const near=(a,b,t=1e-6)=>Number.isFinite(a)&&Math.abs(a-b)<=Math.max(t,Math.abs(b)*1e-6);
function section(D,t){const d=D-2*t;return {A:Math.PI*(D**2-d**2)/4,I:Math.PI*(D**4-d**4)/64};}
export function auditCantileverProjection(b,projection,scale,paths){
 const m=b.geometry.segments[0],L=b.geometry.nodes.find(n=>n.id==='B').x-b.geometry.nodes.find(n=>n.id==='A').x;
 const {A,I}=section(m.diameter,m.thickness),E=m.meta.modulusMPa,F=b.baseSettings.nodeOverrides.B.loads;
 const points=paths.length===1?paths[0]:[],stretch=1+scale*F.x/(E*A);
 const rows=points.map(([px,py])=>{const x=px/stretch,trans=projection==='XY'?(F.y*x*x*(3*L-x)/6+F.rz*x*x/2)/(E*I):(F.z*x*x*(3*L-x)/6-F.ry*x*x/2)/(E*I),expected=-scale*trans;return {stationMm:x,actualProjectedMm:py,expectedProjectedMm:expected,errorMm:py-expected,match:near(py,expected,.001)};});
 return {projection,scale,samples:rows.length,passed:rows.length>=17&&near(rows[0]?.stationMm,0,.001)&&near(rows.at(-1)?.stationMm,L,.001)&&rows.every((r,i)=>r.match&&(i===0||r.stationMm>rows[i-1].stationMm)),rows};
}
export async function runSB01LiveFalsifiers(page,project,baseline,dir){
 const panel=page.locator('details[data-record-workspace="NETWORK_3D"]');
 const open=async n=>{await n.waitFor({state:'visible',timeout:30000});if(!await n.evaluate(e=>e.open))await n.locator(':scope > summary').click();};
 const result=baseline.result.results.cases.BENCH.frame.results;
 const expectedBase=result.nodeResults.B.displacement;
 const get=async(label,p)=>{
  await page.locator('[data-portable-file]').setInputFiles({name:label+'.engineering.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
  await page.waitForFunction(name=>document.querySelector('[data-portable-name]')?.value===name&&document.querySelector('[data-static-execution]')?.dataset.staticExecution==='worker'&&document.querySelector('[data-static-execution]')?.dataset.staticPending==='false',p.name,{timeout:60000});
  await open(panel);const [d]=await Promise.all([page.waitForEvent('download',{timeout:30000}),panel.locator('[data-engineering-export="json"]').click()]);
  const file=path.join(dir,'SB-01-'+label+'-actual.json');await d.saveAs(file);
  return JSON.parse(await readFile(file,'utf8'));
 };
 const rows=[];
 const mutation=async(id,edit,verify)=>{
  const p=structuredClone(project);p.id='IR-SB-01-'+id;p.name='SB-01 live '+id;
  try{edit(p);const a=await get(id,p),caseId=p.settings.candidateNetwork.displayCaseId,frame=a.result.results.cases[caseId].frame.results;
   const identity=a.sourceId===p.id&&a.selectedCaseId===caseId;
   const witness=verify(frame,a,p);rows.push({id,identity,...witness,passed:identity&&witness.passed});
  }catch(e){rows.push({id,passed:false,reason:e.message});}
  await writeFile(path.join(dir,'SB-01-live-falsifiers.json'),JSON.stringify({schema:'sb01-live-falsifiers/v1',revision:process.env.GITHUB_SHA??'local',baselineId:baseline.sourceId,baselineRevision:baseline.projectRevision,rows},null,2));
 };
 const caseSettings=p=>p.settings.candidateNetwork.projectCaseSpec.cases[0].settings;
 const forces=p=>caseSettings(p).nodeOverrides.B.loads;
 const calc=p=>{const m=p.geometry.segments[0],L=p.geometry.nodes.find(n=>n.id==='B').x-p.geometry.nodes.find(n=>n.id==='A').x,{A,I}=section(m.diameter,m.thickness),E=m.meta.modulusMPa,F=forces(p);return {uz:(F.z*L**3/3-F.ry*L**2/2)/(E*I),ux:F.x*L/(E*A),my:-(F.ry-L*F.z)};};
 const physics=(f,p)=>{const e=calc(p),u=f.nodeResults.B.displacement[2],my=f.nodeResults.A.reaction[4];return {expected:e,actual:{uz:u,my,ux:f.nodeResults.B.displacement[0]},passed:near(u,e.uz)&&near(my,e.my)&&near(f.nodeResults.B.displacement[0],e.ux)};};
 await mutation('CF1-load-sign',p=>forces(p).z*=-1,(f,a,p)=>{const w=physics(f,p);return {...w,passed:w.passed&&!near(f.nodeResults.B.displacement[2],expectedBase[2])};});
 await mutation('CF2-wall-thickness',p=>p.geometry.segments[0].thickness*=1.1,(f,a,p)=>{const w=physics(f,p);return {...w,passed:w.passed&&!near(f.nodeResults.B.displacement[2],expectedBase[2])};});
 await mutation('CF3-restraint',p=>{caseSettings(p).nodeOverrides.B.restraint={z:true};},f=>({actual:{uz:f.nodeResults.B.displacement[2],reaction:f.nodeResults.B.reaction[2]},passed:near(f.nodeResults.B.displacement[2],0)&&Math.abs(f.nodeResults.B.reaction[2])>1}));
 await mutation('CF4-member-length',p=>p.geometry.nodes.find(n=>n.id==='B').x*=1.25,(f,a,p)=>{const w=physics(f,p);return {...w,passed:w.passed&&!near(f.nodeResults.B.displacement[2],expectedBase[2])};});
 await mutation('CF5-case-identity',p=>{p.settings.candidateNetwork.projectCaseSpec.cases[0].id='ALT';p.settings.candidateNetwork.displayCaseId='ALT';},(f,a,p)=>({actualCase:a.selectedCaseId,passed:a.selectedCaseId==='ALT'&&!Object.hasOwn(a.result.results.cases,'BENCH')&&physics(f,p).passed}));
 await mutation('GF1-node-order',p=>p.geometry.nodes.reverse(),f=>({actual:f.nodeResults.B.displacement,passed:f.nodeResults.B.displacement.every((v,i)=>near(v,expectedBase[i]))}));
 try{
  // Return to original project, then use actual application save and reopen, not an in-memory copy.
  await get('GF2-original',project);
  const owner=page.locator('[data-n3-section="portable-project"]');await open(owner);
  const [d]=await Promise.all([page.waitForEvent('download',{timeout:30000}),owner.locator('[data-portable-save]').click()]);
  const file=path.join(dir,'SB-01-GF2-saved.engineering.json');await d.saveAs(file);
  const saved=JSON.parse(await readFile(file,'utf8')),a=await get('GF2-reopened',saved),f=a.result.results.cases.BENCH.frame.results;
  rows.push({id:'GF2-save-reopen',sourceId:a.sourceId,caseId:a.selectedCaseId,passed:a.sourceId===project.id&&a.selectedCaseId==='BENCH'&&f.nodeResults.B.displacement.every((v,i)=>near(v,expectedBase[i]))});
 }catch(e){rows.push({id:'GF2-save-reopen',passed:false,reason:e.message});}
 await writeFile(path.join(dir,'SB-01-live-falsifiers.json'),JSON.stringify({schema:'sb01-live-falsifiers/v1',revision:process.env.GITHUB_SHA??'local',baselineId:baseline.sourceId,baselineRevision:baseline.projectRevision,rows},null,2));
 return rows;
}
