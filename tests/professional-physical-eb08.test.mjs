import test from 'node:test';
import assert from 'node:assert/strict';
import {expandedPhysicalCases,redundantPhysicalCases,closedLoopPhysicalCases,thermalLoopCases,closedLoopComparison,componentComparison} from '../src/validation/professionalComponentReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {recoverPhysicalStation} from '../src/engine/flexibility/recovery.js';
import {addPointMass} from '../src/engine/frame/modalAnalysis.js';
test('EB08 expanded physical components and serial physical systems',()=>{
 const results=expandedPhysicalCases.map(b=>{const a=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),rows=componentComparison(b,a);return {id:b.id,status:a.status,matched:rows.filter(x=>x.passed).length,total:rows.length,failures:rows.filter(x=>!x.passed).slice(0,12)};});console.log('EB08_PHYSICAL '+JSON.stringify(results));assert.equal(results.length,30);assert.ok(results.every(x=>x.matched===x.total&&['CALCULATED','PARTIAL'].includes(x.status)));
});
test('EB08 independent eccentric rigid mass kinetic energy and rotary inertia assembly',()=>{
 const cases=[{m:40,r:[0,0,0],I:[1e5,2e5,3e5]},{m:25,r:[200,150,80],I:[3e5,4e5,5e5]},{m:60,r:[200,-150,80],I:[2e5,3e5,4e5]},{m:90,r:[-200,150,-80],I:[4e5,5e5,6e5]},{m:10,r:[0,30,0],I:[1e4,2e4,3e4]}],motions=[[1,0,0,0,0,0],[0,0,0,.01,0,0],[0,0,0,0,.01,0],[0,0,0,0,0,-.01],[1,-2,3,.01,-.02,.03]],evidence=[];
 for(const c of cases)for(const sparse of [false,true]){const M=Array.from({length:6},()=>sparse?new Map():Array(6).fill(0));addPointMass(M,0,c.m,c.I,c.r,sparse);for(const q of motions){const [vx,vy,vz,wx,wy,wz]=q,[x,y,z]=c.r,velocity=[vx+wy*z-wz*y,vy+wz*x-wx*z,vz+wx*y-wy*x],expected=(c.m*velocity.reduce((s,v)=>s+v*v,0)+c.I.reduce((s,v,i)=>s+v*q[i+3]**2,0))/2000,actual=q.reduce((s,v,i)=>s+v*q.reduce((t,w,j)=>t+w*(sparse?(M[i].get(j)??0):M[i][j]),0),0)/2;evidence.push({expected,actual,passed:Math.abs(actual-expected)<=1e-9*Math.max(1,expected)});}}
 console.log('EB08_INERTIA '+JSON.stringify({matched:evidence.filter(r=>r.passed).length,total:evidence.length}));assert.ok(evidence.every(r=>r.passed));
});

test('EB09 redundant physical branches independently split six-wrench loads by compatibility',()=>{
 const rows=redundantPhysicalCases.map(b=>{const a=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),checks=componentComparison(b,a);return {id:b.id,status:a.status,matched:checks.filter(x=>x.passed).length,total:checks.length,failures:checks.filter(x=>!x.passed).slice(0,12)};});console.log('EB09_REDUNDANT '+JSON.stringify(rows));assert.equal(rows.length,15);assert.ok(rows.every(x=>x.total>0&&x.matched===x.total&&['CALCULATED','PARTIAL'].includes(x.status)));
});
test('EB08 five critical and two general falsifiers on achieved physical results',()=>{
 const challenge=(id,path,mutate)=>{const b=expandedPhysicalCases.find(v=>v.id===id),a=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),row=componentComparison(b,a).find(x=>x.path===path);assert.ok(row?.passed,'baseline witness '+path);const bad=structuredClone(a),keys=path.split('.'),owner=keys.slice(0,-1).reduce((v,k)=>v[k],bad);owner[keys.at(-1)]=mutate(owner[keys.at(-1)]);return componentComparison(b,bad).find(x=>x.path===path)?.passed===false;};
 const checks=[
 ['CF1 directional elbow motion',()=>challenge('EB08-E01','results.nodeResults.B.displacement.0',v=>v*2)],
 ['CF2 reducer mass',()=>challenge('EB08-R01','results.componentResults.R.massKg',v=>v*.8)],
 ['CF3 branch junction wrench',()=>challenge('EB08-R04','results.junctionResults.TEE-J.localWrench.0',v=>v+1000)],
 ['CF4 eccentric valve COG',()=>challenge('EB08-M02','results.rigidResults.V.mass.centerMm.1',v=>-v)],
 ['CF5 rigid mass',()=>challenge('EB08-M01','results.componentResults.V.massKg',v=>v+10)],
 ['GF1 missing physical output',()=>challenge('EB08-S1-L1','results.nodeResults.B.displacement.0',()=>null)],
 ['GF2 nonfinite output',()=>challenge('EB08-E03','results.nodeResults.A.reaction.2',()=>NaN)]
 ].map(([id,fn])=>({id,passed:fn()}));console.log('EB08_FALSIFIERS '+JSON.stringify(checks));assert.ok(checks.every(x=>x.passed));
});

test('EB10 true closed physical cycles with unequal sections and independent load split',()=>{
 const evidence=closedLoopPhysicalCases.map(b=>{const a=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),rows=closedLoopComparison(b,a);return {id:b.id,status:a.status,matched:rows.filter(x=>x.passed).length,total:rows.length,failures:rows.filter(x=>!x.passed).slice(0,12)};});console.log('EB10_CLOSED '+JSON.stringify(evidence));assert.equal(evidence.length,15);assert.ok(evidence.every(x=>x.total>0&&x.total===x.matched&&['CALCULATED','PARTIAL'].includes(x.status)));
});

test('EB11 thermal closed cycles and imposed support movements',()=>{
 const evidence=thermalLoopCases.map(b=>{const a=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),rows=closedLoopComparison(b,a),uniformFree=b.hand.epsilon[0]===b.hand.epsilon[1]&&!b.hand.imposed,expectedLift=uniformFree?'COMPATIBLE_CLOSED_GRAPH_EIGENSTRAIN_LIFT':undefined;return {id:b.id,status:a.status,lift:a.results.thermalRecoveryBasis,expectedLift,matched:rows.filter(x=>x.passed).length,total:rows.length,failures:rows.filter(x=>!x.passed).slice(0,12)};});console.log('EB11_THERMAL '+JSON.stringify(evidence));assert.equal(evidence.length,15);assert.ok(evidence.every(x=>x.total>0&&x.total===x.matched&&x.status==='CALCULATED'&&x.lift===x.expectedLift));
});
test('EB10 actual closed cycle detects five critical and two general falsifiers',()=>{
 const b=closedLoopPhysicalCases.find(x=>x.id==='EB10-C2-L5'),a=solveSpatialFrameKernel(b.geometry,b.baseSettings),rows=closedLoopComparison(b,a);assert.ok(rows.every(x=>x.passed));
 const check=(key,mutate)=>{const c=structuredClone(a);mutate(c.results);return closedLoopComparison(b,c).find(x=>x.key===key)?.passed===false;};
 const first=a.results.componentMesh['E0-0'].children[0],checks=[
 ['CF1 shared node motion',()=>check('B x displacement',r=>r.nodeResults.B.displacement[0]+=.5)],
 ['CF2 root equilibrium',()=>check('A z reaction',r=>r.nodeResults.A.reaction[2]+=1000)],
 ['CF3 unequal path split',()=>check('E0-0 root path wrench x',r=>{const e=r.elementResults[first];for(let j=0;j<3;j++)e.localEndForces[j]+=1000*e.localAxes[j][0];})],
 ['CF4 developed arc length',()=>check('E0-0 developed length',r=>r.componentResults['E0-0'].lengthMm*=.8)],
 ['CF5 path mass',()=>check('E1-0 mass',r=>r.componentResults['E1-0'].massKg*=1.5)],
 ['GF1 absent first child',()=>check('E0-0 root path wrench x',r=>delete r.elementResults[first])],
 ['GF2 missing displacement',()=>check('B y displacement',r=>r.nodeResults.B.displacement[1]=null)]
 ].map(([id,fn])=>({id,passed:fn()}));console.log('EB10_FALSIFIERS '+JSON.stringify(checks));assert.ok(checks.every(x=>x.passed));
});

test('EB10/11 native arc compared with legacy 90/45 chord meshes without changing tolerances',()=>{
 const all=[...closedLoopPhysicalCases,...thermalLoopCases],results=[];
 for(const b of all)for(const [method,angle] of [['native',1],['chord-90',1],['chord-45',2]]){const geometry=structuredClone(b.geometry);for(const s of geometry.segments)s.meta.arcMaxAngleDeg=angle;const start=performance.now(),a=solveSpatialFrameKernel(geometry,{...b.baseSettings,arcFormulation:method==='native'?'native':'chord'}),ms=performance.now()-start,rows=closedLoopComparison(b,a);results.push({id:b.id,method,status:a.status,matched:rows.filter(x=>x.passed).length,total:rows.length,ms,children:Object.keys(a.results.elementResults??{}).length,failures:rows.filter(x=>!x.passed).slice(0,3)});}
 console.log('EB12_ARC_FORMULATIONS '+JSON.stringify(results));assert.ok(results.filter(x=>x.method==='native').every(x=>x.status==='CALCULATED'&&x.matched===x.total));
});

test('EB12 native circular recovery round-trip, gravity and exact developed-station ownership',()=>{
 const b=expandedPhysicalCases.find(x=>x.id==='EB08-E01'),geometry=structuredClone(b.geometry),settings={...b.baseSettings,arcFormulation:'native'},a=solveSpatialFrameKernel(geometry,settings),id=geometry.segments[0].id,e=a.results.elementResults[a.results.componentMesh[id].children[0]],record=JSON.parse(JSON.stringify(e.curveRecord)),p=recoverPhysicalStation(record,record.lengthMm),n=a.results.nodeResults.B;
 assert.ok(record.recovery.a&&record.recovery.b);assert.ok([...p.displacement,...p.rotation].every((v,i)=>Math.abs(v-n.displacement[i])<1e-7));
 const g=solveSpatialFrameKernel(geometry,{...settings,nodeOverrides:{},accelerationMmS2:[0,0,-9810]}),R=b.hand.R,L=R*Math.PI/2,kg=g.results.totalMassKg,force=-kg*9.81,cog=[2*R/Math.PI,R*(1-2/Math.PI),0],expected=[0,0,-force,-cog[1]*force,cog[0]*force,0],actual=g.results.nodeResults.A.reaction;
 assert.ok(actual.every((v,i)=>Math.abs(v-expected[i])<Math.max(1e-5,Math.abs(expected[i])*1e-8)));assert.ok(g.results.massProperties.centerMm.every((v,i)=>Math.abs(v-cog[i])<1e-8));assert.ok(Math.abs(record.lengthMm-L)<1e-8);
});
