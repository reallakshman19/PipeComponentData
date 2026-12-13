import test from 'node:test';
import assert from 'node:assert/strict';
import {expandedPhysicalCases,redundantPhysicalCases,closedLoopPhysicalCases,closedLoopComparison,componentComparison} from '../src/validation/professionalComponentReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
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
