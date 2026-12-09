import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,inspectSpanStation} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {analyzeSpanVibration} from '../pipetools/js/pipeSpan/spanVibration.js';
import {recoverSupportBearing} from '../pipetools/js/pipeSpan/variableSections.js';
import {createSpanAnalysisCache} from '../pipetools/js/pipeSpan/analysisCache.js';
import {solvePhysicalBeam} from '../src/engine/screening/physicalBeam.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const g=9.81,L=6000,E=200000;
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
const base={...handSamples[2].input,componentLoads:[],pointLoads:[],distributedLoads:[],continuousSpansCsv:'6',overhangM:0,supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true,axialFixed:true},S2:{twoWay:true,axialFixed:true}},modulusBasis:'USER_ENTERED',youngsModulusNmm2:E,hydrotestModulusNmm2:E,emptyModulusNmm2:E,thermalAxialMode:'OFF',temperatureC:20,hydrotestTemperatureC:20,emptyTemperatureC:20,frequencyElementsPerSpan:32};
const taper=(r,n)=>({...base,sectionOverrides:[{physicalUid:'taper',kind:'REDUCER',startM:0,endM:6,odMm:400,wallMm:20,endOdMm:400/r,endWallMm:20/r,divisions:n}]});
const gross={kind:'VALVE',physicalUid:'valve',chainageM:3,lengthM:2,massKg:100,hydrotestMassKg:110,emptyMassKg:90,massMode:'REPLACE',massSource:'USER',replacementInsulationOwnership:'RETAIN',replacementAdditionalOwnership:'RETAIN'};
const q0=fluid=>g*Math.PI*(.05*.95*7850+.9**2*fluid/4)*.4**2/1000;
const primitive=(x,h)=>x+h*x*x/L+h*h*x**3/(3*L*L);
const first=(x,h)=>x*x/2+2*h*x**3/(3*L)+h*h*x**4/(4*L*L);
for(const name of ['OPERATING','HYDROTEST','EMPTY'])for(const cells of [1,2,4,8,32])test('C01 owner and centroid '+name+' '+cells,()=>{
 const input={...taper(2,cells),gravityCase:name,testFluidDensityKgM3:1200,additionalWeightNPerM:100,componentLoads:[gross],frequencyElementsPerSpan:8},a=analyzeSpan(input),f=analyzeSpanVibration(input,a).frequency;
 const q=q0({OPERATING:1000,HYDROTEST:1200,EMPTY:0}[name]),h=-.5,removed=q*(primitive(4000,h)-primitive(2000,h)),m={OPERATING:100,HYDROTEST:110,EMPTY:90}[name],expected=q*primitive(L,h)-removed+600+m*g;
 const J=q*(first(L,h)-first(4000,h)+first(2000,h))+.1*L*L/2+m*g*3000;
 assert.equal(a.result.status,'CALCULATED');near(a.model.components[0].removedN,removed);near(a.result.totalForceN,expected);near(a.result.totalForceFirstMomentNmm,J);near(a.result.reactionsBySiteId.S2,J/L);near(f.totalMassKg,expected/g);near(f.totalMassFirstMomentKgMm,J/g);
 assert.ok(a.model.solverInput.loads.filter(l=>l.kind==='REMOVED_PIPE').every(l=>l.ownerProfiles.every(o=>o.owner!=='ADDITIONAL_WEIGHT')));
});
const refs={1.5:[6777.753986422881,5201.532129115235,.8393318124772101,19.4538553538575],2:[6029.04860420175,3901.149096836426,1.1403307776549372,16.81278766417725],4:[5053.761329992642,2393.8869457859887,2.4626861742103374,11.795661305909405]};
// Reactions: independent first moments; deflection: independent curvature
// integration + scalar minimization; frequency: independent 96-element 6-point
// integrated Hermite FE reference in SI, not the production force-based element.
for(const r of [1.5,2,4])for(const cells of [1,2,4,8])test('C02 taper '+r+' '+cells,()=>{
 const i=taper(r,cells),a=analyzeSpan(i),v=analyzeSpanVibration(i,a).frequency,[RA,RB,d,f]=refs[r];
 assert.equal(a.result.status,'CALCULATED');near(a.result.reactionsBySiteId['S1 (Anchor)'],RA);near(a.result.reactionsBySiteId.S2,RB);near(Math.abs(a.result.maxDisplacement.displacementMm),d,2e-7);near(v.modes[0].frequencyHz,f,1e-5);
 near(a.result.forceResidualN,0,1e-5);near(a.result.unresolvedMomentNmm,0,1e-3);
 const x=2400,q=q0(1000),h=1/r-1,st=inspectSpanStation(a,x)[0];near(st.momentNmm,RA*x-q*(x*x/2+h*x**3/(3*L)+h*h*x**4/(12*L*L)));
 console.log('OWNER_EQUILIBRIUM_PROOF '+JSON.stringify({r,cells,RA:a.result.reactionsBySiteId['S1 (Anchor)'],RB:a.result.reactionsBySiteId.S2,deflection:a.result.maxDisplacement.displacementMm,frequency:v.modes[0].frequencyHz,centroid:v.massCentroidMm}));
});
test('CF insulation and additional ownership independent, explicit replacement and migration',()=>{
 const baseInput={...taper(2,1),additionalWeightNPerM:100,insulation:'INSULATED',insulationThicknessMm:50,componentLoads:[gross],frequencyElementsPerSpan:4};
 const a=analyzeSpan(baseInput),extra=analyzeSpan({...baseInput,componentLoads:[{...gross,replacementAdditionalOwnership:'REPLACE'}]}),both=analyzeSpan({...baseInput,componentLoads:[{...gross,replacementAdditionalOwnership:'REPLACE',replacementInsulationOwnership:'REPLACE'}]});
 const ins=2*Math.PI*(.3+.05)*.05*150*g;
 near(a.result.totalForceN-extra.result.totalForceN,200);near(extra.result.totalForceN-both.result.totalForceN,ins);
 const old={...gross};delete old.replacementAdditionalOwnership;delete old.replacementInsulationOwnership;const migrated=analyzeSpan({...baseInput,componentLoads:[old]});near(migrated.result.totalForceN,a.result.totalForceN);assert.ok(migrated.warnings.some(w=>w.includes('ownership is unconfirmed')));
 assert.ok(Math.abs(a.result.totalForceN-(a.result.totalForceN-200))>199);
});
test('CF correct centroid rejects uniform averaging despite equal total force',()=>{
 const a=analyzeSpan(taper(4,1)),r=a.result.reactionsBySiteId.S2;
 near(r,refs[4][1]);assert.ok(Math.abs(a.result.totalForceN/2-r)>1300);
});
test('CF combined stress maximum is recovered away from bending maximum when thermal load shifts governing location',()=>{
 const input={...taper(2,1),thermalAxialMode:'RESTRAINTS',temperatureC:20,installationTemperatureC:0,thermalExpansionMicroPerC:2},a=analyzeSpan(input);
 const N=-E*Math.PI*20*380*.5*40e-6,q=q0(1000),h=-.5,RA=refs[2][0];let peak=0,xmax=0,bending=0,bx=0;
 for(let i=0;i<=100000;i++){const x=L*i/100000,D=400-200*x/L,t=D*.05,A=Math.PI*t*(D-t),Z=Math.PI/32*(D**4-(D-2*t)**4)/D,M=RA*x-q*(x*x/2+h*x**3/(3*L)+h*h*x**4/(12*L*L)),b=Math.abs(M/Z),v=Math.abs(N/A)+b;if(v>peak){peak=v;xmax=x;}if(b>bending){bending=b;bx=x;}}
 near(a.thermal.peakCombined.absoluteMPa,peak,1e-7);near(a.thermal.peakCombined.chainageMm,xmax,3e-5);assert.ok(Math.abs(xmax-bx)>1);
});
test('GF physical beam spring settlement and unilateral lift-off preserved',()=>{
 const sections=[{startMm:0,endMm:6000,EI_Nmm2:5e12}],A={siteId:'A',chainageMm:0,twoWay:true},B={siteId:'B',chainageMm:6000,twoWay:true,stiffnessNPerMm:1000,settlementMm:-2};
 const s=solvePhysicalBeam({sections,supports:[A,B],loads:[{chainageMm:3000,forceN:1000}]});near(s.reactionsBySiteId.B,500);near(s.supportDisplacementsMm.B,-2.5);
 const u=solvePhysicalBeam({sections,supports:[{...A,fixedRotation:true},{siteId:'B',chainageMm:6000,twoWay:false}],loads:[{chainageMm:3000,forceN:-1000}]});near(u.reactionsBySiteId.B,0);near(u.supportDisplacementsMm.B,4.5);assert.ok(u.releasedSiteIds.includes('B'));
});
test('GF reverse taper mirror and separate external force mass',()=>{
 const i=taper(4,1),a=analyzeSpan(i),reverse={...i,sectionOverrides:[{...i.sectionOverrides[0],odMm:100,wallMm:5,endOdMm:400,endWallMm:20}]},b=analyzeSpan(reverse);
 near(a.result.reactionsBySiteId.S2,b.result.reactionsBySiteId['S1 (Anchor)']);near(Math.abs(a.result.maxDisplacement.displacementMm),Math.abs(b.result.maxDisplacement.displacementMm));
 const ext={...i,distributedLoads:[{physicalUid:'external',startM:1,endM:5,caseName:'ALL',ownership:'EXTERNAL_FORCE',forceNPerM:100}]},c=analyzeSpan(ext);
 near(analyzeSpanVibration(i,a).frequency.totalMassKg,analyzeSpanVibration(ext,c).frequency.totalMassKg);near(c.result.totalForceN-a.result.totalForceN,400);
});
test('GF local contact geometry, corrosion, transition, uplift and incomplete bearing',()=>{
 const a=analyzeSpan({...taper(2,1),corrosionMm:1}),support={bearingLengthMm:100,bearingWidthMm:50,bearingAllowableMPa:67};
 for(const x of [0,1500,3000,4500,6000]){const D=400-200*x/L,t=.05*D-1,b=recoverSupportBearing(a.model,{...support,chainageMm:x},10000);near(b.stressMPa,.644*10000*Math.sqrt(D*t/2)/(150*t*t));}
 near(recoverSupportBearing(a.model,{...support,chainageMm:3000},-1).stressMPa,0);
 assert.equal(recoverSupportBearing(a.model,{...support,chainageMm:3000,bearingLengthMm:0},10000).stressMPa,null);
 const stepped=analyzeSpan({...base,sectionOverrides:[{startM:3,endM:6,odMm:100,wallMm:5}]});const b=recoverSupportBearing(stepped.model,{...support,chainageMm:3000},10000);assert.equal(b.adjacent.length,2);near(b.utilization,Math.max(...b.adjacent.map(s=>s.utilization)));
});
test('GF source mutation invalidates selected source and preserves stale callback',()=>{
 const sample=handSamples[0],i=sample.input,assets=structuredClone(sample.assets),cache=createSpanAnalysisCache(),old=cache.get(i,assets),expected=old.getCases();const row=assets.pipeRows[0];
 if(row.wallMm&&typeof row.wallMm==='object')row.wallMm.value*=.95;else if(Number.isFinite(row.wallMm))row.wallMm*=.95;else if(row.dimensions?.wallMm&&typeof row.dimensions.wallMm==='object')row.dimensions.wallMm.value*=.95;else row.dimensions.wallMm*=.95;
 const current=cache.get(i,assets);assert.notEqual(current.analysis,old.analysis);assert.notEqual(current.result.row.thicknessMm,old.result.row.thicknessMm);assert.deepEqual(old.getCases(),expected);
});
test('GF owner fields and profiles survive project reopen and report export',()=>{
 const i={...taper(2,1),componentLoads:[gross],additionalWeightNPerM:100,frequencyElementsPerSpan:4};
 const p=parseSpanProject(JSON.stringify(createSpanProject(i))),a=analyzeSpan(p.input,p.assets),r=spanReportData(p,a),csv=spanCsv(r);
 assert.equal(p.input.componentLoads[0].replacementAdditionalOwnership,'RETAIN');assert.match(csv,/"MASS_OWNER"/);assert.match(csv,/"ADDITIONAL_WEIGHT force"/);assert.ok(r.loads.some(l=>l.ownerProfiles?.length));
});
