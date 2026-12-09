import test from 'node:test';
import assert from 'node:assert/strict';
import {calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';
import {buildContinuousSpanModel} from '../pipetools/js/pipeSpan/continuousModel.js';
import {recoverSectionStress,recoverSupportBearing,componentMassOptions} from '../pipetools/js/pipeSpan/variableSections.js';
import {solvePhysicalBeam} from '../src/engine/screening/physicalBeam.js';
import {buildPhysicalPlot,renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
const close=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const base=calculatePipeSpan({customRow:{nps:8,schedule:'CUSTOM',odMm:200,thicknessMm:10,insulationMm:0},service:'WATER',insulation:'BARE'});
const gravity=(D,t,rho=7850,fluid=1000)=>9.81*Math.PI/4*(rho*(D**2-(D-2*t)**2)+fluid*(D-2*t)**2)/1e6;
const I=(D,t)=>Math.PI/64*(D**4-(D-2*t)**4);
const w1=gravity(200,10),w2=gravity(100,5);
const run=(patch={},assets={})=>{const m=buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0,...patch},base,assets);assert.ok(m.solverInput,m.warnings.join(';'));const b=solvePhysicalBeam(m.solverInput);assert.equal(b.status,'CALCULATED');close(b.forceResidualN,0,1e-5);close(b.unresolvedMomentNmm,0,1e-3);return {m,b};};
const step={startM:3,endM:6,odMm:100,wallMm:5};
test('base geometry exactly partitions complete declared length including overhang',()=>{
  const {m}=run({continuousSpansCsv:'2,3',overhangM:1});
  assert.deepEqual(m.sections.map(s=>[s.startMm,s.endMm]),[[0,2000],[2000,5000],[5000,6000]]);
  close(m.sections.reduce((x,s)=>x+s.forceN,0),6*w1);
});
test('stepped diameters: independent reactions and moment continuity, section-local stress discontinuity',()=>{
  const {m,b}=run({sectionOverrides:[step]});
  const R2=(w1*3*1.5+w2*3*4.5)/6,R1=3*(w1+w2)-R2;
  close(b.reactionsBySiteId['S1 (Anchor)'],R1);close(b.reactionsBySiteId.S2,R2);
  close(m.sections[1].EI_Nmm2,210000*I(100,5));close(m.sections[1].weightNPerM,w2);
  const stress=recoverSectionStress(m,b).stations.filter(s=>s.chainageMm===3000);
  assert.equal(stress.length,2);close(stress[0].momentNmm,stress[1].momentNmm);close(stress[1].stressMPa/stress[0].stressMPa,8);
  const p=buildPhysicalPlot(m,b);close(p.members[1][0].stressMPa/p.members[0].at(-1).stressMPa,8);
});
test('variable E only: symmetric virtual-work midspan deflection equals weighted compliance',()=>{
  const {m,b}=run({sectionOverrides:[{startM:3,endM:6,youngsModulusNmm2:105000}]});
  const p=buildPhysicalPlot(m,b),mid=p.members[0].at(-1);
  const uniform=-5*(w1/1000)*6000**4/(384*210000*I(200,10));
  close(mid.displacementMm,1.5*uniform);close(m.sections[0].sectionModulusMm3,m.sections[1].sectionModulusMm3);
});
test('local corrosion and density independently own structural and nominal gravity properties',()=>{
  const {m}=run({sectionOverrides:[{startM:2,endM:4,corrosionMm:1,millTolerancePct:10,steelDensityGcm3:8}]});
  const s=m.sections[1];close(s.effectiveWallMm,8);close(s.EI_Nmm2,210000*I(200,8));close(s.weightNPerM,gravity(200,10,8000));
});
test('variable exact DB section uses actual schedule and rejects conflicting identity',()=>{
  const p={sectionOverrides:[{startM:2,endM:4,geometrySource:'DB',nps:12,schedule:'40'}]};
  const assets={pipeRows:[{id:'p40',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31}]};
  const {m}=run(p,assets);close(m.sections[1].wallMm,10.31);assert.equal(m.sections[1].sourceId,'p40');
  for(const rows of [[],[...assets.pipeRows,{id:'conflict',nps:'12',schedule:'40',odMm:323.8,wallMm:9.53}]])assert.equal(buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0,...p},base,{pipeRows:rows}).solverInput,null);
});
test('linear concentric reducer mass and deflection match independent frustum and curvature references at every mesh',()=>{
  const frustum=(a,b,L)=>Math.PI*L*(a*a+a*b+b*b)/12;
  const expected=9.81*(7850*(frustum(.2,.1,6)-frustum(.18,.09,6))+1000*frustum(.18,.09,6));
  // Closed-form force equilibrium, then independent composite Simpson integration
  // of M(x)/EI(x). No calls to production element integration or recovery.
  const L=6000,h=-.5,q=w1/1000,E=210000;
  const R1=q*L*(.5+h/3+h*h/12),R2=q*L*(.5+2*h/3+h*h/4);
  const curvature=x=>{const D=200*(1+h*x/L),M=R1*x-q*(x*x/2+h*x**3/(3*L)+h*h*x**4/(12*L*L));return M/(E*I(D,D/20));};
  function simpson(f,b,n){let sum=f(0)+f(b);for(let i=1;i<n;i++)sum+=(i%2?4:2)*f(i*b/n);return sum*b/(3*n);}
  function reference(n){
    const slope=-simpson(x=>(L-x)*curvature(x),L,n)/L;
    let a=0,b=L;for(let i=0;i<45;i++){const m=(a+b)/2;if(slope+simpson(curvature,m,n)<0)a=m;else b=m;}
    const x=(a+b)/2;return {x,v:slope*x+simpson(t=>(x-t)*curvature(t),x,n)};
  }
  const coarse=reference(4096),fine=reference(8192);close(coarse.v,fine.v,1e-10);close(coarse.x,fine.x,1e-9);
  const values=[];
  for(const divisions of [1,4,8,16,32]){
    const {m,b}=run({sectionOverrides:[{kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:100,endWallMm:5,divisions}]});
    close(m.sections.reduce((x,s)=>x+s.forceN,0),expected);close(b.reactionsBySiteId['S1 (Anchor)'],R1);close(b.reactionsBySiteId.S2,R2);
    close(b.maxDisplacement.displacementMm,fine.v,1e-7);close(b.maxDisplacement.chainageMm,fine.x,1e-7);
    values.push({divisions,deflectionMm:b.maxDisplacement.displacementMm,stationMm:b.maxDisplacement.chainageMm});assert.equal(m.sections.length,divisions);
  }
  console.log('REDUCER_REFERENCE_PROOF '+JSON.stringify({reference:fine,values,R1,R2}));
});
test('invalid and overlapping section intervals retain input, never silently choose one',()=>{
  for(const records of [[{...step,startM:7}],[step,{startM:4,endM:5}],[{kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:100,endWallMm:60}],[{startM:0,endM:1,wallMm:0}]]){
    const m=buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0,sectionOverrides:records},base);assert.equal(m.solverInput,null);assert.ok(m.warnings.length);
  }
});
test('independent support chainages allow left and right overhangs, preserving physical length',()=>{
  const {m,b}=run({supportPositionsCsv:'1,5'});
  assert.deepEqual(m.supports.map(s=>s.chainageMm),[1000,5000]);close(b.reactionsBySiteId['S1 (Anchor)'],3*w1);close(b.reactionsBySiteId.S2,3*w1);
  assert.equal(buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0,supportPositionsCsv:'5,1'},base).solverInput,null);
});
test('additional valve and flange masses add their actual forces at declared chainages',()=>{
  const {m,b}=run({componentLoads:[{kind:'VALVE',chainageM:2,massKg:100},{kind:'FLANGE',chainageM:5,massKg:20}]});
  const R2=3*w1+(981*2+196.2*5)/6;close(b.reactionsBySiteId.S2,R2);close(b.totalForceN,6*w1+1177.2);
  close(m.components[0].netForceN,981);
});
test('replacement component subtracts displaced gravity on both sides of diameter change',()=>{
  const {m,b}=run({sectionOverrides:[step],componentLoads:[{kind:'VALVE',chainageM:3,massKg:200,massMode:'REPLACE',lengthM:2}]});
  const removed=w1+w2;close(m.components[0].removedN,removed);close(b.totalForceN,3*(w1+w2)-removed+1962);
  const expectedR2=(w1*3*1.5+w2*3*4.5-w1*2.5-w2*3.5+1962*3)/6;
  close(b.reactionsBySiteId.S2,expectedR2);
  assert.equal(m.solverInput.loads.filter(l=>l.kind==='REMOVED_PIPE').length,2);
});
test('catalogue mass must select source-backed exact field, no ambiguous or estimated mass substitution',()=>{
  const row={id:'v',componentType:'VALVE',source:'fixture',weights:{waferKg:{value:34.09,basis:'SOURCE_VALUE'},lugKg:{value:42,basis:'SOURCE_VALUE'},guessKg:{value:50,basis:'ESTIMATED'}}};
  assert.deepEqual(componentMassOptions(row).map(x=>x.key),['weights.waferKg','weights.lugKg']);
  const rec={kind:'VALVE',chainageM:3,massSource:'DB',sourceId:'v',weightKey:'weights.waferKg'};
  const {m}=run({componentLoads:[rec]},{componentRows:[row]});close(m.components[0].massKg,34.09);
  for(const bad of [{...rec,weightKey:undefined},{...rec,weightKey:'weights.guessKg'},{...rec,massMode:'REPLACE',lengthM:1}]){
    assert.equal(buildContinuousSpanModel({continuousSpansCsv:'6',overhangM:0,componentLoads:[bad]},base,{componentRows:[row]}).solverInput,null);
  }
});
test('bearing at a section transition reports both contact-side bases, governing local utilization is not global moment',()=>{
  const {m,b}=run({continuousSpansCsv:'3,3',sectionOverrides:[{...step,allowableStressNmm2:5}]});
  const contact=recoverSupportBearing(m,m.supports[1],b.reactionsBySiteId.S2);
  assert.equal(contact.adjacent.length,2);assert.ok(contact.transition);assert.equal(contact.sectionId,m.sections[1].id);
  const stress=recoverSectionStress(m,b);assert.equal(stress.peakUtilization.sectionId,m.sections[1].id);
});
test('engineering drawing contains actual diameter change, component force and local bending stress series',()=>{
  const {m,b}=run({sectionOverrides:[step],componentLoads:[{kind:'FLANGE',chainageM:4,massKg:20,label:'<test>'}]});
  const svg=renderPhysicalBeamSvg(m,b);assert.match(svg,/data-od-mm="100"/);assert.match(svg,/data-component-kind="FLANGE"/);
  assert.match(svg,/data-series="stressMPa"/);assert.match(svg,/&lt;test&gt;/);assert.doesNotMatch(svg,/NaN|Infinity|<test>/);
});
