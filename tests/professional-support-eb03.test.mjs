import test from 'node:test';
import assert from 'node:assert/strict';
import {professionalSupportCases,supportComparison} from '../src/validation/professionalSupportReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
test('EB03 all 15 physical support states, actual kernel against independent reference',()=>{const evidence=[];for(const b of professionalSupportCases){try{const frame=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),rows=supportComparison(b,frame);evidence.push({id:b.id,status:frame.status,matched:rows.filter(r=>r.passed).length,total:rows.length,failures:rows.filter(r=>!r.passed)});}catch(e){evidence.push({id:b.id,status:'ERROR',error:e.message});}}console.log('EB03_KERNEL '+JSON.stringify(evidence));assert.ok(evidence.every(x=>x.status==='CALCULATED'&&x.matched===x.total),'retain actual support discrepancies');});
