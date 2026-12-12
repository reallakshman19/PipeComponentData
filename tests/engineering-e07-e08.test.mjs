import {engineeringViewScope,mergePanelState} from '../pipetools/js/engineeringPanelState.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {benchmarks,benchmarkSpec,benchmarkProject,anchoredSpans} from './fixtures/static-engineering-benchmarks.mjs';
import {near,assertBenchmark} from './fixtures/static-benchmark-assertions.mjs';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {solveSpringCandidates} from '../src/engine/frame/springCandidates.js';
import {openPortableProject,reconcilePortablePatch,portableExport} from '../pipetools/js/network3d/portableProject.js';
import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {sharedProjectReview} from '../pipetools/js/project/sharedProjectReview.js';
import {updateBoundaryField} from '../pipetools/js/network3d/boundaryInputs.js';
import {ALL_CASES} from '../pipetools/js/network3d/projectCaseEdits.js';
import {requiredCatalogFamilies} from '../pipetools/js/network3d/networkCatalog.js';
import {clearanceModel,minimumClearance} from '../src/engine/rack/clearance.js';
import {displacedPath} from '../pipetools/js/network3d/physicalPath.js';
import {degreeQueue} from '../src/engine/frame/degreeQueue.js';
import {solverInputKey,createStaticSolveCache} from '../pipetools/js/network3d/solveCache.js';
import {createDefaultEngine} from '../src/engine/index.js';
for(const b of benchmarks)test('E07 C1 '+b.id+' independent oracle across Network and three shared review identities',()=>{
 const state={settings:{showAdvanced3d:true},network3d:openPortableProject(benchmarkProject(b))},input=prepareNetworkStaticInput(state),result=runNetworkForeground(state,input).result;
 const r=assertBenchmark(b,result.results.cases.BENCH.frame),original=JSON.stringify(state.network3d.portableProject);
 for(const workspace of ['RACK_SHARED_PROJECT','STANDALONE_SHARED_PROJECT','LINKED_SHARED_PROJECT']){const review=sharedProjectReview(state,{},workspace);assert.equal(review.details.workspace,workspace);assert.equal(review.details.projectRevision,0);assert.equal(review.details.sourceId,'IR-'+b.id);assertBenchmark(b,review.details.result.results.cases.BENCH.frame);assert.deepEqual(review.output.reactions,result.results.reactionSchedule);}
 assert.equal(JSON.stringify(state.network3d.portableProject),original);assert.ok(r.componentResults);
});
test('E07 C2 candidate springs re-equilibrate both load states at three actual rates',()=>{
 const b=benchmarks[0],spec=benchmarkSpec(b),before=JSON.stringify(spec),rates=[25,100,400],r=solveSpringCandidates({geometry:b.geometry,spec,nodeId:'B',dof:'z',coldCaseId:'COLD',hotCaseId:'HOT',rates,designHotLoad:500,allowableVariabilityPct:25});
 const I=Math.PI*(114.3**4-(114.3-2*6.02)**4)/64,k=3*200000*I/2000**3;
 assert.equal(r.records.length,3);for(const x of r.records){near(x.coldLoad,-1000*x.rate/(k+x.rate),'cold');near(x.hotLoad,-1200*x.rate/(k+x.rate),'hot');near(x.travel,-200/(k+x.rate),'travel');near(x.variabilityPct,100/6,'variation');near(x.limitMargin,25-100/6,'margin');assert.equal(x.status,'CALCULATED');for(const c of Object.values(x.caseResults))c.equilibrium.forEach(v=>near(v,0,'balance',1e-6,1e-5));}assert.equal(JSON.stringify(spec),before);
});
test('E07 C3 captured base/named case edits apply without changing untouched loads or duplicating terms',()=>{
 const frozen=JSON.stringify(benchmarks[0]),p=benchmarkProject(benchmarks[0]);p.settings.candidateNetwork.projectCaseSpec.cases[0].settings.nodeLoadTerms=[{nodeId:'B',dof:'x',mode:'ADD',value:100}];
 let n=openPortableProject(p);n=reconcilePortablePatch(n,updateBoundaryField(n,'B','BENCH','loads','x',0));n=reconcilePortablePatch(n,updateBoundaryField(n,'B',ALL_CASES,'springs','z',200));n=reconcilePortablePatch(n,{frameSettings:{...n.frameSettings,caseMechanicalFactor:.5}});
 const state={network3d:n},r=runNetworkForeground(state,prepareNetworkStaticInput(state)).result.results.cases;near(r.BENCH.frame.results.nodeResults.A.reaction[0],-50,'single additive');assert.equal(r.COLD.effectiveSettings.nodeOverrides.B.loads.z,-1000);assert.equal(r.HOT.effectiveSettings.nodeOverrides.B.springs.z,200);assert.equal(r.BENCH.effectiveSettings.nodeOverrides.B.loads.x,0);assert.equal(r.BENCH.effectiveSettings.caseMechanicalFactor,.5);assert.deepEqual(openPortableProject(portableExport(n)).projectCaseSpec,n.projectCaseSpec);assert.equal(JSON.stringify(benchmarks[0]),frozen);
});
test('E07 C4 sampled beam overlay matches midpoint analytical displacement, not endpoint chord',()=>{
 const b=benchmarks[0],f=solveSpatialFrameKernel(b.geometry,{...b.baseSettings,nodeOverrides:{B:{loads:{z:-1000}}}}),p=displacedPath(b.geometry.segments[0],f,1,8),I=Math.PI*(114.3**4-(114.3-2*6.02)**4)/64;
 assert.equal(p.length,9);near(p[4][2],-1000*1000**2*(3*2000-1000)/(6*200000*I),'midspan');near(p[8][2],f.results.nodeResults.B.displacement[2],'end');
});
test('E07 G1 invalid spring candidates, unavailable cases, and frozen supports never report a false selection',()=>{
 const b=benchmarks[0],spec=benchmarkSpec(b),r=solveSpringCandidates({geometry:b.geometry,spec,nodeId:'B',dof:'z',coldCaseId:'COLD',hotCaseId:'HOT',rates:[0,-1,NaN,100]});assert.deepEqual(r.records.slice(0,3).map(x=>x.status),['UNAVAILABLE','UNAVAILABLE','UNAVAILABLE']);assert.equal(r.status,'PARTIAL');
 assert.equal(solveSpringCandidates({geometry:b.geometry,spec,nodeId:'B',dof:'z',coldCaseId:'COLD',hotCaseId:'MISSING',rates:[100]}).status,'UNAVAILABLE');
});
test('E08 C1 catalog requirements include all model and owner families and are selection/order invariant',()=>{
 const g=benchmarks[5].geometry,expected=['FITTING','FLANGE','PIPE','REDUCER','VALVE'];assert.deepEqual(requiredCatalogFamilies(g),expected);assert.deepEqual(requiredCatalogFamilies({...g,segments:[...g.segments].reverse()}),expected);
 const x={segments:[...g.segments,{id:'O',type:'OLET'},{id:'S',type:'PIPE',meta:{massOwnerSpec:{catalogRowId:'SUPPORT|X'}}}]};assert.deepEqual(requiredCatalogFamilies(x),['FITTING','FLANGE','OLET','PIPE','REDUCER','SUPPORT','VALVE']);
});
test('E08 C2 degree queue exactly reproduces ordered minimum selection under simultaneous fill changes',()=>{
 const rows=Array.from({length:128},(_,i)=>new Map([[i,1]])),q=degreeQueue(rows),active=new Set(rows.map((_,i)=>i));for(let step=0;active.size;step++){const want=[...active].sort((a,b)=>rows[a].size-rows[b].size||a-b)[0],got=q.pop();assert.equal(got,want);active.delete(got);const changed=[...active].filter((i,j)=>(i+step+j)%7===0);for(const i of changed){if((i+step)%2)rows[i].set(128+step,1);else if(rows[i].size>1)rows[i].delete([...rows[i].keys()].at(-1));}for(const i of changed)q.update(i);}
});
test('E08 G2 physical cache reuses equivalent copies and rejects changed values/nonfinite collisions',()=>{
 const b=benchmarks[0],payload={geometry:b.geometry,settings:b.baseSettings},cache=createStaticSolveCache(createDefaultEngine().runSolver),owner={};assert.equal(cache(owner,'spatial-frame-3d',payload,[]).reused,false);assert.equal(cache(owner,'spatial-frame-3d',structuredClone(payload),[]).reused,true);assert.notEqual(solverInputKey('x',{v:NaN}),solverInputKey('x',{v:null}));const modified=structuredClone(payload);modified.settings.nodeOverrides.B.loads.x=0;assert.equal(cache(owner,'spatial-frame-3d',modified,[]).reused,false);
});
test('E08 G3 stale case node override is reported while remaining physical model calculates',()=>{
 const b=benchmarks[0],f=solveSpatialFrameKernel(b.geometry,{...b.baseSettings,nodeOverrides:{...b.baseSettings.nodeOverrides,REMOVED:{loads:{x:1000}}}});assert.equal(f.status,'PARTIAL');assert.ok(f.warnings.some(w=>w.includes('REMOVED: case node override target unavailable')));near(f.results.nodeResults.A.reaction[0],-1000,'remaining load');
});
for(const count of [100,1000,10000])test('E08 C3 actual sparse full-frame scale '+count+' elements',()=>{
 const {geometry,settings,expected}=anchoredSpans(count),start=performance.now(),f=solveSpatialFrameKernel(geometry,settings),elapsedMs=performance.now()-start;
 near(f.results.totalMassKg,expected.mass,'mass',1e-6);near(f.results.nodeResults.N5.displacement[2],expected.mid,'fixed-fixed UDL',1e-6);near(f.results.nodeResults.N15.displacement[2],expected.mid,'adjacent bay',1e-6);near(f.results.globalEquilibrium[2],0,'balance',1e-6,1e-3);assert.equal(Object.keys(f.results.elementResults).length,count);
 console.log('E08 SCALE '+JSON.stringify({elements:count,dof:f.results.totalDof,elapsedMs,heapMB:process.memoryUsage().heapUsed/1048576,stats:f.results.solverStatistics,massKg:f.results.totalMassKg,midMm:f.results.nodeResults.N5.displacement[2]}));
});

test('E07 C5 three physical clearance states follow independent end-load displacement',()=>{
 const b=benchmarks[0],obstacle={unit:'mm',nodes:[{id:'X',x:2000,y:300,z:-100},{id:'Y',x:2000,y:300,z:100}],segments:[{id:'O',startNodeId:'X',endNodeId:'Y',type:'PIPE',diameter:20,thickness:2}]},fixed=clearanceModel(obstacle),I=Math.PI*(114.3**4-(114.3-2*6.02)**4)/64,k=3*200000*I/2000**3;
 for(const [id,F] of [['COLD',0],['HOT',2000],['HYDRO',3000]]){const f=solveSpatialFrameKernel(b.geometry,{...b.baseSettings,nodeOverrides:{B:{loads:{y:F}}}}),r=minimumClearance(clearanceModel(b.geometry,f,32),fixed);near(r.clearanceMm,300-F/k-114.3/2-10,id+' clearance',1e-6);near(r.fractions[0],1,id+' governing station');}
});

// Pure state transition falsifiers; actual native DOM coverage is in Windows replay.
test('E09 C1 absent pending panels retain the last observed expansion',()=>{const a=mergePanelState(new Map(),[['engineering-record',true],['boundaries',true]]),b=mergePanelState(a,[['boundaries',true]]);assert.equal(b.get('engineering-record'),true);assert.equal(a.size,2);});
test('E09 C2 explicit close remains closed after multiple missing result renders',()=>{const a=mergePanelState(new Map(),[['engineering-record',true]]),b=mergePanelState(a,[['engineering-record',false]]),c=mergePanelState(mergePanelState(b,[]),[]);assert.equal(c.get('engineering-record'),false);assert.equal(a.get('engineering-record'),true);});
test('E09 C3 open state only changes observed panel keys, not other results',()=>{const a=new Map([['station-results',true],['support-engineering',false]]),b=mergePanelState(a,[['engineering-record',true]]);assert.deepEqual([...b],[['station-results',true],['support-engineering',false],['engineering-record',true]]);assert.equal(a.size,2);});
test('E09 G1 four shared identities and original Bundle modes are separate scopes',()=>{const states=[{activeModule:'3D Stress & Network'},{activeModule:'Section Designer',sectionDesigner:{ui:{centerTab:'sharedProject'}}},...['simp','screening2d'].flatMap(tab=>[true,false].map(shared=>({activeModule:'2D Bundle Calc',bundleState:{activeSubTab:tab,sharedProjectViews:{[tab]:shared}}})))];assert.equal(new Set(states.map(engineeringViewScope)).size,6);assert.equal(engineeringViewScope({activeModule:'Pipe Span'}),null);});
test('E09 G2 no observation is not a user toggle; prior snapshots remain immutable',()=>{const a=new Map([['engineering-record',false]]),b=mergePanelState(a,[]);assert.notEqual(a,b);assert.deepEqual([...a],[...b]);b.set('engineering-record',true);assert.equal(a.get('engineering-record'),false);});

// S01/S03 actual input and load ownership regression controls.
import {resolvePressureThrusts} from '../src/engine/frame/pressureThrust.js';
import {massForSegment} from '../src/engine/props/sectionProps.js';
import {settingsFor} from '../src/engine/frame/caseExecution.js';
import {projectBoundaryMap,patchProjectBoundary,reconcileResolvedCaseEdits} from '../pipetools/js/network3d/projectCaseEdits.js';
const ownedGeometry={nodes:[{id:'A',x:0,y:0,z:0},{id:'B',x:1000,y:0,z:0}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:114.3,thickness:6.02}]};
const ownedForce=2*Math.PI/4*(114.3-2*6.02)**2,ownedCap={id:'CAP',kind:'CLOSED_END',segmentId:'P',end:'END'},ownedVector={nodeId:'B',forceN:[ownedForce,0,0]};
const ownedSolve=s=>resolvePressureThrusts({pressureMPa:2,...s},new Map([['A',0],['B',1]]),3,ownedGeometry);
test('S03 C1 geometry and alternate vector are one physical pressure action',()=>{const r=ownedSolve({pressureSurfaces:[{...ownedCap,actionId:'CAP'}],pressureThrusts:[{...ownedVector,actionId:'CAP'}]});near(r.loads.get('B')[0],ownedForce,'one thrust');assert.equal(r.records.length,1);assert.ok(r.warnings.length);});
test('S03 C2 equal legacy effective areas are ambiguous, distinct contributions retained',()=>{const a={kind:'EFFECTIVE_AREA',nodeId:'B',normal:[1,0,0],effectiveAreaMm2:ownedForce/2};const r=ownedSolve({pressureSurfaces:[{...a,id:'one'},{...a,id:'two'}]});near(r.loads.get('B')[0],2*ownedForce,'two independently declared areas');assert.ok(r.warnings.length);});
test('S03 C3 case pressure resolves consistently including archived snapshots',()=>{const c=settingsFor({pressureMPa:1},{settingsBasis:'RESOLVED',pressureMPa:3,settings:{pressureMPa:2,pressure:{internalMPa:2,externalMPa:0}}});assert.equal(c.pressureMPa,3);assert.equal(c.casePressure.internalMPa,3);});
test('S01 C4 missing inputs distinguished from known zero',()=>{const s=ownedGeometry.segments[0],m=massForSegment(s,6000,{insulationMm:50});assert.ok(m.inputIssues.includes('FLUID_DENSITY_UNKNOWN'));assert.ok(m.inputIssues.includes('INSULATION_DENSITY_UNKNOWN'));const z=massForSegment(s,6000,{densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0});assert.deepEqual(z.inputIssues,[]);assert.equal(z.fluidKg,0);});
test('S03 G1 distinct physical pressure actions at same point are both retained',()=>{const r=ownedSolve({pressureSurfaces:[{...ownedCap,actionId:'cap'}],pressureThrusts:[{...ownedVector,actionId:'independent'}]});near(r.loads.get('B')[0],2*ownedForce,'two actions');assert.equal(r.records.length,2);});
test('S03 G2 same port duplicate remains omitted, explicit zero load preserved',()=>{const r=ownedSolve({pressureSurfaces:[ownedCap,{...ownedCap,id:'CAP2'}]});near(r.loads.get('B')[0],ownedForce,'same port');assert.equal(settingsFor({nodeOverrides:{B:{loads:{x:100}}}},{settings:{nodeOverrides:{B:{loads:{x:0}}}}}).nodeOverrides.B.loads.x,0);});
const caseOwner={portableProject:{id:'X'},frameSettings:{nodeOverrides:{B:{loads:{x:100,rx:500}}}},projectCaseSpec:{cases:[{id:'OPE',settingsBasis:'RESOLVED',settings:{nodeOverrides:{B:{loads:{mx:4000,y:200}}}}},{id:'HYD',settingsBasis:'RESOLVED',settings:{nodeOverrides:{B:{loads:{rx:7000}}}}}]}};
test('S01 C5 imported moment alias displayed and clearing removes canonical moment',()=>{assert.equal(projectBoundaryMap(caseOwner,'OPE').B.loads.rx,4000);const p=patchProjectBoundary(caseOwner,'OPE','B','loads','rx',null);assert.equal(projectBoundaryMap({...caseOwner,...p},'OPE').B.loads.rx,undefined);assert.equal(projectBoundaryMap({...caseOwner,...p},'HYD').B.loads.rx,7000);});
test('S01 C6 common map removal preserves unrelated resolved case leaf',()=>{const n=reconcileResolvedCaseEdits(caseOwner,{frameSettings:{}},{...caseOwner,frameSettings:{}});assert.equal(projectBoundaryMap(n,'OPE').B.loads.y,200);});

import {captureRackPhysicalRoute,physicalRackRoute,rackPhysicalLineSettings} from '../src/engine/rack/physicalRoute.js';
import {buildRackProjectGeometry,resolveRackLineInput,solveRackProjectKernel} from '../src/engine/rack/rackProject.js';
import {rackLineCaseSpec} from '../src/engine/rack/caseSelection.js';
import {createInitialSectionDesignerState,reduceSectionDesignerState} from '../pipetools/js/sectionDesigner/state.js';
const actualFixture=benchmarks.find(b=>b.id==='B6');
const actualRoute=captureRackPhysicalRoute({geom:actualFixture.geometry,settings:actualFixture.baseSettings,staticCaseId:'BENCH'},'BENCH');
test('S02 C1 actual component topology and signed coordinates are not converted to PIPE-only or relocated',()=>{const g=physicalRackRoute({physicalRoute:actualRoute}).geometry;assert.deepEqual(g.nodes,actualFixture.geometry.nodes);assert.deepEqual(g.segments,actualFixture.geometry.segments);assert.notEqual(g,actualFixture.geometry);});
test('S02 C2 actual route base owns physical settings while common unrelated settings survive',()=>{const settings=rackPhysicalLineSettings({physicalRoute:actualRoute},{accelerationMmS2:[0,0,0],tInstall:70});assert.deepEqual(settings.accelerationMmS2,actualFixture.baseSettings.accelerationMmS2);assert.equal(settings.tInstall,70);});
test('S02 C3 actual route is compiled once across multiple rack bays',()=>{const sd=createInitialSectionDesignerState(),id=sd.lines[0].id,project={...sd,lines:[{...sd.lines[0],physicalRoute:actualRoute}],selectedLineId:id,globalSettings:{...sd.globalSettings,bays:[{id:'B1',spanFt:100},{id:'B2',spanFt:100}]}};const g=buildRackProjectGeometry(project);assert.deepEqual(g.actualLineIds,[id]);assert.deepEqual(g.geometries[id].segments,actualFixture.geometry.segments);const linked=resolveRackLineInput(project,{},'BASE');assert.deepEqual(linked.geometry.segments,g.geometries[id].segments);assert.deepEqual(linked.settings.nodeOverrides,actualFixture.baseSettings.nodeOverrides);const solved=solveRackProjectKernel(project);assertBenchmark(actualFixture,solved.results.frameResults[id]);});
test('S02 G1 explicit rack named case retains actual geometry and overrides only its selected physical input',()=>{const project={lines:[{id:'L1',physicalRoute:actualRoute}],globalSettings:{rackCases:[{id:'ZERO',settings:{accelerationMmS2:[0,0,0]}}]}};const spec=rackLineCaseSpec(project,'L1',actualRoute.geometry);assert.deepEqual(spec.cases.find(c=>c.id==='ZERO').settings.accelerationMmS2,[0,0,0]);assert.deepEqual(spec.cases[0].settings.nodeOverrides,actualFixture.baseSettings.nodeOverrides);});
test('S02 G2 actual route survives rack snapshot import; source is immutable',()=>{const sd=createInitialSectionDesignerState(),line={...sd.lines[0],physicalRoute:actualRoute};const out=reduceSectionDesignerState(sd,{type:'IMPORT_SNAPSHOT',snapshot:{lines:[line]}});assert.deepEqual(out.lines[0].physicalRoute,actualRoute);assert.notEqual(out.lines[0].physicalRoute,actualRoute);});

// S04A: common physical-state execution and pressure input precedence.
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {solveProjectCases} from '../src/engine/frame/projectCases.js';
test('S04 C3 both static case executors use same sustained thermal/movement policy',()=>{
 const b=benchmarks.find(b=>b.id==='B2'),settings={...b.baseSettings,thermalEnabled:true,nodeOverrides:{B:{movement:{x:10}}}};
 const a=solvePipingLoadCasesKernel({geometry:b.geometry,baseSettings:settings,cases:[{id:'S',category:'SUSTAINED'}]}).results.cases.S.frame;
 const c=solveProjectCases(b.geometry,{frameSettings:settings,cases:[{id:'S',kind:'SUSTAINED'}]}).frames.S;
 near(a.results.nodeResults.A.reaction[0],0,'sustained no thermal or imposed movement');near(c.results.nodeResults.A.reaction[0],0,'same project case');
 assert.deepEqual(a.results.nodeResults.A.reaction,c.results.nodeResults.A.reaction);
});
test('S04 G3 detailed case pressure is not overwritten by stale inherited scalar',()=>{
 const s=settingsFor({pressureMPa:2,pressure:{internalMPa:2,axialBasis:'MEMBRANE_ONLY'}},{settings:{pressure:{internalMPa:3}}});
 assert.equal(s.pressureMPa,3);assert.equal(s.casePressure.internalMPa,3);
});

// S04B: ordinary editor updates one physical source; all routes re-resolve it.
import {applyRackPhysicalEditorPatch,rackPhysicalEditorView} from '../pipetools/js/network3d/rackPhysicalEditor.js';
import {routeEditPatch} from '../pipetools/js/network3d/geometryEditor.js';
import {solveLinkedRackStatic} from '../pipetools/js/bundle/linkedRackStatic.js';
const directBenchmark=benchmarks.find(b=>b.id==='B1');
function ownerState(){
 const sd=createInitialSectionDesignerState(),line=sd.lines[0],route=captureRackPhysicalRoute({geom:directBenchmark.geometry,settings:directBenchmark.baseSettings,staticCaseId:'BENCH'},'BENCH');
 return {sectionDesigner:{...sd,lines:[{...line,physicalRoute:route}],selectedLineId:line.id},network3d:{sourceMode:'sectionLine',rackInputMode:'physical',sourceRackCaseId:'BASE',solverId:'spatial-frame-3d'},pipeCatalogRows:[],flangeCatalogRows:[]};
}
test('S04 C1 one authored rack geometry, actual Network edit updates both linked calculation routes',()=>{
 const state=ownerState(),id=state.sectionDesigner.selectedLineId,view=rackPhysicalEditorView(state),edit=applyRackPhysicalEditorPatch(state,id,routeEditPatch(view,{kind:'node',id:'B',key:'x',value:3000}));
 const next={...state,sectionDesigner:edit.sectionDesigner,network3d:{...state.network3d,...edit.networkPatch}};
 assert.equal(state.sectionDesigner.lines[0].physicalRoute.geometry.nodes[1].x,2000);
 assert.equal(next.sectionDesigner.lines[0].physicalRoute.geometry.nodes[1].x,3000);
 assert.equal(next.network3d.editableGeometry,undefined);
 const rack=solveRackProjectKernel(next.sectionDesigner),net=prepareNetworkStaticInput(next),linked=solveLinkedRackStatic(next.sectionDesigner);
 assert.equal(net.geom.nodes[1].x,3000);assert.equal(linked.geometry.nodes[1].x,3000);
 near(rack.results.frameResults[id].results.nodeResults.A.reaction[4],-9500000,'3000 mm changed signed moment');
 near(linked.frame.results.nodeResults.A.reaction[4],-9500000,'linked signed moment');
 near(runNetworkForeground(next,net).result.results.nodeResults.A.reaction[4],-9500000,'network signed moment');
});
test('S04 C2 ordinary physical BASE load edit applies once across Rack and Network',()=>{
 const state=ownerState(),id=state.sectionDesigner.selectedLineId,view=rackPhysicalEditorView(state),patch=updateBoundaryField(view,'B','BASE','loads','x',0),edit=applyRackPhysicalEditorPatch(state,id,patch);
 const next={...state,sectionDesigner:edit.sectionDesigner,network3d:{...state.network3d,...edit.networkPatch}};
 assert.equal(next.sectionDesigner.lines[0].physicalRoute.revision,1);
 const rack=solveRackProjectKernel(next.sectionDesigner),net=prepareNetworkStaticInput(next);
 near(rack.results.frameResults[id].results.nodeResults.A.reaction[0],0,'zero signed rack load');near(runNetworkForeground(next,net).result.results.nodeResults.A.reaction[0],0,'zero signed network load');
 near(rack.results.frameResults[id].results.nodeResults.A.reaction[1],-2000,'unrelated Y force preserved');
});
test('S04 G1 component overlay changes real physical geometry without duplicating source',()=>{
 const state=ownerState(),id=state.sectionDesigner.selectedLineId,edit=applyRackPhysicalEditorPatch(state,id,{componentOverrides:{P:{massKg:90}}}),next=edit.sectionDesigner;
 assert.equal(next.lines[0].physicalRoute.geometry.segments[0].meta.massKg,undefined);
 assert.equal(resolveRackLineInput(next).geometry.segments[0].meta.massKg,90);
 assert.equal(next.lines[0].physicalRoute.geometry.segments.length,1);
});
test('S04 G2 named rack case and presentation edits do not replace physical BASE',()=>{
 const state=ownerState(),id=state.sectionDesigner.selectedLineId,edit=applyRackPhysicalEditorPatch(state,id,{selectedComponentId:'P'});
 assert.equal(edit.sectionDesigner,state.sectionDesigner);assert.equal(edit.networkPatch.selectedComponentId,'P');
 const p={...state.sectionDesigner,globalSettings:{...state.sectionDesigner.globalSettings,rackCases:[{id:'ZERO',settings:{nodeOverrides:{B:{loads:{x:0}}}}}]}};
 const spec=resolveRackLineInput(p,{},'ZERO');assert.equal(spec.settings.nodeOverrides.B.loads.x,0);assert.equal(spec.spec.cases[0].settings.nodeOverrides.B.loads.x,1000);
});
test('S04 C4 incomplete pressure draft remains editable without duplicate execution; completion and removal propagate',()=>{
 const state=ownerState(),id=state.sectionDesigner.selectedLineId,blank={id:'END1',kind:'CLOSED_END',segmentId:'',end:'END'};
 const a=applyRackPhysicalEditorPatch(state,id,{pressureSurfaces:[blank]}),n={...state,sectionDesigner:a.sectionDesigner};
 assert.equal(rackPhysicalEditorView(n).pressureSurfaces.length,1);assert.equal(resolveRackLineInput(n.sectionDesigner).settings.pressureSurfaces.length,0);
 const b=applyRackPhysicalEditorPatch(n,id,{pressureSurfaces:[{...blank,segmentId:'P'}],framePressureMPa:2}),q={...state,sectionDesigner:b.sectionDesigner};
 assert.equal(resolveRackLineInput(q.sectionDesigner).settings.pressureSurfaces.length,1);
 const c=applyRackPhysicalEditorPatch(q,id,{pressureSurfaces:[],framePressureMPa:null});assert.equal(resolveRackLineInput(c.sectionDesigner).settings.pressureSurfaces.length,0);assert.equal(rackPhysicalEditorView({...state,sectionDesigner:c.sectionDesigner}).framePressureMPa,undefined);
});

import {setRackCatalogAuthority,liveCatalogMember} from '../src/engine/project/catalogAuthority.js';
import {engineeringSnapshot,restoreEngineeringSnapshot} from '../pipetools/js/storage/engineeringSession.js';
const s05Id='PIPE|NPS4|SCH40',s05Row=rate=>({id:s05Id,componentType:'PIPE',odMm:114.3,wallMm:6.02,weightKgPerM:{value:rate,basis:'SOURCE_VALUE'},source:'Prescribed benchmark revision '+rate});
function s05State(){
 const state=ownerState(),line=state.sectionDesigner.lines[0],route=line.physicalRoute;
 route.geometry.segments[0].meta={...route.geometry.segments[0].meta,catalogRowId:s05Id,massKg:20,massBasis:'SOURCE_VALUE',massSource:'Captured revision',fluidDensityKgM3:0};
 route.settings={...route.settings,accelerationMmS2:[0,0,-10000],nodeOverrides:{},componentRows:[s05Row(10)],catalogAuthority:'FROZEN'};
 return {state,line,route};
}
test('S05 C1 current source mass changes physical reaction, not captured mass',()=>{
 const {state,line,route}=s05State(),frozen=solveRackProjectKernel(state.sectionDesigner,{componentRows:[s05Row(15)]});near(frozen.results.frameResults[line.id].results.nodeResults.A.reaction[2],200,'frozen 20 kg');
 line.physicalRoute=setRackCatalogAuthority(route,'LIVE');const a={componentRows:[s05Row(15)]},rack=solveRackProjectKernel(state.sectionDesigner,a),linked=solveLinkedRackStatic(state.sectionDesigner,'BASE',a);
 near(rack.results.frameResults[line.id].results.nodeResults.A.reaction[2],300,'live 30 kg');near(linked.frame.results.nodeResults.A.reaction[2],300,'linked 30 kg');near(rack.results.frameResults[line.id].results.nodeResults.A.reaction[4],-300000,'gravity moment');
 assert.equal(route.geometry.segments[0].meta.massKg,20);assert.equal(line.physicalRoute.settings.componentRows,undefined);
});
test('S05 C2 absent or ambiguous live row never masquerades as captured mass',()=>{
 const {state,line,route}=s05State();line.physicalRoute=setRackCatalogAuthority(route,'LIVE');
 for(const rows of [[],[s05Row(15),s05Row(18)]]){const r=solveRackProjectKernel(state.sectionDesigner,{componentRows:rows}).results.frameResults[line.id];assert.ok(r.warnings.some(w=>/missing or ambiguous/.test(w)));assert.notEqual(r.results.totalMassKg,20);}
});
test('S05 C3 named case cannot restore stale catalog in live physical line',()=>{
 const {state,line,route}=s05State();line.physicalRoute=setRackCatalogAuthority(route,'LIVE');state.sectionDesigner.globalSettings.rackCases=[{id:'OPE',settings:{componentRows:[s05Row(10)],catalogAuthority:'FROZEN'}}];const s=resolveRackLineInput(state.sectionDesigner,{componentRows:[s05Row(15)]},'OPE');assert.equal(s.settings.catalogAuthority,'LIVE');assert.equal(s.settings.componentRows[0].weightKgPerM.value,15);
 near(solveLinkedRackStatic(state.sectionDesigner,'OPE',{componentRows:[s05Row(15)]}).frame.results.nodeResults.A.reaction[2],300,'named case live mass');
});
test('S05 G1 explicit zero user mass remains and old source owner claim is removed',()=>{
 const {route}=s05State(),s=route.geometry.segments[0];const user={...s,meta:{...s.meta,massKg:0,massBasis:'USER_OVERRIDE',massOwnerSpec:{catalogRowId:s05Id,massKg:20,massBasis:'ENRICHED_SOURCE'}}};const m=liveCatalogMember(user,{catalogAuthority:'LIVE'});assert.equal(m.meta.massKg,0);assert.equal(m.meta.massOwnerSpec.massKg,undefined);assert.equal(user.meta.massOwnerSpec.massKg,20);
});
test('S05 G2 refrozen rows survive save/reopen, never revive old mass',()=>{
 const {state,line,route}=s05State(),rows=[s05Row(15)];line.physicalRoute=setRackCatalogAuthority(setRackCatalogAuthority(route,'LIVE'),'FROZEN',rows);rows[0].weightKgPerM.value=100;
 const snap=JSON.parse(JSON.stringify(engineeringSnapshot(state))),restored={sectionDesigner:createInitialSectionDesignerState(),network3d:{}};restoreEngineeringSnapshot(restored,snap);const physical=restored.sectionDesigner.lines[0].physicalRoute;assert.equal(physical.settings.catalogAuthority,'FROZEN');assert.equal(physical.settings.componentRows[0].weightKgPerM.value,15);assert.equal(physical.geometry.segments[0].meta.catalogRowId,s05Id);assert.equal(physical.geometry.segments[0].meta.massKg,undefined);
 near(solveRackProjectKernel(restored.sectionDesigner,{componentRows:[s05Row(100)]}).results.frameResults[line.id].results.nodeResults.A.reaction[2],300,'refrozen 30 kg');
});

import {rackCatalogAssets} from '../pipetools/js/project/rackCatalogAssets.js';
import {capturePortableProject} from '../pipetools/js/network3d/portableProject.js';
test('S05 G3 frozen rack view never replaces owner rows with unrelated live pipe list',()=>{
 const {state,route}=s05State();state.pipeCatalogRows=[s05Row(100)];
 const assets=rackCatalogAssets(state);assert.equal(assets.componentRows,undefined);
 const input=prepareNetworkStaticInput(state);assert.equal(input.componentRows[0].weightKgPerM.value,10);assert.equal(input.settings.catalogAuthority,'FROZEN');
 near(runNetworkForeground(state,input).result.results.nodeResults.A.reaction[2],200,'frozen network reaction');
 assert.equal(route.settings.componentRows[0].weightKgPerM.value,10);
});
test('S05 G4 portable live capture freezes current rows and strips obsolete embedded mass',()=>{
 const {route}=s05State(),settings={...route.settings,catalogAuthority:'LIVE',componentRows:[s05Row(15)]};
 const p=capturePortableProject({id:'S05-CAPTURE',name:'Refreeze',geometry:route.geometry,settings,rows:[s05Row(15)]}),n=openPortableProject(p);
 assert.equal(n.frameSettings.catalogAuthority,'FROZEN');assert.equal(n.editableGeometry.segments[0].meta.massKg,undefined);assert.equal(n.projectCatalogRows[0].weightKgPerM.value,15);
 const state={network3d:n},input=prepareNetworkStaticInput(state);near(runNetworkForeground(state,input).result.results.nodeResults.A.reaction[2],300,'portable refreeze');
});
test('S05 G5 resolved common case inherits live authority without erasing separate case snapshot',()=>{
 const base={catalogAuthority:'LIVE',componentRows:[s05Row(15)]};
 const common=settingsFor(base,{settingsBasis:'RESOLVED',settings:{catalogAuthority:'FROZEN'}}),separate=settingsFor(base,{settingsBasis:'RESOLVED',settings:{catalogAuthority:'FROZEN',componentRows:[s05Row(10)]}});
 assert.equal(common.catalogAuthority,'LIVE');assert.equal(common.componentRows[0].weightKgPerM.value,15);assert.equal(separate.catalogAuthority,'FROZEN');assert.equal(separate.componentRows[0].weightKgPerM.value,10);
});

import {componentPropertyPatch} from '../src/engine/project/componentPropertyEdits.js';
import {applyNetworkComponents as compileS05} from '../src/engine/project/physicalInputCompiler.js';
import {resolveComponentMass as resolveS05Mass} from '../src/engine/props/componentMass.js';
test('S05 C4 clear inherited identity and stale source claim through ordinary editor patch',()=>{
 const {route}=s05State(),g=route.geometry,patch=componentPropertyPatch(g,{},'P','catalogRowId',''),out=compileS05(g,{componentOverrides:patch});
 assert.equal(patch.P.catalogRowId,null);assert.equal(out.segments[0].meta.catalogRowId,undefined);assert.equal(out.segments[0].meta.massKg,undefined);assert.equal(g.segments[0].meta.massKg,20);
 assert.equal(resolveS05Mass(out.segments[0],[s05Row(15)]).basis,'GEOMETRIC_ESTIMATE');
});
test('S05 C5 switch total mass to rate then clear and re-adopt source, including zero',()=>{
 const {route}=s05State(),g=route.geometry;let patch=componentPropertyPatch(g,{},'P','massKgPerM',7);
 let m=compileS05(g,{componentOverrides:patch}).segments[0];assert.equal(m.meta.massKg,undefined);assert.equal(m.meta.massKgPerM,7);assert.equal(m.meta.massBasis,'USER_OVERRIDE');
 patch=componentPropertyPatch(g,patch,'P','massKg',0);m=compileS05(g,{componentOverrides:patch}).segments[0];assert.equal(m.meta.massKg,0);assert.equal(m.meta.massKgPerM,undefined);
 patch=componentPropertyPatch(g,patch,'P','massKg',null);m=compileS05(g,{componentOverrides:patch}).segments[0];assert.equal(m.meta.massKg,undefined);assert.equal(resolveS05Mass(m,[s05Row(15)]).massKgPerM,15);
});
test('S05 G6 shared owner catalog clearing reaches all children but preserves explicit child override',()=>{
 const {route}=s05State(),base=route.geometry.segments[0],spec={catalogRowId:s05Id,massKg:20,massBasis:'SOURCE_VALUE'},a={...base,id:'P1',meta:{...base.meta,massOwnerId:'P',massOwnerSpec:spec}},b={...base,id:'P2',meta:{...base.meta,massOwnerId:'P',massOwnerSpec:spec,massScope:'CHILD',massKg:0,massBasis:'USER_OVERRIDE'}},g={...route.geometry,segments:[a,b]};
 const patch=componentPropertyPatch(g,{},'P1','catalogRowId',''),out=compileS05(g,{componentOverrides:patch});
 for(const s of out.segments){assert.equal(s.meta.massOwnerSpec.catalogRowId,undefined);assert.equal(s.meta.massOwnerSpec.massKg,undefined);}
 assert.equal(out.segments[1].meta.massKg,0);assert.equal(spec.massKg,20);
});
test('S05 G7 six component kinds use exact current source family and never retain removed identity',()=>{
 for(const [type,family] of [['PIPE','PIPE'],['ELBOW','FITTING'],['TEE','FITTING'],['REDUCER','REDUCER'],['VALVE','VALVE'],['FLANGE','FLANGE']]){
  const id=family+'|'+type,source={id,componentType:family,subtype:type,odMm:114.3,wallMm:6.02,weights:{weightKg:{value:11,basis:'SOURCE_VALUE'}},weightKgPerM:{value:7,basis:'SOURCE_VALUE'}},s={id:'M',type,diameter:114.3,thickness:6.02,meta:{catalogRowId:id}};
  const m=resolveS05Mass(s,[source]);assert.equal(type==='PIPE'?m.massKgPerM:m.massKg,type==='PIPE'?7:11);
  const out=compileS05({segments:[s]},{componentOverrides:{M:{catalogRowId:null}}}).segments[0];assert.equal(out.meta.catalogRowId,undefined);assert.equal(resolveS05Mass(out,[source]).basis,'GEOMETRIC_ESTIMATE');
 }
});

import {portableCatalogRefreshPatch} from '../pipetools/js/network3d/portableProject.js';
import {readCache,writeCache,invalidateCache} from '../pipetools/js/loaders/cacheStore.js';
test('S05 G8 refreshing portable common source preserves separate case definitions and explicit pressure zero',()=>{
 const {route}=s05State(),spec={cases:[{id:'COMMON',settingsBasis:'RESOLVED',settings:{pressureMPa:0}},{id:'SEPARATE',settingsBasis:'RESOLVED',settings:{componentRows:[s05Row(10)],catalogAuthority:'FROZEN',pressureMPa:0}}],ranges:[]};
 const p=capturePortableProject({id:'S05-REFRESH',name:'Refresh',geometry:route.geometry,settings:route.settings,caseSpec:spec,rows:[s05Row(15)],linked:true}),n=openPortableProject(p),next=reconcilePortablePatch(n,portableCatalogRefreshPatch(n));
 assert.deepEqual(next.projectCaseSpec,n.projectCaseSpec);assert.equal(next.projectCatalogRows,undefined);assert.equal(next.frameSettings.catalogAuthority,'LIVE');assert.equal(next.projectCaseSpec.cases[1].settings.catalogAuthority,'FROZEN');assert.equal(next.projectCaseSpec.cases[0].settings.pressureMPa,0);
});
test('S05 G9 invalidating one source cache never changes unrelated family entries',()=>{
 const a='S05::PIPE',b='S05::VALVE';writeCache(a,[s05Row(10)]);writeCache(b,[{id:'VALVE|A'}]);invalidateCache(a);assert.equal(readCache(a),null);assert.deepEqual(readCache(b),[{id:'VALVE|A'}]);invalidateCache(b);
});

import {runBuiltInEngineBenchmarks} from '../pipetools/js/reports/ui.js';
import {runBenchmarkSuite} from '../src/validation/benchmarkRunner.js';
test('S06 C1 existing Reports runner executes 18 actual linked physical cases and signed references',()=>{
 const b=runBuiltInEngineBenchmarks(),physical=b.cases.filter(c=>c.scope==='PHYSICAL_STATIC'),signed=physical.flatMap(c=>c.rows.filter(r=>r.kind==='SIGNED_REACTION'));assert.equal(physical.length,18);assert.equal(signed.length,540);assert.deepEqual(physical.map(c=>c.id),[...Array.from({length:12},(_,i)=>'B'+(i+1)),...Array.from({length:6},(_,i)=>'SB-0'+(i+1))]);assert.equal(b.status,'PASSED',JSON.stringify(b.cases.filter(c=>!c.passed).map(c=>({id:c.id,error:c.error,rows:c.rows.filter(r=>!r.passed)}))));assert.ok(signed.every(r=>r.passed&&Number.isFinite(r.actual)&&Number.isFinite(r.expected)));
});
test('S06 C2 reversed signed reaction fails despite identical magnitude',()=>{const r=runBenchmarkSuite([{id:'reverse',run:()=>({force:500}),assertions:[{path:'force',expected:-500,absTol:1e-6,relTol:1e-6}]}]);assert.equal(r.status,'FAILED');assert.equal(r.cases[0].rows[0].absError,1000);});
test('S06 C3 missing and nonfinite values fail individual rows without hiding later checks',()=>{const r=runBenchmarkSuite([{id:'missing',run:()=>({valid:2,nan:NaN}),assertions:[{path:'missing',expected:0},{extract:()=>{throw Error('missing reference');},expected:0},{path:'nan',expected:0},{path:'valid',expected:2}]}]);assert.equal(r.cases[0].passedCount,1);assert.equal(r.cases[0].totalCount,4);assert.equal(r.cases[0].rows[1].extractionError,'missing reference');});
test('S06 G1 numerical tolerance and workspace survive report export',()=>{const r=runBenchmarkSuite([{id:'detail',reference:'hand calculation',inputs:{L:1000},run:()=>({f:10}),assertions:[{path:'f',expected:10,unit:'N',workspace:'rack',kind:'SIGNED_REACTION',absTol:1e-6,relTol:1e-7}]}]);const q=JSON.parse(JSON.stringify(r)).cases[0];assert.equal(q.inputs.L,1000);assert.equal(q.reference,'hand calculation');assert.equal(q.rows[0].unit,'N');assert.equal(q.rows[0].workspace,'rack');assert.equal(q.rows[0].absTol,1e-6);});
test('S06 G2 original four Reports groups remain alongside physical input evidence',()=>{const b=runBuiltInEngineBenchmarks();assert.equal(b.cases.length,22);assert.ok(b.cases.some(c=>c.id==='BM-03-CLAPEYRON-LIFTOFF'));assert.ok(b.cases.some(c=>c.id==='B12'));assert.ok(b.cases.filter(c=>c.scope==='PHYSICAL_STATIC').every(c=>c.inputs?.geometry?.nodes?.length));});

import {inspectPhysicalProject} from '../src/validation/projectDiagnostics.js';
import {activeProjectKey,runActiveProjectValidation} from '../pipetools/js/reports/activeProjectValidation.js';
import {editRoute} from '../pipetools/js/network3d/geometryEditor.js';
function authoredValidationState(){
 const sd=createInitialSectionDesignerState(),line=sd.lines[0],geometry={unit:'mm',nodes:[],segments:[]};
 let g=editRoute(geometry,{kind:'addNode'});g=editRoute(g,{kind:'addNode'});
 for(const [id,x] of [['N1',0],['N2',2000]]){for(const [key,value] of [['x',x],['y',0],['z',0],['restraint',id==='N1'?'ANCHOR':'FREE']])g=editRoute(g,{kind:'node',id,key,value});}
 g=editRoute(g,{kind:'node',id:'N1',key:'rackGroup',value:'G1'});g=editRoute(g,{kind:'addMember'});
 for(const [key,value] of [['startNodeId','N1'],['endNodeId','N2'],['diameter',114.3],['thickness',6.02],['material','Carbon Steel']])g=editRoute(g,{kind:'member',id:'M1',key,value});
 g.segments[0].meta={...g.segments[0].meta,modulusMPa:200000,explicitModulusOverride:true,poisson:.3,thermalStrain:0,explicitStrainOverride:true,massKg:20,fluidDensityKgM3:0,insulationMm:0};
 const settings={accelerationMmS2:[0,0,-10000],thermalEnabled:false,nodeOverrides:{N2:{loads:{x:1000,z:-1000}}},componentRows:[]};
 line.physicalRoute=captureRackPhysicalRoute({geom:g,settings,staticCaseId:'BASE'},'BASE');
 return {sectionDesigner:{...sd,lines:[line],selectedLineId:line.id},network3d:{sourceMode:'sectionLine',rackInputMode:'physical',sourceRackCaseId:'BASE',solverId:'spatial-frame-3d'},bundleState:{screening2d:{mode:'RACK_LINKED_STATIC',rackCaseId:'BASE'}},pipeCatalogRows:[],flangeCatalogRows:[]};
}
test('S07 C1 ordinary authored route gives independent signed support reactions in all three active project reports',()=>{
 const s=authoredValidationState(),before=JSON.stringify(s),v=runActiveProjectValidation(s,1,'2026-12-09');assert.equal(v.workspaces.length,3);assert.equal(JSON.stringify(s),before);
 for(const w of v.workspaces){assert.equal(w.rows.length,12);near(w.reactions.N1.reaction[0],-1000,'axial');near(w.reactions.N1.reaction[2],1200,'vertical');near(w.reactions.N1.reaction[4],-2200000,'moment');assert.equal(w.rows.find(r=>r.id==='EQUILIBRIUM').status,'PASS');assert.equal(w.rows.find(r=>r.id==='MASS').status,'PASS');}
});
test('S07 C2 ordinary edit, explicit zero, save/reopen invalidates previous report and updates signed reaction',()=>{
 const s=authoredValidationState(),key=activeProjectKey(s),id=s.sectionDesigner.selectedLineId,view=rackPhysicalEditorView(s),patch=updateBoundaryField(view,'N2','BASE','loads','x',0),edited=applyRackPhysicalEditorPatch(s,id,patch);s.sectionDesigner=edited.sectionDesigner;
 assert.notEqual(activeProjectKey(s),key);const snap=JSON.parse(JSON.stringify(engineeringSnapshot(s))),reopened={sectionDesigner:createInitialSectionDesignerState(),network3d:{},bundleState:s.bundleState};restoreEngineeringSnapshot(reopened,snap);const v=runActiveProjectValidation(reopened,2,'2026-12-09');
 for(const w of v.workspaces){near(w.reactions.N1.reaction[0],0,'cleared x');near(w.reactions.N1.reaction[2],1200,'unrelated gravity and z');assert.equal(w.revision,1);}
});
test('S07 C3 invalid authored endpoint and missing catalog are visible, absent solve cannot pass equilibrium',()=>{
 const s=authoredValidationState(),line=s.sectionDesigner.lines[0];line.physicalRoute.geometry.segments[0].endNodeId='MISSING';line.physicalRoute.geometry.segments[0].meta.catalogRowId='PIPE|MISSING';
 const g=line.physicalRoute.geometry,v=inspectPhysicalProject({geometry:g,settings:line.physicalRoute.settings,error:'Unsolved invalid route'});
 assert.equal(v.rows.find(r=>r.id==='GEOMETRY').status,'WARNING');assert.equal(v.rows.find(r=>r.id==='CATALOG').status,'WARNING');assert.equal(v.rows.find(r=>r.id==='EQUILIBRIUM').status,'NOT_RUN');assert.notEqual(v.status,'PASS');
});
test('S07 G1 active report detects missing fluid/insulation, incomplete pressure draft and unmapped reactions',()=>{
 const s=authoredValidationState(),line=s.sectionDesigner.lines[0],m=line.physicalRoute.geometry.segments[0].meta;delete m.fluidDensityKgM3;delete m.insulationMm;delete line.physicalRoute.geometry.nodes[0].meta.rackGroup;line.physicalRoute.settings.pressureSurfaces=[{id:'draft',kind:'CLOSED_END',segmentId:'',end:'END'}];line.physicalRoute.editorInputs={};
 const v=runActiveProjectValidation(s,3,'2026-12-09');for(const w of v.workspaces){assert.equal(w.rows.find(r=>r.id==='MASS').status,'WARNING');assert.equal(w.rows.find(r=>r.id==='PRESSURE').status,'WARNING');assert.equal(w.rows.find(r=>r.id==='RACK_TRANSFER').status,'WARNING');}
});
test('S07 G2 report keeps sample and unsupported method distinguishable, no invented active static result',()=>{
 const s=authoredValidationState();s.network3d={sourceMode:'orthogonal3d',solverId:'modal-frame-3d'};const v=runActiveProjectValidation(s,4,'2026-12-09'),n=v.workspaces.find(w=>w.workspace==='NETWORK_3D');assert.equal(n.sourceKind,'SAMPLE_OR_LOCAL');assert.equal(n.rows.find(r=>r.id==='EQUILIBRIUM').status,'NOT_RUN');assert.deepEqual(n.reactions,{});
});

import {auditGlobalWrench,verifyDimensionedWrench} from '../src/engine/frame/wrenchAudit.js';
test('S07 C4 force imbalance cannot be hidden by a large independent torsional moment',()=>{
 const nodes=[{x:0,y:0,z:0}],audit=auditGlobalWrench(nodes,[1000,0,0,1e9,0,0],[-900,0,0,-1e9,0,0]),v=verifyDimensionedWrench(audit);
 assert.equal(audit.forceResidualN[0],100);assert.equal(audit.momentResidualNmm[0],0);assert.equal(v.passed,false);assert.equal(v.checks[0].passed,false);assert.equal(v.checks[3].passed,true);
});
test('S07 G3 actual assembled force and moment audit closes in each authored workspace',()=>{
 const s=authoredValidationState(),v=runActiveProjectValidation(s,5,'2026-12-09');
 for(const w of v.workspaces){const q=w.rows.find(r=>r.id==='EQUILIBRIUM');assert.equal(q.status,'PASS');assert.equal(q.values.dimensionedChecks.length,6);assert.ok(q.values.dimensionedChecks.every(c=>c.passed));assert.equal(q.values.wrench.basis,'ACTUAL_ASSEMBLED_MECHANICAL_AND_SUPPORT_WRENCH_AT_GLOBAL_ORIGIN');}
 const n=[{x:0,y:0,z:0},{x:2000,y:0,z:0}],a=auditGlobalWrench(n,[0,0,0,0,0,0,0,0,-1000,0,0,0],[0,0,1000,0,-2000000,0,0,0,0,0,0,0]);
 assert.deepEqual(a.forceResidualN,[0,0,0]);assert.deepEqual(a.momentResidualNmm,[0,0,0]);assert.equal(a.momentScaleNmm[1],4000000);
});

import {pressureActionOwnership} from '../src/engine/frame/pressureActionOwnership.js';
test('S09A C1 closed terminal ownership recovers axial stress, VM and Poisson displacement once',()=>{
 const g={...ownedGeometry,unit:'mm',nodes:[{...ownedGeometry.nodes[0],restraint:'ANCHOR'},ownedGeometry.nodes[1]],segments:ownedGeometry.segments.map(s=>({...s,material:'Carbon Steel',meta:{modulusMPa:200000,thermalStrain:0,poisson:.3,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0}}))};
 const A=Math.PI/4*(114.3**2-(114.3-2*6.02)**2),sigma=ownedForce/A,vm=Math.sqrt(3)*2*114.3**2/(114.3**2-(114.3-2*6.02)**2);
 for(const axialBasis of ['MEMBRANE_ONLY','CLOSED_END_EXTENSION','AXIAL_INCLUDED_IN_FRAME']){
 const s={accelerationMmS2:[0,0,0],pressureMPa:2,thermalEnabled:false,pressure:{internalMPa:2,externalMPa:0,axialBasis},pressureSurfaces:[ownedCap]},f=solveSpatialFrameKernel(g,s),p=f.results.elementResults.P.pressureCombinedPeak.result.governing;
 near(p.axialMPa,sigma,'axial once');near(p.vonMisesMPa,vm,'VM');near(f.results.nodeResults.B.displacement[0],1000*.4*sigma/200000,'extension');near(f.results.nodeResults.A.reaction[0],-ownedForce,'thrust');
 }
});
test('S09A C2 equal unowned explicit vectors are retained; common physical ID deduplicates',()=>{
 const vectors=[{nodeId:'B',forceN:[1000,0,0]},{nodeId:'B',forceN:[1000,0,0]}];const a=ownedSolve({pressureThrusts:vectors}),b=ownedSolve({pressureThrusts:vectors.map(v=>({...v,actionId:'same'}))});near(a.loads.get('B')[0],2000,'separate actions');near(b.loads.get('B')[0],1000,'shared action');assert.ok(a.warnings.some(x=>x.includes('both contributions retained')));
});
test('S09A C3 both replacement mass directions clear the superseded inherited value',()=>{
 for(const [original,key,value] of [[{massKg:20},'massKgPerM',7],[{massKgPerM:20},'massKg',0]]){const g={segments:[{id:'P',meta:{...original,massBasis:'USER_OVERRIDE'}}]};let p=componentPropertyPatch(g,{},'P',key,value);p=componentPropertyPatch(g,p,'P',key,null);const m=compileS05(g,{componentOverrides:p}).segments[0].meta;assert.equal(m.massKg,undefined);assert.equal(m.massKgPerM,undefined);}
});
test('S09A C4 capture live route strips stale source-owned mass but retains user zero',()=>{
 const {route}=s05State(),g={...route.geometry,segments:route.geometry.segments.map(s=>({...s,meta:{...s.meta,massKg:60,massBasis:'SOURCE_VALUE',massSource:'prior'}}))},settings={...route.settings,catalogAuthority:'LIVE',componentRows:[s05Row(15)]};
 const a=captureRackPhysicalRoute({geom:g,settings},'BASE');assert.equal(a.settings.catalogAuthority,'FROZEN');assert.equal(resolveS05Mass(a.geometry.segments[0],a.settings.componentRows).massKgPerM,15);
 const b=captureRackPhysicalRoute({geom:{...g,segments:g.segments.map(s=>({...s,meta:{...s.meta,massKg:0,massBasis:'USER_OVERRIDE'}}))},settings},'BASE');assert.equal(resolveS05Mass(b.geometry.segments[0],b.settings.componentRows).massKg,0);
});
test('S09A G1 independent disconnected pressure circuit unaffected; branch ownership not inferred',()=>{
 const g={...ownedGeometry,nodes:[{...ownedGeometry.nodes[0],restraint:'ANCHOR'},ownedGeometry.nodes[1],{id:'C',x:0,y:100,z:0},{id:'D',x:1000,y:100,z:0},{id:'E',x:500,y:500,z:0}],segments:[...ownedGeometry.segments,{...ownedGeometry.segments[0],id:'Q',startNodeId:'C',endNodeId:'D'}]},settings={pressureMPa:2,pressure:{internalMPa:2,axialBasis:'MEMBRANE_ONLY'}};
 const a=ownedSolve({pressureSurfaces:[ownedCap]}),own=pressureActionOwnership(g,a.records,settings);assert.equal(own.P.basis,'VERIFIED_STRAIGHT_TERMINAL_ACTION');assert.equal(own.Q,undefined);assert.equal(pressureActionOwnership(ownedGeometry,a.records,settings).P.basis,'AMBIGUOUS_CONNECTED_PRESSURE_ACTION');
 const branched={...g,segments:[...g.segments,{...g.segments[0],id:'R',startNodeId:'A',endNodeId:'E'}]};assert.equal(pressureActionOwnership(branched,a.records,settings).P.basis,'AMBIGUOUS_CONNECTED_PRESSURE_ACTION');
});

import {benchmarkSummary} from '../pipetools/js/reports/benchmarkDetails.js';
import {auditRackTransfer} from '../src/validation/rackTransferAudit.js';
test('S09B C1 input identity changes for geometry tolerance and changed same-ID source data',()=>{
 const s=authoredValidationState(),base=activeProjectKey(s);s.network3d.connectionToleranceMm=5;assert.notEqual(activeProjectKey(s),base);const k=activeProjectKey(s);s.pipeCatalogRows=[s05Row(15)];assert.notEqual(activeProjectKey(s),k);const p=activeProjectKey(s);s.pipeCatalogRows=[s05Row(16)];assert.notEqual(activeProjectKey(s),p);
});
test('S09B C2 failed benchmark preserves all planned signed rows and exports unavailable evidence',()=>{
 const a=runBenchmarkSuite([{id:'A',scope:'PHYSICAL_STATIC',run:()=>({x:1}),assertions:[{path:'x',expected:1,kind:'SIGNED_REACTION'}]},{id:'B',scope:'PHYSICAL_STATIC',run:()=>{throw Error('bad topology');},assertions:[{path:'x',expected:1,kind:'SIGNED_REACTION',unit:'N'}]}]);assert.deepEqual(benchmarkSummary(a).signed,{passed:1,total:2});assert.equal(a.cases[1].rows[0].status,'NOT_RUN');assert.equal(a.cases[1].rows[0].passed,false);
});
test('S09B C3 actual rack transfer independent signed checks reject duplicated and wrong group forces',()=>{
 const s=authoredValidationState(),r=solveRackProjectKernel(s.sectionDesigner),id=s.sectionDesigner.selectedLineId,g=r.results.geometries[id],frame=r.results.frameResults[id],groups=r.results.supportGroups,ctx={geometry:g,frame,lineId:id,groups,allFrames:r.results.frameResults,allGeometries:r.results.geometries};
 const good=auditRackTransfer(ctx);assert.equal(good.status,'PASS');assert.equal(good.values.checks.length,6);
 const bad=JSON.parse(JSON.stringify(groups)),q=Object.values(bad)[0];q.pipeOnRackForceN[2]*=-1;assert.equal(auditRackTransfer({...ctx,groups:bad}).status,'FAIL');q.contributors.push(q.contributors[0]);assert.ok(auditRackTransfer({...ctx,groups:bad}).issues.some(x=>x.includes('duplicate contributor')));
});
test('S09B G1 actual active report checks emitted rack transfer for all three workspaces',()=>{
 const s=authoredValidationState(),v=runActiveProjectValidation(s,9,'2026-12-09');for(const w of v.workspaces){const q=w.rows.find(r=>r.id==='RACK_TRANSFER');assert.equal(q.status,'PASS');assert.equal(q.values.verifiedGroups,1);assert.equal(q.values.checks.length,6);assert.ok(q.values.checks.every(c=>c.passed));}
});
test('S09B G2 resolved reducer outlet wall retained in actual applied section ledger',()=>{
 const g={...ownedGeometry,unit:'mm',nodes:[{...ownedGeometry.nodes[0],restraint:'ANCHOR'},ownedGeometry.nodes[1]],segments:[{...ownedGeometry.segments[0],type:'REDUCER',material:'Carbon Steel',meta:{outletOdMm:88.9,outletWallMm:5.49,modulusMPa:200000,thermalStrain:0,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0}}]};
 const settings={accelerationMmS2:[0,0,0],thermalEnabled:false},frame=solveSpatialFrameKernel(g,settings),section=frame.results.massProperties.rows[0].sections[0];assert.equal(section.outletWallMm,5.49);
 const raw={...g,segments:g.segments.map(s=>({...s,meta:{...s.meta,outletWallMm:undefined}}))};assert.equal(inspectPhysicalProject({geometry:raw,settings,frame}).rows.find(r=>r.id==='SECTION').status,'PASS');
});

import {solveCanonicalFlexibility as solveB0Physical} from '../src/engine/flexibility/canonicalProject.js';
const b0Row=(report,id)=>report.rows.find(r=>r.id===id);
test('R03-B0 actual authored project, both methods and three consumers',()=>{
 for(const method of ['piping-load-cases','physical-flexibility-cases']){
  const s=authoredValidationState(),g=s.sectionDesigner.globalSettings;
  g.staticAnalysisMethod=method;g.frameSettings={...g.frameSettings,staticAnalysisMethod:method};
  s.network3d.solverId=method;
  const v=runActiveProjectValidation(s,11,'2026-12-10');
  assert.equal(v.workspaces.length,3);
  for(const w of v.workspaces){
   assert.equal(w.rows.length,12);assert.equal(w.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D',method==='physical-flexibility-cases');
   near(w.reactions.N1.reaction[0],-1000,'B0 axial');near(w.reactions.N1.reaction[2],1200,'B0 gravity');near(w.reactions.N1.reaction[4],-2200000,'B0 moment');
   near(b0Row(w,'MASS').values.appliedKg,20,'B0 actual mass');assert.equal(b0Row(w,'MASS').status,'PASS');
   assert.equal(b0Row(w,'EQUILIBRIUM').status,'PASS');assert.ok(!['FAIL','NOT_RUN'].includes(b0Row(w,'SOLUTION').status));
  }
 }
});
function b0Frame(){
 const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:2000,y:0,z:0,restraint:'FREE'}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:114.3,thickness:6.02,material:'Explicit',meta:{modulusMPa:200000,shearModulusMPa:80000,thermalStrain:0,massKg:85.1,fluidDensityKgM3:0,insulationMm:0}}]};
 const settings={thermalEnabled:false,accelerationMmS2:[0,0,-10000],nodeOverrides:{B:{loads:{x:1000,z:-1000}}}};
 const frame=solveB0Physical(geometry,settings);assert.ok(frame.results.nodeResults,frame.warnings?.join('; '));
 return {geometry,settings,frame};
}
test('R03-B0 actual mass and independent global wrench, with deliberate corruptions',()=>{
 const x=b0Frame(),v=inspectPhysicalProject(x);near(b0Row(v,'MASS').values.appliedKg,85.1,'B0 applied mass');assert.equal(b0Row(v,'EQUILIBRIUM').status,'PASS');
 near(x.frame.results.nodeResults.A.reaction[2],1851,'B0 signed vertical');near(x.frame.results.nodeResults.A.reaction[4],-2851000,'B0 signed moment');
 const badMass=structuredClone(x);badMass.frame.results.totalMassKg+=1;assert.equal(b0Row(inspectPhysicalProject(badMass),'MASS').status,'FAIL');
 const badForce=structuredClone(x);badForce.frame.results.nodeResults.A.reaction[2]+=100;assert.equal(b0Row(inspectPhysicalProject(badForce),'EQUILIBRIUM').status,'FAIL');
 const badMotion=structuredClone(x);badMotion.frame.results.nodeResults.B.displacement[2]+=1;assert.equal(b0Row(inspectPhysicalProject(badMotion),'SOLUTION').status,'FAIL');
});
test('R03-B0 missing force-method evidence cannot pass mass or equilibrium',()=>{
 const x=b0Frame();delete x.frame.results.inputRecords;delete x.frame.results.diagnostics;
 const v=inspectPhysicalProject(x);assert.equal(b0Row(v,'MASS').status,'NOT_RUN');assert.equal(b0Row(v,'EQUILIBRIUM').status,'NOT_RUN');
});

import {runS2FamilyMatrix} from './s2-engineering-family-matrix.mjs';
test('S2-A five source families × six named states × both methods, independent signed statics and three ranges',()=>{const rows=runS2FamilyMatrix();console.log('S2_FAMILY_MATRIX '+JSON.stringify(rows));});
