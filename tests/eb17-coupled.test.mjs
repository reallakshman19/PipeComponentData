import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {coupledCases,coupledExportComparisons} from './fixtures/eb17-coupled-project.mjs';
for(const {b,expected} of coupledCases())test(b.id,()=>{
 const actual=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps}),rows=coupledExportComparisons(actual,expected),bad=rows.filter(x=>!x.passed);
 console.log('EB17_KERNEL '+JSON.stringify({id:b.id,matched:rows.length-bad.length,total:rows.length,first:bad[0],status:actual.status}));
 assert.equal(actual.status,'CALCULATED');assert.deepEqual(bad,[]);
});
