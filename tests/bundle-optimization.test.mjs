import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialBundleState,toggleBundleUnits} from '../pipetools/js/bundle/bundleState.js';
import {solveRack,solveLoop} from '../pipetools/js/bundle/bundleMath.js';
import {buildRackSyncFromSectionLine} from '../pipetools/js/bundle/bundleEngineBridge.js';
import {bundleLineMass,straightSpanLoads,commonStationLoads} from '../pipetools/js/bundle/bundleRackLoads.js';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
function fixture(n,mixed=false){const b=createInitialBundleState({bundleUnits:'Imperial',defaultStaticMethod:'physical-flexibility-cases'});b.rackRows=Array.from({length:n},(_,i)=>({...b.rackRows[0],id:i+1,nps:'4',sch:'40',sectionRef:{id:'S'+i,nps:4,schedule:'40',odMm:114.3,wallMm:6.02,dryWeightKgPerM:16+i},materialProps:{E_psi:28e6,expansionInPer100ft:mixed&&i%2?-1.5:1.5,warnings:[]},startAnch:mixed&&i%2?100:0,endAnch:mixed&&i%2?0:100,spacing:30,loopWidth:12,loopDepth:15,insul:0,sg:mixed?i/10:1}));return b;}
for(const n of [2,5,10])for(const mixed of [false,true])test(n+' lines '+(mixed?'mixed directions/fluids':'uniform')+' station conservation and signed separate loads',()=>{const b=fixture(n,mixed),r=solveRack(b);assert.equal(r.rows.length,n);assert.ok(r.rows.every(x=>x.valid&&x.thermalLoads.length===2));assert.equal(r.stationCoverageComplete,true);for(const x of r.rows){near(x.supportLoads.reduce((s,q)=>s+q.tributaryFt,0),100);near(x.supportLoads.reduce((s,q)=>s+q.operatingN,0),-x.mass.operating*30.48*9.80665);near(x.thermalLoads[0].forceN[0]+x.thermalLoads[1].forceN[0],0,.001);}near(r.stationLoads.reduce((s,q)=>s+q.operatingN,0),r.rows.reduce((s,q)=>s-q.mass.operating*30.48*9.80665,0));near(r.clearance.widthMm,n*114.3+(n-1)*101.6);});
test('bundle loop and standalone loop use same geometry and method',()=>{const b=fixture(1),a=b.rackRows[0];Object.assign(a,{leftRun:30,elbowRadius:12,guideLeft:10,guideRight:10,bendFactorMethod:'B31J2017_UNFLANGED_90'});const r=solveRack(b).rows[0];const l=solveLoop({...b,loop:{...a,s:100,g:40,w:12,h:15,stress:b.globals.rackAllowableStressPsi,staticAnalysisMethod:b.globals.staticAnalysisMethod}});assert.ok(l.valid);near(r.stress,l.governingStressDisplay);assert.equal(r.methodId,l.methodId);});
test('SI/US roundtrip preserves new per-line lengths and loads',()=>{const b=fixture(2);Object.assign(b.rackRows[0],{leftRun:30,elbowRadius:12,guideLeft:10,guideRight:12,corrosion:.01});const a=solveRack(b),m=solveRack(toggleBundleUnits(b,'SI')),c=solveRack(toggleBundleUnits(toggleBundleUnits(b,'SI'),'Imperial'));near(a.rows[0].stress,c.rows[0].stress);near(a.rows[0].stress*.006894757293168,m.rows[0].stress);near(a.stationLoads[0].operatingN,m.stationLoads[0].operatingN);});
test('missing mass and invalid fluid input do not create complete station sums',()=>{const b=fixture(2);b.rackRows[1].sg=null;const r=solveRack(b);assert.equal(r.stationCoverageComplete,false);assert.equal(r.rows[1].valid,false);assert.equal(r.clearance,null);assert.notEqual(r.globalStatus,'PASS');assert.equal(bundleLineMass({odMm:100,wallMm:5,insulationMm:0,sg:0}),null);});
test('explicit zero dry mass and residual end span are not replaced by assumptions',()=>{const m=bundleLineMass({odMm:100,wallMm:5,insulationMm:0,sg:0,dryKgM:0});assert.equal(m.dry,0);const x=straightSpanLoads({id:1,startFt:0,endFt:100,spacingFt:30,mass:m});assert.deepEqual(x.map(r=>r.tributaryFt),[15,30,30,20,5]);assert.equal(commonStationLoads([{supportLoads:x}]).length,5);});
test('Section Designer transfer preserves actual source geometry and does not invent missing spacing/SG',()=>{const line={id:'L1',sizeNps:4,schedule:'40',material:'Carbon Steel',tOperate:220,tInstall:70,insulationThk:25,loopOverrides:{W_ft:12,H_ft:15,elbowRadiusFt:1},corrosionMm:1};const p=buildRackSyncFromSectionLine(line,{globalSettings:{anchorDistanceFt:100,staticAnalysisMethod:'physical-flexibility-cases'}},true,{pipeRows:[{id:'S1',nps:4,schedule:'40',odMm:114.3,wallMm:6.02,weightKgPerM:16}]});near(p.loopWidth,12*.3048);near(p.elbowRadius,304.8);assert.equal(p.sg,null);assert.equal(p.spacing,null);assert.equal(p.staticAnalysisMethod,'physical-flexibility-cases');near(p.insul,25);});

import {developedLoopGravity} from '../pipetools/js/bundle/developedLoopGravity.js';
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
