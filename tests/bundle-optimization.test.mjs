import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialBundleState,toggleBundleUnits} from '../pipetools/js/bundle/bundleState.js';
import {solveRack,solveLoop,bundleInstallF} from '../pipetools/js/bundle/bundleMath.js';
import {buildRackSyncFromSectionLine} from '../pipetools/js/bundle/bundleEngineBridge.js';
import {bundleLineMass,straightSpanLoads,commonStationLoads} from '../pipetools/js/bundle/bundleRackLoads.js';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
function fixture(n,mixed=false){const b=createInitialBundleState({bundleUnits:'Imperial',defaultStaticMethod:'physical-flexibility-cases'});b.rackRows=Array.from({length:n},(_,i)=>({...b.rackRows[0],id:i+1,nps:'4',sch:'40',sectionRef:{id:'S'+i,nps:4,schedule:'40',odMm:114.3,wallMm:6.02,dryWeightKgPerM:16+i},materialProps:{E_psi:28e6,expansionInPer100ft:mixed&&i%2?-1.5:1.5,warnings:[]},startAnch:mixed&&i%2?100:0,endAnch:mixed&&i%2?0:100,spacing:30,loopWidth:12,loopDepth:15,insul:0,sg:mixed?i/10:1}));return b;}
for(const n of [2,5,10])for(const mixed of [false,true])test(n+' lines '+(mixed?'mixed directions/fluids':'uniform')+' station conservation and signed separate loads',()=>{const b=fixture(n,mixed),r=solveRack(b);assert.equal(r.rows.length,n);assert.ok(r.rows.every(x=>x.valid&&x.thermalLoads.length===2));assert.equal(r.stationCoverageComplete,true);for(const x of r.rows){near(x.supportLoads.reduce((s,q)=>s+q.tributaryFt,0),100);near(x.supportLoads.reduce((s,q)=>s+q.operatingN,0),-x.mass.operating*30.48*9.80665);near(x.thermalLoads[0].forceN[0]+x.thermalLoads[1].forceN[0],0,.001);}near(r.stationLoads.reduce((s,q)=>s+q.operatingN,0),r.rows.reduce((s,q)=>s-q.mass.operating*30.48*9.80665,0));near(r.clearance.widthMm,n*114.3+(n-1)*101.6);});
test('bundle loop and standalone loop use same geometry and method',()=>{const b=fixture(1),a=b.rackRows[0];Object.assign(a,{leftRun:30,elbowRadius:12,guideLeft:10,guideRight:10,bendFactorMethod:'B31J2017_UNFLANGED_90'});const r=solveRack(b).rows[0];const l=solveLoop({...b,loop:{...a,s:100,g:40,w:12,h:15,stress:b.globals.rackAllowableStressPsi,staticAnalysisMethod:b.globals.staticAnalysisMethod}});assert.ok(l.valid);near(r.stress,l.governingStressDisplay);assert.equal(r.methodId,l.methodId);});
test('SI/US roundtrip preserves new per-line lengths and loads',()=>{const b=fixture(2);Object.assign(b.rackRows[0],{leftRun:30,elbowRadius:12,guideLeft:10,guideRight:12,corrosion:.01});const a=solveRack(b),m=solveRack(toggleBundleUnits(b,'SI')),c=solveRack(toggleBundleUnits(toggleBundleUnits(b,'SI'),'Imperial'));near(a.rows[0].stress,c.rows[0].stress);near(a.rows[0].stress*.006894757293168,m.rows[0].stress);near(a.stationLoads[0].operatingN,m.stationLoads[0].operatingN);});
test('missing fluid input leaves only operating gravity and frequency unavailable', () => {
  const b = fixture(2);
  const baseline = solveRack(b);
  b.rackRows[1].sg = null;
  const result = solveRack(b), second = result.rows[1];
  assert.equal(result.stationCoverageComplete, false);
  assert.equal(second.valid, true);
  near(second.stress, baseline.rows[1].stress);
  near(second.deadBent, baseline.rows[1].deadBent);
  near(second.hydroBent, baseline.rows[1].hydroBent);
  assert.equal(second.opBent, null);
  assert.equal(second.freq, null);
  assert.equal(second.gravity.cases.find(c => c.name === 'operating').massKg, null);
  assert.ok(second.gravity.cases.find(c => c.name === 'hydro').reactions.length);
  assert.deepEqual(result.clearance, baseline.clearance);
  near(result.stationLoads.reduce((sum, station) => sum + station.operatingN, 0), -result.rows[0].mass.operating * 30.48 * 9.80665);
  const missingDry = bundleLineMass({odMm:100,wallMm:5,insulationMm:0,sg:0});
  assert.equal(missingDry.dry,null);
  assert.equal(missingDry.dead,null);
  assert.equal(missingDry.fluid,0);
  assert.ok(missingDry.water>0);
});
test('excessive rack station counts leave sibling rows and available thermal results intact', () => {
  const b = fixture(2);
  const reference = solveRack(b);
  b.rackRows[0].spacing = 1e-10;
  const result = solveRack(b);
  assert.equal(result.rows[0].supportLoads.length, 0);
  assert.match(result.rows[0].stationIssue, /10,000 stations/);
  assert.equal(result.rows[0].opBent, null);
  near(result.rows[0].stress, reference.rows[0].stress);
  assert.deepEqual(result.rows[1].supportLoads, reference.rows[1].supportLoads);
  assert.equal(result.stationCoverageComplete, false);
  const mass = result.rows[1].mass;
  assert.equal(straightSpanLoads({id:1,startFt:0,endFt:9999,spacingFt:1,mass}).length,10_000);
  assert.deepEqual(straightSpanLoads({id:1,startFt:0,endFt:10000,spacingFt:1,mass}),[]);
});
test('explicit zero dry mass and residual end span are not replaced by assumptions',()=>{const m=bundleLineMass({odMm:100,wallMm:5,insulationMm:0,sg:0,dryKgM:0});assert.equal(m.dry,0);const x=straightSpanLoads({id:1,startFt:0,endFt:100,spacingFt:30,mass:m});assert.deepEqual(x.map(r=>r.tributaryFt),[15,30,30,20,5]);assert.equal(commonStationLoads([{supportLoads:x}]).length,5);});
test('Section Designer transfer preserves actual source geometry and does not invent missing spacing/SG',()=>{const line={id:'L1',sizeNps:4,schedule:'40',material:'Carbon Steel',tOperate:220,tInstall:70,insulationThk:25,loopOverrides:{W_ft:12,H_ft:15,elbowRadiusFt:1},corrosionMm:1};const p=buildRackSyncFromSectionLine(line,{globalSettings:{anchorDistanceFt:100,staticAnalysisMethod:'physical-flexibility-cases'}},true,{pipeRows:[{id:'S1',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,weightKgPerM:16}]});near(p.loopWidth,12*.3048);near(p.elbowRadius,304.8);assert.equal(p.sg,null);assert.equal(p.spacing,null);assert.equal(p.staticAnalysisMethod,'physical-flexibility-cases');near(p.insul,25);});

import {solveSimplified} from '../pipetools/js/bundle/bundleMath.js';
for(const h of [0,6,15])for(const guides of ['NONE','LEFT','BOTH'])test('R03-B1A developed gravity '+h+'/'+guides,()=>{
 const b=fixture(1),a=b.rackRows[0];Object.assign(a,{loopDepth:h,elbowRadius:h?12:0,guideLeft:guides==='NONE'?null:10,guideRight:guides==='BOTH'?10:null});
 const r=solveRack(b).rows[0],g=r.gravity;assert.equal(g.status,'CALCULATED',g.warnings?.join('; '));
 const expected=(100+2*h-(h?4*(2-Math.PI/2):0))*.3048;near(g.lengthM,expected);
 for(const c of g.cases){near(c.massKg,r.mass[c.name]*expected);near(c.reactions.reduce((s,x)=>s+x.forceN[2],0),-c.weightN);}
 near(r.supportLoads.reduce((s,x)=>s+x.tributaryFt,0),100);
});
for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const len of [1,2,3])for(const mass of [0,20])test('R03-B1B rigid body '+method+'/'+len+'/'+mass,()=>{
 const b=fixture(1);b.simpHeader={...b.simpHeader,nps:'4',sch:'40',sectionRef:{id:'P',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,dryWeightKgPerM:0},materialProps:{E_psi:28e6,expansionInPer100ft:0,warnings:[]},staticAnalysisMethod:method,startRestraint:'ANCHOR',endRestraint:'FREE',gravityMode:'ON',fluidDensityKgM3:0,insulationMm:0};
 b.simpSegments=[{id:1,axis:'X',len,componentType:'RIGID',componentMassKg:mass,containedMassKg:0,bodyCogFraction:.25},{id:2,axis:'X',len:2}];
 const r=solveSimplified(b);assert.ok(r.valid,r.error);assert.equal(r.geometry.segments[0].type,'RIGID');assert.equal(r.geometry.segments[0].meta.massKgPerM,undefined);
 near(r.frame.results.totalMassKg,mass);const rx=r.signedReactions.find(x=>x.nodeId==='N0').reaction;near(rx[2],mass*9.80665);near(rx[4],-mass*9.80665*len*304.8*.25);
 const n=r.frame.results.nodeResults.N1;near(n.displacement[2],0);
});
test('R03-B1A reverse direction preserves vertical gravity and developed mass',()=>{const b=fixture(2,true),r=solveRack(b);for(const row of r.rows){assert.equal(row.gravity.status,'CALCULATED',row.gravity.warnings.join('; '));for(const c of row.gravity.cases)near(c.verticalResidualN,0,1e-4);}near(r.rows[0].gravity.lengthM,r.rows[1].gravity.lengthM);});
test('R03-B1A missing geometry leaves developed gravity unavailable, not invented',()=>{const b=fixture(1);b.rackRows[0].loopDepth=null;const r=solveRack(b).rows[0];assert.equal(r.gravity.status,'UNAVAILABLE');assert.equal(r.gravity.cases.length,0);});

import {assessBasicRoute} from '../pipetools/js/bundle/basicCodeCases.js';
const c1Edition='ASME B31.3-2022';
function c1Fixture(method){
 const b=fixture(1);b.simpHeader={...b.simpHeader,nps:'4',sch:'40',sectionRef:{id:'P',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,dryWeightKgPerM:0},materialProps:{E_psi:28e6,expansionInPer100ft:0,warnings:[]},staticAnalysisMethod:method,startRestraint:'ANCHOR',endRestraint:'FREE',gravityMode:'OFF',fluidDensityKgM3:0,insulationMm:0,pressureMPa:0,endForceXN:1000};
 b.simpSegments=[{id:1,axis:'X',len:10}];return b;
}
for(const method of ['physical-flexibility-cases','piping-load-cases'])test('R03-C1 native sustained case '+method,()=>{
 const b=c1Fixture(method);const cp={edition:c1Edition,material:b.simpHeader.mat,allowableSource:'Explicit analytical regression input (not certified material data)',internalAllowanceMm:0,externalAllowanceMm:0,sustainedAllowableMPa:100};
 b.simpHeader.codeCaseSpecText=JSON.stringify({edition:c1Edition,codeProperties:{'1':cp},cases:[{id:'SUS',category:'SUSTAINED'}]});
 const r=solveSimplified(b);assert.ok(r.valid,r.error);const a=r.codeAssessment;assert.equal(a.status,'ASSESSED_WITH_LIMITATIONS',a.warnings.join('; '));assert.equal(a.analysisMethod.actual,method);
 const code=a.result.cases.SUS.members['1'].codeStress;assert.ok(code);near(code.stressMPa,1000/(Math.PI*6.02*(114.3-6.02)));assert.equal(code.edition,c1Edition);
 assert.equal(a.inputs.geometry.segments[0].material,b.simpHeader.mat);
});
test('R03-C1 malformed or unavailable edition leaves existing nominal calculation',()=>{
 const b=c1Fixture('physical-flexibility-cases'),before=solveSimplified(b);b.simpHeader.codeCaseSpecText='{';const a=solveSimplified(b);assert.equal(a.valid,true);assert.equal(a.codeAssessment.status,'NOT_ASSESSED');near(a.maxForceDisplay,before.maxForceDisplay);
 b.simpHeader.codeCaseSpecText=JSON.stringify({edition:'ASME B31.3-2024',cases:[{id:'SUS',category:'SUSTAINED'}]});assert.equal(solveSimplified(b).codeAssessment.status,'NOT_ASSESSED');
});
test('R03-C1 missing source remains partial and changed mechanical range is not declared displacement only',()=>{
 const b=c1Fixture('physical-flexibility-cases');const r=solveSimplified(b);
 const a=assessBasicRoute({geometry:r.geometry,frameSettings:r.frameSettings,text:JSON.stringify({edition:c1Edition,cases:[{id:'A',category:'OPERATING',settings:{accelerationMmS2:[0,0,0]}},{id:'B',category:'SUSTAINED',settings:{accelerationMmS2:[0,0,-9806.65]}}],ranges:[{id:'AB',from:'A',to:'B',displacementOnly:true}]})});
 assert.equal(a.inputs.ranges[0].displacementOnly,false);assert.ok(a.warnings.some(w=>w.includes('changed nonthermal')));
 assert.equal(a.result.cases.B.members['1'].codeStress.ratio,null);
});
test('R03-C1 changed operating temperature requires explicit matching frozen properties',()=>{
 const b=c1Fixture('physical-flexibility-cases'),r=solveSimplified(b),a=assessBasicRoute({geometry:r.geometry,frameSettings:r.frameSettings,text:JSON.stringify({edition:c1Edition,cases:[{id:'HOT',category:'SUSTAINED',settings:{caseOperateF:600}}]})});assert.ok(a.warnings.some(w=>w.includes('matching explicit modulus')));assert.equal(a.result.cases.HOT.members['1'].codeStress.ratio,null);
});

function c2Spec(mat){
 const cp={edition:c1Edition,material:mat,allowableSource:'Explicit analytical regression inputs, not certified grade data',internalAllowanceMm:0,externalAllowanceMm:0,sustainedAllowableMPa:100,rangeAllowableMPa:200,occasionalAllowableMPa:120,referenceModulusMPa:200000};
 const shared={accelerationMmS2:[0,0,0],fluidDensityOverrideKgM3:0,insulationMm:0,pressureMPa:0,comparisonModulusMPa:200000,thermalEnabled:true};
 const cases=[0,.001,.002].map((e,i)=>({id:'T'+i,category:'OPERATING',settings:{...shared,caseThermalStrain:e}}));
 cases.push({id:'SUS',category:'SUSTAINED',settings:{...shared,thermalEnabled:false}},{id:'OCC',category:'OCCASIONAL',occasionalIncludesSustained:true,settings:{...shared,thermalEnabled:false}},{id:'HYD',category:'HYDROTEST',pressureMPa:2,settings:{...shared,thermalEnabled:false},pressureDesign:{allowableMPa:100,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:0,millTolerancePct:0,source:'Explicit equation test inputs'}});
 return {edition:c1Edition,codeProperties:{S0:cp},cases,ranges:[[0,1],[1,2],[0,2]].map(([a,b])=>({id:'R'+a+b,from:'T'+a,to:'T'+b,displacementOnly:true}))};
}
for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const surface of ['loop','rack'])test('R03-C2 shared native cases '+surface+'/'+method,()=>{
 const b=fixture(1),a=b.rackRows[0];Object.assign(a,{loopDepth:0,staticAnalysisMethod:method,codeCaseSpecText:JSON.stringify(c2Spec(a.mat))});b.loop={...a,s:100,g:40,w:12,h:0,stress:b.globals.rackAllowableStressPsi};
 const solved=surface==='loop'?solveLoop(b):solveRack(b).rows[0],q=solved.codeAssessment;assert.equal(q.status,'ASSESSED_WITH_LIMITATIONS',q.warnings.join('; '));assert.equal(q.analysisMethod.actual,method);
 assert.equal(Object.keys(q.result.cases).length,6);assert.equal(Object.keys(q.result.ranges).length,3);assert.equal(q.inputs.geometry.segments[0].material,a.mat);
 for(const [id,stress] of [['R01',200],['R12',200],['R02',400]]){const code=q.result.ranges[id].members.S0.codeStress;assert.ok(code,JSON.stringify(q.result.ranges[id]));near(code.stressMPa,stress);}
 near(q.result.cases.HYD.members.S0.pressureDesign.requiredNominalMm,2*114.3/(2*(100+2*.4)));
});
test('R03-C2 reverse Bundle actual mass and coordinate ownership',()=>{
 const b=fixture(1),a=b.rackRows[0];Object.assign(a,{startAnch:100,endAnch:0,loopDepth:0,codeCaseSpecText:JSON.stringify({edition:c1Edition,cases:[{id:'OPE',category:'OPERATING'}]})});
 const r=solveRack(b).rows[0],q=r.codeAssessment;assert.equal(q.status,'ASSESSED_WITH_LIMITATIONS');near(q.inputs.geometry.nodes[0].x,30480);near(q.inputs.geometry.nodes.at(-1).x,0);near(q.result.cases.OPE.frame.results.totalMassKg,r.mass.operating*30.48);assert.deepEqual(q.inputs.baseSettings.accelerationMmS2,[0,0,-9806.65]);
});
test('R03-C2 legacy workbook and unavailable route remain explicitly unassessed',()=>{
 const b=fixture(1),a=b.rackRows[0];b.loop={...a,s:100,g:40,w:12,h:15,stress:b.globals.rackAllowableStressPsi,model:'LEGACY_WORKBOOK',materialProps:{...a.materialProps,referenceE_psi:28e6},codeCaseSpecText:JSON.stringify(c2Spec(a.mat))};const r=solveLoop(b);assert.ok(r.valid,r.error);assert.equal(r.codeAssessment.status,'NOT_ASSESSED');
});

import {patchBasicCaseSpec} from '../pipetools/js/bundle/basicCodeEditor.js';
test('R03-C3 structured input preserves native settings, source fields and explicit zeros',()=>{
 let text=JSON.stringify({edition:c1Edition,cases:[{id:'OPE',category:'OPERATING',settings:{nodeOverrides:{N1:{loads:{x:100}}},accelerationMmS2:[1,2,3]}}],customOwner:'retained',codeProperties:{S0:{factorSource:'source'}}});
 text=patchBasicCaseSpec(text,'case',{id:'OPE',pressureMPa:'0',az:'0',thermalEnabled:'false',pd_allowableMPa:'100',pd_source:'owner source'});
 text=patchBasicCaseSpec(text,'member',{id:'S0',material:'Exact',allowableSource:'owner',internalAllowanceMm:'0'});
 text=patchBasicCaseSpec(text,'case',{id:'SUS',category:'SUSTAINED'});text=patchBasicCaseSpec(text,'range',{id:'R',from:'SUS',to:'OPE',displacementOnly:'true'});
 const q=JSON.parse(text);assert.equal(q.customOwner,'retained');assert.deepEqual(q.cases[0].settings.accelerationMmS2,[1,2,0]);assert.equal(q.cases[0].settings.nodeOverrides.N1.loads.x,100);assert.equal(q.cases[0].settings.thermalEnabled,false);assert.equal(q.cases[0].pressureMPa,0);assert.equal(q.cases[0].pressureDesign.allowableMPa,100);assert.equal(q.codeProperties.S0.factorSource,'source');assert.equal(q.codeProperties.S0.internalAllowanceMm,0);assert.equal(q.ranges[0].displacementOnly,true);
});
test('R03-C3 structured input rejects malformed edits and does not seed numerical values',()=>{
 assert.throws(()=>patchBasicCaseSpec('{','case',{id:'A'}));assert.throws(()=>patchBasicCaseSpec('','case',{id:'A',category:'OPERATING'}));
 const x=JSON.parse(patchBasicCaseSpec('','case',{edition:c1Edition,id:'A',category:'OPERATING'}));assert.deepEqual(x.cases,[{id:'A',category:'OPERATING',settings:{}}]);assert.throws(()=>patchBasicCaseSpec(JSON.stringify(x),'range',{id:'R',from:'A',to:'A'}));
});
test('R03-C3 actual component applicability is explicit for rigid and straight pipe',()=>{
 const b=c1Fixture('physical-flexibility-cases');b.simpSegments=[{id:1,axis:'X',len:1,componentType:'RIGID',componentMassKg:0,containedMassKg:0,bodyCogFraction:.5},{id:2,axis:'X',len:2}];
 b.simpHeader.codeCaseSpecText=JSON.stringify({edition:c1Edition,cases:[{id:'SUS',category:'SUSTAINED'}]});const r=solveSimplified(b),q=r.codeAssessment;assert.equal(q.status,'ASSESSED_WITH_LIMITATIONS');assert.equal(q.result.componentCoverage.find(m=>m.family==='RIGID').equationApplicability,'NOT_ASSESSED');assert.equal(q.result.componentCoverage.find(m=>m.family==='PIPE').equationApplicability,'SUPPORTED_SUBSET');
});

// A later consumer must not alter identical shared native rows in another case.
test('Stage40 C3 Basic route copy-on-write preserves a valid sibling case and code map alias',()=>{
 const b=c1Fixture('physical-flexibility-cases'),r=solveSimplified(b),props={edition:c1Edition,material:b.simpHeader.mat,allowableSource:'Explicit analytical test',internalAllowanceMm:0,externalAllowanceMm:0,sustainedAllowableMPa:100};
 const a=assessBasicRoute({geometry:r.geometry,frameSettings:r.frameSettings,text:JSON.stringify({edition:c1Edition,codeProperties:{'1':props},cases:[{id:'COLD',category:'SUSTAINED'},{id:'HOT',category:'SUSTAINED',settings:{caseOperateF:600}},{id:'BASE',category:'SUSTAINED'}]})});
 assert.equal(a.status,'ASSESSED_WITH_LIMITATIONS',a.warnings.join('; '));const {COLD,HOT,BASE}=a.result.cases;assert.ok(COLD.members['1'].codeStress);assert.ok(BASE.members['1'].codeStress);assert.equal(HOT.members['1'].codeStress.ratio,null);assert.equal(COLD.members['1'].codeStress.ratio,BASE.members['1'].codeStress.ratio);assert.equal(COLD.frame.results.codeAssessments,COLD.members);assert.equal(HOT.frame.results.codeAssessments,HOT.members);
});

test('Stage41 G1 schematic handoff preserves explicit zero and unknown source quantities',()=>{
 const line={id:'UNKNOWN',sizeNps:4,schedule:'40',material:'Carbon Steel',tOperate:0,tInstall:0,loopOverrides:{H_ft:0,W_ft:0}};
 const sd={globalSettings:{anchorDistanceFt:100}},assets={pipeRows:[{id:'S1',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,weightKgPerM:16}]};
 const v=buildRackSyncFromSectionLine(line,sd,false,assets);assert.equal(v.temp,0);assert.equal(v.installTemp,0);assert.equal(v.h,0);assert.equal(v.w,0);assert.equal(v.allowablePsi,null);assert.equal(v.g,null);
 const missing=buildRackSyncFromSectionLine({...line,tOperate:null,tInstall:null,loopOverrides:{}},{globalSettings:{}},false,assets);
 assert.equal(missing.temp,null);assert.equal(missing.installTemp,null);assert.equal(missing.h,null);assert.equal(missing.w,null);assert.equal(missing.s,null);assert.equal(missing.allowablePsi,null);
});
test('Stage41 G2 line allowable is source-owned and does not alter nominal thermal loads',()=>{
 const b=fixture(1),original=solveRack(b).rows[0];
 b.rackRows[0].allowablePsi=null;const unknown=solveRack(b).rows[0];assert.equal(unknown.status,'PARTIAL');near(unknown.stress,original.stress);near(unknown.force,original.force);
 b.rackRows[0].allowablePsi=100;const assessed=solveRack(b).rows[0];assert.equal(assessed.status,'FAIL');near(assessed.stress,original.stress);
});

test('Stage42 C1 unknown snapshot installation temperature stays unknown; known straight gravity retained',()=>{
 const b=fixture(1),r=b.rackRows[0],original=solveRack(b).rows[0];
 Object.assign(r,{linkedLineId:'L1',installTemp:null,materialLink:{material:'Carbon Steel',tOperateF:r.temp,tInstallF:null,options:{modulusPsi:28e6,expansionInPer100ft:1.5}}});
 assert.equal(bundleInstallF(r,b.globals.ambientTemp,false),null);
 const unknown=solveRack(b).rows[0];assert.equal(unknown.valid,true);assert.equal(unknown.status,'PARTIAL');assert.equal(unknown.stress,null);near(unknown.mass.operating,original.mass.operating);assert.ok(unknown.supportLoads.length>0);
 assert.ok(unknown.warnings.some(w=>/temperature unavailable/i.test(w)));
 const lp={...b,loop:{...r,s:100,g:40,h:15,w:12,stress:20000}};assert.equal(solveLoop(lp).valid,false);
 assert.equal(bundleInstallF({...r,installTemp:0},70,false),0);assert.equal(bundleInstallF({...r,installTemp:0},20,true),32);
 assert.equal(bundleInstallF({installTemp:null},70,false),70);
});
