import test from 'node:test';
import assert from 'node:assert/strict';
import { solveSpatialFrameKernel } from '../src/engine/frame/solveSpatialFrame.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const pipe={id:'S',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:219.1,thickness:8.18,material:'Carbon Steel'};
const geom={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:3000,y:0,z:0}],segments:[pipe]};
const settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0};
test('spatial contact: active compression, lift-off, and Coulomb friction',()=>{
 const run=(z,x,mu)=>solveSpatialFrameKernel(geom,{...settings,nodeOverrides:{B:{loads:{z,x}}},contacts:[{nodeId:'B',axis:'z',gapMm:0,frictionCoefficient:mu}]});
 const down=run(-1000,100,0.2);near(down.results.contact.records[0].normalReactionN,1000);near(down.results.contact.records[0].frictionN[0],-100);near(down.results.nodeResults.B.displacement[0],0);
 const sliding=run(-1000,500,0.2);near(sliding.results.contact.records[0].frictionN[0],-200);assert.equal(sliding.results.contact.records[0].mode,'SLIP');assert.ok(sliding.results.contact.converged);
 const up=run(1000,0,0.2);near(up.results.contact.records[0].normalReactionN,0);assert.ok(up.results.contact.records[0].clearanceMm>0);
 for(const res of [down,sliding,up])for(const v of res.results.globalEquilibrium)near(v,0,1e-5);
});

import { sectionForSegment,massForSegment } from '../src/engine/props/sectionProps.js';
test('tapered reducer exact frustum mass and axial compliance',()=>{
 const s={...pipe,type:'REDUCER',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5}};
 const L=3000,E=200000,P=1000,area1=Math.PI/4*(200**2-180**2),area2=area1/4;
 const g={...geom,segments:[s]};
 const res=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{x:P}}}});
 near(res.results.nodeResults.B.displacement[0],P*L/(E*Math.sqrt(area1*area2)));
 near(massForSegment(s,L,{...settings,densityKgM3:7850}).steelKg,((area1+Math.sqrt(area1*area2)+area2)/3)*.003*7.85);
 const uniform={...s,meta:{outletOdMm:200,outletWallMm:10}};
 const t=solveSpatialFrameKernel({...geom,segments:[uniform]},{...settings,nodeOverrides:{B:{loads:{z:-1000}}}});
 const plain=solveSpatialFrameKernel({...geom,segments:[{...uniform,type:'PIPE'}]},{...settings,nodeOverrides:{B:{loads:{z:-1000}}}});
 near(t.results.nodeResults.B.displacement[2],plain.results.nodeResults.B.displacement[2]);
});

test('circular arc beam mesh converges to curved cantilever compliance',()=>{
 const R=1000,E=200000,P=1000,OD=100,wall=5,A=Math.PI/4*(OD**2-(OD-2*wall)**2),I=Math.PI/64*(OD**4-(OD-2*wall)**4);
 const arc={unit:'mm',nodes:[{id:'A',x:R,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:R,z:0}],segments:[{...pipe,type:'ELBOW',diameter:OD,thickness:wall,meta:{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1}}]};
 const expected=P*(R**3*(3*Math.PI/4-2)/(E*I)+R*Math.PI/4/(E*A));
 const run=angle=>solveSpatialFrameKernel(arc,{...settings,densityKgM3:7850,arcMaxAngleDeg:angle,nodeOverrides:{B:{loads:{x:P}}}});
 const coarse=run(15),fine=run(2);
 assert.ok(Math.abs(fine.results.nodeResults.B.displacement[0]-expected)<Math.abs(coarse.results.nodeResults.B.displacement[0]-expected));
 near(fine.results.nodeResults.B.displacement[0],expected,0.002);
 near(fine.results.componentResults.S.lengthMm,R*Math.PI/2);
 near(fine.results.componentResults.S.massKg,A*R*Math.PI/2*7850e-9);
});

import { solvePipingLoadCasesKernel } from '../src/engine/frame/loadCases.js';
import { straightPipePressureDesign,pressureMembrane } from '../src/engine/props/pressureDesign.js';
test('pressure equation and Lame stress reproduce closed-form thick cylinder',()=>{
 const p=pressureMembrane({pressureMPa:2,odMm:200,wallMm:10});
 near(p.axialClosedEndMPa,2*90**2/(100**2-90**2));
 near(p.hoopInnerMPa,2*(100**2+90**2)/(100**2-90**2));
 const d=straightPipePressureDesign({pressureMPa:2,odMm:200,allowableMPa:100,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:1,millTolerancePct:12.5,nominalWallMm:5,source:'explicit test input'});
 near(d.requiredNominalMm,(400/201.6+1)/.875);assert.equal(d.status,'PASSED');
 assert.equal(straightPipePressureDesign({pressureMPa:2,odMm:200}).status,'MISSING_DATA');
});
test('independent load cases and signed displacement ranges',()=>{
 const g={...geom,nodes:[geom.nodes[0],{...geom.nodes[1],restraint:'ANCHOR'}]};
 const result=solvePipingLoadCasesKernel({geometry:g,baseSettings:{...settings,thermalStrain:.001},cases:[
  {id:'COLD',category:'SUSTAINED',pressureMPa:0,allowableMPa:250,settings:{thermalEnabled:false}},
  {id:'HOT',category:'OPERATING',pressureMPa:0,allowableMPa:250},
 ],ranges:[{id:'EXP',from:'COLD',to:'HOT',allowableMPa:250}]});
 near(result.results.cases.COLD.members.S.stressMPa,0);near(result.results.cases.HOT.members.S.stressMPa,200);
 near(result.results.ranges.EXP.members.S.details.axialRangeMPa,200);
 near(result.results.ranges.EXP.members.S.stressMPa,200);near(result.results.ranges.EXP.members.S.details.bendingTorsionRangeMPa,0);
});

import fs from 'node:fs';
import { resolveComponentMass } from '../src/engine/props/componentMass.js';
test('catalog component mass uses exact source and does not guess missing variants',()=>{
 const rows=JSON.parse(fs.readFileSync('data/normalized/valves.json','utf8')).rows;
 const id='VALVE|BUTTERFLY_WAFER|WAFER|NPS10|CL150|NA';
 const row=resolveComponentMass({id:'S',meta:{catalogRowId:id}},rows);near(row.massKg,34.09);assert.equal(row.basis,'SOURCE_VALUE');
 assert.equal(resolveComponentMass({meta:{catalogRowId:'missing'}},rows).massKg,null);
 const actual=solveSpatialFrameKernel({...geom,segments:[{...pipe,type:'VALVE',meta:{catalogRowId:id}}]},{...settings,componentRows:rows});
 near(actual.results.totalMassKg,34.09);assert.equal(actual.results.componentResults.S.massBasis,'SOURCE_VALUE');
});

test('rigid valve link transfers force and eccentric moment without penalty stiffness',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0},{id:'C',x:2000,y:0,z:0}],segments:[{...pipe,endNodeId:'B'},{id:'V',type:'VALVE',startNodeId:'B',endNodeId:'C',meta:{rigid:true,massKg:0,massCenterFraction:.5}}]};
 const res=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{C:{loads:{z:-1000}}}});
 near(res.results.nodeResults.A.reaction[2],1000);near(res.results.nodeResults.A.reaction[4],-2000000);
 const u=res.results.nodeResults.B.displacement,v=res.results.nodeResults.C.displacement;
 near(v[2],u[2]-1000*u[4]);near(v[4],u[4]);near(res.results.rigidResults.V.forceAtRootN[2],-1000);near(res.results.rigidResults.V.momentAtRootNmm[1],1000000);
 assert.equal(res.results.solverStatistics.reducedDof,12);
});
test('rigid component known off-axis COG transfers exact gravity wrench',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'V',type:'RIGID',startNodeId:'A',endNodeId:'B',meta:{massKg:100,massCenterFraction:.25,massCenterOffsetMm:[0,100,0]}}]};
 const res=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000]});
 const r=res.results.nodeResults.A.reaction;near(r[2],1000);near(r[3],100000);near(r[4],-250000);near(res.results.totalMassKg,100);
});

import { networkCaseSpec,applyNetworkComponents } from '../pipetools/js/network3d/analysisInputs.js';
test('UI case projection preserves explicit zeros and support settings',()=>{
 const g=applyNetworkComponents(geom,{componentOverrides:{S:{massKg:0,bendingStressFactor:1.5}}});
 const p=networkCaseSpec({contacts:[{nodeId:'B',axis:'z',sign:1,gapMm:0,frictionCoefficient:0}],cases:[{id:'OPE',category:'OPERATING',thermalEnabled:true,pressureMPa:0,fluidDensity:0,temperatureF:0,az:0}],range:{from:'',to:''}},g);
 assert.equal(p.geometry.segments[0].meta.massKg,0);assert.equal(p.cases[0].settings.fluidDensityOverrideKgM3,0);assert.equal(p.cases[0].settings.tOperateOverrideF,0);assert.deepEqual(p.cases[0].settings.accelerationMmS2,[0,0,0]);assert.equal(p.baseSettings.nodeOverrides.B.restraint.z,false);
});

import { solveContinuousSpanKernel } from '../src/engine/screening/continuousSpan.js';
import { spanCases } from '../pipetools/js/pipeSpan/spans.js';
test('two equal spans use physical deflection and moment coefficients',()=>{
 const r=solveContinuousSpanKernel({supports:[0,1000,2000].map((x,i)=>({siteId:'S'+i,chainageMm:x})),loads:[{startMm:0,endMm:2000,forceN:2000}],EINmm2:1e10});
 const t=(1+Math.sqrt(33))/16,c=t/48-t**3/16+t**4/24;
 near(r.maxDeflectionMm,c*1000**4/1e10);
 const cases=spanCases({odMm:200},100,{youngsModulusNmm2:200000,allowableDeflectionMm:5,allowableStressNmm2:100},1000);
 // Two equal uniformly loaded spans and a simply supported span have |M|max=wL²/8. Fixed ends use wL²/12.
 near(cases.continuousStressM,cases.simplyStressM);near(cases.fixedStressM/cases.continuousStressM,Math.sqrt(1.5));
});


test('IR pressure design rejects nonphysical bore and does not claim thick-wall capacity',()=>{
 const base={pressureMPa:2,odMm:200,allowableMPa:100,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:1,millTolerancePct:12.5,source:'supplied benchmark'};
 const r=straightPipePressureDesign({...base,nominalWallMm:5});
 near(r.requiredNominalMm,(400/201.6+1)/.875);near(r.pressureCapacityMPa,675/197.3);
 assert.equal(r.status,'PASSED');
 for(const wall of [0,-1,100,120,NaN]){const q=straightPipePressureDesign({...base,nominalWallMm:wall});assert.equal(q.status,'UNDEFINED');assert.equal(q.pressureCapacityMPa,null);}
 const q=straightPipePressureDesign({...base,nominalWallMm:60});assert.equal(q.status,'PARTIAL');assert.equal(q.pressureCapacityMPa,null);
 assert.equal(straightPipePressureDesign({...base,nominalWallMm:5,source:' '}).status,'PARTIAL');
});
test('IR incomplete component pack retains rows and retries missing source',async()=>{
 const {loadComponentRows}=await import('../pipetools/js/loaders/componentLoader.js');
 const {resetCache}=await import('../pipetools/js/loaders/cacheStore.js');
 const original=globalThis.fetch;let missing=true;
 const dbIndex={families:[{family:'PIPE',label:'Pipe',runtimeUrls:['./pack-a','./pack-b']}]};
 resetCache();
 try{
  globalThis.fetch=async url=>url.endsWith('pack-b')&&missing?{ok:false,status:503}:{ok:true,json:async()=>({rows:[{id:url.endsWith('pack-b')?'B':'A',componentType:'PIPE'}]})};
  const first=await loadComponentRows('PIPE',{dbIndex});assert.deepEqual(first.rows.map(r=>r.id),['A']);assert.equal(first.issues.length,1);assert.equal(first.metadata.expectedSourceCount,2);
  missing=false;const second=await loadComponentRows('PIPE',{dbIndex});assert.deepEqual(second.rows.map(r=>r.id),['A','B']);assert.equal(second.issues.length,0);
 }finally{globalThis.fetch=original;resetCache();}
});
test('IR selected pressure design with no factors remains explicitly requested',async()=>{
 const {networkCaseSpec}=await import('../pipetools/js/network3d/analysisInputs.js');
 const p=networkCaseSpec({cases:[{id:'P',pressureDesignEnabled:true}]},geom);
 assert.deepEqual(p.cases[0].pressureDesign,{});
});

// IR: independent geometry/property-ownership falsifiers. The test input is
// synthetic; no code allowables or authenticated catalog values are invented.
import { circularSection } from '../src/engine/props/sectionProps.js';
test('IR: reducer insulation mass is invariant to member orientation',()=>{
 const s={...pipe,type:'REDUCER',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5,insulationMm:20,insulationDensityKgM3:100}};
 const expected=Math.PI*3000*20*(150+20)*100/1e9;
 const reversed={...s,diameter:100,thickness:5,meta:{...s.meta,outletOdMm:200,outletWallMm:10}};
 near(massForSegment(s,3000).insKg,expected);near(massForSegment(reversed,3000).insKg,expected);
 near(massForSegment({...s,type:'PIPE'},3000).insKg,Math.PI*3000*20*(200+20)*100/1e9);
 assert.equal(circularSection({od:100,wall:60,millTolerance:25}),null);
 assert.throws(()=>massForSegment(s,-1));
});
test('IR: blank component overrides inherit; identity switches discard source-owned mass',()=>{
 const s={...pipe,type:'VALVE',meta:{catalogRowId:'VALVE|OLD',catalogWeightKey:'bodyKg',massKg:34,massBasis:'ENRICHED_SOURCE',massSource:'old.csv',outletWallMm:5,bendFactors:{sifInPlane:2,sifOutOfPlane:3}}};
 const model={...geom,segments:[s]},apply=o=>applyNetworkComponents(model,{componentOverrides:{S:o}}).segments[0].meta;
 assert.equal(apply({outletWallMm:null}).outletWallMm,5);
 assert.deepEqual(apply({bendFactors:{sifInPlane:null}}).bendFactors,s.meta.bendFactors);
 const changed=apply({catalogRowId:'VALVE|NEW'});assert.equal(changed.massKg,undefined);assert.equal(changed.massSource,undefined);assert.equal(changed.catalogWeightKey,undefined);
 const zero=apply({catalogRowId:'VALVE|NEW',massKg:0});assert.equal(zero.massKg,0);assert.equal(zero.massBasis,'USER_OVERRIDE');assert.equal(zero.massSource,null);
 assert.equal(apply({arc:null}).arc,null);
});
test('IR: incompatible source families never provide catalog mass; partial frame survives',()=>{
 const rows=[{id:'FLANGE|X',componentType:'FLANGE',weights:{weightKg:{value:25,basis:'SOURCE_VALUE'}},source:'flange.csv',sourceRowNumber:3}];
 const s={...pipe,type:'VALVE',meta:{catalogRowId:'FLANGE|X'}};
 const incompatible=resolveComponentMass(s,rows);assert.equal(incompatible.massKg,null);assert.equal(incompatible.basis,'UNAVAILABLE');
 const actual=solveSpatialFrameKernel({...geom,segments:[s]},{...settings,componentRows:rows});
 assert.equal(actual.status,'PARTIAL');assert.equal(actual.results.componentResults.S.massBasis,'GEOMETRIC_ESTIMATE');assert.equal(actual.results.componentResults.S.massSourceStatus,'UNAVAILABLE');
 const match=resolveComponentMass({...s,type:'FLANGE'},rows);near(match.massKg,25);assert.equal(match.sourceRow,3);assert.equal(match.weightKey,'weightKg');
});

test('IR: missing thermal strain retains whole mechanical-only equilibrium',()=>{const g={...geom,segments:[{...pipe,material:'Unspecified grade'}]};const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],modulusMPa:200000,allowFamilyScreening:false,nodeOverrides:{B:{loads:{x:1000}}}});const A=Math.PI*pipe.thickness*(pipe.diameter-pipe.thickness);near(r.results.nodeResults.B.displacement[0],1000*3000/(200000*A));assert.equal(r.status,'PARTIAL');assert.equal(r.results.thermalLoadBasis,'MECHANICAL_ONLY_MISSING_THERMAL');assert.deepEqual(r.results.missingThermalMembers,['S']);assert.equal(r.results.elementResults.S.resolvedThermalStrain,null);});
test('IR: reducer local stress uses physical section at each station',()=>{const s={...pipe,type:'REDUCER',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5}};const r=solveSpatialFrameKernel({...geom,segments:[s]},{...settings,nodeOverrides:{B:{loads:{x:1000}}}});const q=r.results.elementResults.S.sectionRecovery;near(q.sections[0].nominalEquivalentStressMPa,1000/(Math.PI*10*190));near(q.governing.nominalEquivalentStressMPa,1000/(Math.PI*5*95));near(q.governing.positionMm,3000);});

import {recoverMemberSections as recoverLocalTaper} from '../src/engine/frame/memberRecovery.js';
test('IR: tapered interior peak refinement reproduces analytical axial maximum',()=>{const f=Array(12).fill(0);f[0]=-1000;const q=recoverLocalTaper({lengthMm:3000,endForces:f,distributedLoad:[1000/3000,0,0],section:{A:Math.PI*5*95/4,Z:100,taper:{start:{od:200,id:180},end:{od:50,id:45}}},taperSamples:8});near(q.governing.positionMm,2000,1e-5);near(q.governing.nominalEquivalentStressMPa,(1000/3)/(Math.PI*10*190/4));});

import {evaluateB313Member,resolveCodeAllowable,B313_2022} from '../src/engine/frame/codeStress.js';
test('IR: B31.3-2022 sustained equation uses separate indices, allowances and exact sourced allowable',()=>{const D=200,t=10,inside=1,outside=0,di=D-2*t+2*inside,A=Math.PI/4*(D*D-di*di),Z=Math.PI/32*(D**4-di**4)/D;const forces=Array(12).fill(0);forces[0]=-500;forces[3]=-1000;forces[4]=-1000;forces[5]=-2000;const source={type:'PIPE',material:'Exact test grade / form',meta:{codeProperties:{edition:B313_2022,material:'Exact test grade / form',factorSource:'analytical inputs',allowableSource:'analytical inputs',internalAllowanceMm:inside,externalAllowanceMm:outside,sustainedAxial:2,sustainedInPlane:3,sustainedOutOfPlane:3,sustainedTorsion:4,allowableCurveMPa:[[100,100],[300,80]]}}};const m={lengthMm:1000,localEndForces:forces,distributedLoad:[0,0,0],recoverySection:{odMm:D,nominalWallMm:t}};const r=evaluateB313Member({member:m,source,settings:{codeEdition:B313_2022,tOperate:200},category:'SUSTAINED',pressureMPa:2,pressureAxialBasis:'MEMBRANE'});near(r.stressMPa,Math.hypot(2*(500+2*Math.PI*di*di/4)/A+3*Math.hypot(1000,2000)/Z,4*1000/Z));near(r.allowableMPa,90);near(r.ratio,r.stressMPa/90);assert.equal(resolveCodeAllowable({spec:source.meta.codeProperties,material:'other grade',edition:B313_2022,temperatureF:200,category:'SUSTAINED'}).valueMPa,null);assert.equal(resolveCodeAllowable({spec:source.meta.codeProperties,material:source.material,edition:B313_2022,temperatureF:400,category:'SUSTAINED'}).valueMPa,null);});
test('IR: code equation is live in piping case results and missing grade data preserves screen',()=>{const source={...pipe,meta:{codeProperties:{internalAllowanceMm:0,externalAllowanceMm:0}}};const r=solvePipingLoadCasesKernel({geometry:{...geom,segments:[source]},baseSettings:{...settings,codeEdition:B313_2022},cases:[{id:'SUS',category:'SUSTAINED',pressureMPa:0,settings:{thermalEnabled:false,nodeOverrides:{B:{loads:{x:1000}}}}}]});const m=r.results.cases.SUS.members.S;near(m.codeStress.stressMPa,1000/(Math.PI*pipe.thickness*(pipe.diameter-pipe.thickness)));assert.equal(m.codeStress.ratio,null);assert.ok(Number.isFinite(m.stressMPa));});

import {weldingElbowFactors,B31J_ELBOW_METHOD} from '../src/engine/props/bendFactors.js';
test('IR: B31J-2017 selected elbow factors derive from actual geometry and reach the frame mesh',()=>{const od=100,t=5,R=150,h=t*R/((od-t)/2)**2;const a=weldingElbowFactors({odMm:od,wallMm:t,bendRadiusMm:R,sweepRad:Math.PI/2,pressureCorrection:'NO'}).factors;near(a.flexibilityInPlane,1.65/h);near(a.sifInPlane,Math.max(1,.9/h**(2/3)));const p=weldingElbowFactors({odMm:od,wallMm:t,bendRadiusMm:R,sweepRad:Math.PI/2,pressureCorrection:'YES',pressureMPa:2,modulusMPa:200000}).factors;assert.ok(p.flexibilityInPlane<a.flexibilityInPlane);const g={unit:'mm',nodes:[{id:'A',x:R,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:R,z:0}],segments:[{...pipe,type:'ELBOW',diameter:od,thickness:t,meta:{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2},bendFactorMethod:B31J_ELBOW_METHOD,bendPressureCorrection:'NO'}}]};const r=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{x:1000}}}});near(r.results.componentMesh.S.directionalFactors.flexibilityInPlane,a.flexibilityInPlane);assert.equal(r.results.elementResults['S::arc:1'].bendFactors.method,B31J_ELBOW_METHOD);assert.equal(weldingElbowFactors({odMm:od,wallMm:t,bendRadiusMm:R,sweepRad:Math.PI/4,pressureCorrection:'NO'}).factors,null);});

test('IR static: exact source PIPE weight per metre scales with physical length without replacing fluid weight',()=>{const rows=[{id:'PIPE|TEST',componentType:'PIPE',odMm:200,wallMm:10,weightKgPerM:50,valueBasis:{weightKgPerM:'SOURCE_VALUE'},source:'analytical test input'}];const s={...pipe,diameter:200,thickness:10,meta:{catalogRowId:rows[0].id,fluidDensityKgM3:1000}};const r=solveSpatialFrameKernel({...geom,segments:[s]},{...settings,componentRows:rows});const m=r.results.elementResults.S.mass;near(m.steelKg,150);near(m.fluidKg,Math.PI/4*180**2*3*.001);assert.equal(m.weightKey,'weightKgPerM');assert.equal(m.basis,'SOURCE_VALUE');const bad=resolveComponentMass({...s,thickness:11},rows);assert.equal(bad.basis,'UNAVAILABLE');});
test('IR static: same-family tee weight cannot be applied to an elbow',()=>{const rows=[{id:'FITTING|TEE_EQUAL|X',componentType:'FITTING',subtype:'TEE_EQUAL',weights:{weightKg:{value:10,basis:'SOURCE_VALUE'}}}];assert.equal(resolveComponentMass({id:'E',type:'ELBOW',meta:{catalogRowId:rows[0].id}},rows).basis,'UNAVAILABLE');near(resolveComponentMass({id:'T',type:'TEE',meta:{catalogRowId:rows[0].id}},rows).massKg,10);});

import {applyMemberCatalogSection,resolveMemberCatalogSection} from '../src/engine/props/catalogSection.js';
test('IR static: reducer pipe-end section selection uses exact two schedules, not fitting body OD',()=>{const rows=[{id:'REDUCER|R',componentType:'REDUCER',largeNps:'8',smallNps:'4',largeSchedule:'40',smallSchedule:'80',dimensions:{largeEndOdMm:{value:222}},weights:{weightKg:{value:5,basis:'SOURCE_VALUE'}}},{id:'PIPE|8',componentType:'PIPE',nps:'8',schedule:'40',odMm:219.1,wallMm:8.18,source:'pipe table'},{id:'PIPE|4',componentType:'PIPE',nps:'4',schedule:'80',odMm:114.3,wallMm:8.56,source:'pipe table'}];const s={...pipe,type:'REDUCER',meta:{catalogRowId:'REDUCER|R',useCatalogSection:true}};const v=applyMemberCatalogSection(s,rows).member;near(v.diameter,219.1);near(v.thickness,8.18);near(v.meta.outletOdMm,114.3);near(v.meta.outletWallMm,8.56);assert.equal(v.meta.sectionSource.inlet.id,'PIPE|8');const reversed=applyMemberCatalogSection({...s,meta:{...s.meta,catalogSectionOrientation:'SMALL_TO_LARGE'}},rows).member;near(reversed.diameter,114.3);near(reversed.meta.outletOdMm,219.1);const partial=resolveMemberCatalogSection(s,rows.slice(0,2));assert.equal(partial.outlet,null);assert.ok(partial.warnings.length);const r=solveSpatialFrameKernel({...geom,segments:[s]},{...settings,componentRows:rows});near(r.results.elementResults.S.recoverySection.odMm,219.1);assert.equal(r.results.componentResults.S.sectionSource.inlet.id,'PIPE|8');});

import {resolveRackLineSection} from '../src/engine/props/catalogBridge.js';
import {toPipeSpanHandoff} from '../pipetools/js/handoff/pipeHandoff.js';
import {activeWeightBreakdown} from '../pipetools/js/pipeSpan/weights.js';
test('IR static: adopted pipe section controls pressure thrust and original geometry remains unchanged',()=>{const row={id:'PIPE|P',componentType:'PIPE',odMm:100,wallMm:5,weightKgPerM:12,valueBasis:{weightKgPerM:'SOURCE_VALUE'}};const s={...pipe,meta:{catalogRowId:row.id,useCatalogSection:true}};const r=solveSpatialFrameKernel({...geom,segments:[s]},{...settings,componentRows:[row],pressureMPa:2,pressureSurfaces:[{id:'CLOSED',kind:'CLOSED_END',segmentId:'S',end:'END'}]});near(r.results.nodeResults.A.reaction[0],-2*Math.PI*90**2/4);near(s.diameter,219.1);});
test('IR static: rack and span keep exact source geometry and source dry mass distinct from fluid',()=>{const row={id:'PIPE|P',componentType:'PIPE',nps:'4',schedule:'80',odMm:114.3,wallMm:8.56,weightKgPerM:22,valueBasis:{weightKgPerM:'SOURCE_VALUE'},source:'analytical test input'};const a=resolveRackLineSection({sizeNps:4,schedule:'80'},{pipeRows:[row]}),b=resolveRackLineSection({sizeNps:4,schedule:'80',OD:5,t:.4},{pipeRows:[row]});near(a.odMm,114.3);near(b.odMm,127);assert.equal(b.sourceId,null);const h=toPipeSpanHandoff(row).spanPatch;const c={steelDensityGcm3:7.85,waterDensityKgM3:1000,insulationDensityKgM3:120},r={nps:4,odMm:114.3,thicknessMm:8.56,insulationMm:0};const w=activeWeightBreakdown(r,{...h,pipeWeightBasis:'CATALOG',service:'WATER'},c);near(w.pipeWeightNPerM,22*9.81);near(w.totalWeightNPerM,w.pipeWeightNPerM+w.waterWeightNPerM);assert.equal(activeWeightBreakdown({...r,thicknessMm:9},{...h,pipeWeightBasis:'CATALOG'},c).pipeWeightBasis,'GEOMETRIC_DENSITY');});

test('Network projection inherits omitted axes from the source and preserves explicit zero',()=>{
 const p=networkCaseSpec({cases:[{id:'O',az:0,ay:12}],range:{from:'',to:''}},geom,{accelerationMmS2:[100,200,-9000]});assert.deepEqual(p.cases[0].settings.accelerationMmS2,[100,12,0]);
});


// Independent direct-route mechanics: no dependence on producer fixture values.
test('IR C2: direct static case factors isolate imposed thermal, force and pressure inputs',()=>{
 const A=Math.PI*(100**2-90**2)/4,E=200000,L=1000,F=1000,eps=.001;
 const model={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:L,y:0,z:0,restraint:'FREE',meta:{loads:{x:F}}}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{modulusMPa:E,shearModulusMPa:80000,thermalStrain:eps}}]};
 const base={accelerationMmS2:[0,0,0]},before=JSON.stringify(model);
 for(const linearSolver of ['dense','sparse']){
  const mech=solveSpatialFrameKernel(model,{...base,linearSolver,loadCase:'MECHANICAL_ONLY'}),therm=solveSpatialFrameKernel(model,{...base,linearSolver,loadCase:'THERMAL_ONLY'}),both=solveSpatialFrameKernel(model,{...base,linearSolver});
  near(mech.results.nodeResults.B.displacement[0],F*L/(E*A));near(therm.results.nodeResults.B.displacement[0],eps*L);near(both.results.nodeResults.B.displacement[0],F*L/(E*A)+eps*L);
  near(mech.results.nodeResults.A.reaction[0],-F);near(therm.results.nodeResults.A.reaction[0],0);
  near(mech.strainEnergyNmm,F*F*L/(2*E*A));near(therm.strainEnergyNmm,0);
  const fixed=solveSpatialFrameKernel({...model,nodes:[model.nodes[0],{...model.nodes[1],restraint:'ANCHOR',meta:{}}]},{...base,linearSolver,loadCase:'THERMAL_ONLY'});
  near(fixed.results.nodeResults.A.reaction[0],E*A*eps);near(fixed.results.nodeResults.B.reaction[0],-E*A*eps);
  near(fixed.strainEnergyNmm,E*A*eps*eps*L/2);
  const closed={internalMPa:10,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'},pressure=solveSpatialFrameKernel({...model,nodes:[model.nodes[0],{...model.nodes[1],meta:{}}]},{...base,linearSolver,loadCase:'MECHANICAL_ONLY',pressure:closed});
  near(pressure.results.nodeResults.B.displacement[0],L*.4*10*45**2/(50**2-45**2)/E);
 }
 assert.equal(JSON.stringify(model),before);
});
test('IR C2: legacy directional body and finite axial stiffness are actually used',()=>{
 const A=Math.PI*(100**2-90**2)/4,I=Math.PI*(100**4-90**4)/64,E=200000,L=1000,F=1000;
 const nodes=[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:L,y:0,z:0,restraint:'FREE',meta:{loads:{x:F,y:F}}}];
 const m={id:'P',type:'VALVE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{modulusMPa:E,shearModulusMPa:80000,thermalStrain:0,componentStiffness:{EA_N:1e7,EIy_Nmm2:2e10,EIz_Nmm2:3e10,GJ_Nmm2:4e10}}};
 const opt={accelerationMmS2:[0,0,0]},r=solveSpatialFrameKernel({unit:'mm',nodes,segments:[m]},opt);
 near(r.results.nodeResults.B.displacement[0],F*L/1e7);near(r.results.nodeResults.B.displacement[1],F*L**3/(3*3e10));
 near(r.results.nodeResults.A.reaction[0],-F);near(r.results.nodeResults.A.reaction[5],-F*L);
 const legacy={...m,type:'ELBOW',meta:{modulusMPa:E,shearModulusMPa:80000,thermalStrain:0,localZDirection:[0,0,1],fittingProperties:{inPlaneFlexibility:3,outOfPlaneFlexibility:2,inPlaneSif:4,outOfPlaneSif:5}}};
 const bend=solveSpatialFrameKernel({unit:'mm',nodes,segments:[legacy]},opt);
 near(bend.results.nodeResults.B.displacement[1],3*F*L**3/(3*E*I));
 near(bend.results.elementResults.P.sectionRecovery.governingIntensified.intensifiedEquivalentStressMPa,F/A+4*F*L/(I/50));
});

import {translateWrench,fromFrameReaction} from '../src/engine/equipment/wrench3d.js';
import {fromFrameMemberEnd} from '../src/engine/equipment/memberEndWrench.js';
import {solveEquipmentProjectKernel} from '../src/engine/equipment/equipmentProject.js';
const rigidCutModel=()=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE'},{id:'C',x:1200,y:0,z:0,restraint:'FREE',meta:{loads:{y:1000,z:-500,rx:30000}}}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{modulusMPa:200000,shearModulusMPa:80000,thermalStrain:0}},{id:'R',type:'RIGID',startNodeId:'B',endNodeId:'C',meta:{massKg:0}}]});
test('IR B5 C1: rigid physical member delivers signed six-component wrenches at both ends',()=>{
 const g=rigidCutModel(),r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]}),master=fromFrameMemberEnd(r,g,'R','START'),slave=fromFrameMemberEnd(r,g,'R','END');
 const expM=[30000,100000,200000],expF=[0,1000,-500];
 expF.forEach((v,i)=>{near(master.forceN[i],v);near(slave.forceN[i],-v);});
 expM.forEach((v,i)=>near(master.momentNmm[i],v));
 [30000,0,0].forEach((v,i)=>near(slave.momentNmm[i],-v));
 const root=fromFrameReaction(r,g,'A');
 [30000,600000,1200000].forEach((v,i)=>near(root.momentNmm[i],v));
});
test('IR B5 C2: generated reversed rigid arm recovers source end without support reaction substitution',()=>{
 const g=rigidCutModel();g.segments=[{...g.segments[0],endNodeId:'C',meta:{...g.segments[0].meta,rigidEndOffsetsMm:[100,200]}}];g.nodes.splice(1,1);
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]}),a=fromFrameMemberEnd(r,g,'P','START'),b=fromFrameMemberEnd(r,g,'P','END');
 [0,1000,-500].forEach((v,i)=>{near(a.forceN[i],v);near(b.forceN[i],-v);});
 [30000,600000,1200000].forEach((v,i)=>near(a.momentNmm[i],v));
 [30000,0,0].forEach((v,i)=>near(b.momentNmm[i],-v));
});
test('IR B5 C3: rigid cut shifted to common reference point balances all signed components',()=>{
 const g=rigidCutModel(),r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]}),a=fromFrameMemberEnd(r,g,'R','START'),b=translateWrench(fromFrameMemberEnd(r,g,'R','END'),a.pointMm);
 [...a.forceN,...a.momentNmm].forEach((v,i)=>near(v+[...b.forceN,...b.momentNmm][i],0));
 assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));
});
test('IR B5 G1: dense sparse source rigid ends and physical input remain invariant',()=>{
 const g=rigidCutModel(),before=JSON.stringify(g),options={accelerationMmS2:[0,0,0]},a=solveSpatialFrameKernel(g,{...options,linearSolver:'dense'}),b=solveSpatialFrameKernel(g,{...options,linearSolver:'sparse'});
 for(const end of ['START','END']){const x=fromFrameMemberEnd(a,g,'R',end),y=fromFrameMemberEnd(b,g,'R',end);[...x.forceN,...x.momentNmm].forEach((v,i)=>near(v,[...y.forceN,...y.momentNmm][i]));}
 assert.equal(JSON.stringify(g),before);
});
test('IR B5 G2: equipment retains actual vendor source and signed member load in solved case',()=>{
 const g=rigidCutModel(),f=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]});
 const r=solveEquipmentProjectKernel({geometry:g,solvedFrames:{O:f},project:{connections:[{id:'E',loadSource:'MEMBER_END',memberId:'R',end:'START',pointMm:[1000,0,0],orientation:{radial:[1,0,0],longitudinal:[0,1,0]},allowables:{F_r:10000,F_l:10000,F_c:10000,M_r:1e7,M_l:1e7,M_c:1e7},allowableSource:'Independent benchmark input',interactionMethod:'max',combinations:[{id:'O',terms:[{frameCase:'O'}]}]}]}});
 const x=r.results.connections.E.records.O;assert.equal(x.allowableSource,'Independent benchmark input');near(x.local.F_l,1000);near(x.local.F_c,-500);near(x.local.M_r,30000);near(x.local.M_l,100000);near(x.local.M_c,200000);
});

test('IR B5 C4: rigid body gravity belongs to the member and not a fictitious external slave load',()=>{
 const g=rigidCutModel();g.nodes[2].meta={};g.segments[1].meta={massKg:10,massCenterFraction:.5,massCenterOffsetMm:[0,50,0]};
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000]}),a=fromFrameMemberEnd(r,g,'R','START'),b=fromFrameMemberEnd(r,g,'R','END');
 [0,0,-100].forEach((v,i)=>near(a.forceN[i],v));[-5000,10000,0].forEach((v,i)=>near(a.momentNmm[i],v));
 [...b.forceN,...b.momentNmm].forEach(v=>near(v,0));
 near(r.results.rigidResults.R.mass.totalKg,10);
 const withLoad=rigidCutModel();withLoad.segments[1].meta=g.segments[1].meta;
 const loaded=solveSpatialFrameKernel(withLoad,{accelerationMmS2:[0,0,-10000]}),e=fromFrameMemberEnd(loaded,withLoad,'R','END');
 [0,-1000,500,-30000,0,0].forEach((v,i)=>near([...e.forceN,...e.momentNmm][i],v));
});

import {graphToCanonicalGeometry} from '../src/engine/adapters/graphToCanonical.js';

const stationModel=(extra={},loads={})=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE',meta:{loads}}],segments:[{id:'P',type:'VALVE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{modulusMPa:200000,shearModulusMPa:80000,thermalStrain:0,...extra}}]});
test('IR B2 C1: physical station recovery preserves the signed jump at a component point mass',()=>{
 const g=stationModel({massKg:100,massCenter:{positionFraction:.4,offsetLocalMm:[0,50,0]}});
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000]});
 const p=r.results.componentResults.P,at=p.sectionRecovery.sections.filter(s=>Math.abs(s.positionMm-400)<1e-8);
 assert.equal(Object.hasOwn(r.results.elementResults,'P'),false);
 assert.equal(at.length,2);assert.deepEqual(at.map(s=>s.side),['LEFT','RIGHT']);
 near(Math.abs(at[0].shearZN-at[1].shearZN),1000);near(Math.abs(at[0].torsionNmm-at[1].torsionNmm),50000);
 near(r.results.nodeResults.A.reaction[2],1000);near(r.results.nodeResults.A.reaction[3],50000);near(r.results.nodeResults.A.reaction[4],-400000);
 near(p.massBreakdown.dryKg,100);near(p.massBreakdown.pointDryKg,100);near(r.results.physicalOwnerResults['member:P'].dryKg,100);near(r.results.totalMassKg,100);
});
test('IR B2 C2: source stations identify rigid coverage without inventing section stresses',()=>{
 const g=stationModel({massKg:0,rigidEndOffsetsMm:[100,200]},{y:1000}),r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]});
 const p=r.results.componentResults.P;
 near(p.flexibleLengthMm,700);
 assert.deepEqual(p.stationCoverage.map(s=>[Math.round(s.startMm),Math.round(s.endMm),s.status]),[[0,100,'RIGID_NO_SECTION_STRESS'],[100,800,'RECOVERED_ELASTIC'],[800,1000,'RIGID_NO_SECTION_STRESS']]);
 assert.ok(p.sectionRecovery.sections.every(s=>s.positionMm>=100-1e-8&&s.positionMm<=800+1e-8));
 near(p.governingPositionMm,100);near(r.results.nodeResults.A.reaction[5],-1000000);
 const I=Math.PI/64*(100**4-90**4);near(r.results.nodeResults.B.displacement[1],1000*(900**3-200**3)/(3*200000*I));
});
test('IR B2 C3: tee import retains dry source ownership and exact unequal branch geometry',()=>{
 const input={units:{coordinates:'MM'},components:[{id:'T',type:'TEE',normalized:{material:'Carbon Steel'},meta:{modulusMPa:200000,shearModulusMPa:80000,thermalStrain:0},derived:{dimensions:{odMm:100,wallMm:5,branchOdMm:60,branchWallMm:3,weightKg:12}}}],anchors:[{id:'a',point:[0,0,0],restraint:'ANCHOR'},{id:'b',point:[200,0,0]},{id:'c',point:[100,100,0]}],ports:[{id:'p3',componentId:'T',anchorId:'c',role:'TEE_BRANCH_OUT',connectsTo:'TERMINAL'}],segments:[{id:'S',componentId:'T',type:'TEE_MAIN_RUN',startAnchorId:'a',endAnchorId:'b'}],supports:[]};
 const original=JSON.stringify(input),g=graphToCanonicalGeometry(input),r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000]});
 assert.equal(g.segments.length,3);assert.equal(g.nodes.length,4);assert.equal(g.segments.find(s=>s.meta.branch).diameter,60);assert.equal(g.segments.find(s=>s.meta.branch).thickness,3);
 const o=r.results.physicalOwnerResults['component:T'];assert.equal(o.members.length,3);near(o.dryKg,12);near(r.results.totalMassKg,12);
 assert.equal(o.unverifiedMembers.length,3);assert.ok(r.warnings.some(w=>/provenance unavailable/.test(w)));near(r.results.nodeResults.a.reaction[2],120);near(r.results.nodeResults.a.reaction[3],2000);near(r.results.nodeResults.a.reaction[4],-12000);
 assert.equal(JSON.stringify(input),original);
});
test('IR B2 C4: orphan and malformed nodal terms are visible and never suppress valid signed load terms',()=>{
 const g=stationModel({massKg:0},{x:100,y:1000}),terms=[{nodeId:'B',dof:'y',mode:'REPLACE',value:-100},{nodeId:'B',dof:'y',mode:'ADD',value:600},{nodeId:'B',dof:'x',mode:'ADD',value:300},{nodeId:'missing',dof:'x',mode:'ADD',value:100000},{nodeId:'B',dof:'z',mode:'ADD',value:null}];
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],nodeLoadTerms:terms});
 assert.equal(r.status,'PARTIAL');assert.equal(r.results.unappliedNodeLoadTerms.length,2);assert.equal(r.results.unappliedNodeLoadTerms[0].reason,'target not found');assert.equal(r.results.unappliedNodeLoadTerms[1].term.value,null);
 near(r.results.nodeResults.A.reaction[0],-400);near(r.results.nodeResults.A.reaction[1],-500);near(r.results.nodeResults.A.reaction[5],-500000);
 assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
});
test('IR B2 G1: developed arc stations are independent of chord subdivision and keep source mass once',()=>{
 const R=1000,L=R*Math.PI/2,g=stationModel({massKg:7,arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2}});
 g.nodes[0].x=R;g.nodes[1].x=0;g.nodes[1].y=R;g.segments[0].type='ELBOW';
 const before=JSON.stringify(g);
 for(const arcMaxAngleDeg of [30,5]){const r=solveSpatialFrameKernel(g,{arcMaxAngleDeg,accelerationMmS2:[0,0,-10000]}),p=r.results.componentResults.P;
 near(p.lengthMm,L);near(p.stationCoverage[0].startMm,0);near(p.stationCoverage.at(-1).endMm,L);
 near(p.sectionRecovery.sections[0].positionMm,0);near(p.sectionRecovery.sections.at(-1).positionMm,L);near(p.massBreakdown.dryKg,7);near(r.results.nodeResults.A.reaction[2],70);
 assert.equal(p.stationCoverage.length,Object.keys(r.results.elementResults).length);}
 assert.equal(JSON.stringify(g),before);
});
test('IR B2 G2: independent reducer volume, first moment and subdivision-invariant gravity wrench',()=>{
 const L=1000,ro=50,ri=45,doR=-25,diR=-30,density=7850e-9;
 const a=Math.PI*(ro*ro-ri*ri),b=2*Math.PI*(ro*doR-ri*diR),c=Math.PI*(doR*doR-diR*diR);
 const volume=L*(a+b/2+c/3),first=L*L*(a/2+b/3+c/4),g=stationModel({outletOdMm:50,outletWallMm:10,densityKgM3:7850});
 g.segments[0].type='REDUCER';
 // Independent virtual-work quadrature for gravity deflection: M(x)=∫x^L q(s)(s-x) ds.
 const Q0=t=>a*t+b*t*t/2+c*t*t*t/3,Q1=t=>a*t*t/2+b*t*t*t/3+c*t*t*t*t/4;
 const fn=t=>{const m=10*density*L*L*((Q1(1)-Q1(t))-t*(Q0(1)-Q0(t))),I=Math.PI/4*((ro+doR*t)**4-(ri+diR*t)**4);return m*L*(1-t)/(200000*I)*L;};
 const N=4096,expected=(fn(0)+fn(1)+Array.from({length:N-1},(_,i)=>(i%2===0?4:2)*fn((i+1)/N)).reduce((x,y)=>x+y,0))/(3*N);
 for(const n of [1,2,4,8])for(const linearSolver of ['dense','sparse']){
 const nodes=Array.from({length:n+1},(_,i)=>({id:i===0?'A':i===n?'B':'S'+i,x:L*i/n,y:0,z:0,restraint:i===0?'ANCHOR':'FREE'}));
 const segments=Array.from({length:n},(_,i)=>{const od=100-50*i/n,wall=5+5*i/n;return {...g.segments[0],id:'P'+i,startNodeId:nodes[i].id,endNodeId:nodes[i+1].id,diameter:od,thickness:wall,meta:{...g.segments[0].meta,outletOdMm:100-50*(i+1)/n,outletWallMm:5+5*(i+1)/n,massOwnerId:'reducer:R'}};});
 const r=solveSpatialFrameKernel({unit:'mm',nodes,segments},{linearSolver,accelerationMmS2:[0,0,-10000]});
 near(r.results.physicalOwnerResults['reducer:R'].dryKg,volume*density);near(r.results.nodeResults.A.reaction[2],10*volume*density);near(r.results.nodeResults.A.reaction[4],-10*first*density);
 near(r.results.nodeResults.B.displacement[2],-expected,1e-6);
 assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));}
});

import {toBundleHandoff} from '../pipetools/js/handoff/pipeHandoff.js';
import {createInitialBundleState,hydrateBundleFromHandoff,toggleBundleUnits} from '../pipetools/js/bundle/bundleState.js';
import {bundlePipeSection,solveLoop,solveSimplified,solveRack} from '../pipetools/js/bundle/bundleMath.js';
import {resolveMaterialProperties} from '../src/engine/props/materialProps.js';
import {renderContactResults} from '../pipetools/js/network3d/engineeringEditors.js';
import {pressureDesignThickness} from '../src/engine/frame/pressureStress.js';
const contactBench=(loads,contact,extra={})=>{const g=stationModel({massKg:0,...extra},loads);g.segments[0].type='PIPE';g.nodes[1].meta.contact=contact;return g;};
const benchA=Math.PI*5*95,benchI=Math.PI/64*(100**4-90**4),benchAxialK=200000*benchA/1000,benchBendingK=3*200000*benchI/1000**3;
test('IR B3 C1: support projection preserves signed normal, friction, open gap and compliant energy',()=>{
 for(const contactLoadPath of ['SINGLE_INCREMENT','PROPORTIONAL'])for(const linearSolver of ['dense','sparse']){
 const opt={accelerationMmS2:[0,0,0],contactLoadPath,linearSolver,contactLoadSteps:4};
 const slide=solveSpatialFrameKernel(contactBench({x:1000,z:-1000},{normalAxis:'z',frictionCoefficient:.3}),opt),c=slide.results.contactResults.B;
 assert.equal(slide.status,'CALCULATED');assert.equal(c.state,'SLIDE');near(c.forceN[0],-300);near(c.forceN[2],1000);near(slide.results.nodeResults.B.displacement[0],700/benchAxialK);near(slide.residualMetrics.contact.coneN,0);near(slide.residualMetrics.contact.slipDirectionN,0);
 const lift=solveSpatialFrameKernel(contactBench({z:1000},{normalAxis:'z',gapMm:.2}),opt);assert.equal(lift.results.contactResults.B.state,'OPEN');near(lift.results.contactResults.B.separationMm,.2+1000/benchBendingK);
 const spring=solveSpatialFrameKernel(contactBench({z:-1000},{normalAxis:'z',normalStiffnessNPerMm:500}),opt),u=1000/(benchBendingK+500);
 near(spring.results.contactResults.B.forceN[2],500*u);near(spring.results.contactSpringEnergyNmm,250*u*u);near(spring.residualMetrics.contact.normalN,0);assert.match(renderContactResults(spring),/support contact results/);
 }
});
test('IR B3 C2: inclined and multiple stop results preserve physical axes and distinct source identities',()=>{
 const a=1000/Math.sqrt(2),g=contactBench({y:-a,z:-a},{normalVector:[0,1,1]});
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]});near(r.results.contactResults.B.forceN[1],a);near(r.results.contactResults.B.forceN[2],a);near(r.results.contactResults.B.normalReactionN,1000);
 delete g.nodes[1].meta.contact;g.nodes[1].meta.contacts=[{id:'positive',normalAxis:'y',normalSign:-1,gapMm:.2},{id:'negative',normalAxis:'y',gapMm:.2},{id:'bottom',normalAxis:'z',normalStiffnessNPerMm:500}];
 for(const sign of [1,-1]){g.nodes[1].meta.loads={y:sign*1000,z:-1000};const f=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]});assert.equal(Object.keys(f.results.contactResults).length,3);near(f.results.nodeResults.B.displacement[1],sign*.2);near(f.results.contactResults['B:'+(sign===1?'positive':'negative')].forceN[1],-sign*(1000-.2*benchBendingK));near(f.results.contactResults['B:bottom'].forceN[2],500*1000/(500+benchBendingK));assert.ok(f.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));}
});
test('IR B3 C3: selected section dimensions and sourced dry mass survive all bundle routes and unit changes',()=>{
 const row={id:'PIPE|EXACT',componentType:'PIPE',nps:'8',schedule:'40',odMm:219.1,wallMm:8.5,weightKgPerM:43.1,valueBasis:{weightKgPerM:'SOURCE_VALUE'},source:'Source row 42',sourceRow:42};
 const base=createInitialBundleState({bundleUnits:'SI'}),before=JSON.stringify(base),handoff=toBundleHandoff(row),s=hydrateBundleFromHandoff(base,handoff);
 assert.equal(s.loop.mat,base.loop.mat);assert.equal(s.simpHeader.mat,base.simpHeader.mat);assert.equal(s.rackRows[0].mat,base.rackRows[0].mat);
 for(const x of [s.loop,s.simpHeader,s.rackRows[0]]){const p=bundlePipeSection(x,[]);near(p.wallMm,8.5);near(p.weightKgPerM,43.1);assert.equal(p.sourceId,row.id);assert.match(p.warnings[0],/material selection retained/);}
 const loop=solveLoop(s),simp=solveSimplified(s),rack=solveRack(s);assert.equal(loop.valid,true);assert.equal(simp.valid,true);near(loop.wallDisplay,8.5);near(simp.wallDisplay,8.5);near(rack.rows[0].thk,8.5);near(rack.rows[0].pipeWt,43.1);
 const imperial=toggleBundleUnits(s,'Imperial');near(solveSimplified(imperial).wallDisplay,8.5/25.4);
 const named=hydrateBundleFromHandoff(base,toBundleHandoff({...row,material:'ASTM A106 Gr B'}));assert.equal(named.loop.mat,'ASTM A106 Gr B');assert.equal(named.loop.sectionRef.materialRaw,'ASTM A106 Gr B');assert.equal(named.loop.handoffMaterialWarning,null);
 assert.equal(JSON.stringify(base),before);
});
test('IR B3 C4: explicit legacy loop modulus ratio and zero expansion are physical, not fixed 0.8',()=>{
 const s=createInitialBundleState({bundleUnits:'SI'}),state={...s,loop:{...s.loop,model:'LEGACY_WORKBOOK',mat:'Carbon steels, C ≤ 0.3%',temp:(300-32)*5/9,installTemp:(70-32)*5/9}};
 const r=solveLoop(state);assert.equal(r.valid,true);near(r.fhotDisplay/r.fxDisplay,28.3/29.5);near(r.utilization,Math.max(Math.abs(r.saDisplay),Math.abs(r.sbDisplay))/state.loop.stress);
 const zero=solveLoop({...state,loop:{...state.loop,temp:state.loop.installTemp}});assert.equal(zero.valid,true);near(zero.fxDisplay,0);near(zero.governingStressDisplay,0);
 const negative=solveLoop({...state,loop:{...state.loop,temp:state.loop.installTemp-10}});assert.ok(negative.governingStressDisplay>=0);
});
test('IR B3 G1: factor cache counters measure actual full load-path work and no mechanical result changes',()=>{
 const g=contactBench({x:1000,y:200,z:-1000},{normalAxis:'z',frictionCoefficient:.3}),settings={accelerationMmS2:[0,0,0],contactLoadPath:'PROPORTIONAL',contactLoadSteps:12,linearSolver:'sparse'};
 const a=solveSpatialFrameKernel(g,{...settings,factorizationCacheSize:0}),b=solveSpatialFrameKernel(g,{...settings,factorizationCacheSize:16});
 assert.equal(a.status,'CALCULATED',JSON.stringify(a.warnings));assert.equal(b.status,'CALCULATED',JSON.stringify(b.warnings));a.results.nodeResults.B.displacement.forEach((v,i)=>near(v,b.results.nodeResults.B.displacement[i]));a.results.contactResults.B.forceN.forEach((v,i)=>near(v,b.results.contactResults.B.forceN[i]));
 assert.ok(a.results.solverStatistics.factorizations>b.results.solverStatistics.factorizations);assert.ok(b.results.solverStatistics.reusedFactorizations>0);assert.equal(a.results.solverStatistics.linearSolves,b.results.solverStatistics.linearSolves);
 console.log('B3 actual factor counts',JSON.stringify([a.results.solverStatistics,b.results.solverStatistics]));
});
test('IR B3 G2: kinematic link results preserve translated signed wrench and physical residuals',()=>{
 const g=contactBench({},null);g.nodes.push({id:'C',x:1200,y:0,z:0,restraint:'FREE',meta:{loads:{y:1000,rx:30000}}});g.rigidLinks=[{id:'link',masterNodeId:'B',slaveNodeId:'C'}];
 for(const linearSolver of ['dense','sparse']){const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],linearSolver}),k=r.results.rigidLinkResults[0];assert.equal(k.id,'link');near(k.masterWrench[1],1000);near(k.masterWrench[3],30000);near(k.masterWrench[5],200000);near(k.slaveWrench[1],-1000);near(k.slaveWrench[3],-30000);near(k.slaveWrench[5],0);near(k.translationResidualMm,0);near(k.rotationResidualRad,0);near(r.results.nodeResults.A.reaction[5],-1200000);}
});
test('IR B3 G3: pressure aliases preserve explicitly supplied canonical factors and reject missing allowance',()=>{
 const data={pressureMPa:10,odMm:100,allowableMPa:120,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:1,millTolerancePct:12.5,nominalWallMm:5},r=pressureDesignThickness(data);
 near(r.pressureWallMm,1000/248);near(r.requiredNominalMm,(1000/248+1)/.875);assert.equal(r.status,'EXCEEDS');assert.equal(pressureDesignThickness({...data,corrosionMm:undefined}),null);
});

test('IR B3 C5: anisotropic Coulomb force is antiparallel to slip in both single-step and incremental paths',()=>{
 const g=contactBench({x:1000,y:200,z:-1000},{normalAxis:'z',frictionCoefficient:.3});
 let lo=0,hi=10;
 const force=lambda=>[-1000/(1+lambda*benchAxialK),-200/(1+lambda*benchBendingK)];
 for(let i=0;i<100;i++){const m=(lo+hi)/2;if(Math.hypot(...force(m))>300)lo=m;else hi=m;}
 const expected=force(hi);
 for(const contactLoadPath of ['SINGLE_INCREMENT','PROPORTIONAL'])for(const linearSolver of ['dense','sparse']){
  const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],contactLoadPath,contactLoadSteps:4,linearSolver});assert.equal(r.status,'CALCULATED',JSON.stringify(r.warnings));
  const c=r.results.contactResults.B,u=r.results.nodeResults.B.displacement;
  near(c.forceN[0],expected[0],1e-6);near(c.forceN[1],expected[1],1e-6);near(Math.hypot(c.forceN[0],c.forceN[1]),300);near(c.forceN[2],1000);
  near(benchAxialK*u[0],1000+c.forceN[0]);near(benchBendingK*u[1],200+c.forceN[1]);near(r.residualMetrics.contact.slipDirectionN,0,1e-5);
  assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));
 }
});

test('IR B3 C6: failed thermal increment returns last converged mechanical stage with matching recovery',()=>{
 const g=contactBench({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],contactLoadPath:'MECHANICAL_THEN_THERMAL',contactLoadSteps:4,contactMaxIterations:1,contactMaxStepCuts:0});
 assert.equal(r.status,'PARTIAL');assert.equal(r.results.contactHistory.resultBasis,'LAST_CONVERGED_STAGE');near(r.results.caseMechanicalFactor,1);near(r.results.caseThermalFactor,0);near(r.results.elementResults.P.strain,0);near(r.results.nodeResults.B.displacement[0],0);near(r.results.contactResults.B.forceN[2],1000);
 assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
});
test('IR B3 C7: explicit hot-cold history terminates at selected endpoint and recovers signed cold force',()=>{
 const g=contactBench({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
 const stages=[{id:'pre',m:1,t:0,steps:4},{id:'hot',m:1,t:1,steps:4},{id:'cold',m:1,t:0,steps:4}];
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],contactLoadStages:stages});
 assert.equal(r.status,'CALCULATED');assert.equal(r.results.contactHistory.checkpoints.length,3);assert.equal(r.results.contactHistory.checkpoints.at(-1).id,'cold');
 near(r.results.caseThermalFactor,0);near(r.results.elementResults.P.strain,0);near(r.results.nodeResults.B.displacement[0],300/benchAxialK);near(r.results.contactResults.B.forceN[0],300);near(r.results.nodeResults.A.reaction[0],-300);
 assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
});
test('IR B3 G4: half mechanical endpoint scales rigid weight, pressure state and physical recovery together',()=>{
 const g=contactBench({z:-1000},{normalAxis:'z'},{thermalStrain:.001});g.nodes.push({id:'C',x:1200,y:0,z:0,restraint:'FREE'});
 g.segments.push({id:'R',type:'RIGID',startNodeId:'B',endNodeId:'C',meta:{massKg:10,massCenterFraction:.5}});
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000],pressure:{internalMPa:10,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'},contactLoadStages:[{id:'half',m:.5,t:0,steps:4}]});
 assert.equal(r.status,'CALCULATED');near(r.results.caseMechanicalFactor,.5);near(r.results.caseThermalFactor,0);near(r.results.elementResults.P.pressure.internalMPa,5);near(r.results.rigidResults.R.mass.force[2],-50);near(r.results.totalMassKg,10);
 near(r.results.rigidResults.R.forceAtRootN[2],-50);near(r.results.rigidResults.R.momentAtRootNmm[1],5000);near(r.results.elementResults.P.thermalStrain,0);assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));
});

import {calculateLegacyLoopInputs} from '../spl2-bundle/js/spl2/spl2_loop_view.js';
test('IR B3 G5: standalone loop caller uses installation modulus and differential expansion with no fixed hot ratio',()=>{
 const s={material:'Carbon steels, C ≤ 0.3%',tempF:300,installF:200,nps:'10',schedule:'STD',S:325,G:80,H:25,W:15,SA:27000};
 const r=calculateLegacyLoopInputs(s);assert.equal(r.valid,true);near(r.props.referenceE_psi,28.8e6);near(r.props.expansionInPer100ft,1.82-.99);near(r.result.Fhot/r.result.Fx,28.3/28.8);
 const zero=calculateLegacyLoopInputs({...s,tempF:200});assert.equal(zero.valid,true);near(zero.result.Fx,0);near(zero.result.Fhot,0);
 assert.equal(calculateLegacyLoopInputs({...s,material:'Unknown alloy'}).valid,false);
 const family=resolveMaterialProperties('Carbon Steel',300,200,{rangePolicy:'unavailable'});near(family.referenceE_psi,28.8e6);
});

import {solveStressProjectKernel} from '../src/engine/frame/stressProject.js';
import {resolveCatalogPipe} from '../src/engine/props/catalogBridge.js';
test('IR B4 C1: serialized restart applies new stiffness and complete loads to actual prior displacement',()=>{
 const g=contactBench({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001}),opt={accelerationMmS2:[0,0,0],contactLoadPath:'MECHANICAL_THEN_THERMAL',contactLoadSteps:4};
 const before=JSON.stringify(g);
 for(const linearSolver of ['dense','sparse']){
 const hot=solveSpatialFrameKernel(g,{...opt,linearSolver}),cp=JSON.parse(JSON.stringify(hot.results.restartCheckpoint)),raw=JSON.stringify(cp);
 const cold=solveSpatialFrameKernel(g,{...opt,linearSolver,contactRestart:cp,memberCaseOverrides:{P:{modulusMPa:100000,thermalStrain:0}},nodeLoadTerms:[{nodeId:'B',dof:'z',mode:'ADD',value:-1000}]});
 assert.equal(cold.status,'CALCULATED',JSON.stringify(cold.warnings));assert.equal(cold.results.contactHistory.path,'DISCRETE_CONTINUATION');near(cold.results.elementResults.P.E_MPa,100000);near(cold.results.elementResults.P.thermalStrain,0);near(cold.results.contactResults.B.forceN[0],600);near(cold.results.contactResults.B.forceN[2],2000);near(cold.results.nodeResults.B.displacement[0],1200/benchAxialK);near(cold.results.nodeResults.A.reaction[0],-600);
 near(cold.results.contactHistory.incrementalFrictionWorkEstimateNmm,600*(1-300/benchAxialK-1200/benchAxialK));assert.equal(JSON.stringify(cp),raw);assert.ok(cold.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
 }assert.equal(JSON.stringify(g),before);
});
test('IR B4 C2: frozen operating tangent uses forward reference, open and active normal states, no unilateral reactivation',()=>{
 const g=contactBench({z:-100000},{normalAxis:'z',gapMm:.1},{thermalStrain:.001});g.nodes[1].x=0;g.nodes[1].z=1000;
 const opt={accelerationMmS2:[0,0,0],contactLoadPath:'PROPORTIONAL',contactLoadSteps:4};
 for(const linearSolver of ['dense','sparse']){
 const r=solveStressProjectKernel({geometry:g,project:{frameSettings:{...opt,linearSolver},cases:[{id:'S',kind:'SUSTAINED',operatingReferenceCaseId:'O'},{id:'C',kind:'SUSTAINED'},{id:'O',kind:'OPERATING'}],combinations:[]}}).results.frames;
 assert.equal(r.O.results.contactResults.B.state,'OPEN');assert.equal(r.C.results.contactResults.B.state,'BEARING');assert.equal(r.S.results.sustainedBasis.method,'FROZEN_OPERATING_TANGENT');near(r.S.results.nodeResults.B.displacement[2],-100000/benchAxialK);near(r.S.results.contactResults.B.normalReactionN,0);assert.equal(r.S.results.contactResults.B.resultBasis,'FROZEN_OPERATING_TANGENT');
 assert.equal(r.S.residualMetrics.contact.penetrationMm,null);assert.ok(r.S.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));
 }
 const horizontal=contactBench({z:-1000},{normalAxis:'z',normalStiffnessNPerMm:500,gapMm:.1});
 const f=solveStressProjectKernel({geometry:horizontal,project:{frameSettings:opt,cases:[{id:'S',kind:'SUSTAINED',operatingReferenceCaseId:'O'},{id:'O',kind:'OPERATING'}],combinations:[]}}).results.frames.S;
 near(f.results.nodeResults.B.displacement[2],-1000/(benchBendingK+500));near(f.results.contactResults.B.normalReactionN,500*1000/(benchBendingK+500));
});
test('IR B4 C3: explicit classical bend screening uses actual bend radius and independently derived pure-moment rotation',()=>{
 const R=150,g=contactBench({rz:1e6},null,{massKg:7,arc:{centerMm:[0,0,0]}});g.nodes[0].x=R;g.nodes[1].x=0;g.nodes[1].y=R;g.segments[0].type='ELBOW';
 const h=5*R/47.5**2,k=Math.max(1,1.65/h),expected=1e6*R*Math.PI/2/(200000*benchI)*k;
 for(const linearSolver of ['dense','sparse']){
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],linearSolver,bendFlexibilityModel:'CLASSICAL_SCREENING',arcMaxAngleDeg:2.5});near(r.results.nodeResults.B.displacement[5],expected,.0002);near(r.results.nodeResults.A.reaction[5],-1e6);near(r.results.totalMassKg,7);
 for(const e of Object.values(r.results.elementResults)){near(e.fittingProperties.characteristicH,h);near(e.fittingProperties.inPlaneFlexibility,k);assert.equal(e.fittingProperties.basis,'LEGACY_UNPRESSURIZED_BEND_SCREENING');}
 } 
});
test('IR B4 G1: incompatible restart identity and invalid draft geometry retain independent valid model without mutation',()=>{
 const g=contactBench({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001}),opt={accelerationMmS2:[0,0,0],contactLoadPath:'PROPORTIONAL',contactLoadSteps:4};
 const hot=solveSpatialFrameKernel(g,opt),cp=JSON.parse(JSON.stringify(hot.results.restartCheckpoint));
 const changed={...g,nodes:g.nodes.map(n=>n.id==='B'?{...n,x:1100}:n).concat([{id:'draft',x:null,y:null,z:null,restraint:'FREE'}])},before=JSON.stringify(changed);
 const r=solveSpatialFrameKernel(changed,{...opt,contactRestart:cp});assert.equal(r.status,'PARTIAL');assert.ok(r.warnings.some(w=>/checkpoint does not match/.test(w)));assert.deepEqual(r.results.omittedGeometry.nodeIds,['draft']);near(r.results.nodeResults.B.displacement[0],1.1-330/benchAxialK);near(r.results.contactResults.B.forceN[0],-300);assert.equal(JSON.stringify(changed),before);
});
test('IR B4 G2: catalog dimensions survive duplicate source weights without arbitrary mass or provenance selection',()=>{
 const a={id:'a',nps:'8',schedule:'40',odMm:219.1,wallMm:8.5,weightKgPerM:43.1,source:'table A'},b={...a,id:'b',weightKgPerM:44.1,source:'table B'};
 for(const rows of [[a,b],[b,a]]){const r=resolveCatalogPipe(8,'40',{pipeRows:rows});assert.equal(r.missing,false);near(r.odMm,219.1);near(r.wallMm,8.5);assert.equal(r.weightKgPerM,null);assert.equal(r.sourceId,null);assert.equal(r.source,null);assert.equal(r.candidateIds.length,2);assert.ok(r.warnings.some(w=>/Conflicting exact dry weight/.test(w)));}
 const m=resolveMaterialProperties('Carbon Steel',2000,70);assert.equal(m.E_psi,null);assert.equal(m.thermalStrain,null);
 const c=resolveMaterialProperties('Carbon Steel',300,70),exact=resolveMaterialProperties('Carbon steels, C ≤ 0.3%',300,70);near(c.E_psi,exact.E_psi);assert.notEqual(c.modulusBasis,exact.modulusBasis);
});

test('IR B4 G3: source member case material and property overrides drive stiffness, retain source and merge inherited values',()=>{
 const g=contactBench({x:1000},null);delete g.segments[0].meta.modulusMPa;delete g.segments[0].meta.shearModulusMPa;g.segments[0].material='Carbon Steel';
 const before=JSON.stringify(g);
 const project={frameSettings:{accelerationMmS2:[0,0,0],memberCaseOverrides:{P:{thermalStrain:.001,tOperate:300,tInstall:70}}},cases:[{id:'A',kind:'OPERATING',settings:{memberCaseOverrides:{P:{material:'Custom grade',materialCurves:{source:'Independent supplied benchmark',modulusPsi:[[70,30e6],[300,20e6]],expansion:[[70,0],[300,1.2]]}}}}}],combinations:[]};
 const r=solveStressProjectKernel({geometry:g,project}).results.frames.A,E=20e6*.006894757293168;
 assert.equal(r.status,'CALCULATED',JSON.stringify(r.warnings));near(r.results.elementResults.P.E_MPa,E);near(r.results.elementResults.P.thermalStrain,.001);near(r.results.nodeResults.B.displacement[0],1+1000*1000/(E*benchA));near(r.results.nodeResults.A.reaction[0],-1000);assert.equal(JSON.stringify(g),before);
});
