import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLoopRoute} from '../src/engine/rack/loopRoute.js';
import {evaluateLoopGeometry} from '../src/engine/rack/loopGeometry.js';
import {B31J_ELBOW_METHOD} from '../src/engine/props/bendFactors.js';
import {circularCenterline} from '../src/engine/frame/circularCenterline.js';
import {createInitialBundleState,toggleBundleUnits} from '../pipetools/js/bundle/bundleState.js';
const base={anchorFt:100,widthFt:12,heightFt:15,odIn:8.625,wallIn:.322,modulusPsi:28e6,expansionInPer100ft:1.5,allowablePsi:20000,staticAnalysisMethod:'physical-flexibility-cases',elbowRadiusFt:1,leftRunFt:30};
const near=(a,b,tol=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} != ${b}`);
test('four exact tangent arcs and developed length independent geometry',()=>{const r=buildLoopRoute(base);assert.equal(r.elbowCount,4);near(r.centerlineLengthFt,130-4*(2-Math.PI/2));const m=new Map(r.nodes.map(n=>[n.id,n.pos.map(v=>v*304.8)]));for(const s of r.segments.filter(s=>s.type==='ELBOW')){const a=circularCenterline(m.get(s.startNode),m.get(s.endNode),s.meta.arc);assert.ok(a);near(a.radiusMm,304.8);near(Math.abs(a.sweepRad),Math.PI/2);}});
test('asymmetric free expansion exact end movement with real curves',()=>{const r=evaluateLoopGeometry({...base,endRestraint:'FREE'});near(r.endDisplacementMm[0],38.1,1e-3);near(r.endDisplacementMm[1],0,1e-3);near(r.stressPsi,0,1e-3);});
test('two guide positions constrain only transverse translations',()=>{const r=buildLoopRoute({...base,guideLeftFt:10,guideRightFt:15});assert.deepEqual(r.nodes.find(n=>n.id==='GL').pos,[10,0,0]);assert.deepEqual(r.nodes.find(n=>n.id==='GR').pos,[85,0,0]);for(const g of ['GL','GR'])assert.deepEqual(r.nodeOverrides[g].restraint,{x:false,y:true,z:true,rx:false,ry:false,rz:false});const a=evaluateLoopGeometry({...base,guideLeftFt:10,guideRightFt:15});assert.equal(a.guideReactions.length,2);for(const n of a.guideReactions)near(n.reaction[0],0,1e-3);});
test('existing B31J rule computes sourced factors for four actual elbows',()=>{const a=evaluateLoopGeometry({...base,bendFactorMethod:B31J_ELBOW_METHOD});const h=base.wallIn*12/((base.odIn-base.wallIn)/2)**2;assert.equal(a.elbowCount,4);assert.equal(a.elbowResults.length,4);for(const e of a.elbowResults){near(e.factors.flexibilityInPlane,Math.max(1,1.65/h));assert.ok(Number.isFinite(e.screenStressPsi));}near(a.bendFactors.flexibilityInPlane,Math.max(1,1.65/h));near(a.bendFactors.sifInPlane,Math.max(1,.9/h**(2/3)));assert.ok(Number.isFinite(a.stressPsi));assert.ok(Number.isFinite(a.nominalStressPsi));});
test('unavailable B31J basis remains explicitly nominal, no invented SIF',()=>{const a=evaluateLoopGeometry({...base,wallIn:.06,bendFactorMethod:B31J_ELBOW_METHOD});assert.equal(a.bendFactors,null);assert.equal(a.stressBasis,'NOMINAL_CURVED_MEMBER');assert.notEqual(a.status,'PASSED');});
test('overlapping elbows and guides rejected as invalid input, not auto adjusted',()=>{assert.ok(buildLoopRoute({...base,elbowRadiusFt:7}).error);assert.ok(buildLoopRoute({...base,guideLeftFt:30}).error);});
test('new physical input lengths survive SI / Imperial / SI',()=>{const b=createInitialBundleState({bundleUnits:'SI'});Object.assign(b.loop,{leftRun:10,guideLeft:2,guideRight:3,elbowRadius:305,bendFactorMethod:B31J_ELBOW_METHOD});const x=toggleBundleUnits(toggleBundleUnits(b,'Imperial'),'SI');for(const k of ['leftRun','guideLeft','guideRight','elbowRadius'])near(x.loop[k],b.loop[k]);assert.equal(x.loop.bendFactorMethod,b.loop.bendFactorMethod);});

import {solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
import {curvedRoute,curvedOracle} from './r03-curved-loop-oracle.mjs';
test('R03 28 nine curved L/Z/U guide configurations, signed range and equipment',()=>{
 let count=0,maxError=0;
 for(const shape of ['L','Z','U'])for(const pattern of [0,1,2]){
  const geometry=curvedRoute(shape,pattern),ref=curvedOracle(geometry,.001),fine=curvedOracle(geometry,.001,{subdivisions:512});
  for(const n of geometry.nodes)ref.reactions[n.id].forEach((v,i)=>near(v,fine.reactions[n.id][i],1e-7));
  const expectedLength=geometry.segments.reduce((s,m)=>{const a=geometry.nodes.find(n=>n.id===m.startNodeId),b=geometry.nodes.find(n=>n.id===m.endNodeId);return s+(m.meta.arc?200*Math.PI/2:Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z));},0);
  near(ref.developedMm,expectedLength);
  for(const method of ['physical-flexibility-cases','piping-load-cases']){
   const settings={staticAnalysisMethod:method,modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,thermalEnabled:true,accelerationMmS2:[0,0,0],pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',nozzleDefinitions:[{id:'EQ',nodeId:'N0',combinations:[{id:'SIGNED',terms:[{caseId:'HOT',factor:1},{caseId:'COLD',factor:-1}]}]}]};
   const result=solveCommonCases({geometry,baseSettings:settings,cases:[{id:'HOT',category:'OPERATING',settings:{caseThermalStrain:.001}},{id:'COLD',category:'OPERATING',settings:{caseThermalStrain:-.001}}],ranges:[{id:'R',from:'COLD',to:'HOT',displacementOnly:true}]});
   const tolerance=method==='physical-flexibility-cases'?1e-6:.003;
   for(const [id,sign] of [['HOT',1],['COLD',-1]]){const c=result.results.cases[id],r=c.frame?.results?.nodeResults;assert.ok(r,JSON.stringify(c.warnings));for(const n of geometry.nodes){const expected=ref.reactions[n.id],actual=r[n.id].reaction;for(let i=0;i<6;i++){const scale=Math.max(1,...geometry.nodes.map(x=>Math.abs(ref.reactions[x.id][i])));assert.ok(Math.abs(actual[i]-sign*expected[i])<=tolerance*scale,shape+'/'+pattern+'/'+method+'/'+id+'/'+n.id+'/'+i+' '+actual[i]+' != '+sign*expected[i]);maxError=Math.max(maxError,Math.abs(actual[i]-sign*expected[i])/scale);}}}
   const eq=result.results.equipment.rows.find(r=>r.id==='EQ'&&r.combinationId==='SIGNED');assert.ok(eq?.wrench);for(let i=0;i<3;i++){near(eq.wrench.forceN[i],-2*ref.reactions.N0[i],Math.max(tolerance,1e-5));near(eq.wrench.momentNmm[i],-2*ref.reactions.N0[i+3],Math.max(tolerance,1e-5));}
   const range=result.results.ranges.R;assert.ok(Object.values(range.members).some(m=>m.stressMPa>0));count++;
  }
 }
 assert.equal(count,18);console.log('R03_CURVED_LOOP PASS '+JSON.stringify({configurations:9,methodComparisons:count,solvedStates:count*2,maxRelativeComponentError:maxError}));
});

test('R03 28 independent curved-route negative controls and exact signed equilibrium',()=>{
 const g=curvedRoute('U',2),ref=curvedOracle(g,.001),chord=curvedOracle(g,.001,{chord:true}),sign=curvedOracle(g,-.001),free=curvedOracle(curvedRoute('U',0),.001),scaled=curvedOracle(g,.000001);
 const root=x=>x.reactions.N0;
 const delta=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
 assert.ok(Math.abs(ref.developedMm-chord.developedMm)>100);
 assert.ok(delta(root(ref),root(chord))>1);
 assert.ok(delta(root(ref),root(free))>1);
 assert.ok(delta(root(ref),root(sign))>1);
 assert.ok(delta(root(ref),root(scaled))>1);
 const sum=Object.values(ref.reactions).reduce((a,r)=>a.map((v,i)=>v+r[i]),[0,0,0,0,0,0]);for(let i=0;i<3;i++)near(sum[i],0);
 console.log('R03_CURVED_FALSIFIERS PASS '+JSON.stringify({chordLengthErrorMm:ref.developedMm-chord.developedMm,chordWrenchDifference:delta(root(ref),root(chord)),omittedGuideWrenchDifference:delta(root(ref),root(free)),reverseSignWrenchDifference:delta(root(ref),root(sign)),unitScaleWrenchDifference:delta(root(ref),root(scaled))}));
});

import {solvePipingLoadCasesKernel as empSolveCases} from '../src/engine/frame/loadCases.js';
test('EMP R3 actual named direct-stiffness cases reuse only identical assembled stiffness',()=>{
 const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE'}],segments:[{id:'M',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Explicit'}]};
 const base={linearSolver:'sparse',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
 const cases=[{id:'P',settings:{nodeOverrides:{B:{loads:{x:1000}}}}},{id:'N',settings:{nodeOverrides:{B:{loads:{x:-2000}}}}},{id:'E',settings:{modulusMPa:100000,shearModulusMPa:40000,nodeOverrides:{B:{loads:{x:1000}}}}}];
 const run=cache=>empSolveCases({geometry,baseSettings:{...base,factorCacheSize:cache},cases}).results.cases;
 const hot=run(1),cold=run(0);
 for(const id of ['P','N','E']){
  assert.ok(hot[id].frame?.results?.nodeResults,JSON.stringify(hot[id].warnings));
  const a=hot[id].frame.results,b=cold[id].frame.results;
  assert.deepEqual(a.nodeResults.B.displacement,b.nodeResults.B.displacement);
  assert.deepEqual(a.nodeResults.A.reaction,b.nodeResults.A.reaction);
 }
 near(hot.P.frame.results.nodeResults.A.reaction[0],-1000);near(hot.N.frame.results.nodeResults.A.reaction[0],2000);near(hot.P.frame.results.nodeResults.B.displacement[0],1000*1000/(200000*Math.PI*5*95));
 assert.equal(hot.P.frame.results.solverStatistics.caseFactorReuse.matrixReused,false);
 assert.equal(hot.N.frame.results.solverStatistics.caseFactorReuse.matrixReused,true);
 assert.equal(hot.N.frame.results.solverStatistics.caseFactorReuse.factorReuses,1);
 assert.equal(hot.E.frame.results.solverStatistics.caseFactorReuse.matrixReused,false);
});

test('EMP R1 actual L/Z/U authoring routes preserve developed arcs, guide axes and free expansion',()=>{
 for(const shape of ['L','Z','U'])for(const pattern of [0,1,2]){
  const input={...base,shape,guideLeftFt:pattern?10:null,guideRightFt:pattern===2?5:null};
  const r=buildLoopRoute(input),n={L:1,Z:2,U:4}[shape];assert.equal(r.elbowCount,n);
  near(r.centerlineLengthFt,100+(shape==='U'?30:15)-n*(2-Math.PI/2));
  if(pattern===2)assert.equal(r.nodeOverrides.GR.restraint.y,shape!=='L');
  for(const method of ['physical-flexibility-cases','piping-load-cases']){
   const a=evaluateLoopGeometry({...input,staticAnalysisMethod:method}),b=evaluateLoopGeometry({...input,staticAnalysisMethod:method,expansionInPer100ft:-1.5});assert.ok(Number.isFinite(a.stressPsi),JSON.stringify(a.warnings));near(a.stressPsi,b.stressPsi,1e-3);for(const q of a.anchorReactions){const opposite=b.anchorReactions.find(x=>x.nodeId===q.nodeId);q.reaction.forEach((v,i)=>near(v,-opposite.reaction[i],1e-3));}
  }
 }
 for(const shape of ['L','Z','U']){const a=evaluateLoopGeometry({...base,shape,endRestraint:'FREE'});near(a.endDisplacementMm[0],38.1,.002);near(a.endDisplacementMm[1],shape==='U'?0:5.715,.002);}
});
import {SPAN_METHOD_BASIS,spanCases} from '../pipetools/js/pipeSpan/spans.js';
test('EMP R1 six coefficient families trace classical exact equal-span and legacy applicability',()=>{
 let lo=0,hi=.5;for(let i=0;i<60;i++){const x=(lo+hi)/2;if(3*x*x/16-x*x*x/6-1/48>0)hi=x;else lo=x;}
 const x=(lo+hi)/2,coefficient=1/Math.abs(x*x*x/16-x**4/24-x/48);near(SPAN_METHOD_BASIS.continuous.deflection,coefficient);
 const constants={youngsModulusNmm2:200000,allowableDeflectionMm:10,allowableStressNmm2:100},row={odMm:100,thicknessMm:5},w=100,mi=Math.PI*(100**4-90**4)/64/10000,r=spanCases(row,w,constants,mi);
 for(const [key,b] of Object.entries(SPAN_METHOD_BASIS).filter(([k])=>k!=='indentation')){near(r[key+'DeflectionM']**4,b.deflection*constants.youngsModulusNmm2*mi*10/(w*100000));near(r[key+'StressM']**2,b.stress*100*mi/(100*w));}
 assert.equal(SPAN_METHOD_BASIS.indentation.basis,'LEGACY_CORRELATION');
});

test('EMP R3 physical complementary flexibility factor reuse under nonzero signed loads',()=>{
 const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:500,y:0,z:0,restraint:'FREE'},{id:'C',x:1000,y:0,z:0,restraint:'ANCHOR'}],segments:['A','B'].map((id,i)=>({id:'M'+i,type:'PIPE',startNodeId:id,endNodeId:['B','C'][i],diameter:100,thickness:5,material:'Explicit'}))};
 const baseSettings={staticAnalysisMethod:'physical-flexibility-cases',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
 const cases=[{id:'P',settings:{nodeOverrides:{B:{loads:{x:1000}}}}},{id:'N',settings:{nodeOverrides:{B:{loads:{x:-2000}}}}},{id:'E',settings:{modulusMPa:100000,shearModulusMPa:40000,nodeOverrides:{B:{loads:{x:1000}}}}}];
 const run=cache=>solveCommonCases({geometry,baseSettings:{...baseSettings,factorCacheSize:cache},cases}).results.cases;
 const hot=run(1),cold=run(0);
 for(const id of ['P','N','E']){assert.ok(hot[id].frame.results.nodeResults,JSON.stringify(hot[id].warnings));for(const node of ['A','B','C']){const a=hot[id].frame.results.nodeResults[node],b=cold[id].frame.results.nodeResults[node];a.reaction.forEach((v,i)=>near(v,b.reaction[i]));a.displacement.forEach((v,i)=>near(v,b.displacement[i]));}}
 near(hot.P.frame.results.nodeResults.A.reaction[0],-500);near(hot.N.frame.results.nodeResults.A.reaction[0],1000);
 near(hot.P.frame.results.nodeResults.B.displacement[0],1000*500/(2*200000*Math.PI*5*95));
 assert.equal(hot.N.frame.results.diagnostics.caseFactorReuse.factorReuses,1);assert.equal(hot.E.frame.results.diagnostics.caseFactorReuse.matrixReused,false);
});

import {curvedBranchedModel} from './emp-curved-model.mjs';
import {createCaseRecordOwner,sameCaseData} from '../src/engine/frame/caseRecordOwner.js';
test('EMP V3 exact case record ownership preserves source and rejects unequal values',()=>{
 const owner=createCaseRecordOwner(),source={a:[0,-0,undefined,NaN],b:{x:1}},a=owner.share(source),b=owner.share({a:[0,-0,undefined,NaN],b:{x:2}},a);
 assert.notEqual(a,source);assert.equal(a.a,b.a);assert.notEqual(a.b,b.b);assert.ok(Object.isFrozen(a.a));assert.ok(!Object.isFrozen(source.a));assert.throws(()=>{a.a[0]=5;},TypeError);
 assert.equal(sameCaseData([0],[-0]),false);assert.equal(sameCaseData([undefined],Array(1)),false);
 assert.equal(sameCaseData({x:1},{x:2}),false);assert.deepEqual(structuredClone(b),{a:[0,-0,undefined,NaN],b:{x:2}});
});
test('EMP V3 named case matrix/recovery sharing preserves full result data and invalidates changed stiffness/load',()=>{
 const {geometry,tips}=curvedBranchedModel(20),settings={staticAnalysisMethod:'piping-load-cases',linearSolver:'sparse',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',factorCacheSize:1,profileExecution:true};
 const load=(id,value,extra={})=>({id,settings:{nodeOverrides:{[tips[0]]:{loads:{z:value}}},...extra}});
 const cases=[load('A',100),load('B',-200),load('C',100,{modulusMPa:180000,shearModulusMPa:72000}),load('D',100,{pressureMPa:.5}),load('E',100,{accelerationMmS2:[0,0,-9806.65]})],ranges=[{id:'R',from:'A',to:'B',displacementOnly:true}];
 const run=flags=>solveCommonCases({geometry,baseSettings:{...settings,...flags},cases,ranges});
 const actual=run({}),cold=run({memberMatrixReuse:false,memberRecoveryReuse:false,caseResultSharing:false});
 const normalize=x=>{const y=JSON.parse(JSON.stringify(x));for(const c of Object.values(y.results.cases)){delete c.frame.results.executionProfile;for(const k of ['memberMatrixReuse','memberRecoveryReuse','caseResultSharing'])delete c.effectiveSettings[k];}return y;};
 assert.deepEqual(normalize(actual),normalize(cold));
 const a=actual.results.cases.A,b=actual.results.cases.B,c=actual.results.cases.C,d=actual.results.cases.D;
 assert.ok(b.frame.results.executionProfile.memberMatrixHits>0);assert.ok(b.frame.results.executionProfile.memberRecoveryHits>0);
 assert.equal(c.frame.results.solverStatistics.caseFactorReuse.matrixReused,false);
 // Changed E must invalidate stiffness, but unchanged achieved recovery inputs (e.g. unloaded members) can still reuse.
 near(c.frame.results.nodeResults[tips[0]].displacement[2],a.frame.results.nodeResults[tips[0]].displacement[2]/.9);
 assert.equal(d.frame.results.executionProfile.memberRecoveryHits,0);
 assert.notEqual(d.frame.results.elementResults.M0.pressure.internalMPa,c.frame.results.elementResults.M0.pressure.internalMPa);
 assert.ok(sameCaseData(a.frame.results.componentMesh,b.frame.results.componentMesh));assert.ok(Object.isFrozen(a.frame.results.componentMesh));
 assert.ok(Object.keys(a.frame.results.componentMesh).some(k=>a.frame.results.componentMesh[k]===b.frame.results.componentMesh[k]),'actual source mesh records shared');
 assert.ok(!Object.isFrozen(geometry.segments[0]));assert.ok(actual.results.ranges.R.members);
 const n=a.frame.results.nodeResults[tips[0]],m=b.frame.results.nodeResults[tips[0]];near(m.displacement[2],-2*n.displacement[2]);
 const single=solveCommonCases({geometry,baseSettings:settings,cases:[cases[0]]}).results.cases.A;
 assert.equal(single.frame.results.executionProfile.memberRecoveryHits,0);assert.equal(Object.isFrozen(single.frame.results.componentMesh),false);
 assert.deepEqual(JSON.parse(JSON.stringify(single.frame.results.elementResults)),JSON.parse(JSON.stringify(a.frame.results.elementResults)));
});


import {prepareLoopDesign,solveLoopDesignStudy,applyLoopDesign,undoLoopDesign} from '../pipetools/js/bundle/loopDesignStudy.js';
import {solveLoop} from '../pipetools/js/bundle/bundleMath.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
function designFixture(){const b=createInitialBundleState({bundleUnits:'Imperial'});Object.assign(b.loop,{shape:'U',model:'FRAME_GEOMETRY',s:100,h:15,w:12,leftRun:30,guideLeft:null,guideRight:null,elbowRadius:12,nps:'4',sch:'40',mat:'Carbon Steel',temp:300,installTemp:70,stress:30000,sectionRef:{nps:4,schedule:'40',odMm:114.3,wallMm:6.02},materialProps:{E_psi:28e6,expansionInPer100ft:1.5,warnings:[]},staticAnalysisMethod:'physical-flexibility-cases'});return b;}
test('D01 C1 candidate metrics are actual solver values, not geometry scores',()=>{const b=designFixture(),plan=prepareLoopDesign(b,{shapes:'U',depths:'10,15,20',widths:'10,12',leftRuns:'30',objective:'stress'}),result=solveLoopDesignStudy(b,plan);assert.equal(result.rows.length,6);for(const r of result.rows){const actual=solveLoop({...b,loop:{...b.loop,...r.patch,codeCaseSpecText:''}});assert.ok(actual.valid);near(r.metrics.stress,actual.governingStressDisplay);near(r.metrics.length,actual.totalLengthDisplay);assert.deepEqual(r.reactions,actual.anchorReactions);assert.ok(r.governingSegmentId);}const ranked=result.rows.filter(r=>r.status==='WITHIN_SCREEN');const expected=result.rows.filter(r=>{const a=solveLoop({...b,loop:{...b.loop,...r.patch,codeCaseSpecText:''}});return a.status==='PASS'&&a.utilization<=1&&Number.isFinite(r.metrics.anchor);});assert.equal(ranked.length,expected.length);assert.ok(ranked.every((r,i)=>i===0||r.metrics.stress>=ranked[i-1].metrics.stress));assert.equal(result.recommendedId,ranked[0]?.id??null);assert.ok(result.rows.every(r=>Number.isFinite(r.metrics.stress)));});
test('D01 C2 endpoint relocation, invalid guide and failed constraints never masquerade as recommended',()=>{const b=designFixture(),plan=prepareLoopDesign(b,{shapes:'L,Z,U',depths:'15',widths:'12',leftGuides:'none,1000',maxAnchor:'0'}),result=solveLoopDesignStudy(b,plan);assert.equal(result.count,6);assert.equal(result.recommendedId,null);assert.ok(result.rows.filter(r=>r.patch.shape!=='U').every(r=>r.violations.includes('End location would change')));assert.equal(result.rows.filter(r=>r.status==='INVALID').length,3);assert.ok(result.rows.some(r=>r.violations.includes('Anchor force exceeds limit')));});
test('D01 C3 missing allowable remains unassessed; no manufactured success',()=>{const b=designFixture();b.loop.stress=null;const result=solveLoopDesignStudy(b,prepareLoopDesign(b,{depths:'15,20'}));assert.equal(result.recommendedId,null);assert.ok(result.rows.every(r=>r.status==='UNASSESSED'&&Number.isFinite(r.metrics.stress)&&r.metrics.utilization===null));});
test('D01 G1 apply and undo isolate design geometry and restore member-specific code input',()=>{const b=designFixture();b.loop.codeCaseSpecText='source-owned case specification';const plan=prepareLoopDesign(b,{depths:'20'}),entry=solveLoopDesignStudy(b,plan).rows[0],a=applyLoopDesign(b,entry);assert.equal(b.loop.h,15);assert.equal(a.state.loop.h,20);assert.equal(a.state.loop.codeCaseSpecText,'');assert.equal(a.state.loop.sectionRef,b.loop.sectionRef);assert.equal(a.state.loop.materialProps,b.loop.materialProps);const edited={...a.state,loop:{...a.state.loop,temp:350}};const restored=undoLoopDesign(edited,a.undo);assert.equal(restored.loop.h,15);assert.equal(restored.loop.temp,350);assert.equal(restored.loop.codeCaseSpecText,b.loop.codeCaseSpecText);});
test('D01 G2 real worker job adapter returns same study; explicit none and units retained',()=>{const b=designFixture(),plan=prepareLoopDesign(b,{shapes:'U',depths:'15',leftGuides:'none,5',rightGuides:'none',objective:'anchor'});assert.deepEqual(runNetworkSolverJob({method:'workspace-loop-design',payload:{units:b.units,loop:b.loop,globals:b.globals,plan},rows:[]}),solveLoopDesignStudy(b,plan));assert.deepEqual(plan.gl,[null,5]);assert.throws(()=>prepareLoopDesign(b,{depths:'bogus'}),/invalid value/);});

import {prepareRackStudy,rackCandidate,solveRackStudy} from '../pipetools/js/bundle/rackDesignStudy.js';
import {rackDecision,frameDecision} from '../pipetools/js/common/designDecision.js';
import {fixture as rackFixtureD02} from './e7-rack-fixture.mjs';
import {solveRackProjectKernel} from '../src/engine/rack/rackProject.js';
import {selectBundleLinkedSource,linkedRackProject} from '../pipetools/js/bundle/bundleSourceSelection.js';
test('D02 C1 two-line actual rack study reproduces native solution',()=>{const p=rackFixtureD02(),study=solveRackStudy(p,{},prepareRackStudy(p,{})),d=rackDecision(solveRackProjectKernel(p,{}));assert.equal(study.rows.length,1);assert.deepEqual(study.rows[0].decision,d);assert.equal(study.rows[0].metrics.clearance,d.clearance?.minimumClearanceMm??null);assert.equal(study.rows[0].lines,2);assert.equal(study.rows[0].metrics.width,null);assert.throws(()=>prepareRackStudy(p,{lineIds:['L1'],heights:'10'}),/schematic/);assert.throws(()=>prepareRackStudy(p,{stiffnessScales:'2'}),/source-backed/);});
test('D02 C2 source matrix scaling preserves reciprocal terms and actual routes',()=>{const p=rackFixtureD02();p.globalSettings.rackCouplingJson=JSON.stringify([{groupId:'A',axis:'x',stiffnessNPerMm:200,crossStiffness:[{groupId:'B',axis:'x',stiffnessNPerMm:-50}]},{groupId:'B',axis:'x',stiffnessNPerMm:100}]);assert.equal(prepareRackStudy(p,{stiffnessScales:'0,2'}).count,2);const q=rackCandidate(p,{lineIds:[],height:null,width:null,scale:2}),m=JSON.parse(q.globalSettings.rackCouplingJson);assert.equal(q.lines[0],p.lines[0]);assert.equal(m[0].stiffnessNPerMm,400);assert.equal(m[0].crossStiffness[0].stiffnessNPerMm,-100);assert.equal(m[1].stiffnessNPerMm,200);assert.equal(JSON.parse(p.globalSettings.rackCouplingJson)[0].stiffnessNPerMm,200);});
test('D02 C3 2/5/10-line patches preserve source material and named cases',()=>{for(const n of [2,5,10]){const p=rackFixtureD02();p.lines=Array.from({length:n},(_,i)=>({id:'L'+i,material:'ASME SA-106 B',loopOverrides:{H_ft:4,W_ft:3}}));const ids=p.lines.map(l=>l.id);assert.equal(prepareRackStudy(p,{lineIds:ids,heights:'5,8',widths:'4,6'}).count,4);const q=rackCandidate(p,{lineIds:ids,height:8,width:6,scale:null});assert.equal(q.lines.length,n);assert.ok(q.lines.every(l=>l.loopOverrides.H_ft===8&&l.loopOverrides.W_ft===6&&l.material==='ASME SA-106 B'));assert.equal(q.globalSettings.rackCases,p.globalSettings.rackCases);assert.ok(p.lines.every(l=>l.loopOverrides.H_ft===4));}});
test('D03 G1 governing loads retain actual simultaneous vectors',()=>{const r=solveRackProjectKernel(rackFixtureD02(),{}),d=rackDecision(r);assert.ok(d.support);near(d.support.value,Math.hypot(...d.support.forceN));const a=frameDecision(r.results.frameResults);assert.ok(a.member);assert.ok(a.support);near(a.support.value,Math.hypot(...a.support.forceN));});
test('D04 G2 linked navigation retains owner identity and independent route',()=>{const b=designFixture(),p=rackFixtureD02(),next=selectBundleLinkedSource(b,'L2');assert.equal(next.screening2d.rackLineId,'L2');assert.equal(next.loop,b.loop);assert.equal(next.simpSegments,b.simpSegments);assert.equal(linkedRackProject(p,'L2').selectedLineId,'L2');assert.equal(linkedRackProject(p,'missing').requireSelectedLine,true);});

// Actual physical benchmark, not just patch construction: shared vertical bent on 2/5/10 parallel source routes.
test('D02 real coupled rack candidates for 2/5/10 parallel lines',()=>{
 for(const count of [2,5,10]){
  const p=rackFixtureD02(),original=p.lines.slice();p.lines=Array.from({length:count},(_,i)=>{const line=structuredClone(original[i%2]),id='P'+(i+1),geometry=line.physicalRoute.geometry;line.id=id;geometry.nodes.forEach(n=>{n.y=i*1500;n.meta={...n.meta,lineId:id};});return line;});
  p.selectedLineId=p.lines[0].id;p.globalSettings.rackCouplingJson=JSON.stringify([{groupId:'BENT-2',axis:'z',stiffnessNPerMm:10000}]);
  const plan=prepareRackStudy(p,{stiffnessScales:'1,2',objective:'movement'}),study=solveRackStudy(p,{},plan);assert.equal(study.rows.length,2);
  for(const row of study.rows){assert.equal(row.lines,count);assert.equal(row.decision.coverage.lines,count);assert.equal(row.decision.coverage.cases,3);assert.ok(Number.isFinite(row.metrics.movement));assert.ok(Number.isFinite(row.metrics.clearance));}
  const low=study.rows.find(r=>r.patch.scale===1),high=study.rows.find(r=>r.patch.scale===2);assert.ok(high.metrics.movement<=low.metrics.movement+1e-8);
  const direct=solveRackProjectKernel(rackCandidate(p,high.patch),{}),records=Object.values(direct.results.caseSet.coupling);assert.equal(records.length,3);for(const c of records){assert.equal(c.status,'CALCULATED');assert.equal(c.rows[0].contributors.length,count);near(c.rows[0].pipeOnRackForceN+c.rows[0].groundReactionN,0,1e-5);}
  console.log('D02_COUPLED_STUDY '+JSON.stringify({lines:count,cases:3,candidates:2,lowMovementMm:low.metrics.movement,highMovementMm:high.metrics.movement,clearanceMm:high.metrics.clearance}));
 }
});

import {lineAlternatives,individualPatches} from '../pipetools/js/bundle/rackLineAlternatives.js';
import {projectRackLineToCanonical} from '../src/engine/adapters/rackToCanonical.js';
import {supportPreset} from '../src/engine/frame/supportPresets.js';
import {rackUndoRecord,undoRackFields,loopUndoRecord,undoLoopFields,designRevision,proposalLoopPatch} from '../pipetools/js/common/designProposals.js';
test('D05 C1 heterogeneous profiles and combinations for 2/5/10 lines',()=>{for(const n of [2,5,10]){const p={lines:Array.from({length:n},(_,i)=>({id:'L'+i,loopOverrides:{H_ft:8,W_ft:5},material:'ASME SA-106 B'})),globalSettings:{}};const draft=Object.fromEntries(p.lines.map((l,i)=>[l.id,{H_ft:(10+i)+','+(12+i),W_ft:String(4+i),guideLeftFt:'none,2'}]));const rows=[...individualPatches(lineAlternatives(p,draft))];assert.equal(rows.length,2);const q=rackCandidate(p,{lineIds:[],height:null,width:null,scale:null,individual:rows[1]});q.lines.forEach((l,i)=>{assert.equal(l.loopOverrides.H_ft,12+i);assert.equal(l.loopOverrides.W_ft,4+i);assert.equal(l.loopOverrides.guideLeftFt,2);assert.equal(l.material,p.lines[i].material);});assert.equal(p.lines[0].loopOverrides.H_ft,8);assert.equal([...individualPatches(lineAlternatives(p,{L0:{H_ft:'10,12'},L1:{W_ft:'3,4'}},'combinations'))].length,4);}});
test('D05 C2 canonical guide coordinate and restraint, invalid guide falsifier',()=>{const line={id:'L1',sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,material:'Carbon Steel',tOperate:300,tInstall:70,modulusPsi:28e6,expansionInPer100ft:1.5,loopOverrides:{guideLeftFt:5,guideRightFt:7}},opts={bay:{id:'B1',spanFt:100,startMm:0,supportStationsFt:[]},widthMm:12*304.8,heightMm:15*304.8,x_mm:0,y_mm:4600,globalSettings:{}};const g=projectRackLineToCanonical(line,opts);assert.ok(g);const left=g.nodes.find(n=>n.meta.designGuideSide==='left'),right=g.nodes.find(n=>n.meta.designGuideSide==='right');near(left.x,5*304.8);near(right.x,93*304.8);assert.deepEqual(left.meta.sketcherSupport.restraint,supportPreset('GUIDE_X'));assert.equal(left.meta.sketcherSupport.restraint.x,false);const bad=projectRackLineToCanonical({...line,loopOverrides:{guideLeftFt:60}},opts);assert.equal(bad.nodes.some(n=>n.meta.designGuideSide==='left'),false);assert.ok(bad.warnings.some(w=>w.includes('not applied')));});
test('D07 C3 undo preserves later same-line fields and reports conflicts',()=>{const p={lines:[{id:'L1',loopOverrides:{H_ft:4,W_ft:3,guideLeftFt:2}}],globalSettings:{}},patch={lineIds:[],height:null,width:null,scale:null,individual:{L1:{H_ft:8,W_ft:6,guideLeftFt:null}}},q=rackCandidate(p,patch),u=rackUndoRecord(p,q,patch),later={...q,lines:[{...q.lines[0],loopOverrides:{...q.lines[0].loopOverrides,H_ft:9,guideRightFt:7}}]};const out=undoRackFields(later,u);assert.equal(out.project.lines[0].loopOverrides.H_ft,9);assert.equal(out.project.lines[0].loopOverrides.W_ft,3);assert.equal(out.project.lines[0].loopOverrides.guideLeftFt,2);assert.equal(out.project.lines[0].loopOverrides.guideRightFt,7);assert.equal(out.remaining.length,1);});
test('D07 G1 Loop proposal units and conflicting code ownership',()=>{const b=designFixture();b.loop.codeCaseSpecText='original';const q={...b,loop:{...b.loop,h:20,codeCaseSpecText:''}},u=loopUndoRecord(b,q,['h','codeCaseSpecText']),out=undoLoopFields({...q,loop:{...q.loop,h:25,temp:400}},u);assert.equal(out.state.loop.h,25);assert.equal(out.state.loop.codeCaseSpecText,'');assert.equal(out.state.loop.temp,400);assert.equal(out.remaining.length,2);near(proposalLoopPatch({units:'Imperial',patch:{h:10,guideLeft:null}},'SI').h,3.048);});
test('D07 G2 content revision ignores navigation, detects engineering changes',()=>{const p=rackFixtureD02(),rev=designRevision('rack',p);assert.equal(designRevision('rack',{...p,selectedLineId:'L2'}),rev);assert.notEqual(designRevision('rack',{...p,globalSettings:{...p.globalSettings,rackCases:[]}}),rev);const b=designFixture();assert.notEqual(designRevision('loop',{...b,loop:{...b.loop,h:30}}),designRevision('loop',b));});

test('D07 proposal target stiffness is idempotent and unrelated geometry prevents old case restoration',()=>{const p=rackFixtureD02();p.globalSettings.rackCouplingJson=JSON.stringify([{groupId:'G',axis:'z',stiffnessNPerMm:1000}]);const scaled=rackCandidate(p,{lineIds:[],height:null,width:null,scale:2}),patch={lineIds:[],height:null,width:null,scale:2,couplingTarget:scaled.globalSettings.rackCouplingJson},again=rackCandidate(scaled,patch);assert.equal(JSON.parse(again.globalSettings.rackCouplingJson)[0].stiffnessNPerMm,2000);const b=designFixture();b.loop.codeCaseSpecText='old member definitions';const q={...b,loop:{...b.loop,h:20,codeCaseSpecText:''}},u=loopUndoRecord(b,q,['h','codeCaseSpecText']),out=undoLoopFields({...q,loop:{...q.loop,guideLeft:5}},u);assert.equal(out.state.loop.h,b.loop.h);assert.equal(out.state.loop.guideLeft,5);assert.equal(out.state.loop.codeCaseSpecText,'');assert.equal(out.remaining.length,1);});

import {designTradeoffs} from '../pipetools/js/common/designTradeoffs.js';
import {parsePhysicalProfiles,applyPhysicalDesign} from '../pipetools/js/bundle/physicalDesignVariants.js';
test('D08 C1 Pareto direction and incomplete/unknown separation',()=>{const row=(id,status,force,clearance)=>({id,status,metrics:{force,clearance}}),rows=[row('A','WITHIN_SCREEN',10,5),row('B','WITHIN_SCREEN',12,8),row('C','WITHIN_SCREEN',13,4),row('D','UNASSESSED',1,20),row('E','WITHIN_SCREEN',1,null),row('F','EXCEEDS',0,99)],base=row('BASE','WITHIN_SCREEN',20,4),r=designTradeoffs(rows,base,['force','clearance'],['clearance']);assert.deepEqual(r.fronts.WITHIN_SCREEN,['A','B']);assert.deepEqual(r.fronts.UNASSESSED,['D']);assert.equal(rows[2].tradeoff.status,'DOMINATED');assert.equal(rows[4].tradeoff.status,'NOT_COMPARED');assert.equal(rows[5].tradeoff.status,'NOT_COMPARED');assert.deepEqual(rows[1].tradeoff.delta,{force:-8,clearance:4});});
test('D09 C2 actual route proposal retains IDs, applies absolute coordinate, uses native solver and undo',()=>{const p=rackFixtureD02(),line=p.lines[0],n=line.physicalRoute.geometry.nodes[1],profiles=parsePhysicalProfiles(p,'P,'+line.id+','+n.id+',,'+(n.y+25)+',,,');assert.equal(profiles.length,2);const patch={lineIds:[],height:null,width:null,scale:null,physicalEdits:profiles[1].edits},q=rackCandidate(p,patch);assert.equal(q.lines[0].physicalRoute.geometry.nodes[1].y,n.y+25);assert.deepEqual(q.lines[0].physicalRoute.geometry.segments.map(s=>s.id),line.physicalRoute.geometry.segments.map(s=>s.id));assert.equal(q.lines[1],p.lines[1]);const r=solveRackProjectKernel(q,{});assert.ok(r.results.frameResults[line.id]);const u=rackUndoRecord(p,q,patch),out=undoRackFields(q,u);assert.equal(out.project.lines[0].physicalRoute.geometry.nodes[1].y,n.y);assert.equal(out.remaining.length,0);assert.throws(()=>parsePhysicalProfiles(p,'P,L1,missing,0'),/Unknown physical source/);});
test('D09 C3 physical undo does not overwrite intervening owner revision',()=>{const p=rackFixtureD02(),l=p.lines[0],n=l.physicalRoute.geometry.nodes[1],patch={lineIds:[],height:null,width:null,scale:null,physicalEdits:parsePhysicalProfiles(p,'P,'+l.id+','+n.id+',,'+(n.y+25))[1].edits},q=rackCandidate(p,patch),u=rackUndoRecord(p,q,patch),later={...q,lines:q.lines.map(x=>x.id===l.id?{...x,physicalRoute:{...x.physicalRoute,revision:x.physicalRoute.revision+1}}:x)},out=undoRackFields(later,u);assert.equal(out.restored,0);assert.equal(out.remaining.length,1);assert.equal(out.project.lines[0].physicalRoute.revision,later.lines[0].physicalRoute.revision);});
test('D10 G1 actual loop candidate progress and tradeoffs preserve native adapter parity',()=>{const b=designFixture(),plan=prepareLoopDesign(b,{depths:'12,15,18',paretoAxes:['length','stress','anchor']}),events=[],r=solveLoopDesignStudy(b,plan,p=>events.push(p));assert.deepEqual(events,[1,2,3].map(done=>({done,total:3})));assert.deepEqual(r,runNetworkSolverJob({method:'workspace-loop-design',payload:{units:b.units,loop:b.loop,globals:b.globals,plan},rows:[]}));assert.equal(r.tradeoffs.axes.length,3);});
test('D10 G2 physical profiles are enumerated with baseline and exact progress',()=>{const p=rackFixtureD02(),l=p.lines[0],n=l.physicalRoute.geometry.nodes[1],plan=prepareRackStudy(p,{physicalProfiles:'P,'+l.id+','+n.id+',,'+(n.y+25),paretoAxes:['force','clearance']}),events=[],r=solveRackStudy(p,{},plan,x=>events.push(x));assert.equal(plan.count,2);assert.equal(r.rows.length,2);assert.deepEqual(events,[{done:1,total:2},{done:2,total:2}]);assert.ok(r.rows.some(x=>x.patch.physicalProfile==='P'));});

test('D10 heterogeneous full native 2/5/10 line profiles realize independent dimensions and guides',()=>{
 for(const n of [2,5,10]){
  const p=rackFixtureD02();p.globalSettings={...p.globalSettings,anchorDistanceFt:100,defaultSpacingFt:3,allowableStressPsi:30000,tInstall:70,methodology:'GUIDED_CANTILEVER',bays:[{id:'B1',spanFt:100,supportStationsFt:[10,90]}],rackCases:[]};
  p.structuralSettings={...p.structuralSettings,numTiers:1,tierElevations_mm:{1:4600},tierDiff_mm:3000,spacingMethod:'standard',futureSpacePct:0,beamWidth_mm:300,gussetGap_mm:100};
  p.lines=Array.from({length:n},(_,i)=>({id:'H'+i,sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,material:'Carbon Steel',tOperate:200+i*10,tInstall:70,modulusPsi:28e6,expansionInPer100ft:.5+i*.03,allowableStressPsi:30000,tier:1,hasFlange:false,insulationThk:0,service:'Process-Gas',loopOverrides:{H_ft:8+i*.2,W_ft:8+i*.2}}));
  const individual=Object.fromEntries(p.lines.map((l,i)=>[l.id,{H_ft:String(10+i*.25),W_ft:String(9+i*.2),guideLeftFt:String(5+i*.1),guideRightFt:'6'}])),plan=prepareRackStudy(p,{individual,paretoAxes:['force','stress','clearance']}),study=solveRackStudy(p,{},plan),row=study.rows[0];
  assert.equal(study.rows.length,1);assert.equal(row.lines,n);assert.equal(row.decision.coverage.lines,n);const native=solveRackProjectKernel(rackCandidate(p,row.patch),{}),r=native.results;
  assert.equal(Object.keys(r.geometries).length,n);assert.equal(Object.keys(r.frameResults).length,n);assert.equal(r.clearancePairs.length,n*(n-1)/2);
  for(let i=0;i<n;i++){const id='H'+i,bay=r.bayResults[0].lines.find(x=>x.id===id),nodes=r.geometries[id].nodes;near(bay.heightMm,(10+i*.25)*304.8);near(bay.widthMm,(9+i*.2)*304.8);near(nodes.find(v=>v.meta.designGuideSide==='left').x,(5+i*.1)*304.8);near(nodes.find(v=>v.meta.designGuideSide==='right').x,94*304.8);assert.ok(r.frameResults[id].results?.nodeResults);}
  console.log('D10_HETEROGENEOUS '+JSON.stringify({lines:n,frames:Object.keys(r.frameResults).length,pairs:r.clearancePairs.length,force:row.metrics.force,stress:row.metrics.stress,clearance:row.metrics.clearance,status:row.status}));
 }
});

import {physicalDesignImpact} from '../pipetools/js/bundle/physicalDesignImpact.js';
import {comparisonRecord,comparisonCsvRows} from '../pipetools/js/common/designComparisonExport.js';
import {cooperativeResultBlob,jsonChunks} from '../pipetools/js/network3d/resultSerialization.js';
test('D11 C1 exact affected case references are reported without changing cases',()=>{const p=rackFixtureD02(),l=p.lines[0],n=l.physicalRoute.geometry.nodes[1],m=l.physicalRoute.geometry.segments.find(s=>s.startNodeId===n.id||s.endNodeId===n.id);assert.ok(m);p.globalSettings.rackCases[0].lineOverrides={L1:{settings:{nodeOverrides:{[n.id]:{loads:{fx:123}}},memberCaseOverrides:{[m.id]:{thermalStrain:.001}}}}};const edits=parsePhysicalProfiles(p,'P,'+l.id+','+n.id+',,'+(n.y+25))[1].edits,q=applyPhysicalDesign(p,edits),r=physicalDesignImpact(p,q,edits);assert.ok(r[0].nodes.includes(n.id));assert.ok(r[0].members.some(v=>v.id===m.id));assert.ok(r[0].references.some(x=>x.id===n.id&&x.caseId==='FILLED'&&x.field==='nodeOverrides'));assert.ok(r[0].references.some(x=>x.id===m.id&&x.caseId==='FILLED'));assert.deepEqual(q.globalSettings.rackCases,p.globalSettings.rackCases);});
test('D11 C2 all incident members preserve identity and source unchanged',()=>{const p=rackFixtureD02(),l=p.lines[0],n=l.physicalRoute.geometry.nodes[1],before=structuredClone(p),edits=parsePhysicalProfiles(p,'P,'+l.id+','+n.id+',,'+(n.y+25))[1].edits,q=applyPhysicalDesign(p,edits),r=physicalDesignImpact(p,q,edits);for(const s of l.physicalRoute.geometry.segments.filter(s=>s.startNodeId===n.id||s.endNodeId===n.id))assert.ok(r[0].members.some(x=>x.id===s.id&&x.family===s.type));assert.deepEqual(p,before);});
test('D12 C3 lazy combinations exact at 16/256/4096 candidates',()=>{for(const n of [4,8,12]){const p={lines:Array.from({length:n},(_,i)=>({id:'L'+i}))},draft=Object.fromEntries(p.lines.map(l=>[l.id,{H_ft:'8,10'}])),plan=lineAlternatives(p,draft,'combinations');assert.equal(plan.count,2**n);assert.ok(plan.lists.every(l=>!Object.hasOwn(l,'options')));let count=0;for(const row of individualPatches(plan)){assert.equal(Object.keys(row).length,n);count++;}assert.equal(count,plan.count);}});
test('D12 G1 cooperative expanded JSON byte parity and cancellation',async()=>{const r={schema:'piping-calculation-record/v1',rows:Array.from({length:3000},(_,i)=>({id:i,force:[i,-i,0],missing:null}))},events=[],blob=await cooperativeResultBlob(jsonChunks(r,1024),'application/json',{onProgress:n=>events.push(n)});assert.equal(await blob.text(),JSON.stringify(r));assert.equal(events.at(-1),blob.size);const c=new AbortController();c.abort();await assert.rejects(()=>cooperativeResultBlob(jsonChunks(r),'application/json',{signal:c.signal}),{name:'AbortError'});});
test('D13 G2 comparison export retains revision, complete candidates and baseline',()=>{const b=designFixture(),plan=prepareLoopDesign(b,{depths:'12,15',paretoAxes:['length','stress']}),r=solveLoopDesignStudy(b,plan),record=comparisonRecord(r,{kind:'loop',sourceRevision:designRevision('loop',b),units:{length:'ft',stress:'psi'},plan}),rows=[...comparisonCsvRows(record)];assert.equal(rows.length,1+r.rows.length*2);assert.equal(record.rows,r.rows);assert.ok(rows[1].includes(record.sourceRevision));assert.deepEqual(record.baseline,r.baseline);});

import {industrialSample as impactIndustrialSample} from '../pipetools/js/network3d/industrialSamples.js';

test('D11 three existing industrial topology families use actual owner editor and retain case references',()=>{
 for(const family of ['process','rack','loop']){
  const model=impactIndustrialSample(family,'D11-'+family),g=model.geometry,settings=model.settings.candidateNetwork.frameSettings,n=g.nodes.find(v=>g.segments.filter(s=>s.startNodeId===v.id||s.endNodeId===v.id).length>=2),member=g.segments.find(s=>s.startNodeId===n.id||s.endNodeId===n.id);
  const p={lines:[{id:'ACT',physicalRoute:{schema:'rack-physical-route/v1',geometry:g,settings}}],globalSettings:{rackCases:[{id:'EDITED',category:'OPERATING',lineOverrides:{ACT:{settings:{nodeOverrides:{[n.id]:{loads:{fx:100}}},memberCaseOverrides:{[member.id]:{thermalStrain:.001}}}}}}]},structuralSettings:{}};
  const edits=parsePhysicalProfiles(p,'ALT,ACT,'+n.id+',,'+(n.y+5))[1].edits,q=applyPhysicalDesign(p,edits),impact=physicalDesignImpact(p,q,edits)[0];
  assert.ok(impact.nodes.includes(n.id));assert.ok(impact.members.some(m=>m.id===member.id));assert.ok(impact.references.some(r=>r.caseId==='EDITED'&&r.id===n.id&&r.before&&r.after));assert.ok(impact.references.some(r=>r.caseId==='EDITED'&&r.id===member.id&&r.before&&r.after));assert.deepEqual(q.globalSettings.rackCases,p.globalSettings.rackCases);
  assert.deepEqual(q.lines[0].physicalRoute.geometry.segments.map(s=>s.id),g.segments.map(s=>s.id));console.log('D11_IMPACT '+JSON.stringify({family,affectedNodes:impact.nodes.length,affectedMembers:impact.members.length,references:impact.references.length}));
 }
});

import {buildNestingProfiles,nestingMargins} from '../pipetools/js/bundle/rackNestingProfiles.js';
import {impactTarget} from '../pipetools/js/bundle/physicalImpactActions.js';
test('D14 C1 coordinated nesting solves actual heterogeneous 2/5/10 racks and improves clearance without mutating owner',()=>{
 for(const n of [2,5,10]){
  const p=rackFixtureD02();p.globalSettings={...p.globalSettings,anchorDistanceFt:100,defaultSpacingFt:3,allowableStressPsi:30000,tInstall:70,methodology:'GUIDED_CANTILEVER',bays:[{id:'B1',spanFt:100,supportStationsFt:[10,90]}],rackCases:[]};
  p.structuralSettings={...p.structuralSettings,numTiers:1,tierElevations_mm:{1:4600},tierDiff_mm:3000,spacingMethod:'standard',rackSpacingMargin:75,futureSpacePct:0,beamWidth_mm:300,gussetGap_mm:100};
  p.lines=Array.from({length:n},(_,i)=>({id:'H'+i,sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,material:'Carbon Steel',tOperate:200+i*10,tInstall:70,modulusPsi:28e6,expansionInPer100ft:.5+i*.03,allowableStressPsi:30000,tier:1,hasFlange:false,insulationThk:0,service:'Process-Gas',loopDir:'North',loopOverrides:{H_ft:10+i*.25,W_ft:9+i*.2,guideLeftFt:5+i*.1,guideRightFt:6}}));
  const before=structuredClone(p),plan=prepareRackStudy(p,{nestingMargins:'100,200,300',minClearance:'75',maxForce:'1000000',maxStress:'1000',objective:'clearance'}),r=solveRackStudy(p,{},plan);assert.equal(plan.count,4);assert.equal(r.rows.length,4);assert.equal(r.search.nested,3);const nested=r.rows.filter(x=>x.patch.nestingProfile);assert.ok(nested.every(x=>x.decision?.coverage.lines===n));assert.ok(nested.some(x=>Number.isFinite(x.metrics.clearance)&&x.metrics.clearance>r.baseline.metrics.clearance));assert.deepEqual(p,before);
  for(const row of nested)if(row.status==='WITHIN_SCREEN')assert.ok(row.metrics.clearance>=75&&row.metrics.force<=1000000&&row.metrics.stress<=1000);
  console.log('D14_NEST '+JSON.stringify({lines:n,baseline:r.baseline.metrics.clearance,rows:nested.map(x=>({id:x.patch.nestingProfile,gap:x.metrics.clearance,force:x.metrics.force,stress:x.metrics.stress,status:x.status}))}));
 }
});
test('D14 C2 nested profiles exclude actual route and keep source direction, guides and cases',()=>{const p=rackFixtureD02(),before=structuredClone(p),profiles=buildNestingProfiles(p,{},[100],75);assert.equal(profiles.length,1);assert.deepEqual(profiles[0].individual,{});assert.deepEqual(p,before);assert.throws(()=>nestingMargins('-1'),/nonnegative/);});
test('D15 C3 corrective focus retains exact existing source line member and named case',()=>{const p=rackFixtureD02(),l=p.lines[0],n=l.physicalRoute.geometry.nodes[0],m=l.physicalRoute.geometry.segments[0];assert.deepEqual(impactTarget(p,l.id,n.id,'node','FILLED'),{lineId:l.id,id:n.id,type:'node',caseId:'FILLED',tab:'Supports'});assert.equal(impactTarget(p,l.id,m.id,'member','FILLED').tab,'Properties');assert.equal(impactTarget(p,l.id,m.id,'member','missing'),null);assert.equal(impactTarget(p,l.id,'missing','member','BASE'),null);});
test('D16 G1 exact fast Pareto fronts match brute force 16/256/4096 candidates including ties',()=>{for(const n of [16,256,4096]){const rows=Array.from({length:n},(_,i)=>({id:String(i),status:'WITHIN_SCREEN',metrics:{force:i%97,clearance:(i*31)%113}})),base={metrics:{force:100,clearance:0}},start=performance.now(),r=designTradeoffs(rows,base,['force','clearance'],['clearance']),ms=performance.now()-start,referenceStart=performance.now(),expected=rows.filter(x=>!rows.some(y=>y.metrics.force<=x.metrics.force&&y.metrics.clearance>=x.metrics.clearance&&(y.metrics.force<x.metrics.force||y.metrics.clearance>x.metrics.clearance))).map(x=>x.id);const referenceMs=performance.now()-referenceStart;assert.deepEqual(r.fronts.WITHIN_SCREEN,expected);console.log('D16_PARETO '+JSON.stringify({n,ms,referenceMs,front:expected.length}));}});
test('D16 G2 native rack constraints and progress counts remain authoritative for generated candidates',()=>{const p=rackFixtureD02(),plan=prepareRackStudy(p,{nestingMargins:'50,100',minClearance:'100000',objective:'clearance'}),events=[],r=solveRackStudy(p,{},plan,x=>events.push(x));assert.equal(r.rows.length,3);assert.equal(events.length,3);assert.equal(events.at(-1).done,plan.count);assert.equal(r.recommendedId,null);assert.ok(r.rows.every(x=>x.status!=='WITHIN_SCREEN'));});

import {parseBayProfiles,applyBayCenters,bayCenterViolations} from '../pipetools/js/bundle/rackBayProfiles.js';
import {adaptiveSteps,adaptiveRackPatch} from '../pipetools/js/bundle/rackAdaptiveDesign.js';
import {buildRackProjectGeometry} from '../src/engine/rack/rackProject.js';
function d17Schematic(n){
 const p=rackFixtureD02();p.globalSettings={...p.globalSettings,anchorDistanceFt:100,defaultSpacingFt:3,allowableStressPsi:30000,tInstall:70,methodology:'GUIDED_CANTILEVER',bays:[{id:'B1',spanFt:100,supportStationsFt:[10,90]}],frameSettings:{...p.globalSettings.frameSettings,thermalEnabled:true,caseThermalFactor:1},rackCases:[{id:'HOT',category:'OPERATING',settings:{thermalEnabled:true,caseThermalFactor:1.5}},{id:'COLD',category:'OPERATING',settings:{thermalEnabled:true,caseThermalFactor:-.5}}]};
 p.structuralSettings={...p.structuralSettings,numTiers:1,tierElevations_mm:{1:4600},tierDiff_mm:3000,spacingMethod:'standard',rackSpacingMargin:75,futureSpacePct:0,beamWidth_mm:300,gussetGap_mm:100};
 p.lines=Array.from({length:n},(_,i)=>({id:'H'+i,sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,material:'Carbon Steel',tOperate:200+i*10,tInstall:70,modulusPsi:28e6,expansionInPer100ft:.5+i*.03,allowableStressPsi:30000,tier:1,hasFlange:false,insulationThk:0,service:'Process-Gas',loopDir:'North',loopOverrides:{H_ft:10+i*.25,W_ft:9+i*.2,guideLeftFt:5+i*.1,guideRightFt:6}}));return p;
}
test('D17 C1 actual adaptive feedback 2/5/10 lines and BASE HOT COLD',()=>{for(const n of [2,5,10]){const p=d17Schematic(n),before=structuredClone(p),plan=prepareRackStudy(p,{adaptiveSteps:'100,200,300',minClearance:'75',objective:'clearance'}),r=solveRackStudy(p,{},plan);assert.equal(r.refinement.length,3);const edited=r.rows.filter(x=>x.patch.adaptivePair);assert.ok(edited.length);assert.ok(edited.some(x=>x.metrics.clearance>r.baseline.metrics.clearance));assert.ok(edited.every(x=>x.decision.coverage.cases===3&&x.decision.coverage.lines===n));assert.deepEqual(p,before);console.log('D17_ADAPT '+JSON.stringify({lines:n,baseline:r.baseline.metrics.clearance,refinement:r.refinement}));}});
test('D18 C2 three explicit bay arrangements realize centers and preserve actual support stations',()=>{const p=d17Schematic(2);p.globalSettings.bays=[{id:'B1',spanFt:100,supportStationsFt:[10,90]},{id:'B2',spanFt:100,supportStationsFt:[10,90]}];const plan=prepareRackStudy(p,{bayProfiles:'A,B1,H0,0.4\nA,B2,H1,0.6\nB,B1,H0,0.6\nB,B2,H1,0.4\nC,B1,H0,0.45\nC,B2,H1,0.55'}),r=solveRackStudy(p,{},plan);assert.equal(r.rows.filter(x=>x.patch.bayProfile).length,3);for(const row of r.rows.filter(x=>x.patch.bayProfile)){const q=rackCandidate(p,row.patch),b=buildRackProjectGeometry(q,{});assert.deepEqual(bayCenterViolations(b.bayResults,row.patch.bayCenters),[]);assert.deepEqual(q.globalSettings.bays,p.globalSettings.bays);assert.equal(row.decision.coverage.cases,3);const u=rackUndoRecord(p,q,row.patch),back=undoRackFields(q,u);assert.equal(back.remaining.length,0);assert.deepEqual(back.project.lines.map(l=>l.loopOverrides),p.lines.map(l=>l.loopOverrides));}console.log('D18_BAYS '+JSON.stringify({rows:r.rows.map(x=>({id:x.patch.bayProfile,status:x.status,gap:x.metrics.clearance}))}));});
test('D18 C3 impossible centers and actual routes are not silently accepted',()=>{const p=d17Schematic(2),patch={lineIds:[],height:null,width:null,scale:null,bayCenters:{H0:{B1:.001}}},q=rackCandidate(p,patch),g=buildRackProjectGeometry(q,{});assert.equal(bayCenterViolations(g.bayResults,patch.bayCenters).length,1);assert.throws(()=>parseBayProfiles(rackFixtureD02(),'A,B1,L1,0.4'),/Unknown schematic/);});
test('D17 G1 adaptive stops for actual route pair or exceeded explicit dimensions',()=>{const p=rackFixtureD02(),seed={id:'X',patch:{lineIds:[],height:null,width:null,scale:null},decision:{clearance:{a:p.lines[0].id,b:p.lines[1].id,minimumClearanceMm:-10,caseId:'BASE'}}};assert.match(adaptiveRackPatch(p,{},seed,100,{clearance:75},{},rackCandidate).reason,/actual routes/);assert.throws(()=>adaptiveSteps('0'),/positive/);const s=d17Schematic(2),r=solveRackStudy(s,{},prepareRackStudy(s,{adaptiveSteps:'100',maxAdaptiveWidth:'1',minClearance:'75'}));assert.match(r.refinement[0].reason,/bounds/);});
test('D19 G2 bay proposal retains explicit centers and undo preserves intervening edits',()=>{const p=d17Schematic(2),patch={lineIds:[],height:null,width:null,scale:null,bayCenters:{H0:{B1:.4}}},q=rackCandidate(p,patch),u=rackUndoRecord(p,q,patch),later={...q,lines:q.lines.map(l=>l.id==='H0'?{...l,loopOverrides:{...l.loopOverrides,bayCenterFractions:{B1:.6},H_ft:19}}:l)},out=undoRackFields(later,u);assert.equal(out.remaining.length,1);assert.equal(out.project.lines[0].loopOverrides.bayCenterFractions.B1,.6);assert.equal(out.project.lines[0].loopOverrides.H_ft,19);});

import {spacingBounds,spreadWithinBounds,spacingPatch,spacingViolations} from '../pipetools/js/bundle/rackSpacingDesign.js';
import {editBayCenter} from '../pipetools/js/bundle/rackBayProfiles.js';
test('D20 C1 direct owner bay center edit retains other input and supports',()=>{const p=d17Schematic(2);p.globalSettings.bays=[{id:'B1',spanFt:100,supportStationsFt:[10,90]},{id:'B2',spanFt:100,supportStationsFt:[10,90]}];const a=editBayCenter(p,'H0','B1','.4'),q={...p,lines:p.lines.map(l=>l.id==='H0'?{...l,loopOverrides:a}:l)},b=editBayCenter(q,'H0','B2','.6'),r={...q,lines:q.lines.map(l=>l.id==='H0'?{...l,loopOverrides:b}:l)};assert.deepEqual(b.bayCenterFractions,{B1:.4,B2:.6});assert.deepEqual(editBayCenter(r,'H0','B1','').bayCenterFractions,{B2:.6});assert.deepEqual(p.globalSettings.bays,r.globalSettings.bays);assert.throws(()=>editBayCenter(r,'H0','B1','1'));});
test('D22 C2 native bounded transverse feedback increases clearance in 2/5/10 straight racks',()=>{for(const n of [2,5,10]){const p=d17Schematic(n);p.lines=p.lines.map(l=>({...l,loopOverrides:{H_ft:0,W_ft:4}}));const before=structuredClone(p),bounds=p.lines.map(l=>l.id+',-5000,5000').join('\n'),plan=prepareRackStudy(p,{transverseBounds:bounds,transverseSteps:'25',minClearance:'150',objective:'clearance'}),r=solveRackStudy(p,{},plan),row=r.rows.find(x=>x.patch.spacingPositions);assert.ok(row,JSON.stringify(r.refinement));assert.ok(row.metrics.clearance>r.baseline.metrics.clearance);assert.ok(row.metrics.clearance>=150);assert.equal(row.decision.coverage.cases,3);assert.deepEqual(p,before);const q=rackCandidate(p,row.patch),g=buildRackProjectGeometry(q,{});assert.deepEqual(spacingViolations(g.bayResults,row.patch.spacingPositions),[]);assert.deepEqual(q.lines.map(l=>l.loopOverrides),p.lines.map(l=>l.loopOverrides));console.log('D22_SPACING '+JSON.stringify({lines:n,base:r.baseline.metrics.clearance,clearance:row.metrics.clearance,status:row.status,positions:row.patch.spacingPositions}));}});
test('D22 C3 fixed lines, impossible bounds and preserved order',()=>{const rows=[{id:'A',x_mm:0},{id:'B',x_mm:200},{id:'C',x_mm:400}];assert.equal(spreadWithinBounds(rows,50,{}),null);assert.deepEqual(spreadWithinBounds(rows,50,{A:{lo:-100,hi:0},C:{lo:400,hi:500}}),{A:-50,B:200,C:450});const p=d17Schematic(2);assert.throws(()=>spacingBounds(p,'H0,10,-10'));assert.throws(()=>spacingBounds(rackFixtureD02(),'L1,-100,100'));});
test('D22 G1 transverse undo preserves later same-line edits and exact source',()=>{const p=d17Schematic(2),patch={lineIds:[],height:null,width:null,scale:null,spacingPositions:{H0:-400,H1:400}},q=rackCandidate(p,patch),u=rackUndoRecord(p,q,patch),later={...q,lines:q.lines.map(l=>l.id==='H0'?{...l,spacing_override:-500,tOperate:400}:l)},out=undoRackFields(later,u);assert.equal(out.remaining.length,1);assert.equal(out.project.lines[0].spacing_override,-500);assert.equal(out.project.lines[0].tOperate,400);assert.deepEqual(out.project.lines[1],p.lines[1]);});
test('D22 G2 actual imported route is not shifted by transverse feedback',()=>{const p=rackFixtureD02(),seed={id:'X',patch:{lineIds:[],height:null,width:null,scale:null},decision:{clearance:{a:p.lines[0].id,b:p.lines[1].id,minimumClearanceMm:-10,caseId:'BASE'}}};assert.ok(spacingPatch(p,{},seed,20,{clearance:75},{},rackCandidate).reason);assert.throws(()=>rackCandidate(p,{lineIds:[],height:null,width:null,scale:null,spacingPositions:{L1:100}}));});

test('D20 real signed thermal case witnesses use distinct achieved factors',()=>{
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const p=d17Schematic(2);p.lines=p.lines.map(l=>({...l,loopOverrides:{H_ft:0,W_ft:4}}));
  p.globalSettings={...p.globalSettings,staticAnalysisMethod:method,frameSettings:{...p.globalSettings.frameSettings,staticAnalysisMethod:method,caseMechanicalFactor:0,caseThermalFactor:1,caseThermalStrain:.001,comparisonModulusMPa:200000,pressureMPa:0,accelerationMmS2:[0,0,0]}};
  const solved=solveRackProjectKernel(p,{}).results,out=solved.caseSet,root=solved.geometries.H0.nodes[0].id,section=solved.geometries.H0.segments[0],area=Math.PI*(section.diameter**2-(section.diameter-2*section.thickness)**2)/4,expected=200000*area*.001;
  const w=Object.fromEntries(['BASE','HOT','COLD'].map(id=>{
   const c=out.lineCalculations.H0.results.cases[id],r=c.frame.results;return [id,{factor:r.caseThermalFactor,rootFx:r.nodeResults[root].reaction[0],method:c.frame.methodId}];
  }));
  console.log('D23_THERMAL_SIGNED '+JSON.stringify({method,expected,w}));assert.equal(w.HOT.factor,1.5);assert.equal(w.COLD.factor,-.5);assert.equal(w.BASE.factor,1);
  near(w.BASE.rootFx,expected);near(w.HOT.rootFx,1.5*expected);near(w.COLD.rootFx,-.5*expected);
  assert.equal(w.BASE.method==='PHYSICAL_FORCE_FLEXIBILITY_3D',method==='physical-flexibility-cases');
 }
});

import {parseCoordinatedProfiles,coordinatedRackPatch} from '../pipetools/js/bundle/rackCoordinatedProfiles.js';
test('D24 C1 three coordinated native strategies across 2/5/10 lines preserve owner and evaluate three actual cases',()=>{
 for(const n of [2,5,10]){
  const p=d17Schematic(n);p.globalSettings.bays=[{id:'B1',spanFt:100,supportStationsFt:[10,90]},{id:'B2',spanFt:100,supportStationsFt:[10,90]}];
  const before=structuredClone(p),bayProfiles=['A','B','C'].flatMap((id,k)=>p.lines.flatMap((l,i)=>['B1','B2'].map((b,j)=>[id,b,l.id,.48+.01*k+(k===2?i*.001*(j?1:-1):0)].join(',')))).join('\n'),bounds=p.lines.map(l=>l.id+',-5000,5000').join('\n');
  const plan=prepareRackStudy(p,{bayProfiles,transverseBounds:bounds,coordinatedProfiles:'N1,A,75,75\nN2,B,100,100\nN3,C,125,125',minClearance:'150',objective:'clearance',paretoAxes:['clearance','force','stress','width']}),r=solveRackStudy(p,{},plan),rows=r.rows.filter(x=>x.patch.coordinatedProfile);
  assert.equal(rows.length,3);assert.ok(rows.every(x=>x.status!=='INVALID'&&x.decision.coverage.lines===n&&x.decision.coverage.cases===3));
  for(const row of rows){const q=rackCandidate(p,row.patch),built=buildRackProjectGeometry(q,{});assert.deepEqual(bayCenterViolations(built.bayResults,row.patch.bayCenters),[]);assert.deepEqual(spacingViolations(built.bayResults,row.patch.spacingPositions),[]);assert.deepEqual(q.globalSettings.bays,p.globalSettings.bays);assert.equal(Object.keys(row.patch.individual).length,n);assert.ok(!row.realizationIssues.length);const back=undoRackFields(q,rackUndoRecord(p,q,row.patch));assert.equal(back.remaining.length,0);assert.deepEqual(back.project.lines,p.lines);}
  assert.ok(rows.some(x=>x.metrics.clearance>=150&&x.status==='WITHIN_SCREEN'));assert.deepEqual(p,before);
  console.log('D24_COORDINATED '+JSON.stringify({lines:n,rows:rows.map(x=>({profile:x.patch.coordinatedProfile,status:x.status,gap:x.metrics.clearance,stress:x.metrics.stress,force:x.metrics.force,width:x.metrics.width}))}));
 }
});
test('D24 C2 combined profile impossible position limits do not silently evaluate a partial alternative',()=>{const p=d17Schematic(2),plan=prepareRackStudy(p,{transverseBounds:'H0,0,0\nH1,0,0',coordinatedProfiles:'X,,50,100'}),r=solveRackStudy(p,{},plan),x=r.rows.find(v=>v.patch.coordinatedProfile==='X');assert.equal(x.status,'INVALID');assert.deepEqual(x.metrics,{});assert.match(x.unknown[0],/bounds/);assert.throws(()=>parseCoordinatedProfiles('X,unknown,50,100',[]));});
test('D24 C3 staggered nested envelope includes actual longitudinal offset',()=>{const p=d17Schematic(2),a=buildNestingProfiles(p,{},[50],75)[0],q=applyBayCenters(p,{H0:{B1:.45},H1:{B1:.55}}),b=buildNestingProfiles(q,{},[50],75)[0];const diff=Math.max(...Object.keys(a.individual).map(id=>b.individual[id].W_ft-a.individual[id].W_ft));near(diff,20);});
test('D25 G1 objective-specific governing references survive CSV and full JSON export',()=>{const p=d17Schematic(2),plan=prepareRackStudy(p,{nestingMargins:'100',paretoAxes:['force','stress','clearance','width']}),r=solveRackStudy(p,{},plan),rec=comparisonRecord(r,{kind:'rack',sourceRevision:designRevision('rack',p),units:{force:'N',stress:'MPa',clearance:'mm',width:'mm'},plan}),rows=[...comparisonCsvRows(rec)];assert.equal(rows.length,1+r.rows.length*4);for(const row of r.rows){const f=governingReference(row,'force'),s=governingReference(row,'stress'),c=governingReference(row,'clearance');assert.equal(f.id,row.decision.support.id);assert.equal(s.id,row.decision.member.id);assert.equal(c.id,row.decision.clearance.criticalSegments.join(' / '));assert.equal(c.caseId,row.decision.clearance.caseId);assert.deepEqual(governingReference(row,'width'),{});const line=rows.find(v=>v.includes('"'+row.id+'",')&&v.includes('"clearance"'));assert.ok(line.includes('"'+c.id+'"')&&line.includes('"'+c.caseId+'"'));}assert.equal(rec.refinement,r.refinement);assert.equal(rec.search,r.search);});
test('D25 G2 full combined proposal and baseline comparison retain revision and all profile fields',()=>{const p=d17Schematic(2),plan=prepareRackStudy(p,{coordinatedProfiles:'C,,50,75',transverseBounds:'H0,-5000,5000\nH1,-5000,5000',paretoAxes:['force','clearance']}),r=solveRackStudy(p,{},plan),record=comparisonRecord(r,{kind:'rack',sourceRevision:designRevision('rack',p),plan}),restored=JSON.parse(JSON.stringify(record));assert.deepEqual(restored.rows,r.rows.map(x=>JSON.parse(JSON.stringify(x))));assert.deepEqual(restored.tradeoffs,r.tradeoffs);assert.ok(restored.rows.some(x=>x.patch.coordinatedProfile==='C'&&Object.keys(x.patch.individual).length===2&&Object.keys(x.patch.spacingPositions).length===2));});

import {parseBayDimensions,editBayDimension,bayDimensionViolations} from '../pipetools/js/bundle/rackBayDimensions.js';
import {targetedPositions} from '../pipetools/js/bundle/rackTargetedSpacing.js';
test('D26 C1 actual independent depths and widths in three bays across 2/5/10 lines',()=>{for(const n of [2,5,10]){const p=d17Schematic(n);p.globalSettings.bays=['B1','B2','B3'].map(id=>({id,spanFt:100,supportStationsFt:[10,90]}));const source=structuredClone(p),text=p.lines.flatMap((l,i)=>p.globalSettings.bays.map((b,j)=>['D',b.id,l.id,8+j*2+i*.1,8+j*2+i*.2].join(','))).join('\n'),plan=prepareRackStudy(p,{bayDimensionProfiles:text}),r=solveRackStudy(p,{},plan),row=r.rows.find(x=>x.patch.bayDimensionProfile==='D'),q=rackCandidate(p,row.patch),built=buildRackProjectGeometry(q,{});assert.deepEqual(bayDimensionViolations(built.bayResults,row.patch.bayDimensions),[]);assert.equal(row.decision.coverage.cases,3);assert.equal(row.decision.coverage.lines,n);assert.deepEqual(q.globalSettings.bays,p.globalSettings.bays);assert.deepEqual(p,source);const back=undoRackFields(q,rackUndoRecord(p,q,row.patch));assert.deepEqual(back.project.lines,p.lines);console.log('D26_BAY_DIMENSIONS '+JSON.stringify({lines:n,bays:3,dimensions:n*6,clearance:row.metrics.clearance,status:row.status}));}});
test('D26 C2 individual bay field undo does not overwrite later other-bay or same-bay width edits',()=>{const p=d17Schematic(2);p.globalSettings.bays=[{id:'B1',spanFt:100},{id:'B2',spanFt:100}];const patch={lineIds:[],bayDimensions:{H0:{B1:{H_ft:12,W_ft:14},B2:{H_ft:16}}}},q=rackCandidate(p,patch),u=rackUndoRecord(p,q,patch),next={...q,lines:q.lines.map(l=>l.id==='H0'?{...l,loopOverrides:editBayDimension(q,'H0','B1','W_ft','17')}:l)},back=undoRackFields(next,u);assert.equal(back.remaining.length,1);assert.deepEqual(back.project.lines[0].loopOverrides.bayDimensions,{B1:{W_ft:17}});assert.throws(()=>parseBayDimensions(rackFixtureD02(),'X,B1,L1,2,3'));assert.throws(()=>editBayDimension(p,'H0','B1','W_ft','0'));});
test('D27 C3 pair-targeted positions preserve order and minimize movement in fixed and limited layouts',()=>{const rows=[{id:'A',x_mm:0},{id:'B',x_mm:200},{id:'C',x_mm:400},{id:'D',x_mm:600}];assert.deepEqual(targetedPositions(rows,'A','B',50,{A:{lo:-100,hi:0}}).positions,{A:-50,B:200,C:400,D:600});assert.equal(targetedPositions(rows,'B','C',50,{}),null);const q=targetedPositions(rows,'B','C',50,{A:{lo:-20,hi:0},B:{lo:180,hi:200},C:{lo:400,hi:500},D:{lo:600,hi:700}});assert.equal(q.totalMovementMm,100);assert.ok(q.positions.C-q.positions.B>=250);assert.ok(q.positions.B-q.positions.A>=200);});
test('D27 G1 actual pair-targeted native search uses less movement than full-tier spread for 2/5/10',()=>{for(const n of [2,5,10]){const p=d17Schematic(n);p.lines=p.lines.map((l,i)=>({...l,spacing_override:i===0?0:200+(i-1)*400,loopOverrides:{H_ft:0,W_ft:4}}));const before=structuredClone(p),bounds=p.lines.map(l=>l.id+',-5000,5000').join('\n'),config={transverseBounds:bounds,transverseSteps:'25',minClearance:'150',objective:'clearance'},a=solveRackStudy(p,{},prepareRackStudy(p,{...config,spacingMode:'tier'})).rows.find(x=>x.patch.spacingPositions),b=solveRackStudy(p,{},prepareRackStudy(p,{...config,spacingMode:'pair'})).rows.find(x=>x.patch.spacingPositions);assert.ok(a&&b);assert.ok(b.metrics.clearance>=150&&b.status==='WITHIN_SCREEN');assert.ok(b.patch.spacingMovementMm<=a.patch.spacingMovementMm);if(n>2)assert.ok(b.patch.spacingMoved.length<a.patch.spacingMoved.length);assert.deepEqual(p,before);console.log('D27_TARGET '+JSON.stringify({lines:n,tier:{movement:a.patch.spacingMovementMm,width:a.metrics.width,clearance:a.metrics.clearance},pair:{movement:b.patch.spacingMovementMm,width:b.metrics.width,clearance:b.metrics.clearance,moved:b.patch.spacingMoved}}));}});
test('D26 G2 explicit bay dimensions survive coordinated profile and actual route rejection',()=>{const p=d17Schematic(2),plan=prepareRackStudy(p,{bayDimensionProfiles:'D,B1,H0,12,14',coordinatedProfiles:'C,,50,,D'}),r=solveRackStudy(p,{},plan),row=r.rows.find(x=>x.patch.coordinatedProfile==='C');assert.ok(row);assert.deepEqual(row.patch.bayDimensions,{H0:{B1:{H_ft:12,W_ft:14}}});assert.deepEqual(bayDimensionViolations(buildRackProjectGeometry(rackCandidate(p,row.patch),{}).bayResults,row.patch.bayDimensions),[]);});

import {spacingMovementSummary} from '../pipetools/js/bundle/rackSpacingDesign.js';
test('D35 C1 cumulative spacing is measured from the original owner layout, not the preceding proposal',()=>{
 const initial=[{id:'A',x_mm:0},{id:'B',x_mm:100},{id:'C',x_mm:300}],current=[{id:'A',x_mm:0},{id:'B',x_mm:150},{id:'C',x_mm:300}];
 const moved=spacingMovementSummary(initial,current,{A:0,B:175,C:300});
 assert.equal(moved.baseline.totalMovementMm,75);assert.equal(moved.increment.totalMovementMm,25);assert.deepEqual(moved.baseline.moved,['B']);
 assert.equal(spacingMovementSummary(initial,current,{UNKNOWN:5}).baseline.totalMovementMm,null);
});
test('D35 C2 nine native heterogeneous rack arrangements retain cumulative movement, fixed lines and undo',()=>{
 for(const n of [2,5,10])for(const variant of [0,1,2]){
  const p=d17Schematic(n),first=200+variant*20,goal=150+variant*30;
  p.lines=p.lines.map((l,i)=>({...l,insulationThk:i>1?variant*10:0,spacing_override:i===0?0:first+(i-1)*600,loopOverrides:{H_ft:0,W_ft:4}}));
  const before=structuredClone(p),bounds=p.lines.filter((_,i)=>i===1).map(l=>l.id+',-5000,5000').join('\n'),config={transverseBounds:bounds,transverseSteps:'25',minClearance:String(goal),objective:'clearance',spacingMode:'pair'};
  const plan=prepareRackStudy(p,config),r=solveRackStudy(p,{},plan),row=r.rows.find(x=>x.patch.spacingPositions);assert.ok(row,JSON.stringify(r.refinement));assert.ok(row.metrics.clearance>=goal-1e-6);assert.deepEqual(row.patch.spacingMoved,['H1']);
  const q=rackCandidate(p,row.patch),built=buildRackProjectGeometry(q,{});assert.deepEqual(spacingViolations(built.bayResults,row.patch.spacingPositions),[]);
  near(row.patch.spacingMovementMm,Math.abs(q.lines[1].spacing_override-p.lines[1].spacing_override));assert.equal(row.patch.spacingMovementMm,row.patch.spacingIncrementMovementMm);
  for(let i=0;i<n;i++)if(i!==1)assert.equal(q.lines[i].spacing_override,p.lines[i].spacing_override);
  const back=undoRackFields(q,rackUndoRecord(p,q,row.patch));assert.equal(back.remaining.length,0);assert.deepEqual(back.project.lines,p.lines);assert.deepEqual(p,before);
  console.log('D35_NATIVE_RACK '+JSON.stringify({n,variant,goal,clearance:row.metrics.clearance,movement:row.patch.spacingMovementMm,moved:row.patch.spacingMoved}));
 }
});
test('D37 G1 unchanged flat ownership retains exact signed scalars, holes, prototypes and aliases',()=>{
 const own=createCaseRecordOwner(),source={v:[-0,NaN,undefined],record:{x:-3,y:0,z:null},sparse:Array(2)},a=own.share(source),b=own.share({v:[-0,NaN,undefined],record:{x:-3,y:0,z:null},sparse:Array(2)},a);
 assert.equal(a,b);assert.notEqual(a,source);assert.ok(Object.isFrozen(a.record));assert.ok(!Object.isFrozen(source.record));
 const changed=own.share({v:[0,NaN,undefined],record:{x:-3,y:0,z:null},sparse:[undefined,,]},b);assert.notEqual(changed.v,b.v);assert.notEqual(changed.sparse,b.sparse);assert.equal(changed.record,b.record);
 const x={q:4},y=own.share({a:x,b:x});assert.equal(y.a,y.b);assert.notEqual(y.a,x);
 const bare=Object.assign(Object.create(null),{x:-2});assert.equal(Object.getPrototypeOf(own.share(bare)),null);
});

test('K1 missing schematic restraint is advisory rather than numerical solver failure',()=>{const p=d17Schematic(2),r=solveRackProjectKernel(p,{});assert.ok(r.warnings.some(w=>w.includes('screening assumption')));assert.ok(Object.values(r.results.geometries).every(g=>!g.warnings.some(w=>w.includes('screening assumption'))));assert.ok(Object.values(r.results.geometries).some(g=>g.nodes.some(n=>n.meta?.rackEnd?.explicit===false)));});

import {parseSpacingProfiles} from '../pipetools/js/bundle/rackSpacingDesign.js';
import {guidedStudyDraft} from '../pipetools/js/common/guidedStudy.js';
test('R04-H explicit nozzle position profiles use native study without clearance trigger',()=>{
 const p=d17Schematic(2),built=buildRackProjectGeometry(p,{}),row=built.layout.layout.find(x=>x.id==='H0'),x=row.x_mm;
 const plan=prepareRackStudy(p,{objective:'nozzleForce',spacingProfiles:'P,H0,'+(x-25),transverseBounds:'H0,'+(x-50)+','+(x+50)});
 const result=solveRackStudy(p,{},plan);assert.equal(result.rows.length,2);const candidate=result.rows.find(r=>r.patch.spacingProfile==='P');assert.ok(candidate);assert.equal(candidate.patch.spacingPositions.H0,x-25);assert.equal(rackCandidate(p,candidate.patch).lines[0].spacing_override,x-25);
 assert.throws(()=>parseSpacingProfiles(p,'P,H0,20\nP,H0,30'));assert.throws(()=>parseSpacingProfiles(p,'P,H0,99',{H0:{lo:0,hi:50}}));
 assert.throws(()=>parseSpacingProfiles(rackFixtureD02(),'P,L1,20'));
});
test('R04-I guided explicit corrective study actually recalculates and applies owner loop geometry',()=>{
 const b=designFixture(),before=JSON.stringify(b),draft=guidedStudyDraft('loop',{maxDepth:'25',objective:'length'},{kind:'STRESS_EXCEEDS'},{field:'depths',alternatives:'15,20'});
 const plan=prepareLoopDesign(b,draft),result=solveLoopDesignStudy(b,plan);assert.equal(result.rows.length,2);const selected=result.rows.find(r=>r.patch.h===20);assert.ok(selected);const applied=applyLoopDesign(b,selected);assert.equal(applied.state.loop.h,20);assert.equal(JSON.stringify(b),before);
});

import {nozzleStudyMetrics,reconcileNozzleComparison} from '../pipetools/js/common/designDiagnosis.js';
test('R04-H three schematic network sizes, five independent nozzle-focused variables, actual candidate parity',()=>{
 for(const count of [2,5,10]){
  const p=d17Schematic(count),built=buildRackProjectGeometry(p,{}),g=built.geometries.H0,n=g.nodes.find(x=>x.meta?.rackEnd)||g.nodes[0],datum=[n.x,n.y,n.z],x=built.layout.layout.find(v=>v.id==='H0').x_mm;
  p.globalSettings.rackNozzlesJson=JSON.stringify([{id:'END',lineId:'H0',nodeId:n.id,pointMm:datum,orientation:{radial:[1,0,0],longitudinal:[0,0,1]},allowables:{F_r:1e6,F_l:1e6,F_c:1e6,M_r:1e9,M_l:1e9,M_c:1e9},allowableSource:'Explicit analytical fixture values, not vendor certification',interactionMethod:'max'}]);
  const before=JSON.stringify(p),common={objective:'nozzleForce',nozzleLine:'H0',nozzleId:'END',nozzleCase:'BASE'},variants=[{individual:{H0:{H_ft:'11'}}},{individual:{H0:{W_ft:'10'}}},{individual:{H0:{guideLeftFt:'6'}}},{individual:{H0:{guideRightFt:'7'}}},{spacingProfiles:'P,H0,'+(x-25),transverseBounds:'H0,'+(x-50)+','+(x+50)}];
  let compared=0;
  for(const [i,v] of variants.entries()){
   const plan=prepareRackStudy(p,{...common,...v}),study=solveRackStudy(p,{},plan),candidate=i===4?study.rows.find(r=>r.patch.spacingProfile==='P'):study.rows[0];
   assert.ok(candidate);const actual=solveRackProjectKernel(rackCandidate(p,candidate.patch),{}),records=actual.results.caseSet?.derived,projection=nozzleStudyMetrics(records?.equipment??[],records?.equipmentWarnings??[],plan.nozzleTarget);
   assert.deepEqual(candidate.nozzleStudy?.force,projection.force);assert.deepEqual(candidate.nozzleStudy?.moment,projection.moment);
   if(Number.isFinite(candidate.metrics.nozzleForce)){near(candidate.metrics.nozzleForce,projection.metrics.nozzleForce);compared++;}
   else assert.ok(candidate.unknown.length||candidate.violations.length);
   console.log('R04_H_NATIVE '+JSON.stringify({lines:count,variable:i,baseline:study.baseline.metrics.nozzleForce,candidate:candidate.metrics.nozzleForce,status:candidate.status,identity:candidate.nozzleStudy?.comparisonBasis??'UNCHANGED'}));
  }
  assert.ok(compared>0,'At least one comparable actual nozzle variant per network');assert.equal(JSON.stringify(p),before);
 }
});
test('R04-H changed nozzle datum or case population cannot masquerade as improvement',()=>{
 const row={status:'WITHIN_SCREEN',metrics:{force:12,nozzle:0.5,nozzleForce:10,nozzleMoment:20},nozzleStudy:{identities:['B'],force:{value:10}}};
 const r=reconcileNozzleComparison({nozzleStudy:{identities:['A']}},row);assert.equal(r.status,'UNASSESSED');assert.equal(r.metrics.nozzleForce,null);assert.equal(r.metrics.force,12);assert.equal(r.nozzleStudy.force.value,10);
 assert.equal(reconcileNozzleComparison({nozzleStudy:{identities:['B']}},row),row);
});

import {governingReference} from '../pipetools/js/common/designComparisonExport.js';
import {nozzleWitness,diagnoseDesign} from '../pipetools/js/common/designDiagnosis.js';
test('R04-K actual coupled stiffness candidate exports and retains signed target provenance',()=>{
 const p=rackFixtureD02(),l=p.lines[0],n=l.physicalRoute.geometry.nodes.find(n=>n.meta?.rackGroup==='BENT-2')??l.physicalRoute.geometry.nodes[0];
 p.globalSettings.rackCouplingJson=JSON.stringify([{groupId:'BENT-2',axis:'z',stiffnessNPerMm:10000}]);
 p.globalSettings.rackNozzlesJson=JSON.stringify([{id:'N',lineId:l.id,nodeId:n.id,pointMm:[n.x,n.y,n.z],orientation:{radial:[1,0,0],longitudinal:[0,0,1]},allowables:{F_r:1e6,F_l:1e6,F_c:1e6,M_r:1e9,M_l:1e9,M_c:1e9},allowableSource:'Explicit analytical fixture',interactionMethod:'max'}]);
 const plan=prepareRackStudy(p,{stiffnessScales:'1,2',objective:'nozzleForce',nozzleLine:l.id,nozzleId:'N',nozzleCase:'BASE',paretoAxes:['nozzleForce','nozzleMoment','nozzle']}),r=solveRackStudy(p,{},plan);
 assert.equal(r.rows.length,2);const row=r.rows.find(x=>x.patch.scale===2);assert.ok(row.nozzleStudy.force);const witness=nozzleWitness(row),ref=governingReference(row,'nozzleForce');assert.deepEqual(ref.force,witness.force.forceN);assert.deepEqual(ref.moment,witness.force.momentNmm);
 const record=comparisonRecord(r,{kind:'rack',sourceRevision:designRevision('rack',p),units:{nozzleForce:'N',nozzleMoment:'Nmm',nozzle:'ratio'},plan}),csv=[...comparisonCsvRows(record)];assert.equal(csv.length,7);assert.ok(csv[0].includes('Moment datum XYZ mm'));assert.ok(csv.some(s=>s.includes('Explicit analytical fixture')));assert.deepEqual(witness.identities,row.nozzleStudy.identities);
});
test('R04-L source correction distinguishes missing code and vendor authority',()=>{
 const issues=diagnoseDesign({codeCoverage:{requested:2,available:1},assessment:{id:'M',lineId:'L',caseId:'HOT'},nozzle:{complete:false,coverage:{expected:1},knownGoverning:{id:'N',lineId:'L',caseId:'HOT'}}});
 assert.deepEqual(issues.map(i=>[i.kind,i.sourceKind,i.id]),[['SOURCE_INCOMPLETE','CODE','M'],['SOURCE_INCOMPLETE','NOZZLE','N']]);
});

test('R04-K governing force and vendor ratio retain their separate actual sources',()=>{
 const w=(id,f,ratio,source)=>({id,lineId:'L',combinationId:'BASE',status:'CALCULATED',allowableSource:source,wrenchComplete:true,vendor:{ratio,missing:[]},wrench:{forceN:[f,0,0],momentNmm:[0,0,0],pointMm:[0,0,0]}});
 const s=nozzleStudyMetrics([w('A',100,.2,'Force source'),w('B',10,.9,'Vendor source')]),row={nozzleStudy:s};assert.equal(governingReference(row,'nozzleForce').source,'Force source');assert.equal(governingReference(row,'nozzle').source,'Vendor source');assert.equal(governingReference(row,'nozzleForce').id,'A');
});

import {constraintReview,renderConstraintReview} from '../pipetools/js/common/designConstraintReview.js';
import {guidedOwnerTarget,renderGuidedStudy} from '../pipetools/js/common/guidedStudy.js';
test('R04-N C1 actual coupled candidate retains entered movement constraint',()=>{const p=rackFixtureD02();p.globalSettings.rackCouplingJson=JSON.stringify([{groupId:'BENT-2',axis:'z',stiffnessNPerMm:10000}]);const s=solveRackStudy(p,{},prepareRackStudy(p,{objective:'movement',stiffnessScales:'1,2',maxMovement:'0'}));for(const r of s.rows){const c=r.constraintReview.checks.find(c=>c.key==='movement');assert.equal(c.value,r.metrics.movement);near(c.margin,-r.metrics.movement);assert.equal(c.state,r.metrics.movement>0?'EXCEEDS':'WITHIN');assert.deepEqual(r.constraintReview.violations,r.violations);}});
test('R04-N C2 recorded vendor exceedance visible without entered limit',()=>{const r=constraintReview({status:'WITHIN_SCREEN',decision:{nozzle:{governing:{id:'N',ratio:1.3,source:'Vendor A'},complete:true}}});assert.equal(r.status,'RECORDED_EXCEEDANCE');assert.equal(r.checks[0].authority,'Vendor A');near(r.checks[0].margin,-.3);});
test('R04-N C3 unknown data not within',()=>{const r=constraintReview({status:'UNASSESSED',metrics:{nozzleForce:null},decision:{codeCoverage:{requested:2,available:1}}},{nozzleForce:10});assert.equal(r.status,'INCOMPLETE');assert.equal(r.checks[0].state,'UNKNOWN');assert.equal(r.checks[0].margin,null);assert.ok(r.unknown.length);});
test('R04-N G1 clearance and force opposite inequalities',()=>{const r=constraintReview({status:'EXCEEDS',metrics:{clearance:20,force:20}},{clearance:30,force:30});assert.deepEqual(r.checks.map(c=>c.margin),[-10,10]);assert.deepEqual(r.checks.map(c=>c.state),['EXCEEDS','WITHIN']);});
test('R04-N G2 escaped constraint text with baseline',()=>{const a=constraintReview({status:'WITHIN_SCREEN',metrics:{force:7}},{force:9}),b=constraintReview({status:'EXCEEDS',metrics:{force:12},violations:['<owner>']},{force:9}),h=renderConstraintReview(b,a,{force:'N'});assert.ok(h.includes('&lt;owner&gt;'));assert.ok(h.includes('Baseline'));assert.ok(h.includes('RECORDED EXCEEDANCE'));});
test('R04-O C1 missing case and line never substituted',()=>assert.deepEqual(guidedOwnerTarget({kind:'STRESS_EXCEEDS',lineId:'MISSING',caseId:'OLD'},[{id:'L'}],['BASE']),{lineId:null,caseId:null,nozzle:false}));
test('R04-O C2 exact nozzle owner, combination not mistaken for physical case',()=>assert.deepEqual(guidedOwnerTarget({kind:'SOURCE_INCOMPLETE',sourceKind:'NOZZLE',lineId:'L',caseId:'COMBO'},[{id:'L'}],['BASE']),{lineId:'L',caseId:null,nozzle:true}));
test('R04-O C3 physical route cannot be silently edited as schematic',()=>assert.throws(()=>guidedStudyDraft('rack',{}, {kind:'STRESS_EXCEEDS'},{field:'heights',alternatives:'12',lineId:'L'},[{id:'L',physicalRoute:{}}]),/schematic/));
test('R04-O G1 six categories retain actual named case and line',()=>{for(const kind of ['STRESS_EXCEEDS','SUPPORT_REACTION','CLEARANCE_SHORTFALL','SHARED_MOVEMENT','NOZZLE_EXCEEDS','SOURCE_INCOMPLETE']){const t=guidedOwnerTarget({kind,lineId:'L',caseId:'HOT'},[{id:'L'}],['BASE','HOT']);assert.equal(t.caseId,'HOT');assert.equal(t.lineId,'L');}});
test('R04-O G2 actual solved rack renders governing owner action',()=>{const p=rackFixtureD02(),r=solveRackStudy(p,{},prepareRackStudy(p,{})),h=renderGuidedStudy('rack',r.baseline,p.lines);assert.ok(h.includes('data-guided-source'));assert.ok(h.includes('data-guided-execute'));});
