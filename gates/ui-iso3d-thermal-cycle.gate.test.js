import test from 'node:test';
import assert from 'node:assert/strict';
import {runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {projectIsoCaseResults} from '../src/iso3d/isoCaseResultProjection.js';
import {recoverySettings,contactFailures} from '../pipetools/js/iso3d/isoContactRecovery.js';
import {adaptiveContactSteps} from '../src/iso3d/solvers/engine/frame/adaptiveContactSteps.js';
import {contactTrialActivity} from '../src/iso3d/solvers/engine/frame/contactTrialActivity.js';
import {describeContactFailure} from '../src/iso3d/solvers/engine/frame/contactFailure.js';
import {STAINLESS_PIPE_GRADES} from '../src/db/stainlessPipeGrades.js';
import {STAINLESS_PIPE_GRADES as isolated} from '../src/iso3d/solvers/engine/props/stainlessPipeGrades.js';
import {resolveCatalogPipe} from '../src/iso3d/solvers/engine/props/catalogBridge.js';
import {pipeDimensionRecords} from '../src/db/runtimeCatalog.js';
test('isolated solver uses the catalog grade identities and dimension record rules',()=>{
 assert.deepEqual(isolated,STAINLESS_PIPE_GRADES);
 const base={id:'ref',nps:4,schedule:'40',odMm:114.3,wallMm:6.02};
 const grade={...base,id:'grade',dimensionRowId:'ref'};
 for(const variation of [{},{wallMm:4},{weightKgPerM:{value:12}},{weightKgPerM:{value:null}}]){
   const pipeRows=[base,{...grade,...variation}];
   const expected=pipeDimensionRecords(pipeRows,r=>r.odMm+'|'+r.wallMm);
   assert.deepEqual(resolveCatalogPipe(4,'40',{pipeRows}).candidateIds,expected.map(r=>r.id));
 }
});
const model=()=>({
 nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR',meta:{}},
 {id:'B',x:2000,y:0,z:0,meta:{contacts:[{id:'B:rest',nodeId:'B',axis:'z',sign:1,gapMm:0,frictionCoefficient:0.3}]}}],
 segments:[{id:'S1',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:114.3,thickness:6.02,material:'Carbon Steel',
  meta:{tOperate:500,tInstall:70,internalMPa:1.5,modulusMPa:200000,fluidDensityKgM3:1000,allowFamilyScreening:true}}],
});
const config={contactDefaultTangentialStiffnessNPerMm:10000,accelerationMmS2:[0,0,-9806.65]};
const solve=c=>runIsoSolver(model(),'spatial-frame-3d',{...config,...c});
test('crossing bilateral guides keep a closed bearing and report nonunique face loads',()=>{
 const doc=model();
 for(const axis of ['x','y'])doc.nodes[1].meta.contacts.push({
   id:'B:'+axis,nodeId:'B',axis,sign:1,bilateral:true,gapMm:0,frictionCoefficient:0.3
 });
 const out=runIsoSolver(doc,'spatial-frame-3d',{...config,spatialPath:'CYCLE',contactThermalSteps:2,contactSubsteps:2});
 assert.equal(out.raw.results.lastConvergedStep,'REHEAT');
 for(const step of out.raw.results.steps){
   const c=step.frame.results.contact;
   assert.equal(c.records.length,3);
   assert.ok(c.warnings.some(w=>w.includes('Individual face forces')));
   assert.ok(c.records.every(r=>r.active&&Math.abs(r.clearanceMm)<1e-7));
 }
});
test('Spatial replay preserves Auto histories, case results and configured friction',()=>{
 const auto=runIsoSolver(model(),'AUTO',config);
 const replay=solve({spatialPath:'REPLAY'});
 assert.equal(replay.contactAnalysis.basis,'HISTORY');
 assert.equal(replay.contactAnalysis.cases.OPE1.converged,true);
 assert.deepEqual(replay.contactAnalysis,auto.contactAnalysis);
 assert.deepEqual(projectIsoCaseResults(replay),projectIsoCaseResults(auto));
 assert.equal(solve({}).contactAnalysis.basis,'STATIC');
});
test('cycle carries accepted states and reverses friction without changing mechanical loads',()=>{
 const out=solve({spatialPath:'CYCLE',reverseThermalFactor:-0.2,contactRecovery:true});
 const steps=out.raw.results.steps;
 const cases=projectIsoCaseResults(out);
 assert.deepEqual(Object.keys(cases),['SUS','OPE','COOL','REVERSE','REHEAT']);
 assert.equal(steps.at(-1).id,'REHEAT');
 assert.equal(out.contactAnalysis.cases.COOL.loadSequence,'COOL_FROM_PREVIOUS_STEP');
 assert.equal(out.contactAnalysis.cases.REVERSE.thermalFactor,-0.2);
 let prior=null;
 for(const s of steps){
   assert.equal(s.referenceStep,prior?.id??null);
   assert.equal(s.frame.results.contactConverged,true);
   assert.ok(s.totalDissipationNmm>=(prior?.totalDissipationNmm??0));
   if(!s.id.startsWith('SUS'))assert.equal(s.frame.results.caseMechanicalFactor,1);
   prior=s;
 }
 const force=id=>steps.find(s=>s.id===id).transitions[0].frictionGlobalN[0];
 assert.ok(force('OPE')*force('COOL')<0);
 assert.ok(force('REVERSE')*force('REHEAT')<0);
 assert.equal(solve({spatialPath:'CYCLE',reverseThermalFactor:0}).ok,false);
});
test('cutback follows the negative load direction from the last accepted thermal factor',()=>{
 const plan=adaptiveContactSteps([1,-0.2].map((t,i)=>({id:String(i),settings:{caseThermalFactor:t,caseMechanicalFactor:1}})),{thermal:true,cycle:true});
 plan.start(1);
 assert.equal(plan.queue[1].settings.caseThermalFactor,0.7);
 assert.equal(plan.finish(1,{converged:false,iterations:12},'0'),true);
 assert.equal(plan.queue[1].settings.caseThermalFactor,0.85);
 assert.equal(plan.attempts[0].converged,false);
});
test('nonconverged history stops, refined retry preserves the model and tolerances',()=>{
 const original={...config,contactThermalSteps:3,contactMaxIterations:1,contactToleranceN:1e-6,spatialPath:'CYCLE'};
 const raw=solve(original),cases=projectIsoCaseResults(raw);
 assert.ok(contactFailures({status:'DONE',raw,cases}).length);
 assert.equal(cases.REHEAT.ok,false);
 const next=recoverySettings(original,{refine:true,iterations:300});
 assert.equal(next.contactThermalSteps,undefined);
 assert.equal(next.contactToleranceN,original.contactToleranceN);
 assert.equal(original.contactMaxIterations,1);
 assert.equal(solve(next).raw.results.lastConvergedStep,'REHEAT');
 assert.throws(()=>recoverySettings(original,{iterations:1001}));
 assert.throws(()=>recoverySettings(original,{iterations:300,substeps:129}));
 const retry=recoverySettings(original,{iterations:300,substeps:4});
 assert.equal(retry.contactSubsteps,4);
 assert.equal(retry.contactThermalSteps,original.contactThermalSteps);
 assert.equal(original.contactSubsteps,undefined);
});
test('chatter diagnostics include repeated stick-slip transitions',()=>{
 const activity=contactTrialActivity({trackContactTrials:true},1e-7);
 const q={id:'B',mode:'STICK',active:true,clearanceMm:0,normalReactionN:1,frictionLimitN:0.3,slipMm:[0,0],frictionN:[0,0]};
 for(const mode of ['STICK','SLIP','STICK'])activity.observe([{...q,mode}]);
 const failure=describeContactFailure({results:{contactConverged:false,contact:{records:[q],trialActivity:activity.snapshot()}}});
 assert.equal(failure.nodes[0].trial.stickSlipChanges,2);
});
test('thermal cycles reject missing or disabled thermal loading',()=>{
 const d=model();
 delete d.segments[0].meta.tOperate;
 assert.equal(runIsoSolver(d,'spatial-frame-3d',{...config,spatialPath:'CYCLE'}).ok,false);
 assert.equal(solve({spatialPath:'CYCLE',thermalEnabled:false}).ok,false);
});
test('thermal substeps preserve explicit reversal history, forces and energy at reported endpoints',()=>{
 const run=(steps,n)=>solve({spatialPath:'CYCLE',contactThermalSteps:steps,contactSubsteps:n}).raw.results;
 const fine=run(8,1),compact=run(2,4);
 assert.equal(compact.lastConvergedStep,'REHEAT');
 for(const id of ['OPE','COOL','REVERSE','REHEAT']){
   const a=fine.steps.find(s=>s.id===id),b=compact.steps.find(s=>s.id===id);
   assert.equal(b.frame.results.contact.substeps.length,4);
   assert.ok(Math.abs(a.totalDissipationNmm-b.totalDissipationNmm)<1e-5);
   for(const [i,v] of a.transitions[0].frictionGlobalN.entries())assert.ok(Math.abs(v-b.transitions[0].frictionGlobalN[i])<1e-6);
 }
 assert.equal(solve({contactSubsteps:0}).ok,false);
});
test('large-set predictors preserve forces on heating and reversal against cold solves',()=>{
 const doc={nodes:[],segments:[]};
 for(let i=0;i<10;i++){
   const {nodes:[a,b],segments:[s]}=model();
   a.y=b.y=500*i;
   a.id+=i;b.id+=i;s.id+=i;
   s.startNodeId=a.id;s.endNodeId=b.id;
   b.meta.contacts[0].id=b.id+':rest';b.meta.contacts[0].nodeId=b.id;
   doc.nodes.push(a,b);doc.segments.push(s);
 }
 const run=contactWarmStart=>runIsoSolver(doc,'spatial-frame-3d',{...config,spatialPath:'CYCLE',
   contactRampSustained:false,contactThermalSteps:2,contactWarmStart,contactRecovery:true}).raw.results;
 const warm=run(true),cold=run(false);
 assert.equal(warm.lastConvergedStep,'REHEAT');
 assert.equal(cold.lastConvergedStep,'REHEAT');
 assert.ok(warm.convergence.some(r=>r.start==='warm'));
 for(const [i,s] of warm.steps.entries()){
   assert.equal(s.transitions.length,10);
   for(const [j,r] of s.transitions.entries()){
     const q=cold.steps[i].transitions[j];
     assert.equal(r.id,q.id);
     assert.equal(r.to,q.to);
     assert.ok(Math.hypot(...r.frictionGlobalN.map((v,k)=>v-q.frictionGlobalN[k]))<1e-5);
   }
 }
});
test('a failed explicit path reports the rejected trial and its true accepted predecessor',()=>{
 const trial={iterations:2,records:[{id:'rest',nodeId:'B',mode:'OPEN',active:false,clearanceMm:-1,normalReactionN:0,frictionLimitN:0}]};
 const history={acceptedSteps:2,lastAcceptedMechanicalFactor:1,lastAcceptedThermalFactor:0.5,
   failure:{reason:'cutback stopped',contact:trial,stage:{stageId:'cool',m:1,t:0.25}}};
 const f=describeContactFailure({results:{contactConverged:false,contact:{records:[],history}}});
 assert.equal(f.lastAccepted.thermalFactor,0.5);
 assert.equal(f.thermalFactor,0.25);
 assert.equal(f.nodes[0].nodeId,'B');
});
