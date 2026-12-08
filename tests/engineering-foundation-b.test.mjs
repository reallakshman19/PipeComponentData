import test from 'node:test';
import assert from 'node:assert/strict';
import { solveGc3dKernel } from '../src/engine/screening/gc3d.js';
const nodes={A:{pos:[0,0,0],type:'anchor'},B:{pos:[20,0,0],type:'free'},C:{pos:[20,40,0],type:'anchor'}};
const edges=[{id:'1',startNode:'A',endNode:'B'},{id:'2',startNode:'B',endNode:'C'}];
const solve=(n,s)=>solveGc3dKernel({unit:'ft',includeSIF:false,nodes:n,segments:s,params:{tOperate:300,od_in:8.625,wt_in:0.322}});
const stress=r=>Math.max(...r.results.legResults.map(x=>x.SE_psi));
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
test('thermal frame invariant to subdivision, rotation and free expansion',()=>{
 const base=solve(nodes,edges);assert.ok(stress(base)>0);
 const split=solve({...nodes,D:{pos:[10,0,0],type:'free'}},[{id:'1a',startNode:'A',endNode:'D'},{id:'1b',startNode:'D',endNode:'B'},edges[1]]);
 near(stress(split),stress(base));
 const rot=Object.fromEntries(Object.entries(nodes).map(([k,n])=>[k,{...n,pos:[(n.pos[0]-n.pos[1])/Math.SQRT2,(n.pos[0]+n.pos[1])/Math.SQRT2,0]}]));
 near(stress(solve(rot,edges)),stress(base));
 near(stress(solve(Object.fromEntries(Object.entries(nodes).map(([k,n])=>[k,{...n,type:'free'}])),edges)),0,1e-5);
});

import { solveContinuousSpanKernel } from '../src/engine/screening/continuousSpan.js';
test('continuous beam: analytical equal spans, overhang lift-off, and uplift',()=>{
 const supports=[0,1000,2000].map((x,i)=>({siteId:'S'+i,chainageMm:x}));
 const r=solveContinuousSpanKernel({supports,loads:[{startMm:0,endMm:2000,forceN:2000}],EINmm2:1e10});
 near(r.reactionsBySiteId.S0,375);near(r.reactionsBySiteId.S1,1250);near(r.reactionsBySiteId.S2,375);near(r.maxMomentNmm,125000);
 const c=solveContinuousSpanKernel({supports:[{siteId:'S1',chainageMm:0,twoWay:true},{siteId:'S2',chainageMm:12000},{siteId:'S3',chainageMm:14000}],loads:[{startMm:0,endMm:22000,forceN:22000}],EINmm2:1e12});
 near(c.reactionsBySiteId.S1,4714.285714285714);near(c.reactionsBySiteId.S3,17285.714285714286);near(c.reactionsBySiteId.S2,0);assert.ok(c.clearanceBySiteId.S2>0);
 const up=solveContinuousSpanKernel({supports:[{siteId:'S1',chainageMm:0}],loads:[{chainageMm:0,forceN:-1000}]});
 assert.equal(up.status,'NO_STATIC_EQUILIBRIUM');assert.equal(up.reactionsBySiteId.S1,0);
});
test('variable EI and point load at final support conserve force and moment',()=>{
 const r=solveContinuousSpanKernel({supports:[{siteId:'A',chainageMm:0},{siteId:'B',chainageMm:1000},{siteId:'C',chainageMm:2500}],sections:[{startMm:0,endMm:1000,EINmm2:1e10},{startMm:1000,endMm:2500,EINmm2:2e10}],loads:[{startMm:0,endMm:2500,forceN:2500},{chainageMm:2500,forceN:400}],liftOff:false});
 assert.equal(r.status,'CALCULATED');near(r.forceResidualN,0,1e-5);near(r.unresolvedMomentNmm,0,1e-4);
});

import { evaluateLoopGeometry,sizeLoopGeometry } from '../src/engine/rack/loopGeometry.js';
test('straight and U-loop frame mechanics are distinct; actual geometry sizes loop',()=>{
 const p={anchorFt:100,widthFt:15,odIn:8.625,wallIn:.322,modulusPsi:28.3e6,expansionInPer100ft:1.82,allowablePsi:20000};
 const straight=evaluateLoopGeometry({...p,heightFt:0});
 near(straight.stressPsi,28.3e6*1.82/1200);
 const u=evaluateLoopGeometry({...p,heightFt:20});assert.ok(u.stressPsi<straight.stressPsi);
 const chosen=sizeLoopGeometry(p,{maxHeightFt:30});assert.equal(chosen.status,'PASSED');assert.ok(chosen.heightFt>0);assert.ok(chosen.ratio<=1);
});

import { toPipeSpanHandoff,toBundleHandoff } from '../pipetools/js/handoff/pipeHandoff.js';
import { hydrateBundleFromHandoff,createInitialBundleState,toggleBundleUnits } from '../pipetools/js/bundle/bundleState.js';
import { bundlePipeSection } from '../pipetools/js/bundle/bundleMath.js';
test('actual transferred pipe dimensions remain authoritative in all bundle submodules',()=>{
 const row={id:'PIPE|NPS16|SCH80',componentType:'PIPE',nps:'16',schedule:'80',odMm:406.4,wallMm:21.44,materialFamily:'CS'};
 const span=toPipeSpanHandoff(row);assert.equal(span.spanPatch.nps,16);assert.equal(span.spanPatch.schedule,'Sch 80');assert.equal(span.spanPatch.customRow.thicknessMm,21.44);
 const b=hydrateBundleFromHandoff(createInitialBundleState(),toBundleHandoff(row));
 for(const part of [b.loop,b.simpHeader,b.rackRows[0]])near(bundlePipeSection(part).wallMm,21.44);
 let roundtrip=b;for(let i=0;i<20;i++)roundtrip=toggleBundleUnits(toggleBundleUnits(roundtrip,'Imperial'),'SI');
 near(roundtrip.loop.s,b.loop.s);near(roundtrip.loop.stress,b.loop.stress);
});

import { engineeringSnapshot,restoreEngineeringSnapshot } from '../pipetools/js/storage/engineeringSession.js';
import { reconcileBundleIds,createRackRow,applyBundleDefaults } from '../pipetools/js/bundle/bundleState.js';
test('project state roundtrip retains engineering inputs and allocates nonconflicting IDs',()=>{
 const b=createInitialBundleState();b.rackRows=[{...b.rackRows[0],id:25}];
 const source={spanInput:{customRow:{nps:16,thicknessMm:21.44}},bundleState:b,sectionDesigner:{lines:[{id:'L1',modulusPsi:29000000}],globalSettings:{anchorDistanceFt:100},structuralSettings:{},loopResults:{old:true},ui:{}},network3d:{customJson:'{}'}};
 const target={spanInput:{},bundleState:createInitialBundleState(),sectionDesigner:{ui:{}},network3d:{}};
 restoreEngineeringSnapshot(target,JSON.parse(JSON.stringify(engineeringSnapshot(source))));
 assert.equal(target.spanInput.customRow.thicknessMm,21.44);assert.equal(target.sectionDesigner.lines[0].modulusPsi,29000000);assert.equal(target.sectionDesigner.loopResults,null);
 reconcileBundleIds(target.bundleState);assert.ok(createRackRow({units:'SI'}).id>25);
 const patch={bundleDefaults:{ambientTemp:20}},settings={bundleUnits:'Imperial',bundleDefaults:{ambientTemp:20}};
 near(applyBundleDefaults(b,settings,patch).globals.ambientTemp,68);
});

test('bearing gap transition uses actual compatibility',()=>{
 const setup={loads:[{startMm:0,endMm:2000,forceN:2000}],EINmm2:1e10};
 const run=gap=>solveContinuousSpanKernel({...setup,supports:[{siteId:'A',chainageMm:0,twoWay:true},{siteId:'B',chainageMm:1000,gapMm:gap},{siteId:'C',chainageMm:2000,twoWay:true}]});
 const open=run(30),closed=run(20);near(open.reactionsBySiteId.B,0);near(open.clearanceBySiteId.B,30-5*2000**4/(384*1e10));near(closed.reactionsBySiteId.B,50);near(closed.clearanceBySiteId.B,0);
});

import {solveSimplified2DKernel} from '../src/engine/screening/simplified2d.js';
test('IR basic static: SIF selection changes the screen, not nominal mechanics',()=>{const input={unit:'ft',nodes,segments:edges.map(s=>({...s,meta:{bendingStressFactor:2}})),params:{tOperate:300,od_in:8.625,wt_in:.322,Sa_psi:20000}};const plain=solveGc3dKernel({...input,includeSIF:false}),intense=solveGc3dKernel({...input,includeSIF:true});near(plain.results.legResults[0].nominalStressPsi,intense.results.legResults[0].nominalStressPsi);assert.ok(stress(intense)>stress(plain));});
test('IR basic static: incomplete thermal data retains mechanical result without thermal ratio',()=>{const input={unit:'ft',nodes,segments:edges,params:{material:'custom grade',allowFamilyScreening:false,E_psi:29e6,tOperate:300,od_in:8.625,wt_in:.322,Sa_psi:20000}};const r=solveGc3dKernel(input);assert.equal(r.status,'PARTIAL');assert.equal(r.results.maxRatio,null);assert.equal(r.results.frame.results.thermalLoadBasis,'MECHANICAL_ONLY_MISSING_THERMAL');const s=solveSimplified2DKernel(input,input.params);assert.equal(s.status,'PARTIAL');assert.equal(s.results.stats.ratio,null);assert.equal(s.results.stats.Lreq,null);});
test('IR basic static: selected free thermal expansion differs from anchored assumption',()=>{const n=Object.fromEntries(Object.entries(nodes).map(([id,v])=>[id,{pos:v.pos}]));const input={unit:'ft',nodes:n,segments:edges,params:{tOperate:300,od_in:8.625,wt_in:.322,Sa_psi:20000}};const a=solveGc3dKernel(input),b=solveGc3dKernel({...input,params:{...input.params,restraintPolicy:'FREE_EXPANSION'}});assert.ok(stress(a)>0);near(stress(b),0,1e-5);assert.equal(b.results.datumIds.length,1);assert.equal(b.results.nodeResults.find(n=>n.nodeId===b.results.datumIds[0]).reaction,null);});

import {copyEditableRoute,editRoute,routeEditPatch,routeIssues,switchRouteSource} from '../pipetools/js/network3d/geometryEditor.js';
test('IR basic workspace: editable route copies source, retains blanks and removes linked member ownership',()=>{const base={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'S',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{od_mm:100,wall_mm:5,catalogRowId:'PIPE|A',massKg:5,massBasis:'SOURCE_VALUE'}}]};const copy=editRoute(copyEditableRoute(base),{kind:'member',id:'S',key:'diameter',value:120});assert.equal(base.segments[0].meta.od_mm,100);assert.equal(copy.segments[0].meta.od_mm,120);assert.equal(copy.segments[0].meta.massKg,undefined);assert.equal(copy.segments[0].meta.catalogRowId,undefined);const blank=editRoute(copy,{kind:'addNode'});assert.equal(blank.nodes.at(-1).x,null);assert.ok(routeIssues(blank).length);const state={editableGeometry:base,componentOverrides:{S:{massKg:3}},frameSettings:{nodeOverrides:{B:{loads:{x:2}}}},caseNodeOverrides:{OPE:{B:{loads:{x:5}}}}};const p=routeEditPatch(state,{kind:'removeNode',id:'B'});assert.equal(p.editableGeometry.segments.length,0);assert.deepEqual(p.componentOverrides,{});assert.deepEqual(p.frameSettings.nodeOverrides,{});assert.deepEqual(p.caseNodeOverrides.OPE,{});});

test('IR basic workspace: source switching restores route-specific inputs',()=>{const g={unit:'mm',nodes:[{id:'N1',x:0,y:0,z:0}],segments:[]},n={sourceMode:'editableRoute',editableGeometry:g,componentOverrides:{M1:{massKg:2}},frameSettings:{nodeOverrides:{N1:{loads:{x:1}}}}};const switched={...n,...switchRouteSource(n,'branchTee')};assert.deepEqual(switched.componentOverrides,{});assert.deepEqual(switched.frameSettings.nodeOverrides,{});const back={...switched,...switchRouteSource(switched,'editableRoute')};assert.deepEqual(back.componentOverrides,n.componentOverrides);assert.deepEqual(back.frameSettings.nodeOverrides,n.frameSettings.nodeOverrides);assert.equal(back.editableGeometry,g);});

import {buildLoopSyncFromSectionLine} from '../pipetools/js/bundle/bundleEngineBridge.js';
import {resolveBundleMaterial} from '../pipetools/js/bundle/bundleMath.js';
test('IR linked static inputs: explicit rack dimensions and exact material properties survive handoff',()=>{const l={id:'L',sizeNps:8,schedule:'40',OD:9,t:.4,material:'CUSTOM-GRADE',tOperate:300,tInstall:50,modulusPsi:28e6,expansionInPer100ft:2,allowFamilyScreening:false};const b=buildLoopSyncFromSectionLine(l,{globalSettings:{}},false,{pipeRows:[{id:'PIPE|8',nps:'8',schedule:'40',odMm:219.1,wallMm:8.18}]});near(bundlePipeSection(b).odMm,228.6);near(bundlePipeSection(b).wallMm,10.16);near(resolveBundleMaterial(b,300).ec,28);near(resolveBundleMaterial(b,300).exp,2);assert.equal(resolveBundleMaterial(b,350).ec,null);assert.equal(resolveBundleMaterial(b,350).exp,null);});

import {createStaticSolveCache} from '../pipetools/js/network3d/solveCache.js';
import {moveInView,projectView} from '../pipetools/js/network3d/routeView.js';
test('IR route view: planar drag retains hidden coordinate and selection does not alter route',()=>{const n={id:'N',x:100,y:200,z:300},g={unit:'mm',nodes:[n],segments:[]};const v=moveInView(n,'XZ',50,-25);assert.deepEqual(v,{x:150,z:325});assert.deepEqual(editRoute(g,{kind:'moveNode',id:'N',value:v}).nodes[0],{id:'N',x:150,y:200,z:325});assert.deepEqual(g.nodes[0],n);assert.deepEqual(projectView([100,200,300],'YZ'),[200,-300]);assert.equal(moveInView(n,'ISO',1,2),null);});
test('IR static view cache: numerical edits and catalog replacement invalidate, presentation does not',()=>{let runs=0;const solve=createStaticSolveCache((_m,p)=>({n:++runs,p})),owner={},row={id:'P'},p={geometry:{nodes:[{x:10}]},settings:{componentRows:[row]}};const a=solve(owner,'frame',p,[row]),b=solve(owner,'frame',{...p,settings:{componentRows:[row]}},[row]);assert.equal(b.result,a.result);assert.equal(b.reused,true);assert.equal(solve(owner,'frame',{...p,geometry:{nodes:[{x:20}]}},[row]).reused,false);assert.equal(solve(owner,'frame',{...p,geometry:{nodes:[{x:20}]}},[{...row}]).reused,false);assert.equal(runs,3);});

test('IR static integration: simplified frame accepts explicit gravity and physical restraints',()=>{const route={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE'}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{densityKgM3:7850}}],params:{E_psi:29e6,expansionInPer100ft:0,Sa_psi:20000},settings:{accelerationMmS2:[0,0,-9806.65],thermalEnabled:false}};const r=solveGc3dKernel(route),z=r.results.frame.results.nodeResults.A.reaction[2];near(z,Math.PI*(100**2-90**2)/4*7850e-6*9.80665);near(r.results.frame.results.nodeResults.A.reaction[4],-z*500);const f=solveGc3dKernel({...route,nodes:route.nodes.map(n=>({...n,restraint:'FREE'}))});assert.equal(f.status,'UNDEFINED');});
