import test from 'node:test';
import assert from 'node:assert/strict';
import {professionalStaticCases} from '../src/validation/professionalStaticReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {runBenchmarkSuite} from '../src/validation/benchmarkRunner.js';
const specs=professionalStaticCases.map(b=>({id:b.id,title:b.title,run:()=>solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),assertions:[...b.checks,...b.reactions.flatMap(({id,vec})=>vec.map((expected,i)=>({key:id+' reaction '+i,path:'results.nodeResults.'+id+'.reaction.'+i,expected,absTol:1e-4,relTol:1e-6})))]}));
test('six independent fundamental mechanics cases',()=>{const out=runBenchmarkSuite(specs);console.log('EB01 '+JSON.stringify(out));assert.equal(out.passed,6);});
