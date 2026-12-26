// Run from the checkout with an input directory containing *-review.json projects.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {resolveEngineeringIssue,engineeringIssues} from '../src/iso3d/isoEngineeringIssues.js';
import {runIsoSolver} from '../src/iso3d/isoSolverCompiler.js';
import {projectIsoCaseResults} from '../src/iso3d/isoCaseResultProjection.js';
import {projectIsoSolveResult} from '../src/iso3d/isoResultProjection.js';
import {verifyDimensionedWrench} from '../src/iso3d/solvers/engine/frame/wrenchAudit.js';
import {contactResiduals} from '../src/iso3d/solvers/engine/frame/contactFailure.js';
import {isoMaterialInputs,isoMaterialCode} from '../src/iso3d/isoMaterialLibrary.js';
const packs={};function materialConfig(doc,c){
for(let seg of doc.segments){const code=isoMaterialCode(seg,c.materialDataCode);packs[code]??=JSON.parse(fs.readFileSync('pipetools/data/iso-materials/v1/code-'+code+'.json'))}
const m=isoMaterialInputs(doc,packs,c.materialDataCode);return {...c,bundledMaterialRegistry:m.registry,bundledMaterialAssignments:m.assignments,bundledMaterialIssues:m.issues};}
const [dir,output,filter='',run='all']=process.argv.slice(2);
fs.mkdirSync(output,{recursive:true});
const save=(file,value)=>fs.writeFileSync(path.join(output,file+'.json'),JSON.stringify(value,null,2));
const inputs=fs.readdirSync(dir).filter(n=>n.endsWith('-review.json')&&n.startsWith(filter));
assert.ok(inputs.length);
for(const file of inputs){
 const project=JSON.parse(fs.readFileSync(path.join(dir,file)));
 const name=file.split('_')[0];
 let {doc,solverConfig:c}=project;
 assert.equal(engineeringIssues(doc).pending.length,0);
 const contacts=doc.nodes.flatMap(n=>n.meta?.contacts??[]);
 const changed=[];
 if(['SKETCH','WT01'].includes(name))for(const x of contacts){
   if(!x.bilateral&&x.frictionCoefficient===0){x.frictionCoefficient=0.30;changed.push(x.id);}
 }
 for(const [issue,d] of Object.entries(doc.restraintDecisions??{})){
   assert.ok(d.nodeId);
   if(engineeringIssues(doc).pending.includes(issue))doc=resolveEngineeringIssue(doc,issue,d.nodeId,
     'Verification copy only. Same attachment, assumed μ=0.30 for sliding surfaces. Previous mapping before friction override — '+d.reason);
 }
 assert.equal(engineeringIssues(doc).pending.length,0);
 if(name==='SKETCH')assert.equal(Object.keys(doc.restraintDecisions).length,10);
 Object.assign(c,{contactSustainedFriction:true,contactRampSustained:true,contactFriction:true,
   contactMaxIterations:Number(process.env.PTS_MAX_ITERATIONS??300),contactDefaultTangentialStiffnessNPerMm:10000});
 const basis={changed,coefficients:Object.fromEntries(Object.entries(Object.groupBy(contacts,v=>v.frictionCoefficient)).map(([mu,items])=>[mu,items.length])),
   assumption:'Test only. μ=0.30 on changed one-way contacts, otherwise retained. Default kt=10000 N/mm, reverse=-0.1 of model thermal strain.'};
 if(run==='all'||run.split(',').includes('auto'))save(name+'-friction',{...project,doc,solverMode:'AUTO',solverConfig:c});
 for(const key of ['auto','static','cycle','refined','replay']){
   if(run!=='all'&&!run.split(',').includes(key))continue;
   const cycle=['cycle','refined'].includes(key);
   const mode=key==='auto'?'AUTO':'spatial-frame-3d';
   const settings={...c,...(cycle?{spatialPath:'CYCLE',reverseThermalFactor:-0.1}:{}),
     ...(key==='replay'?{spatialPath:'REPLAY'}:{}),...(key==='refined'?{contactThermalSteps:8,contactSubsteps:Number(process.env.PTS_SUBSTEPS??1)}:{})};
   console.log(new Date().toISOString(),name,key);
   const out=runIsoSolver(doc,mode,materialConfig(doc,settings));
   const cases=projectIsoCaseResults(out)??{STATIC:projectIsoSolveResult(out)};
   const results=Object.fromEntries(Object.entries(cases).map(([id,r])=>[id,{status:r.status,reason:r.reason,
     ratio:r.maxRatio,stressMPa:r.maxStressMPa,member:r.governingSegmentId,dispMm:r.maxDispMm}]));
   const frames=cycle?out.raw?.results.steps:key==='static'?[{id:'STATIC',frame:out.raw}]:
     Object.entries(out.raw?.results.cases??{}).map(([id,row])=>({id,frame:row.frame}));
   const steps=(frames??[]).map(({id,frame,referenceStep,totalDissipationNmm})=>{
     const r=frame?.results;
     if(!r?.contactConverged)return {id,converged:false};
     const records=r.contact.records;
     const supports=records.map(q=>({id:q.id,mode:q.mode,normalN:q.normalReactionN,forceN:q.frictionGlobalN,
       slipMm:q.slipGlobalMm,limitN:q.frictionLimitN,issues:contactResiduals(q,1e-6,1e-7)}));
     const check=verifyDimensionedWrench(r.equilibriumWrench);
     return {id,referenceStep,substeps:r.contact.substeps,displacements:Object.fromEntries(Object.entries(r.nodeResults).map(([id,n])=>[id,n.displacement.slice(0,3)])),converged:true,m:r.caseMechanicalFactor,t:r.caseThermalFactor,
       iterations:r.contact.iterations,thermal:r.thermalLoadBasis,workNmm:totalDissipationNmm,
       maxFrictionN:Math.max(...supports.map(s=>Math.hypot(...s.forceN))),
       maxReactionN:Math.max(...Object.values(r.nodeResults).map(n=>Math.hypot(...n.reaction.slice(0,3)))),
       balance:check.passed,failures:check.checks.filter(x=>!x.passed),supports};
   });
   if(key==='refined'){
     save(name+'-cycle',{...project,doc,solverMode:mode,solverConfig:settings});
     const sustained=steps.filter(s=>s.id.startsWith('SUS'));
     if(sustained.at(-1)?.id==='SUS'&&sustained.every(s=>s.converged))save(name+'-schedule',sustained.map(s=>s.m));
   }
   const trace=out.contactAnalysis?.paths??[];
   const failures=[out.contactFailure,...trace.map(p=>p.failure),...Object.values(cases).map(r=>r.contactFailure)].filter(Boolean);
   const complete=!!out.ok&&steps.length>0&&!failures.length&&steps.every(s=>s.converged&&s.balance&&s.supports.length===contacts.length&&s.supports.every(q=>!q.issues.length))&&
      (!cycle||(['SUS','OPE','COOL','REVERSE','REHEAT'].every((id,i)=>steps.some(s=>s.id===id&&s.m===1&&s.t===[0,1,0,-0.1,1][i]&&(i===0||s.thermal==='THERMAL_INCLUDED')))&&
      steps.every((s,i)=>!i||s.referenceStep===steps[i-1].id&&s.workNmm>=steps[i-1].workNmm)))&&steps.some(s=>s.maxFrictionN>0);
   save(name+'-'+key,{basis,settings,mode,solver:out.solverId,status:out.status,results,complete,steps,
     attempts:trace.map(p=>p.attempts),failures,warnings:out.warnings,historyWarnings:out.raw?.contactHistories?.map(p=>p.warnings)});
   console.log(name,key,out.status,'equilibrium',complete,'steps',steps.length,'failed',failures[0]?.reason,results);
   if(!complete)process.exitCode=1;
 }
}
