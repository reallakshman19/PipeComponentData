import test from 'node:test';
import assert from 'node:assert/strict';
import {solveBeamModes} from '../src/engine/screening/beamModes.js';
const EI=5.6e6,m=72,L=6,exact=n=>n*n*Math.PI/(2*L*L)*Math.sqrt(EI/m);
const base=n=>({sections:Array.from({length:n},(_,i)=>({startM:i*L/n,endM:(i+1)*L/n,EI_Nm2:EI,massKgM:m})),supports:[{xM:0},{xM:L}],maxCellM:L/n*(1+1e-10)});
for(const n of [100,500,1000])test('critical: '+n+' independently authored uniform sections retain three physical modes',()=>{
 const a=solveBeamModes(base(n));assert.equal(a.status,'CALCULATED',a.reason);assert.equal(a.elements,n);assert.ok(Math.abs(a.massKg-m*L)<1e-8);
 for(const x of a.modes){assert.ok(Math.abs(x.frequencyHz/exact(x.mode)-1)<1e-5,JSON.stringify(x));assert.ok(x.inverseResidual<1e-7);assert.ok(x.energyMismatch<1e-5);assert.ok(Number.isFinite(x.residual));}
 console.log('MODAL_REFINEMENT_PROOF '+JSON.stringify({n,modes:a.modes.map(x=>({mode:x.mode,Hz:x.frequencyHz,expectedHz:exact(x.mode),directResidual:x.residual,inverseResidual:x.inverseResidual,energyMismatch:x.energyMismatch}))}));
});
test('critical: section overlaps and gaps rejected regardless of sort order',()=>{
 const a=base(100);a.sections[20]={...a.sections[20],startM:a.sections[20].startM-.001};assert.equal(solveBeamModes(a).status,'UNDEFINED');
 const b=base(100);b.sections[20]={...b.sections[20],startM:b.sections[20].startM+.001};assert.equal(solveBeamModes(b).status,'UNDEFINED');
});
test('general: input order does not alter physical modes or mass',()=>{
 const a=base(100),b=solveBeamModes(a);a.sections.reverse();const c=solveBeamModes(a);assert.deepEqual(b,c);
});
test('general: uniform stiffness and mass scaling preserves modes',()=>{
 const a=base(100),b=solveBeamModes(a);a.sections=a.sections.map(s=>({...s,EI_Nm2:s.EI_Nm2*4,massKgM:s.massKgM*4}));const c=solveBeamModes(a);assert.equal(c.status,'CALCULATED');for(let i=0;i<3;i++)assert.ok(Math.abs(c.modes[i].frequencyHz/b.modes[i].frequencyHz-1)<1e-7);
});

test('critical: actual 200 mm water pipe at 1000 elements retains modes independently of EI and mass scaling',()=>{
 const D=.2,d=.18,E=210e9,actualEI=E*Math.PI*(D**4-d**4)/64,actualMass=Math.PI*(D**2-d**2)/4*7850+Math.PI*d*d/4*1000;
 const input=base(1000);input.sections=input.sections.map(s=>({...s,EI_Nm2:actualEI,massKgM:actualMass}));const a=solveBeamModes(input);assert.equal(a.status,'CALCULATED',a.reason);assert.equal(a.elements,1000);for(const x of a.modes){assert.ok(Math.abs(x.frequencyHz/(x.mode*x.mode*Math.PI/(2*L*L)*Math.sqrt(actualEI/actualMass))-1)<1e-5);assert.ok(x.inverseResidual<1e-7&&x.energyMismatch<1e-8);}
});
