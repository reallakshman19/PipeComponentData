import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {multisupportCases,exportComparisons} from './fixtures/eb16-multisupport-project.mjs';
for(const {b,expected} of multisupportCases())test(b.id,()=>{
 const data=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps});
 const rows=exportComparisons(data,expected),bad=rows.filter(x=>!x.passed);
 console.log('EB16_KERNEL '+JSON.stringify({id:b.id,matched:rows.length-bad.length,total:rows.length,first:bad[0],status:data.status}));
 assert.equal(data.status,'CALCULATED');assert.deepEqual(bad,[]);
});
