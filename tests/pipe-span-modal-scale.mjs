// Actual production modal solver measurements, advisory timing not a release gate.
import {performance} from 'node:perf_hooks';
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {solveBeamModes} from '../src/engine/screening/beamModes.js';
const E=210e9,D=.2,t=.01,d=D-2*t,I=Math.PI*(D**4-d**4)/64,m=Math.PI*(D**2-d**2)/4*7850+Math.PI*d*d/4*1000,L=6,EI=E*I;
const exact=n=>n*n*Math.PI/(2*L*L)*Math.sqrt(EI/m);
const results=[];
for(const n of [100,500,1000]){
 const sections=Array.from({length:n},(_,i)=>({startM:i*L/n,endM:(i+1)*L/n,EI_Nm2:EI,massKgM:m}));
 const input={sections,supports:[{xM:0},{xM:L}],maxCellM:L/n*(1+1e-10)};
 solveBeamModes(input); // warm-up excluded
 const trials=[];
 for(let j=0;j<3;j++){
  const before=process.memoryUsage().heapUsed,start=performance.now(),a=solveBeamModes(input),elapsedMs=performance.now()-start;
  trials.push({elapsedMs,heapDeltaBytes:process.memoryUsage().heapUsed-before,status:a.status,reason:a.reason,elements:a.elements??null,modes:a.modes.map(x=>({mode:x.mode,frequencyHz:x.frequencyHz,expectedHz:exact(x.mode),relativeError:Math.abs(x.frequencyHz-exact(x.mode))/exact(x.mode),residual:x.residual,inverseResidual:x.inverseResidual,energyMismatch:x.energyMismatch})),massKg:a.massKg??null});
 }
 const row={requestedElements:n,expectedMassKg:m*L,medianMs:trials.map(x=>x.elapsedMs).sort((a,b)=>a-b)[1],trials};
 results.push(row);console.log('MODAL_SCALE_PROOF '+JSON.stringify(row));
}
const report={schema:'pipe-span-modal-scale/v1',commit:process.env.GITHUB_SHA??null,platform:process.platform,arch:process.arch,node:process.version,measurement:'3 warm trials, wall clock, uniform 6m pipe represented by independent section records; mesh refinement stress test, not total UI timing',results};
if(process.argv[2]){mkdirSync(dirname(process.argv[2]),{recursive:true});writeFileSync(process.argv[2],JSON.stringify(report,null,2)+'\n');}
