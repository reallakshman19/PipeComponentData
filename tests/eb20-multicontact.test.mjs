import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {integratedCases,integratedComparisons} from './fixtures/eb20-multicontact-project.mjs';
const cases=integratedCases();
function run(c){const {b,expected}=c,r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps}),rows=integratedComparisons(r,expected),bad=rows.filter(x=>!x.passed);console.log('EB20_KERNEL '+JSON.stringify({id:b.id,status:r.status,matched:rows.length-bad.length,total:rows.length,first:bad[0],firstStep:r.results?.steps?.filter(s=>s.status!=='CALCULATED').map(s=>({id:s.id,status:s.status,warnings:s.warnings??s.frame?.warnings,transitions:s.transitions})).slice(0,1)}));assert.equal(r.status,'CALCULATED');assert.deepEqual(bad,[]);}
for(const c of cases)test(c.b.id,()=>run(c));
test('EB20 independent histories exercise simultaneous slide and true liftoff',()=>{for(const c of cases.filter(c=>c.mu)){assert.ok(c.expected.some(e=>e.mode.every(x=>x==='SLIP')));assert.ok(c.expected.some(e=>e.mode.includes('OPEN')));assert.ok(c.expected.every(e=>e.branches===1));}assert.ok(cases.some(c=>c.expected.some(e=>e.mode.every(x=>x==='OPEN'))));});
test('EB20 contact and source node order invariance',()=>{const c=JSON.parse(JSON.stringify(cases.find(c=>c.b.id==='EB20-MEDIUM-ON-FRICTION')));c.b.geometry.nodes.reverse();c.b.geometry.segments.reverse();for(const s of [c.b.baseSettings,...c.b.steps.map(s=>s.settings)])s.contacts.reverse();run(c);});
