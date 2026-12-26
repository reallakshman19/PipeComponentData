// Optional local integration check. Run from the checkout root with Playwright available.
import {combinedInputs} from './iso-combined-loads.mjs';
import {reviewModel} from './iso-review-models.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {engineeringRows} from '../pipetools/js/iso3d/isoEngineeringRows.js';
import assert from 'node:assert/strict';
function audit(project){
 const {doc,solverConfig:config={}}=project;
 const {groups,ready}=engineeringRows({},{doc,config},'AUTO');
 const rows=groups.Inputs.rows;
 const stored=rows.filter(r=>r.value.layer==='Stored');
 const key=(sheet,id,path)=>JSON.stringify([sheet,id,path]);
 const map=new Map(stored.map(r=>[key(r.jump,r.target,r.field),r.value.value]));
 assert.equal(map.size,stored.length);
 let total=0;
 function verify(sheet,id,obj,path=''){
  if(obj&&typeof obj==='object'&&Object.keys(obj).length){
   for(const [name,value] of Object.entries(obj))verify(sheet,id,value,path?path+'.'+name:name);
  }else{
   const k=key(sheet,id,path);
   assert.ok(map.has(k),k);
   assert.deepEqual(map.get(k),obj,k);
   total++;
  }
 }
 for(const [sheet,list] of [['Nodes',doc.nodes],['Members',doc.segments]]){
  for(const r of list)verify(sheet,r.id,r);
 }
 for(const [id,value] of Object.entries(doc.caseInputs??{})){
  if(groups.Cases.rows.some(r=>r.id===id))verify('Cases',id,value);
 }
 verify('Settings','Solver',config);
 assert.equal(total,stored.length);
 for(const b of ready.blockers)assert.ok(groups.Issues.rows.some(r=>r.id===b&&(r.jump||r.cells[0]==='Open')),b);
 console.log('Nodes',doc.nodes.length,'Members',doc.segments.length,'Stored',total,'Compiled',rows.filter(r=>r.value.layer==='Compiled').length,'Archived',rows.filter(r=>r.value.layer==='Archived').length,'Blockers',ready.blockers.length);
}

const {chromium}=createRequire(import.meta.url)('playwright');
const folder=process.argv[2];
assert.ok(folder,'Supply the directory containing the three model files.');
for(const i of [0,1,2]){
 if(process.argv[3]&&process.argv[3]!==String(i))continue;
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const p=await browser.newPage({viewport:{width:1250,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  await p.route('**/*',r=>{
   const url=new URL(r.request().url()),f=path.resolve('.'+decodeURIComponent(url.pathname));
   if(url.origin!=='http://localhost'||!f.startsWith(process.cwd()+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return r.abort();
   return r.fulfill({path:f});
  });
  await p.goto('http://localhost/pipetools/index.html');
  const click=name=>p.getByRole('button',{name,exact:true}).first().click();
  const file=['WT01_C2_2X_pipetools','SKETCH_12IN_300_pipetools','SYS-177A_pipetools_project'][i];
  const src=JSON.parse(fs.readFileSync(path.join(folder,file+'.json'),'utf8'));
  let project=reviewModel(src,i);
  const receipts=[];
  audit(project);
  const load=async obj=>{await p.locator('input[data-iso-uxml-file]').setInputFiles({name:'audit-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(obj))});await p.waitForTimeout(800)};
  await p.getByText('3D Iso Draw',{exact:true}).first().click();
  const dlg=p.locator('dialog.iso-engineering'),tab=name=>dlg.locator('nav').getByRole('button',{name:new RegExp('^'+name)}).click();
  const field=name=>dlg.getByLabel(name,{exact:true});
  const row=id=>dlg.getByRole('cell',{name:id,exact:true}).first().click();
  const stage=async()=>{await click('Stage row');assert.match(await dlg.locator('output').innerText(),/Row staged/)};
  const add=async(k,v)=>{await field('Field to add').selectOption({label:k});if(v!==undefined)await field('New field value').fill(v);await dlg.locator('aside > .et-add button').click()};
  const open=async()=>{await click('Engineering Table');if(await dlg.getByText('Enter Edit').count())await dlg.getByText('Enter Edit').click()};
  const download=async sel=>{
   const event=p.waitForEvent('download',{timeout:60000});
   await p.locator(sel).first().click();
   const dl=await event;
   try{return JSON.parse(fs.readFileSync(await dl.path(),'utf8'));}
   finally{await dl.delete();}
  };
  if(i===1){
   await p.locator('input[data-iso-uxml-file]').setInputFiles(path.join(folder,'SKETCH_12IN_300.uxml'));
   const popup=p.locator('dialog.iso-shoe-review');
   await popup.waitFor();
   assert.equal(await popup.locator('[data-include]:checked').count(),10);
   await popup.locator('[data-preview]').click();
   assert.match(await popup.locator('output').innerText(),/10 mapped · 0 unresolved/);
   await popup.locator('[data-apply]').click();
   await popup.waitFor({state:'hidden'});
   const imported=await download('[data-iso-action="save-project"]');
   assert.equal(Object.values(imported.doc.restraintDecisions).filter(d=>d.nodeId).length,10);
  }
  await load(project);
  await open();assert.equal(await dlg.locator('textarea').count(),0);
  if(i===1){
   assert.equal(await dlg.locator('header button').first().innerText(),'10 blockers');
   await click('Review SHOE restraints');
   const pop=p.locator('dialog.iso-shoe-review');
   assert.equal(await pop.locator('[data-include]:checked').count(),10);
   assert.equal(await pop.locator('[data-attachment]').inputValue(),'midpoint');
   assert.equal(await pop.locator('details[open]').count(),0);
   assert.equal(await pop.locator('[data-gap][value="3"]').count(),3);
   await pop.locator('[data-preview]').click();
   assert.match(await pop.locator('output').innerText(),/10 mapped · 0 unresolved/);
   await pop.locator('summary').last().click();
   await pop.locator('[data-gap]').last().fill('4');
   assert.ok(await pop.locator('[data-apply]').isDisabled());
   await pop.locator('[data-gap]').last().fill('3');
   await pop.locator('[data-preview]').click();
   await pop.locator('[data-apply]').click();
   await click('Apply changes');
   await dlg.waitFor({state:'hidden'});
   project=await download('[data-iso-action="save-project"]');
   await load(project);await open();
  }
  console.log(file,await dlg.locator('header button').first().innerText());
  if(i===0){
  await tab('Members');await row('S13');
  const volume=Number(await field('meta.fluidVolumeMm3').inputValue());
  assert.ok(volume>0);
  await field('Remove meta.fluidVolumeMm3').click();await stage();
  const popup=p.getByRole('dialog',{name:'Review suggested inputs'});
  await click('Suggest component inputs');
  await popup.getByRole('button',{name:'Cancel'}).click();
  await click('Suggest component inputs');
  await popup.getByRole('button',{name:'Clear shown'}).click();
  assert.ok(await popup.getByText('Confirm and stage').isDisabled());
  const include=popup.getByLabel('Include S13',{exact:true});
  await include.check();
  await popup.locator('summary').filter({hasText:'S13 ·'}).click();
  const od=popup.getByLabel('S13 localSolid.solidStations.0.odMm',{exact:true});
  const initial=await od.inputValue();
  await od.fill('0');await popup.getByText('Confirm and stage').click();
  assert.match(await popup.locator('output').innerText(),/station/);
  await od.fill(initial);
  await popup.getByText('Confirm and stage').click();await row('S13');
  assert.equal(Number(await field('meta.fluidVolumeMm3').inputValue()),volume);
  await click('Undo staged');await click('Undo staged');
  await row('S21');
  await field('meta.reducerSection.normalWallMm').fill('5');await stage();await click('Undo staged');
  await row('S13');
  if(!await field('meta.rigidSection.normalFactor').isVisible())await dlg.locator('details[data-path="meta.rigidSection"] > summary').click();
  await field('meta.rigidSection.normalFactor').fill('1.2');await stage();await click('Undo staged');
  await row('S10');await add('meta.bendFactorMethod','CIRCULAR_BEND_SCREEN');await stage();await click('Undo staged');
  await tab('Settings');
  await add('nodeLoadTerms');
  await field('nodeLoadTerms.0.nodeId').selectOption('N2');
  await field('nodeLoadTerms.0.value').fill('87');
  await stage();await field('Remove nodeLoadTerms.0').click();await stage();
  await field('Remove nodeLoadTerms').click();await stage();
  await tab('Cases');await row('OPE2');
  await field('Field to add').selectOption({label:'Selected node · movement.x'});
  await field('Override node').selectOption('N2');await field('New field value').fill('0.5');await click('Set field');
  await field('enabled').selectOption('true');await stage();
  assert.equal(await field('nodeOverrides.N2.movement.x').inputValue(),'0.5');
  await click('Undo staged');
  await tab('Nodes');await row('N2');await add('meta.componentPointMasses');
  await field('meta.componentPointMasses.0.massKg').fill('5');await stage();
  await field('Remove meta.componentPointMasses').click();await stage();
  await click('Undo staged');await click('Undo staged');
  console.log('nested passed');
  }
  assert.equal(await dlg.locator('header button').first().innerText(),'0 blockers');
  await tab('Nodes');await row('N2');await add('meta.loads.z','-5');await field('meta.loads.z').fill('-15');await stage();
  await field('Remove meta.loads.z').click();await stage();
  await tab('Members');await row('S3');const press=await field('meta.internalMPa').inputValue();
  await field('meta.internalMPa').fill('2.73');await stage();await click('Undo staged');assert.equal(await field('meta.internalMPa').inputValue(),press);
  await tab('Cases');await row('hydrotest');await field('Field to add').selectOption({label:'Selected member · internalMPa'});await field('Override member').selectOption('S3');
  const hydro=Number(press)+0.01;await field('New field value').fill(String(hydro));await click('Set field');await stage();
  await click('Apply changes');await dlg.waitFor({state:'hidden'});
  const saved=await download('[data-iso-action="save-project"]');assert.equal(saved.doc.caseInputs.hydrotest.memberPressuresMPa.S3,hydro);assert.equal(saved.doc.nodes.find(n=>n.id==='N2').meta.loads.z,undefined);
  // Reopen the edit test, then restore and round-trip the unperturbed review copy for all four runs.
  await load(saved);await open();await tab('Cases');await row('hydrotest');
  assert.equal(Number(await field('memberPressuresMPa.S3').inputValue()),hydro);
  await click('Back to model');await load(project);
  const review=await download('[data-iso-action="save-project"]');
  assert.deepEqual(review.doc.caseInputs,project.doc.caseInputs);
  if(i===1){
   const decisions=Object.values(review.doc.restraintDecisions);
   assert.equal(decisions.length,10);
   assert.equal(new Set(decisions.map(r=>r.nodeId).filter(Boolean)).size,10);
  }
  await load(review);
  await p.locator('[data-iso-open=solver]').first().click();

  for(const mode of ['AUTO','ISO_CASES','spatial-frame-3d','gc3d-cantilever']){
   if(process.argv[4]==='branch'&&mode!=='gc3d-cantilever')continue;
   await p.locator('[data-iso-solver-select]').selectOption(mode);
   await p.locator('[data-iso-run-solve]').click();
   await p.locator('[data-iso-run-solve]').waitFor({timeout:600000});
   const results=await download('[data-iso-export-results]');
   console.log(file,mode,results.status,results.raw?.status,results.identity?.inputFingerprint,results.result?.maxStressMPa,results.raw?.contactFailure?.reason,results.raw?.raw?.warnings?.[0]?.slice(0,100));
   assert.equal(results.status,'DONE');
   assert.ok(['PARTIAL','FAILED','CALCULATED','PASSED'].includes(results.raw.status),results.raw.status);
   assert.ok(Number.isFinite(results.result.maxStressMPa));
   assert.equal(results.identity.mode,mode);
   if(['AUTO','ISO_CASES'].includes(mode)){
    assert.equal(results.raw.raw.results.cases.HYD.frame.results.elementResults.S3.pressure.internalMPa,Number(press));
    assert.equal(results.raw.raw.results.cases.OPE1.frame.results.elementResults.S3.pressure.internalMPa,Number(press));
   }
   if(i===1){
    assert.equal(results.raw.warnings.filter(w=>w.includes('Excluded from analysis')).length,0);
    assert.equal(results.raw.warnings.filter(w=>w.includes('at source XYZ')).length,10);
   }
   const raw=results.raw.raw,body=raw.results,op=body.cases?.OPE1;
   if(mode==='gc3d-cantilever'){
    const leg=body.legResults.find(l=>l.segmentId===results.result.governingSegmentId);
    assert.ok(Math.abs(leg.SE_psi*0.006894757293168361-results.result.maxStressMPa)<1e-6);
   }
   const frame=op?.frame??body.frame??raw, r=frame.results;
   assert.equal(r.contact.converged,true);
   assert.deepEqual(r.coverage.missingRigidMass,[]);
   for(const state of op?Object.values(body.cases).map(c=>c.frame.results):[r]){
    assert.deepEqual(state.coverage.unavailableFluid,[]);
    assert.ok(Math.abs(state.massProperties.deltaKg)<1e-6);
    assert.equal(state.contact.converged,true);
    assert.equal(state.coverage.incompleteFitting,false);
    assert.equal(state.coverage.unverifiedBodies.length,[12,21,38][i]);
    if(i===0)assert.deepEqual(state.coverage.unavailableInsulation,[]);
   }
   if(i===1)for(const d of Object.values(review.doc.restraintDecisions)){
    assert.ok(r.nodeResults[d.nodeId],d.nodeId);
    const n=review.doc.nodes.find(n=>n.id===d.nodeId);
    if(n.restraint==='ANCHOR')assert.ok(r.nodeResults[d.nodeId].displacement.every(v=>Math.abs(v)<1e-8));
    else assert.ok(r.contact.records.some(c=>c.nodeId===d.nodeId));
   }
   if(process.env.ISO_REVIEW_DIR&&op){
    const inputs=combinedInputs(review.doc,body.cases);
    if(i===2)for(const name of ['SUS','OPE1','HYD']){
     const x=inputs.find(c=>c.id==='S41'&&c.name===name);
     assert.ok(x.retainedMPa>x.limit&&x.caseStatus==='FAILED','S41 '+name);
    }
    fs.writeFileSync(path.join(process.env.ISO_REVIEW_DIR,file+'-'+mode+'-loads.json'),
     JSON.stringify({fingerprint:results.identity.inputFingerprint,inputs}));
   }
   const sections={},bends={},reducers={};
   for(const s of review.doc.segments){
    const id=s.id;
    if(s.type==='REDUCER'){
     const check=r.elementResults[id].reducerRecovery;
     assert.ok(Number.isFinite(check?.peak?.result.governing.vonMisesMPa),id);
     assert.ok(Number.isFinite(check.solid?.meshChangePct),id+JSON.stringify(check.solid?.warnings));
     assert.ok(check.peak.result.governing.vonMisesMPa>=check.solid.stressMPa);
     if(op){
      assert.ok(op.members[id].stressMPa>=check.solid.stressMPa);
      if(op.members[id].ratio>1)assert.equal(op.members[id].status,'FAILED');
     }
     reducers[id]={...check,limitMPa:op?.members[id]?.allowableMPa??s.meta.allowableMPa};
    }
    if(s.type==='ELBOW'){
     const factors=r.componentResults[id]?.fittingResolution?.factors;
     assert.ok(factors?.sifInPlane>=1&&factors.flexibilityInPlane>=1,id);
     assert.match(factors.method,/^B31J2017_/);
     if(i===1&&['S78','S99'].includes(id))assert.equal(factors.rigidEnds,0);
     bends[id]=factors;
    }
    if(s.meta.rigidSection){
     const check=r.rigidResults[id].sectionAssessment;
     assert.ok(Number.isFinite(check?.stressMPa),id);
     assert.ok(Number.isFinite(check.solid?.meshChangePct),id+JSON.stringify(check.solid?.warnings));
     assert.ok(check.stressMPa>=check.referenceMPa&&check.stressMPa>=check.solid.stressMPa);
     assert.ok(Number.isFinite(check.transverseShearMPa));
     const mass=r.rigidResults[id].mass;
     assert.ok(Math.abs(mass.fluidKg-s.meta.fluidVolumeMm3*1e-9*s.meta.fluidDensityKgM3)<1e-6,id);
     sections[id]={...check,fluidKg:mass.fluidKg};
    }
   }
   if(i===1&&op)assert.equal(op.members.S74.status,'FAILED');
   if(i===2&&op)for(const id of ['S56','S8','S41'])assert.equal(op.members[id].status,'FAILED');
   if(mode==='spatial-frame-3d'&&results.result.maxRatio>1)
    assert.match(await p.locator('body').innerText(),/Limit exceeded · partial coverage/);
   const receipt={mode,sections,bends,reducers,status:results.raw.status,fingerprint:results.identity.inputFingerprint,
    insulationKg:r.massProperties.insulationKg,fluidKg:r.massProperties.fluidKg,massWarnings:r.massProperties.warnings,frame:frame.status,converged:r.contact.converged,coverage:r.coverage,knownKg:r.totalMassKg,
    stressMPa:results.result.maxStressMPa,governing:results.result.governingSegmentId,projectedRatio:results.result.maxRatio,screenRatio:body.maxRatio,
    fittings:frame.warnings.filter(w=>w.includes('Automatic bend factors unavailable')),
    cases:Object.fromEntries(Object.entries({...body.cases,...body.ranges}).map(([k,c])=>{
     const members=Object.entries(c.members??{});
     const solids=Object.fromEntries(Object.entries(c.frame?.results.elementResults??{}).filter(([,e])=>e.reducerRecovery?.solid)
      .map(([id,e])=>[id,{peak:e.reducerRecovery.solid.stressMPa,meshChangePct:e.reducerRecovery.solid.meshChangePct,
       governingMPa:c.members[id].stressMPa,limitMPa:c.members[id].allowableMPa,status:c.members[id].status}]));
     return [k,{status:c.status,solids,fluidKg:c.frame?.results.massProperties.fluidKg,partial:members.filter(([,m])=>m.status==='PARTIAL').map(([id])=>id),
      failed:members.filter(([,m])=>m.status==='FAILED').map(([id,m])=>[id,m.ratio,m.stressMPa,m.allowableMPa])}];
    }))};
   receipts.push(receipt);
   console.log('verified',mode);
  }
  await open();
  await tab('Last solve');
  assert.ok(await dlg.locator('tbody tr').count());
  await tab('Component checks');
  assert.ok(await dlg.locator('tbody tr').count());
  await click('Back to model');
  if(process.env.ISO_REVIEW_DIR){
   const output=path.join(process.env.ISO_REVIEW_DIR,file+'-review');
   if(process.argv[4]==='branch'){
    const previous=JSON.parse(fs.readFileSync(output+'-results.json','utf8'));
    assert.equal(previous.at(-1).fingerprint,receipts[0].fingerprint);
    assert.equal(previous.at(-1).stressMPa,receipts[0].stressMPa);
    receipts.unshift(...previous.slice(0,-1));
   }
   fs.writeFileSync(output+'.json',JSON.stringify(review));
   fs.writeFileSync(output+'-results.json',JSON.stringify(receipts,null,2));
  }
  await p.close();
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
}
