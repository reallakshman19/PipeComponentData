import test from 'node:test';
import assert from 'node:assert/strict';
import {nozzleCases,nozzleComparison} from './fixtures/eb14-nozzle-reference.mjs';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {solveFlexibilityCases} from '../src/engine/flexibility/canonicalProject.js';
import {renderJunctionInputs} from '../pipetools/js/network3d/advancedInputs.js';
const methods=[['native',solvePipingLoadCasesKernel],['physical',solveFlexibilityCases]];
const run=(b,solve)=>solve({geometry:structuredClone(b.geometry),baseSettings:structuredClone(b.baseSettings),cases:structuredClone(b.caseDefinitions)});
for(const [method,solve] of methods)test('EB14 '+method+' 15 nozzle flexibility models, both signed force and movement',()=>{
 const evidence=nozzleCases.map(b=>{const actual=run(b,solve),rows=nozzleComparison(b,actual);return {id:b.id,matched:rows.filter(r=>r.passed).length,total:rows.length,failures:rows.filter(r=>!r.passed).slice(0,12)};});
 console.log('EB14_KERNEL '+JSON.stringify({method,evidence}));assert.equal(evidence.length,15);assert.ok(evidence.every(x=>x.total===64&&x.matched===x.total));
});
test('EB14 five critical and two general contrary cases against achieved physical result',()=>{
 const b=nozzleCases.find(x=>x.id==='EB14-COUPLED-F2'),actual=run(b,solveFlexibilityCases),bad=(name,change)=>{const copy=structuredClone(actual);change(copy);assert.ok(nozzleComparison(b,copy).some(r=>!r.passed),name);};
 const result=x=>x.results.cases.BENCH.frame.results;
 bad('CF1 wrong support sign',x=>{result(x).nodeResults.A.reaction=result(x).nodeResults.A.reaction.map(v=>-v);});
 bad('CF2 omitted joint compliance',x=>{result(x).nodeResults.J.displacement=[0,0,0];});
 bad('CF3 omitted moment transport',x=>{const e=x.results.equipment.rows.find(r=>r.id==='PORT');e.wrench.momentNmm=e.wrench.momentNmm.map(()=>0);});
 bad('CF4 wrong local orientation',x=>{const j=result(x).junctionResults.NZ;j.localWrench=[...j.localWrench].reverse();});
 bad('CF5 wrong energy factor',x=>{result(x).junctionResults.NZ.energyNmm*=2;});
 bad('GF1 swapped connection identity',x=>{x.results.equipment.rows.find(r=>r.id==='PORT').id='OTHER';});
 const reordered=structuredClone(b);reordered.geometry.nodes.reverse();assert.ok(nozzleComparison(b,run(reordered,solveFlexibilityCases)).every(r=>r.passed),'GF2 actual node reorder');
});
test('EB14 imported stiffness input display preserves 36 source coefficients',()=>{const b=nozzleCases.find(x=>x.id==='EB14-COUPLED-F2'),html=renderJunctionInputs({},b.geometry);assert.match(html,/data-n3-imported-junction="NZ"/);assert.match(html,/3000/);assert.match(html,/120000000/);assert.match(html,/Explicit analytical linear nozzle stiffness/);});
