import test from 'node:test';
import assert from 'node:assert/strict';
import {solvePhysicalBeam} from '../src/engine/screening/physicalBeam.js';
import {analyzeSpanVibration} from '../pipetools/js/pipeSpan/spanVibration.js';
import {analyzeModalConvergence} from '../pipetools/js/pipeSpan/modalConvergence.js';
import {normalizeIdentities} from '../pipetools/js/pipeSpan/physicalIdentity.js';
import {editSupportLayout} from '../pipetools/js/pipeSpan/supportLayout.js';
import {gravityCaseEnvelope} from '../pipetools/js/pipeSpan/caseEnvelope.js';
import {homogeneousFitDensity,operatingFitDensity} from '../pipetools/js/pipeSpan/processDensity.js';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const D=168.3,t=7.11,d=D-2*t,mu=(7850*(D*D-d*d)+1000*d*d)*Math.PI/4/1e6,EI=200000*Math.PI/64*(D**4-d**4);
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b)),a+' != '+b);
const pin=(id,x,extra={})=>({siteId:id,supportUid:id,chainageMm:x,twoWay:true,...extra});
function beam(end,supports,geometry=[[0,end,D,t]]){
 const sections=geometry.map(([startMm,endMm,odMm,wallMm],i)=>({id:'P'+i,physicalUid:'p'+i,startMm,endMm,odMm,wallMm,calculation:{engineering:{fluidDensityKgM3:1000}}}));
 const solverInput={supports,sections:sections.map(s=>({startMm:s.startMm,endMm:s.endMm,EI_Nmm2:EI})),loads:[{startMm:0,endMm:end,forceN:mu*9.81*end/1000}]};
 return {model:{endMm:end,supports,sections,components:[],solverInput},result:solvePhysicalBeam(solverInput)};
}
const input=(settings={},mesh=12)=>({gravityCase:'OPERATING',fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5,...settings}},frequencyElementsPerSpan:mesh,frequencyMeshTolerancePct:.2});
test('CF01 local FIT zones split one physical section; whole-line default retained',()=>{
 const a=beam(12000,[pin('A',0),pin('B',2000),pin('C',12000)]);
 const v=analyzeSpanVibration(input({assessmentBasis:'LOCAL_ZONE'}),a);assert.deepEqual(v.fit.rows.map(s=>[s.spanM,s.category]),[[2,'STIFF'],[10,'FLEXIBLE']]);assert.ok(v.fit.rows[0].classificationProvisional);
 const w=analyzeSpanVibration(input(),a);assert.ok(w.fit.rows.every(s=>s.spanM===10&&s.category==='FLEXIBLE'));
});
test('CF02 elastic contacts are not rigid FIT boundaries',()=>{
 const a=beam(2000,[pin('A',0,{stiffnessNPerMm:1}),pin('B',2000,{stiffnessNPerMm:1})]),v=analyzeSpanVibration(input(),a);
 assert.equal(v.fit.rows[0].category,'FLEXIBLE');assert.equal(v.fit.rows[0].classificationProvisional,true);assert.ok(v.frequency.modes[0].frequencyHz<1);
});
const reducer=()=>beam(6000,[pin('A',0),pin('B',6000)],[[0,3000,D,t],[3000,6000,100,5]]);
test('CF03 reference velocity conserves mass through variable bore; independent velocity explicit',()=>{
 const a=reducer(),v=analyzeSpanVibration(input(),a);near(v.fit.rows[0].velocityMps,5);near(v.fit.rows[1].velocityMps,5*(d/90)**2);
 const local=analyzeSpanVibration(input({flowBasis:'LOCAL_VELOCITY'}),a);assert.ok(local.fit.rows.every(s=>s.velocityMps===5));assert.ok(local.fit.warnings.some(s=>s.includes('continuity')));
});
test('CF04 advanced FIT does not silently inherit global frequency',()=>{
 const a=reducer(),v=analyzeSpanVibration(input({supportClass:'FLEXIBLE',velocityMps:30}),a);
 assert.ok(v.fit.rows.every(s=>s.refinedLof===null));
 const w=analyzeSpanVibration(input({supportClass:'FLEXIBLE',velocityMps:30,frequencyBasis:'ENTERED',representativeFrequencyHz:2}),a);
 assert.ok(w.fit.rows.every(s=>s.refinedLof>0&&s.frequencyBasis==='USER_ENTERED'));
});
test('CF05 eigensolver residual does not replace mesh comparison',()=>{
 const a=beam(6000,[pin('A',0),pin('B',6000)]),coarse=analyzeModalConvergence(a.model,a.result,4,.2),fine=analyzeModalConvergence(a.model,a.result,40,.2);
 assert.equal(coarse.status,'CALCULATED');assert.equal(coarse.convergence.status,'REFINE_RECOMMENDED');assert.equal(fine.convergence.status,'WITHIN_TARGET');
 assert.ok(coarse.convergence.maxChangePct>1&&fine.convergence.maxChangePct<.001);
});
test('GF03 duplicate identity repaired without transferring restraint properties',()=>{
 const supports=[pin('S1 (Anchor)',0,{supportUid:'duplicate'}),pin('S2',2000,{supportUid:'duplicate'}),pin('S3',6000,{supportUid:'C'})];
 const p=editSupportLayout({supports,endMm:8000},{supportOverrides:{S2:{stiffnessNPerMm:123},S3:{settlementMm:-5}}},{type:'MOVE',siteId:'S2',chainageMm:7000});
 assert.equal(new Set(p.supportIdentityRecords.map(s=>s.uid)).size,3);assert.equal(p.supportOverrides.S3.stiffnessNPerMm,123);assert.equal(p.supportOverrides.S2.settlementMm,-5);assert.match(p.supportIdentityNotice,/identities repaired/);
 const n=normalizeIdentities([{physicalUid:'p1'},{physicalUid:'p2'},{physicalUid:'p1'}]);assert.equal(n.rows[0].physicalUid,'p1');assert.equal(n.rows[1].physicalUid,'p2');assert.equal(n.repairs.length,1);
});
test('GF05 missing applicable bearing case cannot be represented as complete',()=>{
 const e=gravityCaseEnvelope([{name:'OPERATING',status:'CALCULATED',thermalStatus:'OFF',response:{}},{name:'HYDROTEST',status:'CALCULATED',thermalStatus:'OFF',response:{bearingUtilization:{value:.3}}},{name:'EMPTY',status:'CALCULATED',thermalStatus:'OFF',response:{bearingUtilization:{value:.1}}}]);
 const b=e.governing.find(x=>x.key==='bearingUtilization');assert.equal(e.status,'PARTIAL');assert.deepEqual(b.unknownCases,['OPERATING']);assert.equal(b.governing.value,.3);
});
const mp={phase:'MULTIPHASE',gasMassKgHr:10000,liquidMassKgHr:10000,gasDensityKgM3:5,liquidDensityKgM3:1000,structuralDensityBasis:'HOMOGENEOUS'};
const base={...handSamples[2].input,componentLoads:[],continuousSpansCsv:'6',overhangM:0,service:'CUSTOM',customFluidDensityKgM3:1000,modulusBasis:'USER_ENTERED',youngsModulusNmm2:200000,gravityCase:'OPERATING'};
test('CF06 homogeneous density only affects selected operating structural state',()=>{
 const rho=20000/2010;near(homogeneousFitDensity(mp),rho);assert.equal(operatingFitDensity({gravityCase:'HYDROTEST',fitCases:{OPERATING:mp}}).selected,false);
 const i={...base,fitCases:{OPERATING:mp}},a=analyzeSpan(i),b=analyzeSpan({...i,gravityCase:'HYDROTEST'}),c=analyzeSpan({...i,gravityCase:'EMPTY'});
 near(a.basis.engineering.fluidDensityKgM3,rho);near(b.basis.engineering.fluidDensityKgM3,1000);near(c.basis.engineering.fluidDensityKgM3,0);
 const v=analyzeSpanVibration(i,a);assert.ok(v.fit.rows.every(s=>Math.abs(s.densityKgM3-s.structuralDensityKgM3)<1e-8));
});
test('GF06 source snapshot and stable section identity survive project serialization and remesh',()=>{
 const i={...base,sectionOverrides:[{physicalUid:'reducer-physical',kind:'REDUCER',startM:2,endM:4,odMm:200,wallMm:10,endOdMm:100,endWallMm:5,divisions:8}]};
 const p=parseSpanProject(JSON.stringify(createSpanProject(i))),a=analyzeSpan(p.input,p.assets),b=analyzeSpan({...p.input,sectionOverrides:[{...p.input.sectionOverrides[0],divisions:32}]},p.assets);
 assert.ok(p.assets.materialCurves.modulus.values);assert.ok(p.assets.materialCurves.contentFingerprint);assert.equal(a.result.status,'CALCULATED');assert.equal(b.result.status,'CALCULATED');
 assert.ok(a.model.sections.filter(s=>s.kind==='REDUCER').every(s=>s.physicalUid==='reducer-physical'));assert.ok(b.model.sections.filter(s=>s.kind==='REDUCER').every(s=>s.physicalUid==='reducer-physical'));
});
test('GF07 exported modal trace uses its own gravity case and stable physical UID column',()=>{
 const a=analyzeSpan(base),cases=compareGravityCases(base,{},a,true),p=spanReportData(createSpanProject(base),a,cases),csv=spanCsv(p);
 assert.match(csv,/"TRACE","HYDROTEST-f1","HYDROTEST"/);assert.match(csv,/"TRACE","EMPTY-f1","EMPTY"/);assert.match(csv,/"Physical UID"/);
});
