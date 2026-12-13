import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {branchCases,checkBranchPath} from './fixtures/eb20-branch-paths.mjs';
import {enumerateStage,reference,systems,stages} from './fixtures/eb20-multicontact-reference.mjs';
test('EB20 exact three-branch witness preserved, not reduced to arbitrary first branch',()=>{
 const prev=reference(systems[1],.85,stages.slice(0,3)).at(-1),q=enumerateStage(systems[1],.85,stages[3],prev.plastic,prev.work,3);
 assert.equal(q.length,3);assert.deepEqual(q.map(e=>e.mode[0]).sort(),['OPEN','SLIP','STICK']);assert.ok(q.every(e=>e.increment.every(w=>w>=-1e-8)));
});
for(const c of branchCases())test(c.b.id,()=>{
 const {b}=c,r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps}),q=checkBranchPath(c,r);
 console.log('EB20_BRANCH_PATH '+JSON.stringify({id:b.id,status:r.status,matched:q.matched,total:q.total,trace:q.trace,lastConvergedStep:r.results?.lastConvergedStep}));
 assert.equal(r.status,'CALCULATED');assert.equal(q.complete,true);assert.equal(q.matched,q.total);
});
