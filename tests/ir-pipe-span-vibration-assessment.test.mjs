import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {assessFrequencySeparation,calculateFitFlowLimit} from '../pipetools/js/pipeSpan/vibrationAssessment.js';
import {editSupportLayout} from '../pipetools/js/pipeSpan/supportLayout.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const base={...handSamples[2].input,componentLoads:[],modalCellM:.25,lateralMode:'DECLARED',fitPhase:'LIQUID',fitFlowBasis:'VELOCITY',fitFlowValue:4.2,fitSupportClass:'STIFF'};
const both={'S1 (Anchor)':{lateralRestraint:'RIGID'},S2:{lateralRestraint:'RIGID'}};
const cant={'S1 (Anchor)':{lateralRestraint:'RIGID',lateralRotationFixed:true},S2:{lateralRestraint:'FREE'}};
const solve=(p={})=>analyzeSpan({...base,supportOverrides:both,...p});
const D=.2,t=.01,d=D-2*t,I=Math.PI*(D**4-d**4)/64,m=Math.PI*(D**2-d**2)/4*7850+Math.PI*d*d/4*1000,E=210e9;
const fn=(beta,L)=>beta**2/(2*Math.PI*L**2)*Math.sqrt(E*I/m);
const near=(a,b,tol=2e-4)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(Math.abs(b),1e-8),a+' != '+b);
function proof(name,a,expected){assert.equal(a.frequency.lateral.status,'CALCULATED',a.frequency.lateral.reason);near(a.frequency.lateral.modes[0].frequencyHz,expected);console.log('LATERAL_HAND_PROOF '+JSON.stringify({name,expectedHz:expected,actualHz:a.frequency.lateral.modes[0].frequencyHz,verticalHz:a.frequency.modes[0].frequencyHz,lowerHz:a.frequency.lowestBendingHz}));}
test('two independent pin-supported planes — three analytical modes in each',()=>{
 const a=solve();proof('both pinned',a,fn(Math.PI,6));for(let n=1;n<=3;n++){near(a.frequency.lateral.modes[n-1].frequencyHz,fn(n*Math.PI,6));near(a.frequency.modes[n-1].frequencyHz,a.frequency.lateral.modes[n-1].frequencyHz,1e-9);}near(a.frequency.lowestBendingHz,fn(Math.PI,6));
});
test('lateral cantilever with vertically pinned ends — different governing frequency',()=>{
 const a=solve({supportOverrides:cant});proof('lateral cantilever',a,fn(1.875104068711961,6));near(a.frequency.modes[0].frequencyHz,fn(Math.PI,6));near(a.frequency.lowestBendingHz,fn(1.875104068711961,6));
});
test('lateral fixed-fixed with vertical pins',()=>{
 const a=solve({supportOverrides:{'S1 (Anchor)':{lateralRestraint:'RIGID',lateralRotationFixed:true},S2:{lateralRestraint:'RIGID',lateralRotationFixed:true}}});proof('lateral fixed-fixed',a,fn(4.730040744862704,6));near(a.frequency.lowestBendingHz,fn(Math.PI,6));
});
test('lateral springs: independent rigid-translation limit in SI units',()=>{
 const a=solve({supportOverrides:{'S1 (Anchor)':{lateralRestraint:'SPRING',lateralSpringNPerMm:.01},S2:{lateralRestraint:'SPRING',lateralSpringNPerMm:.01}}});proof('lateral springs',a,Math.sqrt(20/(6*m))/(2*Math.PI));near(a.frequency.lateral.massKg,6*m,1e-10);
});
test('critical: missing lateral restraints or zero spring do not infer vertical fixity',()=>{
 for(const props of [{},{'S1 (Anchor)':{lateralRestraint:'RIGID'}},{'S1 (Anchor)':{lateralRestraint:'SPRING',lateralSpringNPerMm:0},S2:{lateralRestraint:'RIGID'}}]){
  const a=solve({supportOverrides:props});assert.equal(a.frequency.lateral.status,'UNDEFINED');assert.equal(a.frequency.lowestBendingHz,null);assert.equal(a.result.status,'CALCULATED');near(a.frequency.modes[0].frequencyHz,fn(Math.PI,6));
 }
});
test('critical: free lateral mechanism has no invented mode; standard FIT remains',()=>{
 const a=solve({supportOverrides:{'S1 (Anchor)':{lateralRestraint:'FREE'},S2:{lateralRestraint:'FREE'}},fitFrequencyBasis:'TWO_PLANE_ACCEPTED'});
 assert.equal(a.frequency.lateral.status,'UNDEFINED');assert.equal(a.fit.status,'CALCULATED');assert.equal(a.fit.frequencyHz,null);assert.equal(a.fit.governing.advancedLof,null);
});
test('different guide span controls automatic classification without changing gravity',()=>{
 const a=solve({continuousSpansCsv:'4,4',fitSupportClass:'AUTO',supportOverrides:{'S1 (Anchor)':{lateralRestraint:'RIGID'},S2:{lateralRestraint:'FREE'},S3:{lateralRestraint:'RIGID'}}});
 assert.equal(a.fit.verticalSpanM,4);assert.equal(a.fit.lateralSpanM,8);assert.equal(a.fit.spanM,8);assert.equal(a.fit.governing.cls,'MEDIUM');
 const b=solve({continuousSpansCsv:'4,4',fitSupportClass:'AUTO',lateralMode:'OFF'});assert.equal(b.fit.spanM,4);assert.equal(b.fit.governing.cls,'STIFF');near(a.result.maxMoment.momentNmm,b.result.maxMoment.momentNmm,1e-12);
});
test('advanced screening only after explicit two-plane acceptance and eligible frequency',()=>{
 const input={continuousSpansCsv:'12',supportOverrides:cant,fitSupportClass:'FLEXIBLE',fitFlowValue:30,fitFrequencyBasis:'TWO_PLANE_ACCEPTED'};
 const a=solve(input),b=solve({...input,fitFrequencyBasis:'STANDARD_ONLY'});
 near(a.fit.frequencyHz,fn(1.875104068711961,12));assert.ok(a.fit.governing.advancedLof!==null);assert.equal(b.fit.governing.advancedLof,null);near(a.fit.governing.lof,b.fit.governing.lof,1e-12);
});
test('excitation separation detects lateral near-resonance missed by vertical-only model',()=>{
 const a=solve({supportOverrides:cant,excitationHzCsv:'4.4,20',excitationMarginPct:5}),f=fn(1.875104068711961,6);
 assert.equal(a.resonance.status,'CALCULATED');assert.equal(a.resonance.nearest.plane,'LATERAL');assert.equal(a.resonance.nearest.mode,1);assert.equal(a.resonance.withinTarget,true);near(a.resonance.nearest.separationPct,100*Math.abs(4.4-f)/f,.001);
 const b=solve({lateralMode:'OFF',excitationHzCsv:'4.4,20',excitationMarginPct:5});assert.equal(b.resonance.status,'PARTIAL');assert.equal(b.resonance.withinTarget,false);
 console.log('SEPARATION_HAND_PROOF '+JSON.stringify({naturalHz:f,excitationHz:4.4,expectedPct:100*Math.abs(4.4-f)/f,actualPct:a.resonance.nearest.separationPct,plane:a.resonance.nearest.plane}));
});
test('critical: invalid excitations, blank margin, and higher-mode coverage are explicit',()=>{
 for(const s of ['0','-1','abc','3,Infinity'])assert.equal(solve({excitationHzCsv:s}).resonance.status,'UNDEFINED');
 const a=solve({excitationHzCsv:'1000'});assert.equal(a.resonance.withinTarget,null);assert.ok(a.resonance.warnings.some(s=>s.includes('higher-mode')));assert.equal(solve({excitationHzCsv:'3',excitationMarginPct:101}).resonance.status,'UNDEFINED');
});
const fv=(446187+646*200+.000917*200**3)*(200/10)**(.1*Math.log(200)-1.3739),vl=Math.sqrt(.3*fv/1000),ql=vl*Math.PI*d*d/4*3600;
test('liquid standard target velocity, volume and mass inversion against independent hand formula',()=>{
 const a=solve({fitTargetLof:.3});near(a.flowLimit.governing.limit,vl,1e-12);near(a.flowLimit.governing.volumeLimitM3H,ql,1e-12);
 const b=solve({fitTargetLof:.3,fitFlowBasis:'MASS_KGH',fitFlowValue:1000});near(b.flowLimit.governing.limit,ql*1000,1e-12);
 const c=solve({fitTargetLof:.3,fitFlowBasis:'VOLUME_M3H',fitFlowValue:1});near(c.flowLimit.governing.limit,ql,1e-12);
 near(solve({fitFlowValue:vl}).fit.governing.lof,.3,1e-12);
 console.log('FLOW_LIMIT_HAND_PROOF '+JSON.stringify({case:'liquid',target:.3,expectedMps:vl,actualMps:a.flowLimit.governing.limit,expectedKgH:ql*1000,actualKgH:b.flowLimit.governing.limit}));
});
test('gas viscosity factor changes flow limit by fourth root; zero current velocity valid',()=>{
 const a=solve({service:'CUSTOM',customFluidDensityKgM3:5,fitPhase:'GAS',fitFlowValue:0,fitGasViscosityPaS:.00002,fitTargetLof:.3});
 const expected=Math.sqrt(.3*fv/(5*Math.sqrt(.00002/.001)));near(a.flowLimit.governing.limit,expected,1e-12);assert.equal(a.fit.governing.lof,0);
 const b=solve({service:'CUSTOM',customFluidDensityKgM3:5,fitPhase:'GAS',fitGasViscosityPaS:.00032,fitTargetLof:.3});near(b.flowLimit.governing.limit,expected/2,1e-12);
});
test('multiphase limit holds mass split, mixture density and LOF target',()=>{
 const input={fitPhase:'MULTIPHASE',fitGasDensity:10,fitLiquidDensity:1000,fitGasKgH:1000,fitLiquidKgH:9000,fitTargetLof:.3};
 const a=solve(input),rho=10000/(1000/10+9000/1000),expected=Math.sqrt(.3*fv/rho)*Math.PI*d*d/4*3600*rho;
 near(a.flowLimit.governing.limit,expected,1e-12);near(a.flowLimit.governing.gasLimitKgH,expected/10,1e-12);near(a.flowLimit.governing.liquidLimitKgH,expected*.9,1e-12);
 const b=solve({...input,fitGasKgH:expected/10,fitLiquidKgH:expected*.9});near(b.fit.governing.lof,.3,1e-12);
});
test('sectionwise flow minimum follows smaller bore; partial geometry never becomes complete limit',()=>{
 const a=solve({fitFlowBasis:'MASS_KGH',fitFlowValue:10000,fitTargetLof:.3,sectionOverrides:[{startM:3,endM:6,odMm:100,wallMm:5}]});
 assert.equal(a.flowLimit.status,'CALCULATED');assert.equal(a.flowLimit.governing.boreMm,90);
 const b=solve({fitFlowBasis:'MASS_KGH',fitFlowValue:10000,fitTargetLof:.3,sectionOverrides:[{startM:3,endM:6,odMm:50,wallMm:3}]});
 assert.equal(b.fit.status,'PARTIAL');assert.equal(b.flowLimit.status,'PARTIAL');assert.equal(b.flowLimit.governing.boreMm,180);
});
test('critical: blank target or unknown phase does not fabricate limit; advanced LOF never inverted',()=>{
 assert.equal(solve({fitTargetLof:null}).flowLimit.status,'NOT_REQUESTED');assert.equal(solve({fitTargetLof:0}).flowLimit.status,'UNDEFINED');assert.equal(solve({fitTargetLof:.3,fitPhase:'GAS',fitGasViscosityPaS:null}).flowLimit.status,'UNDEFINED');
 const a=solve({continuousSpansCsv:'12',supportOverrides:cant,fitSupportClass:'FLEXIBLE',fitFlowValue:30,fitFrequencyBasis:'TWO_PLANE_ACCEPTED',fitTargetLof:.3});
 assert.ok(a.fit.governing.advancedLof!==null);near(a.flowLimit.governing.limit,Math.sqrt(.3*a.fit.governing.Fv/1000),1e-12);
});
test('general: editing lateral or screening properties leaves vertical mechanics unchanged',()=>{
 const a=solve(),b=solve({supportOverrides:cant,fitTargetLof:.3,excitationHzCsv:'4.4',excitationMarginPct:5});
 assert.deepEqual(a.result,b.result);assert.deepEqual(a.stress,b.stress);assert.deepEqual(a.frequency.modes,b.frequency.modes);near(a.frequency.massKg,b.frequency.lateral.massKg,1e-12);
});
test('general: support move ownership, project roundtrip, reports and load-case isolation',()=>{
 const input={...base,supportOverrides:cant,fitTargetLof:.3,excitationHzCsv:'4.4',excitationMarginPct:5};
 const a=analyzeSpan(input),patch=editSupportLayout(a.model,input,{type:'MOVE',siteId:'S2',chainageMm:5000});assert.equal(patch.supportOverrides.S2.lateralRestraint,'FREE');
 const p=parseSpanProject(JSON.stringify(createSpanProject(input)));const b=analyzeSpan(p.input,p.assets);near(b.frequency.lowestBendingHz,a.frequency.lowestBendingHz,1e-12);near(b.flowLimit.governing.limit,a.flowLimit.governing.limit,1e-12);
 const cases=compareGravityCases(input);assert.ok(cases[2].lateralFrequencyHz>cases[0].lateralFrequencyHz);assert.equal(cases[2].fitLof,null);
 const empty=analyzeSpan({...input,gravityCase:'EMPTY'});assert.equal(empty.flowLimit.status,'NOT_APPLICABLE');assert.equal(empty.resonance.status,'NOT_APPLICABLE');
 const report=spanReportData(p,b,cases);assert.match(spanCsv(report),/"EXCITATION"/);assert.match(spanCsv(report),/"FIT_LIMIT"/);assert.match(spanHtmlReport(report,b),/Lateral bending frequencies/);
});
