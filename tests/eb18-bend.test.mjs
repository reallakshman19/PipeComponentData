import test from 'node:test';import assert from 'node:assert/strict';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {solveFlexibilityCases} from '../src/engine/flexibility/canonicalProject.js';
import {resolveFittingProperties,fittingContext} from '../src/engine/project/resolvedFittingProperties.js';
import {bendCases,bendComparison} from './fixtures/eb18-bend-project.mjs';
const all=bendCases(),run=b=>{const solve=b.solverId==='piping-load-cases'?solvePipingLoadCasesKernel:solveFlexibilityCases;const r=solve({geometry:b.geometry,baseSettings:b.baseSettings,cases:b.caseDefinitions});return bendComparison(b,r.results?.cases?.BENCH);};
for(const b of all)test(b.id,()=>{const rows=run(b),bad=rows.filter(x=>!x.passed);console.log('EB18_KERNEL '+JSON.stringify({id:b.id,matched:rows.length-bad.length,total:rows.length,first:bad[0]}));assert.deepEqual(bad,[]);});
test('EB18 attached end rejects mismatched/missing correction without inventing factor',()=>{const b=structuredClone(all.find(x=>x.id.includes('FLANGE-P4'))),s=b.geometry.segments[0],get=()=>resolveFittingProperties(s,...b.geometry.nodes.slice(0,2),b.baseSettings,fittingContext(b.geometry,b.baseSettings));delete s.meta.bendRigidCorrection;assert.equal(get().factors,null);s.meta.bendRigidCorrection={edition:'ASME B31J-2017',ends:2,k:.8,i:.7,source:'Deliberately wrong end count'};assert.equal(get().factors,null);});
test('EB18 reorder and JSON roundtrip actual two solvers',()=>{for(const mode of ['NATIVE','FORCE']){const b=JSON.parse(JSON.stringify(all.find(x=>x.id==='EB18-'+mode+'-FLANGE-P4')));b.geometry.nodes.reverse();b.geometry.segments.reverse();assert.ok(run(b).every(x=>x.passed));}});
