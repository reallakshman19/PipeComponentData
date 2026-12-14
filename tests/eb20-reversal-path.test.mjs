import test from 'node:test';
import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {checkBranchPath} from './fixtures/eb20-branch-paths.mjs';
import {reversalCases} from './fixtures/eb20-reversal-paths.mjs';
import {stages} from './fixtures/eb20-multicontact-reference.mjs';
const cases=reversalCases();
test('EB20 reversal declared history and exact mechanical endpoints',()=>{
 assert.equal(cases.length,8);
 assert.equal(cases.reduce((n,c)=>n+c.history.length,0),92);
 for(const c of cases){
  assert.equal(c.history.length,4+2*c.n);
  assert.deepEqual(c.history[3+c.n].F,stages[2].F);
  assert.deepEqual(c.history.at(-1).F,stages[3].F);
  for(const h of c.history.slice(4)){assert.equal(h.P,4);assert.equal(h.t,0);}
  assert.equal(c.b.steps.length,c.history.length);
  assert.equal(new Set(c.b.steps.map(s=>s.id)).size,c.history.length);
  for(const [i,h] of c.history.entries()){
   const s=c.b.steps[i].settings;
   assert.equal(s.pressure.internalMPa,h.P);
   assert.equal(s.thermalEnabled,!!h.t);
   for(const [j,node] of ['B','C'].entries()){
    const v=s.nodeOverrides[node].loads;
    assert.deepEqual([v.x,v.y,v.rz],h.F.slice(3*j,3*j+3));
   }
  }
 }
});
for(const c of cases)test(c.b.id,()=>{
 const {b}=c,r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps}),q=checkBranchPath(c,r);
 console.log('EB20_REVERSAL_PATH '+JSON.stringify({id:b.id,status:r.status,matched:q.matched,total:q.total,complete:q.complete,trace:q.trace,lastConvergedStep:r.results?.lastConvergedStep}));
 assert.equal(r.status,'CALCULATED');assert.equal(q.complete,true);assert.equal(q.total,c.history.length*38);assert.equal(q.matched,q.total);
});
