import test from 'node:test';
import assert from 'node:assert/strict';
import {professionalSupportCases,supportComparison,frictionHistory} from '../src/validation/professionalSupportReferences.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
test('EB03 all 15 physical support states, actual kernel against independent reference',()=>{const evidence=[];for(const b of professionalSupportCases){try{const frame=solveSpatialFrameKernel(structuredClone(b.geometry),structuredClone(b.baseSettings)),rows=supportComparison(b,frame);evidence.push({id:b.id,status:frame.status,matched:rows.filter(r=>r.passed).length,total:rows.length,failures:rows.filter(r=>!r.passed)});}catch(e){evidence.push({id:b.id,status:'ERROR',error:e.message});}}console.log('EB03_KERNEL '+JSON.stringify(evidence));assert.ok(evidence.every(x=>x.status==='CALCULATED'&&x.matched===x.total),'retain actual support discrepancies');});

test('SB15D genuine signed friction reversal through actual solver checkpoint continuation',()=>{
 const b=professionalSupportCases.find(x=>x.id==='SB-15B'),targets=[100,600,400,-600,-400,0],expected=frictionHistory(targets,1000,.3,b.hand.ca),rows=[];
 let checkpoint;
 for(let i=0;i<targets.length;i++){
  const settings=structuredClone(b.baseSettings);settings.nodeOverrides.B.loads.x=targets[i];
  // First explicit one-step path records dissipation; subsequent stages use full load vectors and checkpoint references.
  if(i===0){settings.contactLoadPath='PROPORTIONAL';settings.contactLoadSteps=1;}else settings.contactRestart=checkpoint;
  try{
   const frame=solveSpatialFrameKernel(structuredClone(b.geometry),settings),r=frame.results,c=r.contact.records.find(x=>x.id==='FRICTION'),e=expected[i],u=r.nodeResults.B.displacement[0],f=c.frictionGlobalN[0];
   const pass=Math.abs(u-e.u)<1e-7&&Math.abs(f-e.friction)<1e-4&&Math.abs(c.normalReactionN-1000)<1e-4&&(c.mode===e.mode||i===5&&Math.abs(Math.abs(f)-300)<1e-4)&&r.contactConverged===true;
   checkpoint=r.restartCheckpoint;rows.push({target:targets[i],expected:e,actual:{u,friction:f,normal:c.normalReactionN,mode:c.mode,status:frame.status,checkpoint:!!checkpoint,work:checkpoint?.frictionWorkEstimateNmm},passed:pass&&!!checkpoint});
   if(!checkpoint)break;
  }catch(e){rows.push({target:targets[i],passed:false,error:e.message});break;}
 }
 console.log('EB03_HISTORY '+JSON.stringify(rows));assert.equal(rows.length,targets.length);assert.ok(rows.every(x=>x.passed),'retain history discrepancies');
});
