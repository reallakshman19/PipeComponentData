import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {analyzeSpanVibration} from '../pipetools/js/pipeSpan/spanVibration.js';
import {recoverSupportBearing} from '../pipetools/js/pipeSpan/variableSections.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const near=(a,b,tol=1e-8)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
const E=200000,L=6000,eps=.00225,A0=Math.PI*10*190,g=9.81;
const base={...handSamples[2].input,componentLoads:[],pointLoads:[],distributedLoads:[],overhangM:0,continuousSpansCsv:'6',supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true,axialFixed:true,lateralRestraint:'PIN'},S2:{twoWay:true,axialFixed:true,lateralRestraint:'PIN'}},temperatureC:150,hydrotestTemperatureC:150,emptyTemperatureC:150,installationTemperatureC:0,thermalExpansionMicroPerC:15,thermalAxialMode:'RESTRAINTS',youngsModulusNmm2:E,modulusBasis:'USER_ENTERED',frequencyElementsPerSpan:4};
const taper=(r,n)=>({...base,sectionOverrides:[{physicalUid:'taper',kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:200*r,endWallMm:10*r,divisions:n}]});
const q0=fluid=>g*Math.PI/4*((200**2-180**2)*7850+180**2*fluid)/1e6;
const primitive=x=>x-x*x/12+x**3/432;
for(const r of [1,.8,.6,.5,.25])for(const n of [1,2,8,32])test('IR01 proportional taper '+r+' mesh '+n,()=>{
 const a=analyzeSpan(taper(r,n)),t=a.thermal;assert.equal(t.status,'CALCULATED');near(t.cells[0].axialForceN,-E*A0*r*eps);near(t.peakAxialStressMPa,-E*eps/r);near(t.freeExpansionMm,L*eps);near(t.maxRestraintDisplacementMm,0);if(r<1)near(t.peakAxialStationMm,L);near(t.forceResidualN,0);
});
const replacement=x=>({kind:'VALVE',physicalUid:'gross',chainageM:x,lengthM:1,massKg:200,hydrotestMassKg:220,emptyMassKg:180,massMode:'REPLACE',massSource:'USER_ENTERED'});
for(const x of [1,3,5])test('IR02 replacement footprint '+x+'m: case force, inertia and cancellation',()=>{
 for(const name of ['OPERATING','HYDROTEST','EMPTY']){
  const i={...taper(.5,1),gravityCase:name,componentLoads:[replacement(x)]},a=analyzeSpan(i),v=analyzeSpanVibration(i,a),q=q0(name==='EMPTY'?0:1000),removed=q*(primitive(x+.5)-primitive(x-.5)),gross={OPERATING:200,HYDROTEST:220,EMPTY:180}[name];
  assert.equal(a.result.status,'CALCULATED');near(a.model.components[0].removedN,removed);near(a.result.totalForceN,q*primitive(6)-removed+gross*g);near(v.frequency.totalMassKg,a.result.totalForceN/g);
  const loads=a.model.solverInput.loads,r=loads.find(l=>l.kind==='REMOVED_PIPE'),p=loads.find(l=>l.massOwnership==='PIPE_AND_ATTACHED_WEIGHT'&&l.startMm===r.startMm&&l.endMm===r.endMm);assert.ok(p);near(p.forceN+r.forceN,0);near(p.massKg+r.massKg,0);
 }
});
for(const x of [0,1,3,5,6])test('IR03 local contact '+x+'m',()=>{
 const a=analyzeSpan(taper(.5,1)),D=200-100*x/6,t=D/20,R=1000,s=recoverSupportBearing(a.model,{chainageMm:x*1000,bearingLengthMm:100,bearingWidthMm:4,bearingAllowableMPa:67},R);
 near(s.odMm,D);near(s.effectiveWallMm,t);near(s.utilization,.644*R*Math.sqrt(D*t/2)/(104*t*t)/67);
});
test('CF nonproportional wall and interior axial restraints: independent midpoint quadrature',()=>{
 const i={...taper(.5,1),supportPositionsCsv:'0,1,5,6',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true,axialFixed:true},S3:{twoWay:true,axialFixed:true},S4:{twoWay:true}},sectionOverrides:[{...taper(.5,1).sectionOverrides[0],endWallMm:8}]},a=analyzeSpan(i);
 const A=x=>Math.PI*(10-2*x/L)*(200-100*x/L-(10-2*x/L));let c=0;const n=20000,dx=4000/n;for(let k=0;k<n;k++)c+=dx/(E*A(1000+(k+.5)*dx));
 const cell=a.thermal.cells.find(c=>c.startMm===1000);near(cell.axialForceN,-eps*4000/c,1e-8);near(cell.axialStressMPa,cell.axialForceN/A(5000));near(a.thermal.maxRestraintDisplacementMm,0);
});
test('CF combined taper extrema versus dense direct stress recovery on actual solved moment field',()=>{
 const a=analyzeSpan(taper(.5,1)),N=a.thermal.cells[0].axialForceN,q=q0(1000)/1000,h=-.5,RA=q*L*(.5+h/3+h*h/12);let max=0;
 // Independent simply supported equilibrium oracle, not the production recovery polynomial.
 for(let k=0;k<=20000;k++){const x=L*k/20000,D=200-100*x/L,t=D/20,A=Math.PI*t*(D-t),Z=Math.PI/32*(D**4-(D-2*t)**4)/D,M=RA*x-q*(x*x/2+h*x**3/(3*L)+h*h*x**4/(12*L*L));max=Math.max(max,Math.abs(N/A)+Math.abs(M/Z));}
 near(a.thermal.peakCombined.absoluteMPa,max,1e-7);
});
test('GF full-length and uniform weight controls; replacement footprint mass mesh invariant',()=>{
 for(const n of [1,2,8,32]){const i={...taper(.5,n),componentLoads:[replacement(5)]},a=analyzeSpan(i);near(a.model.components[0].removedN,q0(1000)*(primitive(5.5)-primitive(4.5)));}
 const i={...taper(.5,1),componentLoads:[{...replacement(3),lengthM:6,massKg:500}]},a=analyzeSpan(i);near(a.model.components[0].removedN,q0(1000)*primitive(6));near(a.result.totalForceN,500*g);
});
test('GF persistent project and output trace carry corrected quantities',()=>{
 const i={...taper(.5,1),componentLoads:[replacement(5)]},p=parseSpanProject(JSON.stringify(createSpanProject(i))),a=analyzeSpan(p.input,p.assets),r=spanReportData(p,a,compareGravityCases(p.input,p.assets,a,true)),csv=spanCsv(r);
 near(r.thermal.peakAxialStressMPa,-900);near(r.components[0].removedN,q0(1000)*(primitive(5.5)-primitive(4.5)));assert.match(csv,/"Integrated compliance"/);assert.match(csv,/"Contact OD"/);assert.match(csv,/"Removed gravity"/);
 console.log('LOCAL_PROPERTIES_PROOF '+JSON.stringify({thermal:a.thermal.peakAxialStressMPa,station:a.thermal.peakAxialStationMm,removed:r.components[0].removedN,caseCount:r.cases.length}));
});
