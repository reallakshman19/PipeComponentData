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
 assert.equal(r.status,'CALCULATED');assert.equal(q.complete,true);assert.equal(q.matched,q.total);assert.equal(q.total,c.history.length*38);assert.equal(q.matchedPaths.length,1);assert.equal(q.matchedPaths[0].length,c.history.length);
});

// Exercise the same full-history matcher used by Chromium with achieved kernel data.
test('EB20 browser branch matcher rejects five wrong results and preserves two identity transformations',()=>{
 const c=branchCases()[0],{b}=c,actual=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps});
 const check=r=>checkBranchPath(c,r),good=check(actual);
 assert.equal(good.complete,true);assert.equal(good.matched,152);
 const at=r=>r.results.steps[1],contact=r=>at(r).transitions.find(t=>t.nodeId==='B');
 const mutations=[
  r=>{contact(r).frictionGlobalN[0]*=-1;},
  r=>{contact(r).normalReactionN=0;},
  r=>{at(r).id='STEP1';},
  r=>{contact(r).nodeId='C';},
  r=>{const f=at(r).frame.results;f.elementResults[f.componentMesh.E.children[0]].pressureStrain=0;}
 ];
 for(const change of mutations){const r=structuredClone(actual);change(r);const q=check(r);assert.equal(q.complete,false);assert.equal(q.total,152);assert.ok(q.matched<q.total);}
 for(const r of [JSON.parse(JSON.stringify(actual)),structuredClone(actual)]){
  if(r!==actual)for(const s of r.results.steps)s.transitions.reverse();
  const q=check(r);assert.equal(q.complete,true);assert.equal(q.matched,152);assert.deepEqual(q.matchedPaths,good.matchedPaths);
 }
});
