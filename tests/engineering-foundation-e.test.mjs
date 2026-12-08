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
