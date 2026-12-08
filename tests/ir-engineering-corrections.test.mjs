import test from 'node:test';
import assert from 'node:assert/strict';
import { solveContinuousSpanKernel } from '../src/engine/screening/continuousSpan.js';
import { resolveCatalogPipe } from '../src/engine/props/catalogBridge.js';
import { calculatePipeSpan } from '../pipetools/js/pipeSpan/calculate.js';
import { toPipeSpanHandoff, toBundleHandoff } from '../pipetools/js/handoff/pipeHandoff.js';
import { createInitialBundleState, hydrateBundleFromHandoff } from '../pipetools/js/bundle/bundleState.js';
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
