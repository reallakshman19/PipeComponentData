import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {curvedCases,curvedComparisons} from './fixtures/eb19-curved-project.mjs';
const cases=curvedCases(),run=c=>{const {b,expected}=c,r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps}),rows=curvedComparisons(r,expected),bad=rows.filter(x=>!x.passed);console.log('EB19_KERNEL '+JSON.stringify({id:b.id,status:r.status,matched:rows.length-bad.length,total:rows.length,first:bad[0],firstStep:r.results.steps.find(s=>s.status!=='CALCULATED')&&r.results.steps.filter(s=>s.status!=='CALCULATED').map(s=>({id:s.id,status:s.status,warnings:s.warnings??s.frame?.warnings,iterations:s.frame?.results?.contact?.iterations,transitions:s.transitions})).slice(0,1)}));assert.equal(r.status,'CALCULATED');assert.deepEqual(bad,[]);return r;};
for(const c of cases)test(c.b.id,()=>run(c));
test('EB19 independent mesh errors converge toward continuous centreline',()=>{for(const profile of ['OFF','ON','OPEN-END'])for(const mu of [.3,0]){
 const selected=cases.filter(c=>c.profile.id===profile&&c.mu===mu),error=c=>Math.max(...c.expected.flatMap((r,i)=>r.motion.map((v,j)=>Math.abs(v-c.continuum[i].motion[j]))));
 const e=selected.map(error);console.log('EB19_MESH '+JSON.stringify({profile,mu,angles:selected.map(c=>c.angle),maxMovementErrorMm:e}));assert.ok(e[2]<e[1]&&e[1]<e[0]);
}});
test('EB19 reordered actual source nodes and JSON preserves represented mechanics',()=>{const c=JSON.parse(JSON.stringify(cases.find(c=>c.b.id==='EB19-ON-FRICTION-M1')));c.b.geometry.nodes.reverse();run(c);});
