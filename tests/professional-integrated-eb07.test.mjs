import test from 'node:test';import assert from 'node:assert/strict';
import {integratedCases} from '../src/validation/professionalIntegratedModels.js';
import {independentSystem,compareIntegrated} from '../src/validation/independentIntegratedFrame.js';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
test('EB07 independently assembled full 3D integrated systems and all signed end actions',()=>{
 const evidence=[];for(const b of integratedCases){const ref=independentSystem(b),actual=solvePipingLoadCasesKernel({geometry:structuredClone(b.geometry),baseSettings:structuredClone(b.baseSettings),cases:structuredClone(b.caseDefinitions),ranges:[]}),rows=compareIntegrated(b,ref,actual);evidence.push({id:b.id,status:actual.status,nodes:b.geometry.nodes.length,members:b.geometry.segments.length,cases:b.caseDefinitions.length,matched:rows.filter(x=>x.passed).length,total:rows.length,failures:rows.filter(x=>!x.passed).slice(0,30),independentResidual:Math.max(...ref.cases.map(x=>x.maxFreeResidual)),independentEquilibrium:Math.max(...ref.cases.flatMap(x=>x.globalEquilibrium.map(Math.abs)))});}
 console.log('EB07_INTEGRATED '+JSON.stringify(evidence));assert.ok(evidence.every(x=>x.total>0&&x.matched===x.total&&x.independentResidual<.005&&x.independentEquilibrium<.1));
});
