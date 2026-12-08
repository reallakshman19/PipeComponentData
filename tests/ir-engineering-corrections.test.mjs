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
  const r=solveLoop(state);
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
