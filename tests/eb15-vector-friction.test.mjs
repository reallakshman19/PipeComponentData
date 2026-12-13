import test from 'node:test';import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {professionalSupportCases} from '../src/validation/professionalSupportReferences.js';
import {inputs} from './fixtures/eb15-friction-history-reference.mjs';
import {vectorReference,vectorScenarios} from './fixtures/eb15-vector-reference.mjs';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
for(const scenario of vectorScenarios)test('EB15 vector/normal '+scenario.id,()=>{
 const b=structuredClone(professionalSupportCases.find(c=>c.id==='SB-15B')),kt=175000;
 b.baseSettings.contacts[0].tangentialStiffnessNPerMm=kt;
 const steps=scenario.loads.map(([x,y,N],i)=>{const settings=structuredClone(b.baseSettings);Object.assign(settings.nodeOverrides.B.loads,{x,y,z:-N});return {id:'STEP'+(i+1),settingsBasis:'RESOLVED',settings};});
 const actual=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps}),expected=vectorReference({...inputs,kt,loads:scenario.loads});
 assert.equal(actual.status,'CALCULATED',JSON.stringify(actual.warnings));assert.equal(actual.results.steps.length,6);
 for(let i=0;i<6;i++){const s=actual.results.steps[i],t=s.transitions[0],e=expected[i];assert.equal(t.to,e.mode);near(t.normalReactionN,e.N);for(let j=0;j<2;j++){near(t.frictionGlobalN[j],e.friction[j]);near(t.displacementMm[j],e.u[j]);near(t.plasticReferenceMm[j],e.plastic[j]);}near(t.displacementMm[2],e.z);near(t.incrementalDissipationNmm,e.increment);near(s.totalDissipationNmm,e.work);near(t.tangentialSpringEnergyNmm,e.energy);assert.ok(s.frame.results.contactConverged);}
});
