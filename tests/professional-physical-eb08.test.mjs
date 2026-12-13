import test from 'node:test';
import assert from 'node:assert/strict';
import {expandedPhysicalCases,componentComparison} from '../src/validation/professionalComponentReferences.js';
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
