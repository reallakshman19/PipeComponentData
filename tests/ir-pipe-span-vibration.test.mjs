import test from 'node:test';
import assert from 'node:assert/strict';
import {screenFIT,spanClass,vibrationFactor,fluidMomentum} from '../pipetools/js/pipeSpan/fitScreening.js';
import {solveBeamModes} from '../src/engine/screening/beamModes.js';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(Math.abs(b),1e-9),a+' != '+b);
const screen=(D,t,L,density,input,frequency=null)=>screenFIT({D,t,L,density,input:{fitSupportClass:'AUTO',...input},frequency});
test('CRF gas C column — correct bore and retain exact workbook Fv parity',()=>{
 const a=screen(168.3,21.9456,4,5,{fitPhase:'GAS',fitFlowBasis:'MASS_KGH',fitFlowValue:20000,fitGasViscosityPaS:2e-5});
 assert.equal(a.cls,'STIFF');const bore=168.3-2*21.9456,velocity=(20000/5)/3600/(Math.PI*(bore/1000)**2/4),expected=5*velocity**2*Math.sqrt(2e-5/.001)/96734.966217077148;
 near(bore,124.4088);near(a.velocityMps,velocity);near(a.Fv,96734.966217077148);near(a.lof,expected);assert.equal(a.advancedLof,null);console.log('FIT_HAND_PROOF '+JSON.stringify({case:'CRF gas corrected bore',bore,workbookBore:124.3838,lof:a.lof,Fv:a.Fv,expected,originalWorkbook:.061119733747772478}));
});
test('CRF liquid G column — correct medium-stiff equation, no 4 Hz advanced result',()=>{
 const a=screen(406.4,7.9248,10,965.96,{fitPhase:'LIQUID',fitFlowBasis:'VELOCITY',fitFlowValue:4.2},4);
 const fv=(283921+370*406.4)*(406.4/7.9248)**(.1106*Math.log(406.4)-1.501),expected=965.96*4.2**2/fv;
 assert.equal(a.cls,'MEDIUM_STIFF');near(a.Fv,16115.417893070906);near(a.lof,expected);assert.equal(a.advancedLof,null);console.log('FIT_HAND_PROOF '+JSON.stringify({case:'CRF liquid corrected',lof:a.lof,Fv:a.Fv,expected,originalIncorrect:7.653257906097787}));
});
test('CRF multiphase K column — exact cached workbook parity',()=>{
 const a=screen(711.2,12.7,15,null,{fitPhase:'MULTIPHASE',fitGasDensity:18,fitLiquidDensity:965.96,fitGasKgH:53482,fitLiquidKgH:828796});
 assert.equal(a.cls,'MEDIUM_STIFF');near(a.velocityMps,2.8795425431994497);near(a.momentumPa,1910.4760850467369);near(a.Fv,24195.051024856213);near(a.lof,.078961440630319569);console.log('FIT_HAND_PROOF '+JSON.stringify({case:'CRF multiphase',lof:a.lof,Fv:a.Fv,expected:.078961440630319569}));
});
test('critical: diameter applicability and advanced frequency/class conditions',()=>{
 const input={fitPhase:'LIQUID',fitFlowBasis:'VELOCITY',fitFlowValue:30,fitSupportClass:'FLEXIBLE'};
 for(const D of [59,240,763])assert.equal(screen(D,8,20,1000,input,2).status,'UNDEFINED');
 for(const D of [168.3,406.4]){for(const f of [.9,3.01,4,null])assert.equal(screen(D,8,20,1000,input,f).advancedLof,null);
 const a=screen(D,8,20,1000,input,2);assert.ok(a.lof>=1);assert.ok(a.advancedLof<a.lof);near(vibrationFactor(D,8,'FLEXIBLE',1).Fv,vibrationFactor(D,8,'FLEXIBLE').Fv);}
 assert.equal(screen(406.4,8,20,1000,{...input,fitSupportClass:'STIFF'},2).advancedLof,null);
});
test('critical: missing gas viscosity or mixture density never returns zero LOF',()=>{
 assert.equal(screen(168.3,8,4,5,{fitPhase:'GAS',fitFlowBasis:'VELOCITY',fitFlowValue:10}).status,'UNDEFINED');
 assert.equal(fluidMomentum({fitPhase:'MULTIPHASE',fitGasKgH:3,fitLiquidKgH:5,fitGasDensity:1},150,null),null);
 assert.equal(screen(168.3,8,4,1000,{fitPhase:'LIQUID',fitFlowBasis:'VELOCITY',fitFlowValue:0}).lof,0);
});
const L=6,EI=5.6e6,m=72,base={sections:[{startM:0,endM:L,EI_Nm2:EI,massKgM:m}],supports:[{xM:0},{xM:L}],maxCellM:.25,modeCount:3};
const natural=(beta,length=L)=>beta**2/(2*Math.PI*length**2)*Math.sqrt(EI/m);
const modes=(patch={})=>solveBeamModes({...base,...patch});
const proof=(name,a,expected,tol=2e-4)=>{assert.equal(a.status,'CALCULATED',a.reason);near(a.modes[0].frequencyHz,expected,tol);assert.ok(a.modes.every(x=>x.residual<1e-6));console.log('FREQUENCY_HAND_PROOF '+JSON.stringify({name,expected,actual:a.modes[0].frequencyHz,frequencies:a.modes.map(x=>x.frequencyHz),massKg:a.massKg}));};
test('uniform simply supported first three modes',()=>{const a=modes();proof('simple',a,natural(Math.PI));for(let n=1;n<=3;n++)near(a.modes[n-1].frequencyHz,natural(n*Math.PI),2e-4);near(a.massKg,m*L);});
test('cantilever fundamental',()=>proof('cantilever',modes({supports:[{xM:0,fixedRotation:true}]}),natural(1.875104068711961)));
test('fixed-fixed fundamental',()=>proof('fixed-fixed',modes({supports:[{xM:0,fixedRotation:true},{xM:L,fixedRotation:true}]}),natural(4.730040744862704)));
test('two equal continuous spans lowest antisymmetric mode',()=>proof('continuous',modes({supports:[{xM:0},{xM:3},{xM:6}]}),natural(Math.PI,3)));
test('central point mass — independent sine series receptance root',()=>{
 const P=200,w1=(2*Math.PI*natural(Math.PI))**2;
 const F=w=>P*w*Array.from({length:201},(_,i)=>2*i+1).reduce((s,n)=>s+2/(m*L)/(w1*n**4-w),0)-1;
 let a=0,b=w1*(1-1e-10);for(let i=0;i<100;i++){const z=(a+b)/2;if(F(z)>0)b=z;else a=z;}
 const r=modes({pointMasses:[{xM:3,massKg:P}]});proof('point mass',r,Math.sqrt((a+b)/2)/(2*Math.PI));near(r.massKg,m*L+P);
});
test('elastic spring supports — low stiffness rigid translation limit',()=>{
 const k=10;const a=modes({supports:[{xM:0,springNm:k},{xM:L,springNm:k}]});proof('spring translation',a,Math.sqrt(2*k/(m*L))/(2*Math.PI),.002);
});
test('variable section frequency converges with refinement and respects Rayleigh upper bound',()=>{
 const sections=[{startM:0,endM:3,EI_Nm2:EI,massKgM:m},{startM:3,endM:6,EI_Nm2:EI/4,massKgM:m/2}];
 const a=modes({sections,maxCellM:.5}),b=modes({sections,maxCellM:.125});assert.equal(a.status,'CALCULATED');assert.equal(b.status,'CALCULATED');
 near(a.modes[0].frequencyHz,b.modes[0].frequencyHz,.002);assert.ok(b.modes[0].frequencyHz<=natural(Math.PI)*Math.sqrt((1+.25)/(1+.5))+1e-6);near(b.massKg,3*m*1.5);
});
test('general: frequency scales with length squared and elastic modulus',()=>{
 const a=modes(),b=modes({sections:[{startM:0,endM:12,EI_Nm2:EI,massKgM:m}],supports:[{xM:0},{xM:12}],maxCellM:.5}),c=modes({sections:[{startM:0,endM:6,EI_Nm2:4*EI,massKgM:m}]});
 near(b.modes[0].frequencyHz,a.modes[0].frequencyHz/4);near(c.modes[0].frequencyHz,a.modes[0].frequencyHz*2);
});
test('critical: unrestrained or missing mass is unavailable, not fabricated frequency',()=>{assert.equal(modes({supports:[]}).status,'UNDEFINED');assert.equal(modes({sections:[{startM:0,endM:6,EI_Nm2:EI,massKgM:0}]}).status,'UNDEFINED');});
test('integrated cases, replacement mass, static invariance, saved inputs and reports',()=>{
 const input={...handSamples[2].input,componentLoads:[{kind:'VALVE',chainageM:3,massKg:100,massMode:'REPLACE',lengthM:1,hydrotestMassKg:120,emptyMassKg:80}],fitPhase:'LIQUID',fitFlowBasis:'VELOCITY',fitFlowValue:5,modalCellM:.25};
 const a=analyzeSpan(input),b=analyzeSpan({...input,fitFlowValue:10});assert.equal(a.frequency.status,'CALCULATED');near(b.fit.governing.lof,4*a.fit.governing.lof);near(a.result.maxMoment.momentNmm,b.result.maxMoment.momentNmm);near(a.frequency.modes[0].frequencyHz,b.frequency.modes[0].frequencyHz);
 near(a.frequency.massKg,a.result.totalForceN/9.81);const cases=compareGravityCases(input);assert.equal(cases[1].fitLof,null);assert.equal(cases[2].fitLof,null);assert.ok(cases[2].frequencyHz>cases[0].frequencyHz);
 const p=parseSpanProject(JSON.stringify(createSpanProject(input)));const c=analyzeSpan(p.input,p.assets);near(c.frequency.modes[0].frequencyHz,a.frequency.modes[0].frequencyHz);
 const report=spanReportData(p,c,cases);assert.match(spanCsv(report),/"MODE"/);assert.match(spanCsv(report),/"FIT"/);assert.match(spanHtmlReport(report,c),/Natural frequency and FIT/);
});
