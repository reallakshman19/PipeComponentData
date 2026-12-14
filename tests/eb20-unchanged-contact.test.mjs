import test from 'node:test';import assert from 'node:assert/strict';
import {branchCases,checkBranchPath} from './fixtures/eb20-branch-paths.mjs';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {exactContactInputKey} from '../src/engine/frame/unchangedContactIncrement.js';
for(const c of branchCases().filter(c=>!c.reorder))test('EB20 zero-load increment '+c.n,()=>{
 const {b}=c,history=[],steps=[];
 // Repeat the loaded sliding stage (original STEP3) and every subsequent state.
 for(const [i,s] of b.steps.entries()){
  history.push(c.history[i]);steps.push({...s,id:'STEP'+(steps.length+1)});
  if(i>=2){history.push(c.history[i]);steps.push({...structuredClone(s),id:'STEP'+(steps.length+1)});}
 }
 const r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps});
 const q=checkBranchPath({...c,history},r);
 assert.equal(r.status,'CALCULATED');assert.equal(q.complete,true);assert.equal(q.matched,q.total);
 for(const [i,s] of r.results.steps.entries()){
  if(i>0&&exactContactInputKey(steps[i].settings)===exactContactInputKey(steps[i-1].settings)){
   assert.equal(s.equilibriumBasis,'UNCHANGED_ACCEPTED_EQUILIBRIUM');
   assert.equal(s.incrementDissipationNmm,0);assert.equal(s.totalDissipationNmm,r.results.steps[i-1].totalDissipationNmm);
   for(const t of s.transitions){
    const p=r.results.steps[i-1].transitions.find(x=>x.id===t.id);
    assert.deepEqual(t.displacementMm,p.displacementMm);assert.deepEqual(t.plasticReferenceMm,p.plasticReferenceMm);assert.deepEqual(t.frictionGlobalN,p.frictionGlobalN);
    assert.equal(t.incrementalDissipationNmm,0);
    const record=s.frame.results.contact.records.find(x=>x.id===t.id);
    assert.ok(record.slipGlobalMm.every(v=>v===0));
    assert.deepEqual(s.frame.results.nodeResults[t.nodeId].contacts.find(x=>x.id===t.id),record);
   }
  }
 }
});
test('Exact-repeat identity rejects changed force, pressure, thermal state, restraint and friction stiffness',()=>{
 const c=branchCases()[0],s=c.b.steps[2].settings,key=exactContactInputKey(s);
 assert.notEqual(key,null);
 const changes=[v=>v.nodeOverrides.B.loads.y+=1e-9,v=>v.pressure.internalMPa+=1e-9,v=>v.thermalEnabled=!v.thermalEnabled,v=>v.contacts[0].gapMm+=1e-9,v=>v.contacts[0].tangentialStiffnessNPerMm+=1e-9];
 for(const change of changes){const v=structuredClone(s);change(v);assert.notEqual(exactContactInputKey(v),key);}
 assert.equal(exactContactInputKey(structuredClone(s)),key);
 assert.equal(exactContactInputKey(JSON.parse(JSON.stringify(s))),key);
});
