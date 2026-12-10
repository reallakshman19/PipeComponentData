import test from 'node:test';
import assert from 'node:assert/strict';
import { solveContinuousSpanKernel } from '../src/engine/screening/continuousSpan.js';
import { resolveCatalogPipe } from '../src/engine/props/catalogBridge.js';
import { calculatePipeSpan } from '../pipetools/js/pipeSpan/calculate.js';
import { toPipeSpanHandoff, toBundleHandoff } from '../pipetools/js/handoff/pipeHandoff.js';
import { createInitialBundleState, hydrateBundleFromHandoff, toggleBundleUnits } from '../pipetools/js/bundle/bundleState.js';
import { convertOut, solveLoop } from '../pipetools/js/bundle/bundleMath.js';
const near = (a,b,t=1e-6) => assert.ok(Math.abs(a-b)<=t, `${a} != ${b}`);
const supports = [0,10000,20000].map((chainageMm,i)=>({siteId:String(i),chainageMm,twoWay:true}));
test('asymmetric point load satisfies independent three-moment compatibility',()=>{
  const r=solveContinuousSpanKernel({supports,loads:[{chainageMm:2000,forceN:1000}]});
  // For two equal spans, M_B=-P*a*(L^2-a^2)/(4*L^2).
  for (const [i,v] of [752,296,-48].entries()) near(r.reactionsBySiteId[i],v);
});
test('end support point load is retained',()=>{
  const r=solveContinuousSpanKernel({supports:supports.slice(0,2),loads:[{chainageMm:10000,forceN:1000}]});
  near(r.reactionsBySiteId[0],0); near(r.reactionsBySiteId[1],1000);
});
test('two-span continuous and fixed spans are different',()=>{
  const r=calculatePipeSpan({nps:2,schedule:'Sch 40',service:'WATER',insulation:'INSULATED'});
  near(r.governingSpanM,5.418,0.001);
  near(r.fixedStressM,6.636,0.001);
  near(r.continuousDeflectionM,5.723,0.001);
});
test('schedule identity remains distinct for NPS 12',()=>{
  const pipeRows=[{id:'std',nps:'12',schedule:'STD',odMm:323.8,wallMm:9.53},{id:'40',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31}];
  near(resolveCatalogPipe(12,'40',{pipeRows}).wallMm,10.31);
  near(resolveCatalogPipe(12,'STD',{pipeRows}).wallMm,9.53);
});
test('selected DB dimensions survive both calculator handoffs',()=>{
  const row={id:'test',componentType:'PIPE',nps:'8',schedule:'40',odMm:219.1,wallMm:8.5};
  const h=toPipeSpanHandoff(row);
  near(calculatePipeSpan(h.spanPatch).row.thicknessMm,8.5);
  const b=toBundleHandoff(row);
  assert.equal(b.ok,true);
  const s=hydrateBundleFromHandoff(createInitialBundleState({bundleUnits:'SI'}),b);
  near(solveLoop(s).wallDisplay,8.5);
});
test('SI mass per length conversion',()=>near(convertOut(100,'weight',true),148.816394357));

test('physical beam: simply supported UDL has exact interior deflection',()=>{
  const r=solveContinuousSpanKernel({supports:supports.slice(0,2),EI_Nmm2:2e12,loads:[{startMm:0,endMm:10000,forceN:10000}]});
  assert.equal(r.status,'CALCULATED');
  near(r.reactionsBySiteId[0],5000); near(r.reactionsBySiteId[1],5000);
  near(r.maxDisplacement.displacementMm,-5*10000**4/(384*2e12),1e-5);
  near(Math.abs(r.maxMoment.momentNmm),10000**2/8,1e-4);
});
test('physical beam: variable EI asymmetric continuous compatibility',()=>{
  const r=solveContinuousSpanKernel({supports,sections:[{startMm:0,endMm:10000,EI_Nmm2:2e12},{startMm:10000,endMm:20000,EI_Nmm2:1e12}],loads:[{chainageMm:2000,forceN:1000}]});
  assert.equal(r.status,'CALCULATED');
  for(const [i,v] of [768,264,-32].entries())near(r.reactionsBySiteId[i],v,1e-5);
});
test('physical beam: unilateral overhang contact, gap and equilibrium',()=>{
  const r=solveContinuousSpanKernel({EI_Nmm2:1e12,supports:[{siteId:'S1',chainageMm:0,twoWay:true},{siteId:'S2',chainageMm:12000},{siteId:'S3',chainageMm:14000}],loads:[{startMm:0,endMm:22000,forceN:22000}]});
  assert.equal(r.status,'CALCULATED');assert.deepEqual(r.releasedSiteIds,['S2']);
  near(r.reactionsBySiteId.S1,4714.285714,1e-5);
  near(r.reactionsBySiteId.S3,17285.714286,1e-5);
  assert.ok(r.supportDisplacementsMm.S2>0);
  near(r.forceResidualN,0,1e-5);near(r.unresolvedMomentNmm,0,1e-3);
});
test('physical beam: springs and settlement',()=>{
  const r=solveContinuousSpanKernel({EI_Nmm2:1e12,supports:[{siteId:'A',chainageMm:0,twoWay:true,stiffnessNPerMm:1000},{siteId:'B',chainageMm:10000,twoWay:true,stiffnessNPerMm:2000,settlementMm:-2}],loads:[{chainageMm:5000,forceN:1000}]});
  assert.equal(r.status,'CALCULATED');near(r.reactionsBySiteId.A,500);near(r.reactionsBySiteId.B,500);
  near(r.supportDisplacementsMm.A,-0.5);near(r.supportDisplacementsMm.B,-2.25);
});

import { inspectPipeGeometry } from '../src/db/pipeGeometry.js';
test('source bore is preserved and derived bore is separately calculated',()=>{
  const row={odMm:559,wallMm:12.7,idMm:559,weightKgPerM:171.55};
  const r=inspectPipeGeometry(row);
  near(r.derivedBoreMm,533.6);near(r.sourceBoreMm,559);
  assert.equal(row.idMm,559);assert.ok(r.warnings.length);
});
test('zero thermal expansion and hot modulus are physically meaningful',()=>{
  const state=createInitialBundleState({bundleUnits:'SI'});
  const physical=solveLoop(state);assert.equal(physical.physical,true);assert.equal(physical.fhotDisplay,null);near(physical.utilization,physical.governingStressDisplay/state.loop.stress);
  const r=solveLoop({...state,loop:{...state.loop,model:'LEGACY_WORKBOOK'}});
  assert.equal(r.valid,true);
  near(r.fhotDisplay/r.fxDisplay,r.hotModulusDisplay/r.ecDisplay);
  near(r.utilization,Math.max(Math.abs(r.saDisplay),Math.abs(r.sbDisplay))/state.loop.stress,1e-5);
  const zero=solveLoop({...state,loop:{...state.loop,temp:state.globals.ambientTemp}});
  assert.equal(zero.valid,true);near(zero.fxDisplay,0);near(zero.governingStressDisplay,0);
});
test('units round trip preserves original calculation dimensions',()=>{
  const state=createInitialBundleState({bundleUnits:'SI'});
  state.loop.s=99.12345678;
  const back=toggleBundleUnits(toggleBundleUnits(state,'Imperial'),'SI');
  near(back.loop.s,state.loop.s,1e-10);
});

test('physical cantilever: rotation restraint and tip displacement',()=>{
  const r=solveContinuousSpanKernel({EI_Nmm2:2e12,supports:[{siteId:'A',chainageMm:0,twoWay:true,fixedRotation:true}],loads:[{chainageMm:2000,forceN:1000}]});
  assert.equal(r.status,'CALCULATED');near(r.reactionsBySiteId.A,1000);
  near(r.rotationReactionsNmm.A,2000000);near(r.maxDisplacement.displacementMm,-1000*2000**3/(3*2e12));
});
test('physical beam: clearance remains open when downward travel is less than gap',()=>{
  const r=solveContinuousSpanKernel({EI_Nmm2:1e12,supports:[{siteId:'A',chainageMm:0,twoWay:true},{siteId:'B',chainageMm:5000,gapMm:100},{siteId:'C',chainageMm:10000,twoWay:true}],loads:[{chainageMm:5000,forceN:1000}]});
  assert.equal(r.status,'CALCULATED');assert.deepEqual(r.releasedSiteIds,['B']);
  near(r.reactionsBySiteId.A,500);near(r.reactionsBySiteId.B,0);near(r.reactionsBySiteId.C,500);
  near(r.supportDisplacementsMm.B,-1000*10000**3/(48*1e12));
});

import { resolveMaterialThermalProps, interpolateMaterialTable } from '../src/engine/props/materialProps.js';
import { MATERIAL_MODULUS } from '../src/engine/props/materialCurves.js';
import { solveSpatialFrameKernel } from '../src/engine/frame/solveSpatialFrame.js';
import { graphToCanonicalGeometry } from '../src/engine/adapters/graphToCanonical.js';
import { expandFittingGeometry } from '../src/engine/adapters/fittingGeometry.js';
import { solveSimplified } from '../pipetools/js/bundle/bundleMath.js';
import { resolveRackPipeProps } from '../pipetools/js/sectionDesigner/dbAdapter.js';
import { renderSimpSubView } from '../pipetools/js/bundle/bundleSubViews.js';
import { createDefaultEngine } from '../src/engine/index.js';
import { fromCsv, resolveConnectivity } from '../src/index.js';

test('shared material identities and strict table domain',()=>{
  const a=resolveMaterialThermalProps('Carbon Steel',300,70),b=resolveMaterialThermalProps('Carbon steels, C ≤ 0.3%',300,70);
  for(const p of [a,b]){near(p.E_psi,28300000);near(p.referenceE_psi,29500000);near(p.expansionInPer100ft,1.82);}assert.equal(a.modulusBasis,'FAMILY_SCREENING');assert.equal(b.modulusBasis,'REPOSITORY_TABLE_SCREENING');assert.notEqual(a.requestedMaterial,b.requestedMaterial);
  assert.equal(resolveMaterialThermalProps('unknown alloy',300,70),null);
  assert.equal(resolveMaterialThermalProps('Carbon Steel',2000,70),null);
  assert.equal(interpolateMaterialTable(MATERIAL_MODULUS,'Carbon steels, C ≤ 0.3%',-400),null);
  const override=resolveMaterialThermalProps('unknown alloy',300,70,{modulusPsi:20e6,expansionInPer100ft:1.2});
  near(override.thermalStrain,.001);
});
test('unified exact DB lookup retains schedule identity, source and detects conflicts',()=>{
  const rows=[{id:'STD',nps:'12',schedule:'STD',odMm:323.8,wallMm:9.53},{id:'SCH40',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31,source:'source.csv',weightKgPerM:79.71}];
  const r=resolveRackPipeProps(12,'40.0',{pipeRows:rows});
  near(r.wallMm,10.31);near(r.weightKgPerM,79.71);assert.equal(r.sourceId,'SCH40');assert.equal(r.source,'source.csv');
  const conflict=resolveCatalogPipe(12,'40',{pipeRows:[...rows,{...rows[1],id:'conflict',wallMm:9}]});assert.equal(conflict.dataSource,'AMBIGUOUS_SECTION');assert.equal(conflict.wallMm,null);assert.deepEqual(conflict.candidateIds,['SCH40','conflict']);
  assert.equal(resolveCatalogPipe(12,'80',{pipeRows:[{nps:'12',schedule:'80',odMm:323.8,wallMm:0}]}).dataSource,'INVALID_SECTION');
});
const thermalBar=()=>{const od=20,wall=(od-Math.sqrt(od**2-4*100/Math.PI))/2;
  return {unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'ANCHOR'}],
    segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:od,thickness:wall,meta:{modulusMPa:200000,thermalStrain:.001}}]};};
test('physical elastic energy and temperature restraint distinguish fixed and free thermal bar',()=>{
  const g=thermalBar(),settings={loadCase:'THERMAL_ONLY'};
  const fixed=solveSpatialFrameKernel(g,settings);
  near(fixed.strainEnergyNmm,10000);near(fixed.results.nodeResults.A.reaction[0],20000);near(fixed.results.elementResults.P.nominalMaxEquivalentStressMPa,200);
  const free=solveSpatialFrameKernel({...g,nodes:[g.nodes[0],{...g.nodes[1],restraint:'FREE'}]},settings);
  near(free.results.nodeResults.B.displacement[0],1);near(free.strainEnergyNmm,0);near(free.results.elementResults.P.nominalMaxEquivalentStressMPa,0);
});
test('public engine retains computed strain energy and distinct load cases',()=>{
  const g=thermalBar(),engine=createDefaultEngine();
  const thermal=engine.runSolver('spatial-frame-3d',{geometry:g,settings:{loadCase:'THERMAL_ONLY'}});
  assert.equal(thermal.status,'CALCULATED');near(thermal.strainEnergyNmm,10000);near(thermal.results.strainEnergyNmm,10000);
  const mechanical=engine.runSolver('spatial-frame-3d',{geometry:g,settings:{loadCase:'MECHANICAL_ONLY',accelerationMmS2:[0,0,0]}});
  near(mechanical.strainEnergyNmm,0);near(mechanical.results.nodeResults.A.reaction[0],0);
});
test('real AdapterGraph from CSV merges reciprocal ports without inventing an anchor',()=>{
  const raw=fromCsv('id,type,x1,y1,z1,x2,y2,z2\nP1,PIPE,0,0,0,1000,0,0\nP2,PIPE,1000,0,0,2000,0,0\n');
  const model=graphToCanonicalGeometry(resolveConnectivity(raw),{odMm:100,wallMm:5,material:'Carbon Steel'});
  assert.equal(model.nodes.length,3);assert.equal(model.segments.length,2);
  assert.ok(model.nodes.every(n=>n.restraint==='FREE'));
  assert.ok(model.nodes.some(n=>n.meta.sourceAnchorIds?.length===2));
});
test('AdapterGraph explicit host support splits the correct member and merges reciprocal endpoints',()=>{
  const graph={units:{coordinates:'MM'},components:['P1','P2'].map(id=>({id,type:'PIPE',normalized:{material:'Carbon Steel'},derived:{dimensions:{odMm:100,wallMm:5}}})),
    anchors:[{id:'a',point:[0,0,0],restraint:'ANCHOR'},{id:'b',point:[1000,0,0]},{id:'c',point:[1000,0,0]},{id:'d',point:[2000,0,0],restraint:'ANCHOR'}],
    ports:[{id:'p1',anchorId:'b',connectsTo:'p2'},{id:'p2',anchorId:'c',connectsTo:'p1'}],
    segments:[{id:'S1',componentId:'P1',startAnchorId:'a',endAnchorId:'b'},{id:'S2',componentId:'P2',startAnchorId:'c',endAnchorId:'d'}],
    supports:[{id:'SUP',restraint:{z:true},hostCandidates:[{segmentId:'S2',stationMm:500}]}]};
  const g=graphToCanonicalGeometry(graph);
  assert.equal(g.nodes.length,4);assert.equal(g.segments.length,3);assert.equal(g.sourceNodeMap.b,g.sourceNodeMap.c);
  const support=g.nodes.find(n=>n.id===g.adapterMapping.supportNodes.SUP);near(support.x,1500);assert.equal(support.meta.sketcherSupport.restraint.z,true);
  graph.ports[1].connectsTo='TERMINAL';const unresolved=graphToCanonicalGeometry(graph);assert.notEqual(unresolved.sourceNodeMap.b,unresolved.sourceNodeMap.c);
});
test('tee branch is structurally connected and source mass allocated only once',()=>{
  const graph={units:{coordinates:'MM'},components:[{id:'T',type:'TEE',normalized:{material:'Carbon Steel'},derived:{dimensions:{odMm:100,wallMm:5,branchOdMm:60,branchWallMm:3,weightKg:12}}}],
    anchors:[{id:'a',point:[0,0,0]},{id:'b',point:[200,0,0]},{id:'c',point:[100,100,0]}],
    ports:[{id:'p3',componentId:'T',anchorId:'c',role:'TEE_BRANCH_OUT',connectsTo:'TERMINAL'}],
    segments:[{id:'S',componentId:'T',type:'TEE_MAIN_RUN',startAnchorId:'a',endAnchorId:'b'}],supports:[]};
  graph.anchors[0].restraint='ANCHOR';const g=graphToCanonicalGeometry(graph,{componentOverrides:{T:{meta:{modulusMPa:200000,thermalStrain:0}}}});
  assert.equal(g.segments.length,3);assert.equal(g.nodes.length,4);
  const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0]});near(r.results.physicalOwnerResults['component:T'].dryKg,12);near(r.results.totalMassKg,12);near(g.segments.find(s=>s.meta.branch).diameter,60);
});
const arcBenchmark=()=>({unit:'mm',nodes:[{id:'A',x:1000,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:1000,z:0,restraint:'FREE',meta:{loads:{mz:1e6}}}],
  segments:[{id:'E',type:'ELBOW',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{arc:{centerMm:[0,0,0]},modulusMPa:200000,thermalStrain:0,massKg:7}}]});
test('physical arc centreline, exact mass and pure-bending convergence',()=>{
  const g=arcBenchmark(),I=Math.PI/64*(100**4-90**4),expected=1e6*1000*Math.PI/2/(200000*I);
  let previous=Infinity;
  for(const arcMaxAngleDeg of [30,10,5,2.5]){
    const r=solveSpatialFrameKernel(g,{arcMaxAngleDeg,accelerationMmS2:[0,0,0]}),actual=r.results.nodeResults.B.displacement[5],error=Math.abs(actual-expected);
    assert.ok(error<previous);previous=error;near(r.results.totalMassKg,7);near(r.results.nodeResults.A.reaction[5],-1e6,.001);
  }
  assert.ok(previous/expected<.0001);
  const ex=expandFittingGeometry(g,{arcMaxAngleDeg:10});near(ex.segments.reduce((a,s)=>a+s.meta.massLengthMm,0),1000*Math.PI/2);assert.equal(expandFittingGeometry(ex).segments.length,ex.segments.length);
});
test('tapered reducer exact metal volume and axial compliance convergence',()=>{
  const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:300,y:0,z:0,restraint:'FREE',meta:{loads:{x:100000}}}],
    segments:[{id:'R',type:'REDUCER',startNodeId:'A',endNodeId:'B',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5,modulusMPa:200000,thermalStrain:0}}]};
  const expected=100000*300*2/(200000*Math.PI*10*190),mass=Math.PI*300/12*(200**2+200*100+100**2-180**2-180*90-90**2)*7850e-9;
  // The production force-based taper integrates compliance; create real subdivisions, not ignored legacy options.
  for(const n of [1,4,8,16]){const nodes=Array.from({length:n+1},(_,i)=>({id:i===0?'A':i===n?'B':'N'+i,x:300*i/n,y:0,z:0,restraint:i===0?'ANCHOR':'FREE',...(i===n?{meta:{loads:{x:100000}}}:{})}));
    const segments=Array.from({length:n},(_,i)=>({...g.segments[0],id:'R'+i,startNodeId:nodes[i].id,endNodeId:nodes[i+1].id,diameter:200-100*i/n,thickness:10-5*i/n,meta:{...g.segments[0].meta,outletOdMm:200-100*(i+1)/n,outletWallMm:10-5*(i+1)/n}}));
    const r=solveSpatialFrameKernel({unit:'mm',nodes,segments},{accelerationMmS2:[0,0,0],densityKgM3:7850});near(r.results.nodeResults.B.displacement[0],expected);near(r.results.totalMassKg,mass);
  }
});
const thermalRoutingState=()=>({units:'SI',globals:{ambientTemp:(70-32)*5/9},simpHeader:{temp:(300-32)*5/9,nps:'8',sch:'40.0',mat:'Carbon steels, C ≤ 0.3%',sa:300,startRestraint:'ANCHOR',endRestraint:'ANCHOR'},
  simpSegments:[{id:1,axis:'X',len:10}],pipeCatalogRows:[{id:'D',nps:'8',schedule:'40',odMm:219.1,wallMm:8.5}]});
test('bundle signed-leg thermal frame distinguishes fixed and free ends and uses selected DB geometry',()=>{
  const s=thermalRoutingState(),f=solveSimplified(s),expected=28300000*.006894757293168*1.82/1200;
  assert.equal(f.valid,true);near(f.maxStressDisplay,expected);near(f.wallDisplay,8.5);near(f.actualEndDisplacement[0],0);
  const free={...s,simpHeader:{...s.simpHeader,endRestraint:'FREE'}};
  const r=solveSimplified(free);near(r.maxStressDisplay,0);near(r.actualEndDisplacement[0],10000*1.82/1200);
  const route=solveSimplified({...free,simpSegments:[{id:1,axis:'X',len:10},{id:2,axis:'Y',len:4},{id:3,axis:'-X',len:3}]});
  near(route.actualEndDisplacement[0],7000*1.82/1200);near(route.actualEndDisplacement[1],4000*1.82/1200);
  const html=renderSimpSubView(free,r);assert.match(html,/Connected Frame/);assert.match(html,/data-simp-field="endRestraint"/);assert.match(html,/Actual end displacement/);
});

import { renderNetworkEngineeringEditors, applyNetworkMemberEdits, getNetworkEngineeringEdits, renderContactResults } from '../pipetools/js/network3d/engineeringEditors.js';
const contactE=200000,contactL=1000,contactA=Math.PI*5*95,contactI=Math.PI/64*(100**4-90**4);
const axialK=contactE*contactA/contactL,lateralK=3*contactE*contactI/contactL**3;
const noGravity={accelerationMmS2:[0,0,0],contactLoadSteps:4,contactLoadPath:'PROPORTIONAL'};
const contactModel=(loads,contact,meta={},type='PIPE')=>({unit:'mm',nodes:[
  {id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE',meta:{loads,contact}}],
  segments:[{id:'P',type,startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{modulusMPa:contactE,thermalStrain:0,massKg:0,...meta}}]});
const checkedContact=(loads,contact,meta={},settings=noGravity)=>{
  const r=solveSpatialFrameKernel(contactModel(loads,contact,meta),settings);
  assert.equal(r.status,'CALCULATED');assert.equal(r.results.contactConverged,true);
  assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));
  assert.ok(r.residualMetrics.contact.normalN<1e-5&&r.residualMetrics.contact.coneN<1e-5&&r.residualMetrics.contact.penetrationMm<1e-7);
  return r;
};
test('3D unilateral bearing, lift-off and signed normal',()=>{
  const c=checkedContact({z:-1000},{normalAxis:'z'});near(c.results.contactResults.B.normalReactionN,1000);near(c.results.nodeResults.B.displacement[2],0);
  const l=checkedContact({z:1000},{normalAxis:'z'});assert.equal(l.results.contactResults.B.state,'OPEN');near(l.results.contactResults.B.normalReactionN,0);near(l.results.nodeResults.B.displacement[2],1000/lateralK);
  const inv=checkedContact({z:1000},{normalAxis:'z',normalSign:-1});near(inv.results.contactResults.B.forceN[2],-1000);
});
test('3D open and closed gaps, elastic contact energy and signed settlement',()=>{
  const open=checkedContact({z:-100},{normalAxis:'z',gapMm:.2});near(open.results.contactResults.B.separationMm,.2-100/lateralK);
  const closed=checkedContact({z:-1000},{normalAxis:'z',gapMm:.2});near(closed.results.contactResults.B.normalReactionN,1000-.2*lateralK);
  const spring=checkedContact({z:-1000},{normalAxis:'z',normalStiffnessNPerMm:500});const u=1000/(lateralK+500);
  near(spring.results.nodeResults.B.displacement[2],-u);near(spring.results.contactResults.B.normalReactionN,500*u);near(spring.results.contactSpringEnergyNmm,250*u*u);
  const settled=checkedContact({z:-1000},{normalAxis:'z',gapMm:.2,settlementMm:.1});near(settled.results.contactResults.B.normalReactionN,1000-.1*lateralK);
});
test('Coulomb sticking and sliding with exact axial compliance',()=>{
  const stick=checkedContact({x:100,z:-1000},{normalAxis:'z',frictionCoefficient:.3});assert.equal(stick.results.contactResults.B.state,'STICK');near(stick.results.contactResults.B.forceN[0],-100);near(stick.results.nodeResults.B.displacement[0],0);
  const slide=checkedContact({x:1000,z:-1000},{normalAxis:'z',frictionCoefficient:.3});assert.equal(slide.results.contactResults.B.state,'SLIDE');near(slide.results.contactResults.B.forceN[0],-300);near(slide.results.nodeResults.B.displacement[0],700/axialK);assert.ok(slide.results.contactHistory.frictionWorkEstimateNmm>0);
});
test('anisotropic biaxial sliding satisfies cone, equilibrium and antiparallel slip in dense and sparse paths',()=>{
  const loads={x:1000,y:200,z:-1000},contact={normalAxis:'z',frictionCoefficient:.3};
  const dense=checkedContact(loads,contact,{}, {...noGravity,linearSolver:'dense'});
  const sparse=checkedContact(loads,contact,{}, {...noGravity,linearSolver:'sparse'});
  for(const r of [dense,sparse]){
    const c=r.results.contactResults.B,u=r.results.nodeResults.B.displacement;
    assert.equal(c.state,'SLIDE');near(Math.hypot(c.forceN[0],c.forceN[1]),300);
    near(axialK*u[0],1000+c.forceN[0]);near(lateralK*u[1],200+c.forceN[1]);
    const slip=c.slipIncrementMm,h=Math.hypot(...slip);assert.ok(h>0);
    near(c.forceN[0],-300*slip[0]/h,1e-5);near(c.forceN[1],-300*slip[1]/h,1e-5);
  }
  dense.results.nodeResults.B.displacement.forEach((v,i)=>near(v,sparse.results.nodeResults.B.displacement[i]));
});
test('mechanical preload followed by thermal sliding preserves friction limit and actual free growth',()=>{
  const r=checkedContact({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001},{...noGravity,contactLoadPath:'MECHANICAL_THEN_THERMAL'});
  near(r.results.nodeResults.B.displacement[0],1-300/axialK);near(r.results.contactResults.B.forceN[0],-300);
  near(r.results.contactHistory.frictionWorkEstimateNmm,300*(1-300/axialK),1e-5);
  assert.ok(r.results.contactHistory.trace.some(t=>t.thermalFactor===0&&t.states.B==='STICK'));
});
test('vertical pipe opens then recontacts under contraction, and lifts under heating',()=>{
  const run=(force,strain)=>{
    const g=contactModel({z:force},{normalAxis:'z',gapMm:.1},{thermalStrain:strain});
    g.nodes[1].x=0;g.nodes[1].z=1000;
    return solveSpatialFrameKernel(g,{...noGravity,contactLoadPath:'MECHANICAL_THEN_THERMAL'});
  };
  const cold=run(1000,-.001);assert.equal(cold.status,'CALCULATED');near(cold.results.nodeResults.B.displacement[2],-.1);near(cold.results.contactResults.B.normalReactionN,.9*axialK-1000);
  assert.ok(cold.results.contactHistory.trace.some(t=>t.states.B==='OPEN'));assert.equal(cold.results.contactResults.B.state,'BEARING');
  const hot=run(-100000,.001);assert.equal(hot.status,'CALCULATED');near(hot.results.nodeResults.B.displacement[2],1-100000/axialK);near(hot.results.contactResults.B.normalReactionN,0);
  assert.ok(hot.results.contactHistory.trace.some(t=>t.states.B==='BEARING'));assert.equal(hot.results.contactResults.B.state,'OPEN');
});
test('two simultaneous sliding supports preserve axial load transfer',()=>{
  const g=contactModel({x:1000,z:-1000},{normalAxis:'z',frictionCoefficient:.3});
  g.nodes.push({id:'C',x:2000,y:0,z:0,restraint:'FREE',meta:{loads:{x:1000,z:-1000},contact:{normalAxis:'z',frictionCoefficient:.3}}});
  g.segments.push({...g.segments[0],id:'P2',startNodeId:'B',endNodeId:'C'});
  const r=solveSpatialFrameKernel(g,noGravity);assert.equal(r.status,'CALCULATED');
  near(r.results.nodeResults.B.displacement[0],1400/axialK);near(r.results.nodeResults.C.displacement[0],2100/axialK);
  near(r.results.contactResults.B.forceN[0],-300);near(r.results.contactResults.C.forceN[0],-300);
});
test('incomplete contact iteration returns only the last converged load stage, not final load results',()=>{
  const g=contactModel({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
  const r=solveSpatialFrameKernel(g,{...noGravity,contactLoadPath:'MECHANICAL_THEN_THERMAL',contactMaxIterations:1,contactMaxStepCuts:0});
  assert.equal(r.status,'PARTIAL');assert.equal(r.results.contactConverged,false);near(r.results.contactHistory.mechanicalFactor,1);near(r.results.contactHistory.thermalFactor,0);
  near(r.results.elementResults.P.strain,0);near(r.results.nodeResults.B.displacement[0],0);
});
test('directional fitting stiffness and independent nominal/intensified stresses',()=>{
  const meta={localZDirection:[0,0,1],fittingProperties:{inPlaneFlexibility:3,outOfPlaneFlexibility:2,inPlaneSif:4,outOfPlaneSif:5}};
  const y=solveSpatialFrameKernel(contactModel({y:1000},null,meta,'ELBOW'),noGravity);
  const z=solveSpatialFrameKernel(contactModel({z:1000},null,meta,'ELBOW'),noGravity);
  const nominal=1000*contactL/(contactI/50);
  near(y.results.nodeResults.B.displacement[1],3000/lateralK);near(z.results.nodeResults.B.displacement[2],2000/lateralK);
  near(y.results.elementResults.P.nominalMaxEquivalentStressMPa,nominal);near(y.results.elementResults.P.intensifiedMaxEquivalentStressMPa,4*nominal);
  near(z.results.elementResults.P.intensifiedMaxEquivalentStressMPa,5*nominal);
});
test('opt-in legacy bend factors use actual established radius and preserve nominal stress separately',()=>{
  const g=arcBenchmark();g.nodes[0].x=150;g.nodes[1].y=150;
  const h=5*150/(47.5**2),k=Math.max(1,1.65/h);
  const r=solveSpatialFrameKernel(g,{...noGravity,arcMaxAngleDeg:5,bendFlexibilityModel:'CLASSICAL_SCREENING'});
  const e=Object.values(r.results.elementResults)[0];near(e.fittingProperties.characteristicH,h);near(e.fittingProperties.inPlaneFlexibility,k);
  const expected=1e6*150*Math.PI/2/(contactE*contactI)*k;
  assert.ok(Math.abs(r.results.nodeResults.B.displacement[5]/expected-1)<.001);
  assert.equal(e.fittingProperties.basis,'LEGACY_UNPRESSURIZED_BEND_SCREENING');
});
test('finite valve stiffness, rigid end kinematics and equilibrium',()=>{
  const axial=solveSpatialFrameKernel(contactModel({x:1000},null,{componentStiffness:{EA_N:1e7,EIy_Nmm2:2e10,EIz_Nmm2:3e10,GJ_Nmm2:4e10},rigidEndOffsetsMm:[100,200]},'VALVE'),noGravity);
  near(axial.results.nodeResults.B.displacement[0],.07);near(axial.results.componentResults.P.flexibleLengthMm,700);
  const bend=solveSpatialFrameKernel(contactModel({y:1000},null,{rigidEndOffsetsMm:[100,200]},'VALVE'),noGravity);
  near(bend.results.nodeResults.B.displacement[1],1000*(900**3-200**3)/(3*contactE*contactI));
  near(bend.results.nodeResults.A.reaction[5],-1e6,1e-5);
  const invalid=contactModel({y:1000},null,{rigidEndOffsetsMm:[600,400]},'VALVE'),partial=solveSpatialFrameKernel(invalid,noGravity);assert.equal(partial.status,'PARTIAL');assert.ok(partial.warnings.some(w=>/positive flexible core/.test(w)&&/original elastic length retained/.test(w)));near(partial.results.nodeResults.B.displacement[1],1000*1000**3/(3*contactE*contactI));near(partial.results.nodeResults.A.reaction[5],-1e6,1e-5);assert.deepEqual(invalid.segments[0].meta.rigidEndOffsetsMm,[600,400]);
});
test('eccentric body mass induces correct gravity wrench and section-force jump',()=>{
  const g=contactModel({},null,{massKg:100,massCenter:{positionFraction:.4,offsetLocalMm:[0,50,0]}},'VALVE');
  const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000]});const a=r.results.nodeResults.A.reaction;
  near(r.results.totalMassKg,100);near(a[2],1000);near(a[3],50000);near(a[4],-400000);
  const sections=r.results.componentResults.P.sectionRecovery.sections.filter(s=>Math.abs(s.positionMm-400)<1e-6);
  assert.equal(sections.length,2);near(Math.abs(sections[0].shearZN-sections[1].shearZN),1000);near(Math.abs(sections[0].torsionNmm-sections[1].torsionNmm),50000);
  g.segments[0].meta.rigidEndOffsetsMm=[100,200];g.segments[0].meta.massCenter.positionFraction=.05;
  const arm=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,-10000]});near(arm.results.nodeResults.A.reaction[4],-50000);near(arm.results.nodeResults.A.reaction[3],50000);near(arm.results.nodeResults.B.displacement[2],0);
});
test('source scoped UI edits retain imported source, render editable fields and drive the actual solver',()=>{
  const g=contactModel({z:-1000},null),state={network3d:{sourceMode:'sectionLine',engineeringEdits:{'sectionLine:L1':{selectedNodeId:'B',memberOverrides:{P:{od_mm:100,wall_mm:5,fittingProperties:{inPlaneFlexibility:2}}},nodeOverrides:{B:{contact:{normalAxis:'z',frictionCoefficient:.3}}}}}},sectionDesigner:{selectedLineId:'L1'}};
  const {edits}=getNetworkEngineeringEdits(state),edited=applyNetworkMemberEdits(g,edits);
  assert.equal(g.segments[0].meta.fittingProperties,undefined);near(edited.segments[0].meta.fittingProperties.inPlaneFlexibility,2);
  assert.deepEqual(getNetworkEngineeringEdits({...state,sectionDesigner:{selectedLineId:'L2'}}).edits,{});
  const html=renderNetworkEngineeringEditors(g,edits);assert.match(html,/data-n3d-field="contact.mode"/);assert.match(html,/data-n3d-field="componentStiffness.EA_N"/);assert.match(html,/data-n3d-field="massCenter.positionFraction"/);
  const r=createDefaultEngine().runSolver('spatial-frame-3d',{geometry:edited,settings:{...noGravity,nodeOverrides:edits.nodeOverrides}});
  assert.equal(r.status,'PARTIAL');assert.ok(r.warnings.some(w=>/without a defined bend plane/.test(w)));near(r.results.contactResults.B.normalReactionN,1000);near(r.results.elementResults.P.EIz,contactE*contactI);assert.match(renderContactResults(r),/Nonlinear support contact results/);
});

import { cylinderPressureStress, pressureDesignThickness } from '../src/engine/frame/pressureStress.js';
import { solveStressProjectKernel } from '../src/engine/frame/stressProject.js';
import { solveEquipmentProjectKernel } from '../src/engine/equipment/equipmentProject.js';
import { buildStressProject, initialStressDraft, renderStressProjectPanel } from '../pipetools/js/network3d/stressProjectUI.js';
const pressureProfile={source:'Independent reference inputs',codeEdition:'B31.3-2024 comparison',hotAllowableMPa:120,coldAllowableMPa:140,stressRangeFactor:1,occasionalFactor:1.33,weldEfficiency:1,weldReduction:1,y:.4,corrosionMm:0,millTolerancePct:0};
const closedPressure={internalMPa:10,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'};
const pressureGeom=(fixed=false)=>{const g=contactModel({},null,{thermalStrain:.001});if(fixed)g.nodes[1].restraint='ANCHOR';return g;};
const projectPressure=(geometry,cases,combinations,extra={})=>solveStressProjectKernel({geometry,project:{frameSettings:{...noGravity,pressure:closedPressure},stressBasis:pressureProfile,cases,combinations,...extra}});
test('Lamé pressure stress satisfies both radial boundaries and axial closed-end equilibrium',()=>{
  const r=cylinderPressureStress({odMm:100,wallMm:5,internalMPa:10,externalMPa:0});
  near(r.inner.radialMPa,-10);near(r.outer.radialMPa,0);near(r.inner.hoopMPa,10*(50**2+45**2)/(50**2-45**2));
  near(r.outer.hoopMPa,20*45**2/(50**2-45**2));near(r.closedEndForceN,10*Math.PI*45**2);
  const equal=cylinderPressureStress({odMm:100,wallMm:5,internalMPa:5,externalMPa:5});
  near(equal.inner.hoopMPa,-5);near(equal.outer.radialMPa,-5);near(equal.closedEndAxialMPa,-5);
  assert.equal(cylinderPressureStress({odMm:100,wallMm:50,internalMPa:10}),null);
});
test('straight pipe design thickness applies corrosion and mill allowance once',()=>{
  const r=pressureDesignThickness({pressureMPa:10,odMm:100,allowableMPa:120,weldEfficiency:1,weldReduction:1,y:.4,corrosionMm:1,millTolerancePct:12.5,nominalWallMm:5});
  near(r.pressureWallMm,1000/248);near(r.requiredNominalMm,(1000/248+1)/.875);assert.equal(r.status,'EXCEEDS');
  assert.equal(pressureDesignThickness({pressureMPa:10,odMm:100,allowableMPa:120,weldEfficiency:1,weldReduction:1}),null);
  assert.equal(pressureDesignThickness({pressureMPa:100,odMm:100,allowableMPa:120,weldEfficiency:1,weldReduction:1,y:.4,nominalWallMm:25}),null);const thick=pressureDesignThickness({pressureMPa:100,odMm:100,allowableMPa:120,weldEfficiency:1,weldReduction:1,y:.4,nominalWallMm:25,corrosionMm:0,millTolerancePct:0});near(thick.requiredNominalMm,31.25);assert.equal(thick.pressureCapacityMPa,null);assert.ok(thick.warnings.some(w=>/applicability/.test(w)));
});
test('closed-end pressure extension gives correct free and restrained longitudinal stress without double-counted thrust',()=>{
  const settings={...noGravity,loadCase:'MECHANICAL_ONLY',pressure:closedPressure};
  const axial=10*45**2/(50**2-45**2),strain=.4*axial/contactE;
  const free=solveSpatialFrameKernel(pressureGeom(),settings);
  near(free.results.nodeResults.B.displacement[0],1000*strain);near(free.results.elementResults.P.sectionRecovery.governing.axialN,0);
  near(free.results.elementResults.P.pressureCombinedPeakSample.result.governing.axialMPa,axial);
  const fixed=solveSpatialFrameKernel(pressureGeom(true),settings);
  near(fixed.results.nodeResults.A.reaction[0],.4*axial*contactA);
  near(fixed.results.elementResults.P.pressureCombinedPeakSample.result.governing.axialMPa,.6*axial);
  assert.ok(fixed.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
  const thermal=solveSpatialFrameKernel(pressureGeom(true),{...settings,loadCase:'THERMAL_ONLY'});
  near(thermal.results.elementResults.P.pressureStrain,0);near(thermal.results.elementResults.P.pressure.internalMPa,0);
});
test('actual hot and sustained solutions produce signed thermal force range and pressure longitudinal contribution',()=>{
  const r=projectPressure(pressureGeom(true),[{id:'S',kind:'SUSTAINED'},{id:'O',kind:'OPERATING'}],
    [{id:'S',category:'SUSTAINED',caseId:'S'},{id:'D',category:'DISPLACEMENT',caseId:'O',referenceCaseId:'S'}]);
  const s=r.results.combinations.S.records.P,d=r.results.combinations.D.records.P;
  near(s.stressMPa,.6*10*45**2/(50**2-45**2));near(d.stressMPa,200);near(d.allowableMPa,205);near(d.ratio,200/205);
});
test('opposite bending states double the force range even when both equivalent stress maxima are equal',()=>{
  const g=pressureGeom();g.segments[0].meta.thermalStrain=0;
  const cases=[{id:'P',kind:'OPERATING',settings:{nodeOverrides:{B:{loads:{y:1000}}}}},{id:'N',kind:'OPERATING',settings:{nodeOverrides:{B:{loads:{y:-1000}}}}}];
  const r=projectPressure(g,cases,[{id:'D',category:'DISPLACEMENT',caseId:'P',referenceCaseId:'N'}]);
  const a=r.results.frames.P.results.elementResults.P,b=r.results.frames.N.results.elementResults.P;
  near(a.nominalMaxEquivalentStressMPa,b.nominalMaxEquivalentStressMPa);
  near(r.results.combinations.D.records.P.stressMPa,2000*1000/(contactI/50));
});
test('occasional load uses a combined physical state and conservative sustained plus increment envelope',()=>{
  const g=pressureGeom();
  const cases=[{id:'S',kind:'SUSTAINED'},{id:'C',kind:'OCCASIONAL',settings:{nodeOverrides:{B:{loads:{y:1000}}}}}];
  const r=projectPressure(g,cases,[{id:'OCC',category:'OCCASIONAL',caseId:'C',referenceCaseId:'S'}]);
  const o=r.results.combinations.OCC.records.P;
  near(o.sustained.stressMPa,10*45**2/(50**2-45**2));near(o.increment.stressMPa,1000*1000/(contactI/50));
  near(o.stressMPa,o.sustained.stressMPa+o.increment.stressMPa);near(o.allowableMPa,120*1.33);
  assert.equal(o.basis,'CONSERVATIVE_SUM_OF_MEMBER_MAXIMA');
});
test('fitting stress indices require explicit separate categories and source, not inherited nominal unity',()=>{
  const g=pressureGeom();g.segments[0].type='TEE';
  const cases=[{id:'S',kind:'SUSTAINED',settings:{nodeOverrides:{B:{loads:{y:1000}}}}}];
  const combos=[{id:'S',category:'SUSTAINED',caseId:'S'}];
  const missing=projectPressure(g,cases,combos).results.combinations.S.records.P;
  assert.equal(missing.status,'PARTIAL');assert.equal(missing.stressMPa,null);
  const r=projectPressure(g,cases,combos,{memberStressBasis:{P:{indices:{SUSTAINED:{axial:1,inPlane:2,outOfPlane:3,torsion:1.2,source:'Specified test factors'}}}}});
  near(r.results.combinations.S.records.P.stressMPa,10*45**2/(50**2-45**2)+2000*1000/(contactI/50));
});
test('unknown pressure, missing factors, changed pressure and incorrect case category remain explicit',()=>{
  const g=pressureGeom(true),cases=[{id:'S',kind:'SUSTAINED'},{id:'O',kind:'OPERATING',settings:{pressure:{internalMPa:20}}}];
  const r=projectPressure(g,cases,[{id:'D',category:'DISPLACEMENT',caseId:'O',referenceCaseId:'S'},{id:'BAD',category:'SUSTAINED',caseId:'O'}]);
  assert.ok(r.results.combinations.D.records.P.warnings.some(w=>w.includes('Pressure changes')));assert.equal(r.results.combinations.BAD.status,'UNDEFINED');
  const missing=projectPressure(g,[{id:'S',kind:'SUSTAINED'}],[{id:'S',category:'SUSTAINED',caseId:'S'}],{frameSettings:noGravity});
  assert.equal(missing.results.combinations.S.records.P.status,'PARTIAL');
});
test('equipment nozzle uses solved case, opposite reaction sign and actual reference-point translation',()=>{
  const g=pressureGeom();g.segments[0].meta.thermalStrain=0;
  const r=projectPressure(g,[{id:'S',kind:'SUSTAINED',settings:{nodeOverrides:{B:{loads:{z:-1000}}}}}],[{id:'S',category:'SUSTAINED',caseId:'S'}],
    {equipment:{connections:[{id:'NZ',nodeId:'A',pointMm:[0,100,0],orientation:{radial:[0,0,1],longitudinal:[1,0,0]},
      allowables:{F_r:2000,F_l:2000,F_c:2000,M_r:2e6,M_l:2e6,M_c:2e6},allowableSource:'Test source',combinations:[{id:'S',terms:[{frameCase:'S'}]}]}]}});
  const n=r.results.equipment.connections.NZ.records.S;
  near(n.local.F_r,-1000);near(n.local.M_l,100000);// Pipe-on-equipment moment = r x F = +Y for r=+X and F=-Z.
  near(n.local.M_c,1000000);near(n.vendor.ratio,.5);
  assert.equal(n.allowableSource,'Test source');
});
test('equipment does not use partial nonlinear load stage as a full physical load',()=>{
  const g=contactModel({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
  const p=solveSpatialFrameKernel(g,{...noGravity,contactLoadPath:'MECHANICAL_THEN_THERMAL',contactMaxIterations:1,contactMaxStepCuts:0});
  const r=solveEquipmentProjectKernel({geometry:g,solvedFrames:{P:p},project:{connections:[{id:'NZ',nodeId:'A',pointMm:[0,0,0],orientation:{radial:[1,0,0],longitudinal:[0,1,0]},combinations:[{id:'P',terms:[{frameCase:'P'}]}]}]}});
  assert.equal(r.results.connections.NZ.records.P.status,'UNDEFINED');
});
test('stress project UI builds executable cases and leaves absent engineering data unspecified',()=>{
  const draft=initialStressDraft();draft.enabled=true;draft.profile=pressureProfile;draft.pressure=closedPressure;
  const state={network3d:{sourceMode:'customJson',stressDrafts:{customJson:draft}}};
  const g=pressureGeom(true),p=buildStressProject(draft,noGravity);
  assert.equal(p.frameSettings.pressure.internalMPa,10);assert.equal(p.cases.length,2);
  const r=solveStressProjectKernel({geometry:g,project:p});near(r.results.combinations.EXP.records.P.stressMPa,200);
  const html=renderStressProjectPanel(state,g,noGravity);assert.match(html,/Calculate stress project/);assert.match(html,/Member-specific stress basis/);assert.match(html,/Add nozzle connection/);
  const blank=buildStressProject(initialStressDraft(),noGravity);assert.equal(blank.frameSettings.pressure,undefined);assert.equal(blank.stressBasis.hotAllowableMPa,undefined);
});

import { recoverPressureCombined } from '../src/engine/frame/pressureStress.js';
import { fromFrameMemberEnd } from '../src/engine/equipment/memberEndWrench.js';
test('pressure plus simply supported distributed bending recovers the analytical interior maximum',()=>{
  const L=1000,q=1,A=contactA,Z=contactI/50;
  const p=cylinderPressureStress({odMm:100,wallMm:5,internalMPa:10});
  const pressure={stress:p,axialMembraneMPa:p.closedEndAxialMPa};
  const peak=recoverPressureCombined({lengthMm:L,offsetMm:0,endForces:[0,q*L/2,0,0,0,0,0,q*L/2,0,0,0,0],distributedLoad:[0,-q,0],pointLoads:[]},{A,Z,nominalOD:100},pressure);
  const b=q*L*L/(8*Z)*.9,h=p.inner.hoopMPa,rad=p.inner.radialMPa;
  near(peak.positionMm,500);assert.equal(peak.result.governing.surface,'INNER');
  near(peak.result.governing.vonMisesMPa,Math.sqrt(b*b+.75*(h-rad)**2));
});
test('physical nozzle member-end extraction preserves signed local/global force and moment',()=>{
  const g=pressureGeom();g.nodes[1].meta.loads={z:-1000};
  const r=solveSpatialFrameKernel(g,{...noGravity,loadCase:'MECHANICAL_ONLY'});
  const w=fromFrameMemberEnd(r,g,'P','START');
  near(w.forceN[2],-1000);near(w.momentNmm[1],1e6);assert.deepEqual(w.pointMm,[0,0,0]);
  const g2=arcBenchmark(),f=solveSpatialFrameKernel(g2,{...noGravity,arcMaxAngleDeg:5});
  const arc=fromFrameMemberEnd(f,g2,'E','START');near(arc.momentNmm[2],1e6,.001);
});
test('multiple case nodal terms retain base loads and honor explicit add/replace order',()=>{
  const g=pressureGeom();g.nodes[1].meta.loads={x:200,y:100};
  const settings={...noGravity,loadCase:'MECHANICAL_ONLY',nodeLoadTerms:[
    {nodeId:'B',dof:'y',value:400,mode:'ADD'},{nodeId:'B',dof:'y',value:-100,mode:'REPLACE'},
    {nodeId:'B',dof:'y',value:600,mode:'ADD'},{nodeId:'B',dof:'x',value:300,mode:'ADD'}]};
  const r=solveSpatialFrameKernel(g,settings);near(r.results.nodeResults.A.reaction[0],-500);near(r.results.nodeResults.A.reaction[1],-500);
  near(r.results.nodeResults.A.reaction[5],-500000);
  const partial=solveSpatialFrameKernel(g,{...settings,nodeLoadTerms:[...settings.nodeLoadTerms,{nodeId:'missing',dof:'x',value:1}]});assert.equal(partial.status,'PARTIAL');assert.equal(partial.results.unappliedNodeLoadTerms[0].reason,'target not found');near(partial.results.nodeResults.A.reaction[0],-500);near(partial.results.nodeResults.A.reaction[5],-500000);
});

import {createEngineeringProject,readEngineeringProject,reviseEngineeringProject,editProjectGeometry,inspectEngineeringProject} from '../src/engine/project/engineeringProject.js';
import {projectStatePatch,reconcileProjectPatch} from '../pipetools/js/network3d/projectStore.js';
import {renderProjectPanel} from '../pipetools/js/network3d/projectUI.js';
const cyclicStages=[{id:'pre',m:1,t:0,steps:4},{id:'hot',m:1,t:1,steps:4},{id:'cool',m:1,t:0,steps:4},{id:'reverse',m:1,t:-1,steps:4},{id:'return',m:1,t:0,steps:4}];
test('sequential heating cooling and reversed thermal history retains signed friction memory',()=>{
  const g=contactModel({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
  const r=solveSpatialFrameKernel(g,{...noGravity,contactLoadStages:cyclicStages});
  const h=r.results.contactHistory.checkpoints,d=300/axialK;
  assert.equal(h.length,5);assert.equal(r.status,'CALCULATED');
  for(const [i,u,f] of [[0,0,0],[1,1-d,-300],[2,d,300],[3,-1+d,300],[4,-d,-300]]){
    near(h[i].displacement[6],u);near(h[i].reaction[6],f);
    if(i)assert.ok(h[i].frictionWorkEstimateNmm>=h[i-1].frictionWorkEstimateNmm);
  }
  near(r.results.nodeResults.B.displacement[0],-d);near(r.results.elementResults.P.strain,0);
});
test('inclined support basis restores global reaction and preserves dense sparse parity',()=>{
  const a=1000/Math.sqrt(2),g=contactModel({y:-a,z:-a},{normalVector:[0,1,1]});
  for(const linearSolver of ['dense','sparse']){
    const r=solveSpatialFrameKernel(g,{...noGravity,linearSolver});
    assert.equal(r.status,'CALCULATED');const c=r.results.contactResults.B;
    near(c.normalReactionN,1000);near(c.forceN[1],a);near(c.forceN[2],a);
    near(r.results.nodeResults.B.displacement[1],0);near(r.results.nodeResults.B.displacement[2],0);
    assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
    near(c.normalVector[1],1/Math.sqrt(2));near(c.normalVector[2],1/Math.sqrt(2));
  }
  g.nodes[1].meta.loads={y:a,z:a};const lift=solveSpatialFrameKernel(g,noGravity);
  assert.equal(lift.results.contactResults.B.state,'OPEN');near(lift.results.nodeResults.B.displacement[1],a/lateralK);
});
test('operating tangent redistribution retains lift-off state rather than cold bearing',()=>{
  const g=contactModel({z:-100000},{normalAxis:'z',gapMm:.1},{thermalStrain:.001});
  g.nodes[1].x=0;g.nodes[1].z=1000;
  const p={frameSettings:noGravity,cases:[{id:'S0',kind:'SUSTAINED'},{id:'S1',kind:'SUSTAINED',operatingReferenceCaseId:'O'},{id:'O',kind:'OPERATING'}],combinations:[]};
  const r=solveStressProjectKernel({geometry:g,project:p}),f=r.results.frames;
  assert.equal(f.O.results.contactResults.B.state,'OPEN');
  assert.equal(f.S0.results.contactResults.B.state,'BEARING');
  assert.equal(f.S1.results.sustainedBasis.method,'FROZEN_OPERATING_TANGENT');
  near(f.S1.results.nodeResults.B.displacement[2],-100000/axialK);
  near(f.S1.results.contactResults.B.normalReactionN,0);
});
test('stress project history checkpoint cases retain distinct residual loads with same thermal factor',()=>{
  const g=contactModel({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
  const r=solveStressProjectKernel({geometry:g,project:{frameSettings:noGravity,stressBasis:pressureProfile,loadHistory:cyclicStages,
    cases:[{id:'C',kind:'HISTORY',stageId:'cool'},{id:'R',kind:'HISTORY',stageId:'return'}],combinations:[{id:'RANGE',category:'DISPLACEMENT',caseId:'C',referenceCaseId:'R'}]}});
  near(r.results.frames.C.results.nodeResults.B.displacement[0],300/axialK);
  near(r.results.frames.R.results.nodeResults.B.displacement[0],-300/axialK);
  near(r.results.combinations.RANGE.records.P.stressMPa,600/contactA);
});
test('portable project roundtrip preserves edits history source and invalid engineering data without mutating original',()=>{
  const g=pressureGeom(),draft=initialStressDraft();draft.loadHistory=cyclicStages;
  const p=createEngineeringProject({id:'P1',name:'Reference',geometry:g,settings:{solverId:'spatial-frame-3d'},edits:{nodeOverrides:{B:{contact:{normalVector:[0,1,1]}}}},stressDraft:draft,source:{mode:'import'}});
  assert.deepEqual(readEngineeringProject(JSON.stringify(p)),p);
  const q=editProjectGeometry(p,{kind:'ADD_NODE'});
  assert.equal(q.revision,1);assert.equal(p.geometry.nodes.length,2);assert.equal(q.geometry.nodes.length,3);
  assert.ok(inspectEngineeringProject(q).some(d=>d.code==='NODE_POSITION'));
  const removed=editProjectGeometry(q,{kind:'REMOVE_NODE',id:'B'});
  assert.ok(inspectEngineeringProject(removed).some(d=>d.code==='MEMBER_TOPOLOGY'));
  assert.deepEqual(readEngineeringProject(JSON.stringify(removed)),removed);
  const partial=solveSpatialFrameKernel(q.geometry,noGravity);assert.equal(partial.status,'PARTIAL');assert.equal(partial.results.omittedGeometry.nodeIds.length,1);assert.ok(partial.warnings.some(w=>/finite coordinates/.test(w)));assert.equal(q.geometry.nodes.length,3);
});
test('project storage failure preserves in-memory inputs and subsequent save roundtrip',()=>{
  const p=createEngineeringProject({id:'P1',geometry:pressureGeom(),stressDraft:initialStressDraft()});
  const prev={sourceMode:'sectionLine',engineeringEdits:{'sectionLine:L1':{selectedNodeId:'A'}}},patch=projectStatePatch(p);
  const failed=reconcileProjectPatch(prev,patch,{setItem(){throw Error('quota');}});
  assert.match(failed.projectStorageWarning,/quota/);assert.equal(failed.project.id,'P1');
  assert.equal(failed.engineeringEdits['sectionLine:L1'].selectedNodeId,'A');
  let raw;const next=reconcileProjectPatch(failed,{project:reviseEngineeringProject(failed.project,{name:'Revised'})},{setItem(k,v){raw=v;}});
  assert.equal(next.projectStorageWarning,null);assert.equal(readEngineeringProject(raw).name,'Revised');
  const html=renderProjectPanel({network3d:next},next.project.geometry);
  assert.match(html,/Export project file/);assert.match(html,/Add node/);assert.match(html,/Add member/);
});

test('optional common reference modulus reanalysis retains physical load states and uses explicit comparison source',()=>{
  const g=pressureGeom(true);
  const r=projectPressure(g,[{id:'S',kind:'SUSTAINED'},{id:'O',kind:'OPERATING'}],
    [{id:'D',category:'DISPLACEMENT',caseId:'O',referenceCaseId:'S',referenceModulusMPa:180000,referenceModulusSource:'Independent comparison input'}]);
  near(r.results.frames.O.results.elementResults.P.E_MPa,200000);
  near(r.results.referenceAnalyses.D.frames.O.results.elementResults.P.E_MPa,180000);
  near(r.results.combinations.D.records.P.stressMPa,180);
  assert.equal(r.results.combinations.D.records.P.referenceModulusBasis.method,'COMMON_MODULUS_REANALYSIS');
  assert.equal(r.results.combinations.D.records.P.status,'PARTIAL');
});

import {createReusableFrameSolver} from '../src/engine/frame/reusableFactor.js';
import {createCalculationRecord,stressRecordCsv} from '../pipetools/js/network3d/calculationArchive.js';
import {createNetworkStressJobActions} from '../pipetools/js/network3d/stressJobActions.js';
import {renderConstraintEditors} from '../pipetools/js/network3d/constraintEditors.js';
test('reusable dense and sparse factorizations handle changed RHS and prescribed movements',()=>{
  const K=[[2,-1,0],[-1,2,-1],[0,-1,1]],spring=[0,0,0];
  for(const sparse of [false,true]){
    const matrix=sparse?K.map(r=>new Map(r.map((v,i)=>[i,v]).filter(([,v])=>v))):K;
    const f=createReusableFrameSolver(matrix,{sparse,cacheSize:2});
    const first=f.solve([0,0,1],new Map([[0,0]]),spring);
    near(first.u[1],1);near(first.u[2],2);
    const second=f.solve([0,0,2],new Map([[0,.5]]),spring);
    near(second.u[1],2.5);near(second.u[2],4.5);
    assert.equal(f.metrics.factorizations,1);assert.equal(f.metrics.reusedFactorizations,1);
    f.solve([0,0,2],new Map([[0,0]]),[0,1,0]);assert.equal(f.metrics.factorizations,2);
  }
});
test('contact factorization reuse preserves biaxial friction solution and reduces actual factorizations',()=>{
  const g=contactModel({x:1000,y:200,z:-1000},{normalAxis:'z',frictionCoefficient:.3});
  const settings={...noGravity,linearSolver:'sparse',contactLoadSteps:12};
  const a=solveSpatialFrameKernel(g,{...settings,factorizationCacheSize:0});
  const b=solveSpatialFrameKernel(g,{...settings,factorizationCacheSize:16});
  assert.equal(a.status,'CALCULATED');assert.equal(b.status,'CALCULATED');
  a.results.nodeResults.B.displacement.forEach((v,i)=>near(v,b.results.nodeResults.B.displacement[i]));
  a.results.contactResults.B.forceN.forEach((v,i)=>near(v,b.results.contactResults.B.forceN[i]));
  assert.ok(b.results.solverStatistics.factorizations<a.results.solverStatistics.factorizations);
  assert.ok(b.results.solverStatistics.reusedFactorizations>0);
  console.log('IR R06 factorization benchmark',JSON.stringify({uncached:a.results.solverStatistics,cached:b.results.solverStatistics}));
});
test('exact rigid link transfers eccentric force and rotation without extra elastic energy',()=>{
  const g=contactModel({},null);g.nodes.push({id:'C',x:1200,y:0,z:0,restraint:'FREE',meta:{loads:{y:1000}}});g.rigidLinks=[{masterNodeId:'B',slaveNodeId:'C'}];
  const expected=1000*(1000**3/3+200*1000**2+200**2*1000)/(contactE*contactI);
  for(const linearSolver of ['dense','sparse']){
    const r=solveSpatialFrameKernel(g,{...noGravity,linearSolver});
    assert.equal(r.status,'CALCULATED');near(r.results.nodeResults.C.displacement[1],expected);
    near(r.results.nodeResults.A.reaction[1],-1000);near(r.results.nodeResults.A.reaction[5],-1200000,1e-5);
    near(r.results.rigidLinkResults[0].slaveWrench[1],-1000);near(r.results.rigidLinkResults[0].masterWrench[5],200000,1e-5);
    near(r.results.rigidLinkResults[0].kinematicResidual,0);near(r.strainEnergyNmm,.5*1000*expected);
    assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
  }
});
test('rigid link chains transfer moments to root and reject incompatible cycle',()=>{
  const g=contactModel({},null);g.nodes.push({id:'C',x:1200,y:0,z:0,restraint:'FREE'},{id:'D',x:1400,y:0,z:0,restraint:'FREE',meta:{loads:{y:1000}}});
  g.rigidLinks=[{masterNodeId:'B',slaveNodeId:'C'},{masterNodeId:'C',slaveNodeId:'D'}];
  const r=solveSpatialFrameKernel(g,noGravity);near(r.results.nodeResults.A.reaction[5],-1400000,1e-5);
  near(r.results.rigidLinkResults.find(l=>l.slaveNodeId==='C').masterWrench[5],400000,1e-5);
  g.rigidLinks.push({masterNodeId:'D',slaveNodeId:'B'});const partial=solveSpatialFrameKernel(g,noGravity);assert.equal(partial.status,'PARTIAL');assert.equal(partial.results.rigidLinkResults.length,2);near(partial.results.nodeResults.A.reaction[5],-1400000,1e-5);assert.ok(partial.warnings.some(w=>/cyclic dependency/.test(w)));assert.equal(g.rigidLinks.length,3);
});
test('opposing rigid clearance stops activate independently and orthogonal compliant stops coexist',()=>{
  const g=contactModel({y:1000,z:-1000},null);
  g.nodes[1].meta.contacts=[{id:'positive',normalAxis:'y',normalSign:-1,gapMm:.2},{id:'negative',normalAxis:'y',normalSign:1,gapMm:.2},{id:'bottom',normalAxis:'z',normalStiffnessNPerMm:500}];
  const run=()=>solveSpatialFrameKernel(g,noGravity);
  const p=run();assert.equal(p.status,'CALCULATED');near(p.results.nodeResults.B.displacement[1],.2);
  near(p.results.contactResults['B:positive'].normalReactionN,1000-.2*lateralK);assert.equal(p.results.contactResults['B:negative'].state,'OPEN');
  near(p.results.contactResults['B:bottom'].normalReactionN,500*1000/(500+lateralK));
  g.nodes[1].meta.loads.y=-1000;const n=run();near(n.results.nodeResults.B.displacement[1],-.2);assert.equal(n.results.contactResults['B:positive'].state,'OPEN');
  near(n.results.contactResults['B:negative'].normalReactionN,1000-.2*lateralK);
  assert.match(renderConstraintEditors(g,{},p),/Additional stops/);
});
test('restart checkpoint transfers friction memory through different stiffness and load vector',()=>{
  const g=contactModel({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
  const first=solveSpatialFrameKernel(g,noGravity),checkpoint=JSON.parse(JSON.stringify(first.results.restartCheckpoint));
  const continued=solveSpatialFrameKernel(g,{...noGravity,contactRestart:checkpoint,memberCaseOverrides:{P:{modulusMPa:100000,thermalStrain:0}},nodeLoadTerms:[{nodeId:'B',dof:'z',value:-1000,mode:'ADD'}]});
  assert.equal(continued.status,'CALCULATED');near(continued.results.contactResults.B.normalReactionN,2000);
  near(continued.results.contactResults.B.forceN[0],600);near(continued.results.nodeResults.B.displacement[0],600/(axialK/2));
  assert.equal(continued.results.contactHistory.path,'DISCRETE_CONTINUATION');
  const changed={...g,nodes:g.nodes.map(n=>n.id==='B'?{...n,x:1100}:n)};
  const partial=solveSpatialFrameKernel(changed,{...noGravity,contactRestart:checkpoint});assert.equal(partial.status,'PARTIAL');assert.ok(partial.warnings.some(w=>/checkpoint does not match/.test(w)));assert.notEqual(partial.results.contactHistory.path,'DISCRETE_CONTINUATION');near(partial.results.nodeResults.B.displacement[0],1.1-300/(axialK/1.1));
});
test('project operating case continuation preserves previous physical states',()=>{
  const g=contactModel({z:-1000},{normalAxis:'z',frictionCoefficient:.3},{thermalStrain:.001});
  const r=solveStressProjectKernel({geometry:g,project:{frameSettings:noGravity,cases:[{id:'HOT',kind:'OPERATING'},{id:'COLD',kind:'OPERATING',continueFromCaseId:'HOT',settings:{caseThermalStrain:0}}],combinations:[]}});
  near(r.results.frames.HOT.results.nodeResults.B.displacement[0],1-300/axialK);
  near(r.results.frames.COLD.results.nodeResults.B.displacement[0],300/axialK);
  assert.equal(r.results.frames.COLD.results.continuationBasis.previousCaseId,'HOT');
});
test('immutable calculation records retain snapshots, quote CSV and ignore stale worker results',()=>{
  const g=pressureGeom(),result={status:'PARTIAL',results:{combinations:{C:{records:{P:{sourceMemberId:'=1+1',status:'PARTIAL',stressMPa:12,warnings:['x,y']}}}}}};
  const record=createCalculationRecord({id:'R1',projectId:'P1',projectRevision:2,signature:'s',geometry:g,project:{cases:[]},result,createdAt:'2026-12-08T00:00:00Z'});
  g.nodes[0].x=99;result.status='FAILED';assert.equal(record.geometry.nodes[0].x,0);assert.equal(record.result.status,'PARTIAL');
  const csv=stressRecordCsv(record);assert.match(csv,/"12"/);assert.match(csv,/"'=1\+1"/);assert.match(csv,/"x,y"/);
  const state={network3d:{}},actions=createNetworkStressJobActions(state,()=>{}),old=actions.beginNetworkStressJob('scope','old'),latest=actions.beginNetworkStressJob('scope','new');
  actions.completeNetworkStressJob('scope',old,{signature:'old'});assert.equal(state.network3d.stressResults,undefined);
  actions.completeNetworkStressJob('scope',latest,{signature:'new'});assert.equal(state.network3d.stressResults.scope.signature,'new');
});

import {runStressCalculation,cancelStressCalculation} from '../pipetools/js/network3d/stressWorkerClient.js';
test('worker client supersedes stale calculations and cancels computation',async()=>{
  const workers=[],factory=()=>{const w={terminated:false,postMessage(m){this.message=m;},terminate(){this.terminated=true;}};workers.push(w);return w;};
  const first=runStressCalculation({}, {},factory);
  const firstCheck=assert.rejects(first,/cancelled/);
  const second=runStressCalculation({}, {},factory);
  await firstCheck;assert.equal(workers[0].terminated,true);
  workers[0].onmessage({data:{id:workers[0].message.id,result:{wrong:true}}});
  workers[1].onmessage({data:{id:workers[1].message.id,result:{status:'CALCULATED'}}});
  assert.deepEqual(await second,{status:'CALCULATED'});assert.equal(workers[1].terminated,true);
  const third=runStressCalculation({}, {},factory),thirdCheck=assert.rejects(third,/cancelled/);
  cancelStressCalculation();await thirdCheck;assert.equal(workers[2].terminated,true);
});

import {Worker as NodeWorker} from 'node:worker_threads';
test('production stress worker executes in a real separate Node worker thread', {timeout:15000},async()=>{
  const g=pressureGeom(true),project={frameSettings:noGravity,cases:[{id:'S',kind:'SUSTAINED'},{id:'O',kind:'OPERATING'}],combinations:[]};
  const url=new URL('../pipetools/js/network3d/stressWorker.js',import.meta.url).href;
  const bootstrap='const {parentPort}=require("node:worker_threads");globalThis.addEventListener=(type,listener)=>parentPort.on("message",data=>listener({data}));globalThis.postMessage=data=>parentPort.postMessage(data);import('+JSON.stringify(url)+').catch(e=>{throw e;});';
  const factory=()=>{
    const worker=new NodeWorker(bootstrap,{eval:true}),adapter={postMessage:m=>worker.postMessage(m),terminate:()=>worker.terminate()};
    worker.on('message',data=>adapter.onmessage?.({data}));
    worker.on('error',e=>adapter.onerror?.(e));
    return adapter;
  };
  try{
    const remote=await runStressCalculation(g,project,factory),local=solveStressProjectKernel({geometry:g,project});
    assert.deepEqual(JSON.parse(JSON.stringify(remote)),JSON.parse(JSON.stringify(local)));
  }finally{cancelStressCalculation();}
});
test('120-member sparse frame retains analytical axial displacement and root reaction',()=>{
  const count=120,step=100;
  const geometry={unit:'mm',nodes:Array.from({length:count+1},(_,i)=>({id:'N'+i,x:i*step,y:0,z:0,restraint:i?'FREE':'ANCHOR',...(i===count?{meta:{loads:{x:1000}}}:{})})),
    segments:Array.from({length:count},(_,i)=>({id:'P'+i,type:'PIPE',startNodeId:'N'+i,endNodeId:'N'+(i+1),diameter:100,thickness:5,meta:{massKg:0,modulusMPa:contactE,thermalStrain:0}}))};
  const start=performance.now(),r=solveSpatialFrameKernel(geometry,{...noGravity,linearSolver:'sparse'}),elapsedMs=performance.now()-start;
  assert.equal(r.status,'CALCULATED');
  near(r.results.nodeResults['N'+count].displacement[0],1000*count*step/(contactE*contactA),1e-6);
  near(r.results.nodeResults.N0.reaction[0],-1000,1e-5);
  console.log('IR R06 120-member benchmark',JSON.stringify({elapsedMs,totalDof:r.results.totalDof,tipMm:r.results.nodeResults['N'+count].displacement[0],rootN:r.results.nodeResults.N0.reaction[0],stats:r.results.solverStatistics}));
});

// IR Stage 2: independently derived pressure boundary conditions (BM-12).
test('open-ended cylinder contracts axially under internal pressure and restraint recovers tensile stress',()=>{
  const pressure={internalMPa:10,externalMPa:0,axialBasis:'OPEN_END'};
  const settings={...noGravity,loadCase:'MECHANICAL_ONLY',pressure};
  const h=10*45**2/(50**2-45**2),eps=-2*.3*h/contactE;
  const free=solveSpatialFrameKernel(pressureGeom(),settings);
  near(free.results.nodeResults.B.displacement[0],1000*eps);
  near(free.results.elementResults.P.pressureCombinedPeakSample.result.governing.axialMPa,0);
  const fixed=solveSpatialFrameKernel(pressureGeom(true),settings);
  near(fixed.results.elementResults.P.pressureCombinedPeakSample.result.governing.axialMPa,-contactE*eps);
  near(Math.abs(fixed.results.nodeResults.A.reaction[0]),-contactE*eps*contactA);
  assert.ok(fixed.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
});
test('frame-owned explicit axial pressure force reproduces closed-end free extension without duplicate membrane stress',()=>{
  const h=10*45**2/(50**2-45**2),pressure={internalMPa:10,externalMPa:0,axialBasis:'AXIAL_INCLUDED_IN_FRAME'};
  const r=solveSpatialFrameKernel(pressureGeom(),{...noGravity,loadCase:'MECHANICAL_ONLY',pressure,pressureThrusts:[{nodeId:'B',forceN:[10*Math.PI*45**2,0,0]}]});
  near(r.results.nodeResults.B.displacement[0],1000*(1-2*.3)*h/contactE);
  near(r.results.elementResults.P.pressureCombinedPeakSample.result.governing.axialMPa,h);
  assert.ok(r.results.globalEquilibrium.every(v=>Math.abs(v)<1e-6));
});
test('case-specific external pressure preserves explicit zero and does not overwrite inherited internal pressure',()=>{
  const d=initialStressDraft();d.pressure={internalMPa:10,externalMPa:2,axialBasis:'OPEN_END'};
  d.cases=[{id:'S',kind:'SUSTAINED',externalMPa:0},{id:'O',kind:'OPERATING',internalMPa:4,externalMPa:5}];
  const project=buildStressProject(d,noGravity);
  assert.deepEqual(project.cases[0].settings.pressure,{externalMPa:0});
  assert.deepEqual(project.cases[1].settings.pressure,{internalMPa:4,externalMPa:5});
  const r=solveStressProjectKernel({geometry:pressureGeom(),project:{...project,combinations:[]}});
  near(r.results.frames.S.results.elementResults.P.pressure.internalMPa,10);
  near(r.results.frames.S.results.elementResults.P.pressure.externalMPa,0);
  near(r.results.frames.O.results.elementResults.P.pressure.externalMPa,5);
});

import { readFileSync as irReadFileSync } from 'node:fs';
import { projectPipeEngineeringRow } from '../src/db/pipeGeometry.js';
import { normalizePipeSpecRow as irNormalizePipeSpecRow } from '../pipetools/js/loaders/rowNormalizer.js';
import { lookupPipeScheduleRecord as irLookupPipeScheduleRecord } from '../src/db/pipeScheduleCatalog.js';
import { normalizeStagingRow as irNormalizeStagingRow } from '../src/normalize/normalizeStagingRows.js';
test('source-backed zero-wall pipe rows remain visible but are not engineering READY',()=>{
  const raw=JSON.parse(irReadFileSync(new URL('../data/normalized/pipes.json',import.meta.url),'utf8'));
  for (const [nps,schedule] of [['22','40S'],['30','40S'],['30','80S']]) {
    const source=raw.rows.find(r=>String(r.nps)===nps&&r.schedule===schedule);
    assert.ok(source);
    const before=JSON.stringify(source);
    assert.equal(source.dataStatus,'READY');
    assert.equal(source.wallMm,0);
    for (const row of [projectPipeEngineeringRow(source),irNormalizePipeSpecRow(source),irLookupPipeScheduleRecord({rows:[source]},{nps,schedule}).row]) {
      assert.equal(row.sourceDataStatus,'READY');
      assert.equal(row.dataStatus,'PARTIAL');
      assert.equal(row.engineeringGeometry.derivedBoreMm,null);
      assert.equal(row.wallMm,0);
    }
    assert.equal(JSON.stringify(source),before);
  }
  const source=raw.rows.find(r=>String(r.nps)==='22'&&r.schedule==='80S');
  const row=projectPipeEngineeringRow(source);
  assert.equal(row.dataStatus,'PARTIAL'); assert.equal(row.idMm,559);
  near(row.engineeringGeometry.derivedBoreMm,533.6);
  const good=raw.rows.find(r=>String(r.nps)==='12'&&r.schedule==='40');
  assert.equal(projectPipeEngineeringRow(good).dataStatus,'READY');
});
test('staging normalization does not derive a bore from zero wall',()=>{
  const row=irNormalizeStagingRow({sourceId:'synthetic-zero-wall',sourceRowNumber:1,inferred:{family:'PIPE'},raw:{od:'559',wall:'0',nps:'22',schedule:'40S',weight:'0'}});
  assert.equal(row.dimensions.wallMm.value,0);
  assert.equal(row.dimensions.idMm.value,null);
});
