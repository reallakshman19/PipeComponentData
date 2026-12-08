import test from 'node:test';
import assert from 'node:assert/strict';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {validateJunctionStiffness} from '../src/engine/frame/junctionMechanics.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const pipe={id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'};
const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[pipe]};
const settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0};
test('six DOF junction adds exact series compliance and recovers signed hotspot stress',()=>{
 const k=10000,P=1000,A=Math.PI*(100**2-90**2)/4;
 const model={...g,nodes:[...g.nodes,{id:'C',x:1000,y:0,z:0}],junctions:[{id:'J',startNodeId:'B',endNodeId:'C',axis:[1,0,0],stiffness:[k,k,k,1e8,1e8,1e8],source:'analytic benchmark',hotspots:[{id:'H',stressCoefficients:[.02,0,0,0,0,0]}]}]};
 for(const linearSolver of ['dense','sparse']){
 const r=solveSpatialFrameKernel(model,{...settings,linearSolver,nodeOverrides:{C:{loads:{x:P}}}}),j=r.results.junctionResults.J;
 near(r.results.nodeResults.C.displacement[0],P*1000/(200000*A)+P/k);near(j.relativeLocalDof[0],P/k);near(j.localWrench[0],P);near(j.peakAbsoluteHotspotMPa,20);near(j.energyNmm,P*P/(2*k));near(r.results.nodeResults.A.reaction[0],-P);
 }
});
test('coupled stiffness rejects nonsymmetric and indefinite inputs',()=>{
 const a=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>i===j?1:0));a[0][1]=2;assert.throws(()=>validateJunctionStiffness(a),/symmetric/);a[1][0]=2;assert.throws(()=>validateJunctionStiffness(a),/semidefinite/);
});

import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
test('load reversal retains sliding reference and accumulates friction dissipation',()=>{
 const A=Math.PI*(100**2-90**2)/4,k=200000*A/1000;
 const steps=[500,0,100,-500].map((x,i)=>({id:'S'+i,settings:{nodeOverrides:{B:{loads:{x,z:-1000}}}}}));
 const r=solveContactHistoryKernel({geometry:g,baseSettings:{...settings,contacts:[{id:'C',nodeId:'B',axis:'z',frictionCoefficient:.2}]},steps});
 assert.equal(r.status,'CALCULATED');const rows=r.results.steps;
 for(const [i,force,u,mode] of [[0,-200,300/k,'SLIP'],[1,200,200/k,'SLIP'],[2,100,200/k,'STICK'],[3,200,-300/k,'SLIP']]){
  near(rows[i].transitions[0].frictionGlobalN[0],force);near(rows[i].transitions[0].displacementMm[0],u);assert.equal(rows[i].transitions[0].to,mode);
 }
 near(r.results.totalDissipationNmm,200*(300+100+500)/k);
});
