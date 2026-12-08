import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {gravityCaseEnvelope} from '../pipetools/js/pipeSpan/caseEnvelope.js';
import {spanSummary} from '../pipetools/js/pipeSpan/workstationLayout.js';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
import {solveSpanFrequency} from '../pipetools/js/pipeSpan/spanFrequency.js';
import {calculateFIT,fitFactor} from '../pipetools/js/pipeSpan/fitScreening.js';
import {analyzeSpanVibration} from '../pipetools/js/pipeSpan/spanVibration.js';
import {calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const base={...handSamples[2].input,componentLoads:[],continuousSpansCsv:'6',overhangM:0,service:'CUSTOM',customFluidDensityKgM3:850,modulusBasis:'AUTO',temperatureC:(400-32)/1.8,hydrotestTemperatureC:(70-32)/1.8,emptyTemperatureC:(200-32)/1.8,hydrotestAllowableStressNmm2:50,emptyAllowableStressNmm2:60};
const I=Math.PI*(200**4-180**4)/64,Z=I/100,L=6000,g=9.81,area=Math.PI*180**2/4,metal=Math.PI*(200**2-180**2)/4*7850*g/1e6;
const expected=(rho,E)=>{const q=(metal+area*rho*g/1e6)/1000;return {weight:q*L,stress:q*L**2/(8*Z),deflection:-5*q*L**4/(384*E*I)};};
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-7*Math.max(1,Math.abs(b)),a+' != '+b);
const psi=.006894757293168;
for(const [name,rho,E,allowable] of [['OPERATING',850,27.7e6*psi,40],['HYDROTEST',1000,29.5e6*psi,50],['EMPTY',0,28.8e6*psi,60]])test('independent case hand proof '+name,()=>{
 const a=analyzeSpan({...base,gravityCase:name}),h=expected(rho,E);assert.equal(a.result.status,'CALCULATED',a.warnings.join('; '));
 near(a.basis.engineering.E,E);near(a.basis.engineering.fluidDensityKgM3,rho);near(a.result.totalForceN,h.weight);
 near(Math.abs(a.stress.peakStress.stressMPa),h.stress);near(a.result.maxDisplacement.displacementMm,h.deflection);
 near(a.stress.peakUtilization.utilization,h.stress/allowable);
 console.log('CASE_HAND_PROOF '+JSON.stringify({name,expected:h,actual:{weight:a.result.totalForceN,stress:Math.abs(a.stress.peakStress.stressMPa),deflection:a.result.maxDisplacement.displacementMm},E,allowable}));
});
test('custom density is not a WATER or VAPOUR reference-table substitution',()=>{const a=calculatePipeSpan(base);assert.equal(a.qmsReferenceM,null);near(a.engineering.totalWeightNPerM,metal+area*850*g/1e6);});
test('critical falsifier: missing or negative OPE density does not manufacture a load',()=>{for(const rho of [null,-1,0])assert.equal(analyzeSpan({...base,customFluidDensityKgM3:rho}).result.status,'UNDEFINED');assert.equal(analyzeSpan({...base,customFluidDensityKgM3:null,gravityCase:'HYDROTEST'}).result.status,'CALCULATED');});
test('critical falsifier: operating temperature uses exact interpolation, no extrapolation',()=>{const a=calculatePipeSpan({...base,temperatureC:(250-32)/1.8});near(a.engineering.E,28.55e6*psi);assert.equal(calculatePipeSpan({...base,temperatureC:1000}).status,'UNDEFINED');});
test('critical falsifier: explicit manual modulus remains unchanged despite temperature',()=>{const a=calculatePipeSpan({...base,modulusBasis:'USER_ENTERED',youngsModulusNmm2:123456});near(a.engineering.E,123456);});
test('general falsifier: same gravity, uniformly changed E does not change simply supported bending stress',()=>{const a=analyzeSpan(base),b=analyzeSpan({...base,temperatureC:(70-32)/1.8});near(a.stress.peakStress.stressMPa,b.stress.peakStress.stressMPa);assert.ok(Math.abs(a.result.maxDisplacement.displacementMm)>Math.abs(b.result.maxDisplacement.displacementMm));});
test('general falsifier: OPE density and temperature do not contaminate test/empty cases',()=>{const a=compareGravityCases(base),b=compareGravityCases({...base,temperatureC:(600-32)/1.8,customFluidDensityKgM3:1300});assert.notEqual(a[0].totalForceN,b[0].totalForceN);for(const i of [1,2]){near(a[i].totalForceN,b[i].totalForceN);near(a[i].maxDisplacementMm,b[i].maxDisplacementMm);near(a[i].E_MPa,b[i].E_MPa);}});
test('per-section operating temperature and density overrides use local E, load and allowable',()=>{const a=analyzeSpan({...base,sectionOverrides:[{startM:3,endM:6,temperatureC:(70-32)/1.8,customFluidDensityKgM3:1100,allowableStressNmm2:20}]});assert.equal(a.result.status,'CALCULATED');near(a.model.sections.at(-1).EI_Nmm2,29.5e6*psi*I);near(a.model.sections.at(-1).weightNPerM,metal+area*1100*g/1e6);assert.equal(a.model.sections.at(-1).allowableStressMPa,20);});

const ends={'S1 (Anchor)':{fixedRotation:true,twoWay:true},S2:{fixedRotation:true,twoWay:true}};
const fixed={...base,supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:ends};
test('critical: fixed end support moments are signed, equilibrated and exported',()=>{
 const a=analyzeSpan(fixed),q=a.result.totalForceN/L,m=q*L*L/12;
 near(a.supports[0].reactionN,q*L/2);near(a.supports[1].reactionN,q*L/2);
 near(a.supports[0].rotationReactionNmm,m);near(a.supports[1].rotationReactionNmm,-m);near(a.result.unresolvedMomentNmm,0);
 const p=spanReportData(createSpanProject(fixed),a,compareGravityCases(fixed,{},a));
 assert.match(spanCsv(p),/"Restraint moment"/);assert.match(spanHtmlReport(p,a),/Restraint moment N·mm/);
});
test('critical: signed envelope selects correct case, quantity and station independently',()=>{
 const cases=compareGravityCases(fixed),e=gravityCaseEnvelope(cases),get=k=>e.governing.find(x=>x.key===k).governing;
 const q=(metal+area*1000*g/1e6)/1000;
 assert.equal(e.status,'AVAILABLE');assert.equal(get('positiveMoment').case,'HYDROTEST');near(get('positiveMoment').value,q*L*L/24);near(get('positiveMoment').chainageMm,L/2);
 assert.equal(get('negativeMoment').case,'HYDROTEST');near(get('negativeMoment').value,-q*L*L/12);
 assert.equal(get('compressionReaction').case,'HYDROTEST');near(get('compressionReaction').value,q*L/2);
 assert.equal(get('bendingUtilization').case,'OPERATING');assert.equal(get('upwardDisplacement'),null);assert.equal(get('tensionReaction'),null);
});
test('critical: unknown operating density leaves envelope partial, never reports zero as result',()=>{
 const cases=compareGravityCases({...fixed,customFluidDensityKgM3:null}),e=gravityCaseEnvelope(cases);
 assert.equal(e.status,'PARTIAL');assert.deepEqual(e.unavailableCases,['OPERATING']);assert.equal(cases[0].response.positiveMoment,null);
 assert.equal(e.governing.find(x=>x.key==='positiveMoment').governing.case,'HYDROTEST');
});
test('critical: combined thermal stress limit independently changes beam summary',()=>{
 const a=analyzeSpan({...fixed,thermalAxialMode:'RESTRAINTS',installationTemperatureC:(70-32)/1.8,combinedNormalStressLimitMPa:10,supportOverrides:{'S1 (Anchor)':{...ends['S1 (Anchor)'],axialFixed:true},S2:{...ends.S2,axialFixed:true}}});
 assert.equal(a.result.status,'CALCULATED');assert.ok(a.thermal.combinedExceeds);assert.ok(a.stress.peakUtilization.utilization<1);assert.ok(spanSummary(a).exceed);
 near(a.supports[0].axialReactionN+a.supports[1].axialReactionN,0);
});
test('critical: local bearing dimensions and allowable affect only the local bearing screen',()=>{
 const local={bearingLengthMm:200,bearingWidthMm:25,bearingAllowableMPa:20};
 const a=analyzeSpan(fixed),b=analyzeSpan({...fixed,supportOverrides:{...ends,S2:{...ends.S2,...local}}});
 const s=b.supports[1],expected=.644*s.reactionN*Math.sqrt(100*10)/((200+25)*10**2);
 near(s.bearing.stressMPa,expected);near(s.bearing.utilization,expected/20);near(b.supports[0].bearing.stressMPa,a.supports[0].bearing.stressMPa);near(b.result.totalForceN,a.result.totalForceN);
 assert.equal(s.bearing.widthBasis,'SUPPORT');
});
test('general: invalid bearing entry retains solved beam and explicit warning',()=>{
 const a=analyzeSpan({...fixed,supportOverrides:{...ends,S2:{...ends.S2,bearingWidthMm:-1}}});
 assert.equal(a.result.status,'CALCULATED');assert.equal(a.supports[1].bearing.stressMPa,null);assert.ok(a.warnings.some(w=>w.includes('positive support-specific bearing')));
});
test('general: solved case retains material and model warnings; report carries same envelope',()=>{
 const a=analyzeSpan(fixed),cases=compareGravityCases(fixed,{},a),report=spanReportData(createSpanProject(fixed),a,cases);
 assert.deepEqual(cases[0].warnings,a.warnings);assert.ok(cases[0].warnings.some(w=>w.includes('modulus curve')));
 assert.deepEqual(report.envelope,gravityCaseEnvelope(cases));assert.match(spanCsv(report),/"ENVELOPE"/);assert.match(spanHtmlReport(report,a),/Governing case envelope/);
});

const rel=(a,b,t=.001)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)/Math.abs(b)<t,a+' != '+b);
const vibrationInput={...base,supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true}},frequencyElementsPerSpan:12};
test('frequency: three simply supported beam modes independently derived',()=>{
 const a=analyzeSpan(vibrationInput),f=solveSpanFrequency(a.model,a.result,12),mu=a.result.totalForceN/9.81/6,ei=a.model.sections[0].EI_Nmm2*1e-6;
 assert.equal(f.status,'CALCULATED');for(const m of f.modes)rel(m.frequencyHz,m.mode**2*Math.PI/2/6**2*Math.sqrt(ei/mu));near(f.totalMassKg,mu*6);
});
test('frequency: three fixed-fixed modes independently derived',()=>{
 const a=analyzeSpan({...vibrationInput,supportOverrides:ends}),f=solveSpanFrequency(a.model,a.result,12),mu=a.result.totalForceN/9.81/6,ei=a.model.sections[0].EI_Nmm2*1e-6;
 assert.equal(f.status,'CALCULATED');f.modes.forEach((m,i)=>rel(m.frequencyHz,[4.7300407449,7.8532046241,10.995607838][i]**2/(2*Math.PI*36)*Math.sqrt(ei/mu)));
});
test('frequency: physical component mass reduces odd mode, center-node second mode unchanged',()=>{
 const a=analyzeSpan(vibrationInput),b=analyzeSpan({...vibrationInput,componentLoads:[{kind:'VALVE',chainageM:3,massKg:100,massMode:'ADDITIONAL'}]});
 const x=solveSpanFrequency(a.model,a.result,12),y=solveSpanFrequency(b.model,b.result,12);
 assert.equal(y.status,'CALCULATED');near(y.totalMassKg-x.totalMassKg,100);assert.ok(y.modes[0].frequencyHz<x.modes[0].frequencyHz);near(y.modes[1].frequencyHz,x.modes[1].frequencyHz);
});
test('frequency: applied point force is not mass; unresolved mesh stays unresolved',()=>{
 const a=analyzeSpan(vibrationInput),b=analyzeSpan({...vibrationInput,pointLoads:[{chainageM:3,forceN:981}]});
 const x=solveSpanFrequency(a.model,a.result,12),y=solveSpanFrequency(b.model,b.result,12);
 near(x.totalMassKg,y.totalMassKg);near(x.modes[0].frequencyHz,y.modes[0].frequencyHz);assert.equal(solveSpanFrequency(a.model,a.result,NaN).status,'UNDEFINED');
});
test('FIT: exact workbook gas example C18:C35',()=>{
 const g=calculateFIT({odMm:168.3,wallMm:21.9456,spanM:4,densityKgM3:5,phase:'GAS',velocityMps:91.440789671632203,gasViscosityPaS:2e-5});
 assert.equal(g.category,'STIFF');near(g.fv,96734.966217077148);near(g.lof,.061119733747772478);
});
test('FIT: liquid mass flow conserves volume; auto class and explicit class mismatch',()=>{
 const g=calculateFIT({odMm:406.4,wallMm:7.9248,spanM:10,densityKgM3:965.96,phase:'LIQUID',flowBasis:'MASS_FLOW',massFlowKgHr:150000});
 assert.equal(g.category,'MEDIUM_STIFF');near(g.velocityMps,150000/965.96/3600/(Math.PI*((406.4-2*7.9248)/1000)**2/4));
 const bad=calculateFIT({odMm:406.4,wallMm:7.9248,spanM:10,densityKgM3:965.96,phase:'LIQUID',velocityMps:1,supportClass:'FLEXIBLE'});assert.ok(bad.warnings.some(w=>w.includes('differs')));
});
test('FIT: multiphase homogeneous mixture momentum and unsupported diameter',()=>{
 const x=calculateFIT({odMm:711.2,wallMm:12.7,spanM:15,phase:'MULTIPHASE',gasDensityKgM3:18,liquidDensityKgM3:965.96,gasMassKgHr:53482,liquidMassKgHr:828796});
 const volume=53482/18+828796/965.96,velocity=volume/3600/(Math.PI*.6858**2/4);
 near(x.velocityMps,velocity);near(x.momentumPa,(53482+828796)/volume*velocity**2);
 assert.equal(fitFactor(250,10,'FLEXIBLE'),null);assert.equal(fitFactor(800,10,'STIFF'),null);
});
test('FIT: advanced screening respects 1–3 Hz, flexible class and missing viscosity',()=>{
 const x={odMm:200,wallMm:8,spanM:20,densityKgM3:900,phase:'LIQUID',velocityMps:30};
 const a=calculateFIT({...x,frequencyHz:2}),b=calculateFIT({...x,frequencyHz:4});
 assert.ok(a.lof>=1);assert.ok(a.refinedLof>0);assert.equal(b.refinedLof,null);near(a.lof,b.lof);
 assert.equal(calculateFIT({...x,phase:'GAS'}).status,'UNDEFINED');
});
test('integration: frequency independent of FIT input, saved case ownership and output parity',()=>{
 const input={...vibrationInput,fitCases:{OPERATING:{phase:'LIQUID',velocityMps:3}}},a=analyzeSpan(input),v=analyzeSpanVibration(input,a),cases=compareGravityCases(input,{},a,true);
 assert.equal(v.frequency.status,'CALCULATED');assert.equal(v.fit.status,'CALCULATED');assert.equal(cases[0].vibration.fit.status,'CALCULATED');assert.equal(cases[1].vibration.fit.status,'UNDEFINED');assert.equal(cases[1].vibration.frequency.status,'CALCULATED');
 const report=spanReportData(createSpanProject(input),a,cases);assert.match(spanCsv(report),/"FREQUENCY"/);assert.match(spanHtmlReport(report,a),/Natural frequency and FIT/);near(report.cases[0].vibration.frequency.modes[0].frequencyHz,v.frequency.modes[0].frequencyHz);
});

test('R05 critical: isolated midspan couple changes BMD but not shear across station',async()=>{
 const {solvePhysicalBeam}=await import('../src/engine/screening/physicalBeam.js');
 const input={supports:[{siteId:'A',chainageMm:0,twoWay:true},{siteId:'B',chainageMm:6000,twoWay:true}],sections:[{startMm:0,endMm:6000,EI_Nmm2:1e12}],loads:[{chainageMm:3000,momentNmm:1e6}]};
 const r=solvePhysicalBeam(input),mid=r.memberResults.flatMap(e=>e.stations).filter(s=>s.chainageMm===3000);
 assert.equal(r.status,'CALCULATED');near(r.reactionsBySiteId.A,1e6/6000);near(r.reactionsBySiteId.B,-1e6/6000);
 near(mid[0].momentNmm,5e5);near(mid[1].momentNmm,-5e5);near(mid[0].shearN,mid[1].shearN);near(r.forceResidualN,0);near(r.unresolvedMomentNmm,0);
 const reverse=solvePhysicalBeam({...input,loads:[{chainageMm:3000,momentNmm:-1e6}]});near(reverse.reactionsBySiteId.A,-r.reactionsBySiteId.A);
 const combined=solvePhysicalBeam({...input,loads:[{chainageMm:3000,forceN:1000,momentNmm:1e6}]});near(combined.reactionsBySiteId.A,500+1e6/6000);near(combined.unresolvedMomentNmm,0);
 assert.equal(solvePhysicalBeam({...input,loads:[{chainageMm:3000,momentNmm:NaN}]}).status,'UNDEFINED');
});
test('R05 critical: applied moment survives model, station inspection and exports',async()=>{
 const {inspectSpanStation}=await import('../pipetools/js/pipeSpan/spanAnalysis.js');
 const input={...vibrationInput,pointLoads:[{chainageM:3,momentNmm:1e6}]},a=analyzeSpan(input),baseA=analyzeSpan(vibrationInput);
 assert.equal(a.result.status,'CALCULATED');near(a.result.totalForceN,baseA.result.totalForceN);near(a.result.totalAppliedMomentNmm,1e6);
 const mid=inspectSpanStation(a,3000);near(mid[0].momentNmm-mid[1].momentNmm,1e6);
 const report=spanReportData(createSpanProject(input),a,compareGravityCases(input,{},a,true));
 assert.match(spanCsv(report),/"Applied moment"/);assert.match(spanHtmlReport(report,a),/Applied moment N·mm/);
 assert.ok(report.engineeringTrace.some(t=>t.id==='beam-moment'));assert.ok(report.engineeringTrace.some(t=>t.id==='OPERATING-f1'));
 assert.equal(analyzeSpan({...input,pointLoads:[{chainageM:3,forceN:null,momentNmm:null}]}).result.status,'UNDEFINED');
});
test('R05 general: all six sizing methods and effective wall indentation trace',()=>{
 const b=calculatePipeSpan({...base,corrosionMm:1});
 assert.equal(b.status,'CALCULATED');
 for(const key of ['simply','continuous','civilContinuous','fixed','kellog','average'])for(const type of ['stress','deflection'])assert.ok(b.formulaTrace.some(x=>x.id===key+'-'+type&&Number.isFinite(x.result)));
 near(b.formulaTrace.find(x=>x.id==='indentation').inputs.wallMm,b.engineering.effectiveWallMm);
});
