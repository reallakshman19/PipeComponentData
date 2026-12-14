import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {integratedComparisons} from './fixtures/eb20-multicontact-project.mjs';
import {difficultCases,normalSensitivity,ambiguousReferenceWitness} from './fixtures/eb20-difficult-cases.mjs';
const cases=difficultCases(),run=c=>{
 const {b,expected}=c,r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps}),rows=integratedComparisons(r,expected),bad=rows.filter(x=>!x.passed);
 console.log('EB20_DIFFICULT '+JSON.stringify({id:b.id,status:r.status,matched:rows.length-bad.length,total:rows.length,first:bad[0],firstStep:r.results?.steps?.filter(s=>s.status!=='CALCULATED').map(s=>({id:s.id,status:s.status,warnings:s.warnings??s.frame?.warnings,transitions:s.transitions})).slice(0,1)}));
 assert.equal(r.status,'CALCULATED');assert.deepEqual(bad,[]);return r;
};
for(const c of cases)test(c.b.id,()=>run(c));
test('EB20 reference discriminates near-zero reaction without treating a tolerance-sized gap as definitive',()=>{
 for(const c of cases.filter(c=>c.b.id.includes('NEAR'))){const e=c.expected.at(-1);if(c.b.id.includes('CLOSED')){assert.ok(Math.abs(e.normal[1]-1)<1e-7);assert.ok(Math.abs(e.z[1])<1e-10);}else{assert.equal(e.mode[1],'OPEN');assert.equal(e.normal[1],0);assert.ok(e.z[1]>1e-7);}}
});
test('EB20 strong-coupling reference actually crosses unity and changes branch',()=>{
 const [lo,hi]=cases.filter(c=>c.b.id.includes('STRONG'));const beta=normalSensitivity(lo.system,lo.history.at(-1))[0][0];
 assert.ok(lo.mu*beta<1&&hi.mu*beta>1);assert.notDeepEqual(lo.expected.at(-1).mode,hi.expected.at(-1).mode);
});
test('EB20 ambiguous reference does not silently select a unique equilibrium',()=>assert.throws(ambiguousReferenceWitness,/step 4 branches 3/));
test('EB20 difficult strong-coupling case preserves physical identity on reorder and serialization',()=>{const c=JSON.parse(JSON.stringify(cases.find(c=>c.b.id==='EB20-STRONG-SUPERCRITICAL')));c.b.geometry.nodes.reverse();c.b.geometry.segments.reverse();for(const s of [c.b.baseSettings,...c.b.steps.map(s=>s.settings)])s.contacts.reverse();run(c);});
