import test from 'node:test';
import assert from 'node:assert/strict';
import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {professionalSupportCases} from '../src/validation/professionalSupportReferences.js';
import {inputs,frictionReference} from './fixtures/eb15-friction-history-reference.mjs';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const specimen=(kt,targets,N=1000,mu=.3)=>{
 const b=structuredClone(professionalSupportCases.find(c=>c.id==='SB-15B'));
 Object.assign(b.baseSettings.contacts[0],{tangentialStiffnessNPerMm:kt,frictionCoefficient:mu});
 const steps=targets.map((F,i)=>{const settings=structuredClone(b.baseSettings);settings.nodeOverrides.B.loads.x=F;settings.nodeOverrides.B.loads.z=-N;return {id:'STEP'+(i+1),settingsBasis:'RESOLVED',settings};});
 return {...b,steps};
};
function run(kt,targets,N=1000,mu=.3){
 const b=specimen(kt,targets,N,mu),r=solveContactHistoryKernel({geometry:b.geometry,baseSettings:b.baseSettings,steps:b.steps});
 const expected=frictionReference({...inputs,targets,N,mu},kt);
 assert.equal(r.status,'CALCULATED',JSON.stringify(r.warnings));assert.equal(r.results.steps.length,targets.length);
 r.results.steps.forEach((s,i)=>{const e=expected[i],t=s.transitions[0];assert.equal(s.status,'CALCULATED');near(t.normalReactionN,N);near(t.frictionGlobalN[0],e.friction);near(t.displacementMm[0],e.u,1e-9);near(t.incrementalDissipationNmm,e.increment);near(s.totalDissipationNmm,e.work);if(kt!=null){near(t.plasticReferenceMm[0],e.plastic,1e-9);near(t.tangentialSpringEnergyNmm,e.energy);if(mu>0)assert.equal(t.to,e.mode);}assert.ok(s.frame.results.contactConverged);});
 return r;
}
const targets=[100,900,400,-900,-400,0];
test('EB15 three finite stiffness configurations and six signed history stages',()=>{for(const k of [50000,175000,1000000])run(k,targets);});
test('EB15 contrary: signed reversal, zero friction, elastic regime, rigid limit, sliding memory',()=>{
 const a=run(175000,targets),b=run(175000,targets.map(x=>-x));
 a.results.steps.forEach((s,i)=>near(s.transitions[0].frictionGlobalN[0],-b.results.steps[i].transitions[0].frictionGlobalN[0]));
 run(175000,targets,1000,0);near(run(175000,[100,600,400,-600,-400,0]).results.totalDissipationNmm,0);
 const ideal=run(null,targets),stiff=run(1e9,targets);
 stiff.results.steps.forEach((s,i)=>near(s.transitions[0].displacementMm[0],ideal.results.steps[i].transitions[0].displacementMm[0],1e-6));
 assert.ok(a.results.totalDissipationNmm>0);
});
test('EB15 identity permutation and checkpoint serialization retain plastic reference',()=>{
 const b=specimen(175000,targets),full=run(175000,targets);let checkpoint;
 for(let i=0;i<targets.length;i++){
 const settings=structuredClone(b.steps[i].settings);if(i===0){settings.contactLoadPath='PROPORTIONAL';settings.contactLoadSteps=1;}else settings.contactRestart=checkpoint;
 const frame=solveSpatialFrameKernel(i%2?{...b.geometry,nodes:[...b.geometry.nodes].reverse()}:b.geometry,settings);
 assert.equal(frame.status,'CALCULATED');const expected=full.results.steps[i].transitions[0],actual=frame.results.contact.records[0];near(actual.frictionGlobalN[0],expected.frictionGlobalN[0]);near(frame.results.nodeResults.B.displacement[0],expected.displacementMm[0],1e-9);checkpoint=frame.results.restartCheckpoint;assert.ok(checkpoint);near(checkpoint.frictionWorkEstimateNmm,full.results.steps[i].totalDissipationNmm);checkpoint=JSON.parse(JSON.stringify(checkpoint));
 }
});
