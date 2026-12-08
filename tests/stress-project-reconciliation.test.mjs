import assert from 'node:assert/strict';
import test from 'node:test';
import {solveStressProjectKernel,solveSpatialFrameKernel} from '../src/engine/index.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),a+' != '+b);
const A=Math.PI*(50**2-45**2),Z=Math.PI/4*(50**4-45**4)/50,E=200000,P=10,C=P*45**2/(50**2-45**2);
const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE'}],segments:[{id:'S',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'TEST',meta:{modulusMPa:E,thermalStrain:.001,poisson:.3,massKg:0}}]};
const settings={accelerationMmS2:[0,0,0],pressure:{internalMPa:P,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'},thermalEnabled:false};
test('Main compatibility: pressure strain and restrained axial force use actual solver',()=>{
 for(const linearSolver of ['dense','sparse']){
 const f=solveSpatialFrameKernel(geometry,{...settings,linearSolver});near(f.results.nodeResults.B.displacement[0],.4*C/E*1000);near(f.results.elementResults.S.pressure.axialMembraneMPa,C);
 const g={...geometry,nodes:geometry.nodes.map(n=>({...n,restraint:'ANCHOR'}))};const fixed=solveSpatialFrameKernel(g,{...settings,linearSolver});near(fixed.results.nodeResults.A.reaction[0],.4*C*A);near(fixed.results.elementResults.S.localEndForces[6],-.4*C*A);
 }
});
test('Main compatibility: signed reversal, ordered nodal loads and actual checkpoint load factors',()=>{
 const g={...geometry,segments:geometry.segments.map(s=>({...s,meta:{...s.meta,thermalStrain:0}}))},before=JSON.stringify(g);
 const project={frameSettings:{...settings,pressure:{internalMPa:0,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'}},stressBasis:{source:'Analytical fixture',codeEdition:'Screening fixture',hotAllowableMPa:100,displacementAllowableMPa:200},cases:[{id:'POS',kind:'OPERATING',settings:{nodeLoadTerms:[{nodeId:'B',dof:'z',value:1000,mode:'ADD'}]}},{id:'NEG',kind:'OPERATING',settings:{nodeLoadTerms:[{nodeId:'B',dof:'z',value:-1000,mode:'ADD'}]}},{id:'H',kind:'HISTORY',stageId:'HALF'}],loadHistory:[{id:'HALF',m:.5,t:0,steps:1}],combinations:[{id:'R',category:'DISPLACEMENT',caseId:'POS',referenceCaseId:'NEG'}]};
 const r=solveStressProjectKernel({geometry:g,project});near(r.results.combinations.R.records.S.stressMPa,2e6/Z);near(r.results.frames.H.results.caseMechanicalFactor,.5);near(r.results.frames.H.results.caseThermalFactor,0);assert.equal(JSON.stringify(g),before);
});
