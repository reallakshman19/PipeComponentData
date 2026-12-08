import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const base={...handSamples[2].input,componentLoads:[],continuousSpansCsv:'6',overhangM:0,thermalAxialMode:'RESTRAINTS',temperatureC:200,installationTemperatureC:20,thermalExpansionMicroPerC:12,modulusBasis:'USER_ENTERED',youngsModulusNmm2:210000,supportOverrides:{'S1 (Anchor)':{axialFixed:true},S2:{axialFixed:true}}};
const A=Math.PI*(200**2-180**2)/4,E=210000,eps=.00216,N=-E*A*eps;
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
test('uniform fully restrained: N=-EA alpha deltaT, stress=-E alpha deltaT',()=>{
 const a=analyzeSpan(base),t=a.thermal;assert.equal(t.status,'CALCULATED');near(t.cells[0].axialForceN,N);near(t.peakAxialStressMPa,-E*eps);near(t.freeExpansionMm,12.96);near(t.endDisplacementMm,0);near(t.reactions[0].axialReactionN,-N);near(t.reactions[1].axialReactionN,N);near(t.forceResidualN,0);near(t.maxRestraintDisplacementMm,0);
 near(t.peakCombined.absoluteMPa,E*eps+Math.abs(a.stress.peakStress.stressMPa));
 console.log('AXIAL_HAND_PROOF '+JSON.stringify({case:'fully restrained',N,stress:-E*eps,combined:t.peakCombined.absoluteMPa,actual:t.peakAxialStressMPa}));
});
test('free thermal expansion ignores vertical restraints and declared axial fixity in FREE mode',()=>{const a=analyzeSpan({...base,thermalAxialMode:'FREE'});near(a.thermal.freeExpansionMm,12.96);near(a.thermal.endDisplacementMm,12.96);near(a.thermal.peakAxialStressMPa,0);assert.equal(a.thermal.reactions.length,0);});
test('one axial restraint at right: zero axial force, free left expansion',()=>{const a=analyzeSpan({...base,supportOverrides:{S2:{axialFixed:true}}});near(a.thermal.cells[0].startDisplacementMm,-12.96);near(a.thermal.endDisplacementMm,0);near(a.thermal.peakAxialStressMPa,0);});
test('variable section compatibility: two unequal areas, common force from summed compliance',()=>{const a=analyzeSpan({...base,sectionOverrides:[{startM:3,endM:6,odMm:100,wallMm:5}]});const B=A/4,force=-6000*eps/(3000/(E*A)+3000/(E*B));near(a.thermal.cells[0].axialForceN,force);near(a.thermal.cells.at(-1).axialStressMPa,force/B);near(a.thermal.endDisplacementMm,0);near(a.thermal.forceResidualN,0);});
test('independent nonuniform temperature: second section cooler, sum free elongation',()=>{const a=analyzeSpan({...base,sectionOverrides:[{startM:3,endM:6,temperatureC:100}]});const free=3000*12e-6*(180+80);near(a.thermal.freeExpansionMm,free);near(a.thermal.cells[0].axialForceN,-free/(6000/(E*A)));});
test('source thermal expansion at 70F to 400F: 2.7 in/100 ft',()=>{const a=analyzeSpan({...base,thermalExpansionMicroPerC:null,temperatureC:(400-32)/1.8,installationTemperatureC:(70-32)/1.8,modulusBasis:'AUTO'});near(a.thermal.freeExpansionMm,6000*2.7/1200);near(a.thermal.peakAxialStressMPa,-27.7e6*.006894757293168*2.7/1200);});
test('critical: missing thermal inputs do not invent stress or invalidate gravity/save',()=>{const a=analyzeSpan({...base,installationTemperatureC:null});assert.equal(a.result.status,'CALCULATED');assert.equal(a.thermal.status,'UNDEFINED');assert.equal(a.thermal.peakCombined,undefined);});
test('general: temperature expansion does not silently modify gravity bending or beam deflection',()=>{const a=analyzeSpan(base),b=analyzeSpan({...base,thermalAxialMode:'OFF'});near(a.result.maxDisplacement.displacementMm,b.result.maxDisplacement.displacementMm);near(a.stress.peakStress.stressMPa,b.stress.peakStress.stressMPa);assert.equal(b.thermal.status,'OFF');});
test('combined normal stress limit is separate and advisory',()=>{const a=analyzeSpan({...base,combinedNormalStressLimitMPa:100});assert.equal(a.thermal.combinedExceeds,true);assert.equal(a.result.status,'CALCULATED');assert.ok(a.warnings.includes('Selected combined normal stress limit exceeded.'));});

test('critical: incomplete resolved geometry does not generate a partial axial answer',()=>{const a=analyzeSpan({...base,sectionOverrides:[{startM:3,endM:6,odMm:20,wallMm:15}]});assert.equal(a.thermal.status,'UNDEFINED');});
