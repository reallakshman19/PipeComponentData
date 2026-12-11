import test from 'node:test';
import assert from 'node:assert/strict';
import {createInitialBundleState,toggleBundleUnits} from '../pipetools/js/bundle/bundleState.js';
import {solveLoop,solveRack,solveSimplified} from '../pipetools/js/bundle/bundleMath.js';
import {solveLinkedRackStatic} from '../pipetools/js/bundle/linkedRackStatic.js';
import {solveSectionStructural3d} from '../pipetools/js/sectionDesigner/structuralFrameView.js';
import {createInitialSectionDesignerState,reduceSectionDesignerState} from '../pipetools/js/sectionDesigner/state.js';
import {buildLoopSyncFromSectionLine,buildRackSyncFromSectionLine} from '../pipetools/js/bundle/bundleEngineBridge.js';
import {solveSimplified2DKernel} from '../src/engine/screening/simplified2d.js';
import {visibleModule,visibleBundleTab,visibleSectionTab,reconcileVisibleNavigation} from '../pipetools/js/settings/analysisVisibility.js';
import {engineeringSnapshot,restoreEngineeringSnapshot} from '../pipetools/js/storage/engineeringSession.js';
import {rackOwnerMethod,PHYSICAL_METHOD,REFERENCE_METHOD} from '../src/engine/project/analysisMethod.js';
import {standaloneEngineeringRecord} from '../pipetools/js/bundle/standaloneEngineeringRecord.js';
import {signedReactionCsv} from '../src/engine/frame/staticResults.js';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const paths=[['Network','activeModule','3D Stress & Network','2D Bundle Calc',visibleModule],['Bundle shared','activeSubTab','project','simp',visibleBundleTab],['Rack structural','centerTab','structural3d','section',visibleSectionTab],['Rack shared','centerTab','sharedProject','section',visibleSectionTab]];
for(const [name,key,advanced,basic,visible] of paths)for(const mode of ['hidden','shown','restored hidden'])test('visibility '+name+' / '+mode,()=>{
 const b=createInitialBundleState(),sd=createInitialSectionDesignerState(),state={settings:{showAdvanced3d:mode!=='hidden'},activeModule:'2D Bundle Calc',bundleState:b,sectionDesigner:sd,network3d:{solverId:'contact-history',contacts:[{id:'C1'}]}};
 const target=key==='activeModule'?state:key==='activeSubTab'?b:sd.ui;target[key]=advanced;const before=JSON.stringify({network:state.network3d,lines:sd.lines,loop:b.loop,segments:b.simpSegments});
 if(mode==='restored hidden'){const saved=JSON.parse(JSON.stringify(engineeringSnapshot(state)));restoreEngineeringSnapshot(state,saved);state.settings.showAdvanced3d=false;}
 reconcileVisibleNavigation(state);const after=key==='activeModule'?state:key==='activeSubTab'?state.bundleState:state.sectionDesigner.ui;
 assert.equal(after[key],mode==='shown'?advanced:basic);assert.equal(visible(advanced,state.settings),mode==='shown');assert.equal(JSON.stringify({network:state.network3d,lines:state.sectionDesigner.lines,loop:state.bundleState.loop,segments:state.bundleState.simpSegments}),before);
});
const D=114.3,t=6.02,E=200000,eps=.0012,F=E*Math.PI*t*(D-t)*eps,L=2000,ft=L/304.8,psi=E/.006894757293168;
function bundle(method){const b=createInitialBundleState({bundleUnits:'Imperial',defaultStaticMethod:method});const row={nps:'4',sch:'40',temp:220,installTemp:70,mat:'Carbon Steel',sectionRef:{id:'P',nps:4,schedule:'40',odMm:D,wallMm:t,dryWeightKgPerM:16},materialProps:{E_psi:psi,expansionInPer100ft:eps*1200,warnings:[]}};b.loop={...b.loop,...row,stress:30000,s:ft,w:1,h:0};b.simpHeader={...b.simpHeader,...row,sa:30000,startRestraint:'ANCHOR',endRestraint:'ANCHOR'};b.simpSegments=[{id:'S',axis:'X',len:ft}];b.rackRows=[{...b.rackRows[0],...row,startAnch:0,endAnch:ft,spacing:ft,loopWidth:1,loopDepth:0}];return b;}
function rack(method){const sd=createInitialSectionDesignerState('default',method),s=solveSimplified(bundle(method));assert.ok(s.valid,s.error);const settings={...s.frameSettings,staticAnalysisMethod:REFERENCE_METHOD,catalogAuthority:'FROZEN',componentRows:[]};const line={...sd.lines[0],id:'R',sizeNps:4,schedule:'40',odMm:D,wallMm:t,modulusPsi:psi,expansionInPer100ft:eps*1200,loopOverrides:{W_ft:1,H_ft:0},physicalRoute:{schema:'rack-physical-route/v1',geometry:s.geometry,settings}};return {...sd,selectedLineId:'R',lines:[line],globalSettings:{...sd.globalSettings,bays:[{id:'B',spanFt:ft}]}};}
function actualFrame(f,expected){assert.ok(f);assert.equal(f.methodId==='PHYSICAL_FORCE_FLEXIBILITY_3D',expected===PHYSICAL_METHOD);assert.ok(f?.results?.nodeResults);near(f.results.nodeResults.N0.reaction[0],F);near(f.results.nodeResults.N1.reaction[0],-F);}
for(const method of ['auto',PHYSICAL_METHOD,REFERENCE_METHOD]){
 const expected=method===REFERENCE_METHOD?REFERENCE_METHOD:PHYSICAL_METHOD;
 test('method '+method+' / Loop',()=>{const r=solveLoop(bundle(method));assert.ok(r.valid,r.error);assert.equal(r.methodId,expected);near(r.anchorReactions[0].force[0],F/4.4482216152605);});
 test('method '+method+' / Bundle',()=>{const r=solveRack(bundle(method)).rows[0];assert.equal(r.methodId,expected);near(r.thermalLoads[0].forceN[0],-F);});
 test('method '+method+' / Simplified',()=>{const r=solveSimplified(bundle(method));assert.ok(r.valid,r.error);actualFrame(r.frame,expected);const record=standaloneEngineeringRecord(bundle(method),r);assert.ok(signedReactionCsv(record.output.reactions).includes('THERMAL'));});
 test('method '+method+' / Analytical 2D',()=>{const r=solveSimplified2DKernel({unit:'mm',nodes:[{id:'N0',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'N1',x:L,y:0,z:0,restraint:'ANCHOR'}],segments:[{id:'S',startNodeId:'N0',endNodeId:'N1'}],settings:{staticAnalysisMethod:method}},{od_in:D/25.4,wt_in:t/25.4,E_psi:psi,expansionInPer100ft:eps*1200,Sa_psi:30000,tOperate:220,tInstall:70});actualFrame(r.results.physical.frame,expected);});
 test('method '+method+' / Rack owner',()=>{const sd=rack(method),r=solveSectionStructural3d(sd,{});actualFrame(r.results.frameResults.R,expected);});
 test('method '+method+' / Linked rack',()=>{const sd=rack(method),r=solveLinkedRackStatic(sd,'BASE',{});assert.equal(r.result.analysisMethod.actual,expected);assert.ok(r.frame.results.nodeResults);near(r.frame.results.nodeResults.N0.reaction[0],F);near(r.frame.results.nodeResults.N1.reaction[0],-F);});
}
test('rack old nested setting wins, edits synchronize and source transfers agree',()=>{let sd=rack('auto');sd.globalSettings.frameSettings={staticAnalysisMethod:REFERENCE_METHOD};assert.equal(rackOwnerMethod(sd.globalSettings),REFERENCE_METHOD);assert.equal(buildLoopSyncFromSectionLine(sd.lines[0],sd,false).staticAnalysisMethod,REFERENCE_METHOD);sd=reduceSectionDesignerState(sd,{type:'UPDATE_GLOBAL',key:'staticAnalysisMethod',value:PHYSICAL_METHOD});assert.equal(sd.globalSettings.frameSettings.staticAnalysisMethod,PHYSICAL_METHOD);assert.equal(buildRackSyncFromSectionLine(sd.lines[0],sd,true).staticAnalysisMethod,PHYSICAL_METHOD);sd=reduceSectionDesignerState(sd,{type:'UPDATE_GLOBAL',key:'frameSettings',value:{staticAnalysisMethod:REFERENCE_METHOD}});assert.equal(sd.globalSettings.staticAnalysisMethod,REFERENCE_METHOD);});
test('engineering snapshot roundtrip preserves explicit and legacy method choices',()=>{const b=bundle(REFERENCE_METHOD);b.loop.staticAnalysisMethod=PHYSICAL_METHOD;b.simpSegments[0].pointMassKg=0;delete b.simpHeader.staticAnalysisMethod;const saved=JSON.parse(JSON.stringify(engineeringSnapshot({bundleState:b}))),target={bundleState:createInitialBundleState({defaultStaticMethod:'auto'}),settings:{bundleDefaults:{}}};restoreEngineeringSnapshot(target,saved);assert.equal(target.bundleState.loop.staticAnalysisMethod,PHYSICAL_METHOD);assert.equal(target.bundleState.simpHeader.staticAnalysisMethod,undefined);assert.equal(target.bundleState.simpSegments[0].pointMassKg,0);assert.equal(solveSimplified(target.bundleState).methodId,REFERENCE_METHOD);});

import {normalizeSchedule,resolveCatalogPipe,resolveRackLineSection} from '../src/engine/props/catalogBridge.js';
import {bundlePipeSection} from '../pipetools/js/bundle/bundleMath.js';
test('K1 missing catalog schedule never becomes an exact Schedule 40 selection',()=>{
 const rows=[{id:'P40',nps:4,schedule:'40',odMm:D,wallMm:t},{id:'UNKNOWN',nps:4,odMm:D,wallMm:t}];
 for(const value of [undefined,null,'','SCH ']){
  assert.equal(normalizeSchedule(value),'');
  assert.equal(resolveCatalogPipe(4,value,{pipeRows:rows}).missing,true);
  assert.equal(bundlePipeSection({nps:4,sch:value},rows).odMm,null);
 }
 const exact=resolveCatalogPipe(4,'SCH 40',{pipeRows:rows});assert.equal(exact.sourceId,'P40');
 const explicit=resolveRackLineSection({sizeNps:4,odMm:D,wallMm:t},{pipeRows:rows});assert.equal(explicit.sectionBasis,'EXPLICIT_SECTION');assert.equal(explicit.sourceId,null);
});
test('K1 schedule identity is unit invariant and unknown explicit sections retain their dimensions',()=>{
 const b=bundle(REFERENCE_METHOD),before=solveSimplified(b),si=solveSimplified(toggleBundleUnits(b,'SI'));
 assert.ok(before.valid&&si.valid);near(before.frame.results.nodeResults.N0.reaction[0],si.frame.results.nodeResults.N0.reaction[0]);
 const r=bundlePipeSection({nps:4,sch:null,sectionRef:{nps:4,schedule:null,odMm:D,wallMm:t,id:null}},[]);near(r.odMm,D);near(r.wallMm,t);
});

test('K1 mechanical-only route solves known force with missing expansion and preserves actual displacement',()=>{
 for(const method of [PHYSICAL_METHOD,REFERENCE_METHOD]){
  const b=bundle(method);b.simpHeader={...b.simpHeader,thermalMode:'MECHANICAL_ONLY',endRestraint:'FREE',endForceXN:10000,materialProps:{E_psi:psi,expansionInPer100ft:null,warnings:[]}};
  const r=solveSimplified(b);assert.ok(r.valid,r.error);assert.equal(r.frameSettings.thermalEnabled,false);
  near(r.frame.results.nodeResults.N0.reaction[0],-10000);near(r.frame.results.nodeResults.N1.displacement[0],10000*L/(E*Math.PI*t*(D-t)));
  assert.equal(r.caseId,'STATIC');
 }
});
test('K1 concurrent actual operating and sustained cases recover signed mechanical and thermal equilibrium',()=>{
 for(const method of [PHYSICAL_METHOD,REFERENCE_METHOD]){
  const b=bundle(method);b.rackRows[0]={...b.rackRows[0],loadCaseMode:'COMBINED',pressureMPa:0,pressureAxialBasis:'MEMBRANE_ONLY',insul:0,sg:0};
  const row=solveRack(b).rows[0],c=row.combined;assert.ok(c?.result,c?.warnings?.join('; '));
  const op=c.result.results.cases.OPERATING.frame,sus=c.result.results.cases.SUSTAINED.frame;
  const root=c.geometry.nodes[0].id;
  near(op.results.nodeResults[root].reaction[0],F);near(sus.results.nodeResults[root].reaction[0],0);
  for(const frame of [op,sus]){const z=Object.values(frame.results.nodeResults).reduce((sum,n)=>sum+(n.reaction?.[2]??0),0);near(z,16*L/1000*9.80665);}
  assert.equal(c.result.results.cases.SUSTAINED.effectiveSettings.thermalEnabled,false);
 }
});
import {signedThermalLoads} from '../pipetools/js/bundle/bundleRackLoads.js';
test('K2 reversed rack axis transforms force and moment as a proper rotation',()=>{
 const frame={route:{nodes:[{id:'A',pos:[1,2,3]}]},anchorReactions:[{nodeId:'A',reaction:[1,2,3,4,5,6]}]};
 const r=signedThermalLoads('P',frame,10,0)[0];
 assert.deepEqual(r.forceN,[1,2,-3]);assert.deepEqual(r.momentNmm,[4,5,-6]);near(r.offsetMm,-609.6);
});

import {bundleLineEngineeringRecord} from '../pipetools/js/bundle/standaloneEngineeringRecord.js';
test('K1 explicit nominal hydrotest and occasional cases, inherited operating pressure and exact archive authority',()=>{
 for(const method of [PHYSICAL_METHOD,REFERENCE_METHOD]){
  const b=bundle(method),row=b.rackRows[0];
  Object.assign(row,{loadCaseMode:'COMBINED',pressureMPa:2,pressureAxialBasis:'MEMBRANE_ONLY',insul:0,sg:0,codeCaseSpecText:JSON.stringify({edition:'NOMINAL_LINEAR_STATIC',cases:[{id:'OPE',category:'OPERATING'},{id:'HYD',category:'HYDROTEST',pressureMPa:3,pressureAxialBasis:'MEMBRANE',settings:{fluidDensityOverrideKgM3:1000,thermalEnabled:false}},{id:'OCC',category:'OCCASIONAL',settings:{accelerationMmS2:[0,1000,-9806.65]}}]})});
  const s=solveRack(b).rows[0],c=s.codeAssessment;assert.equal(c.status,'NOMINAL_LINEAR_STATIC');assert.ok(c.result?.cases?.HYD?.frame?.results?.nodeResults,c.warnings?.join('; '));
  const cases=c.result.cases;assert.equal(cases.OPE.effectiveSettings.pressure.internalMPa,2);assert.equal(cases.HYD.effectiveSettings.casePressure.internalMPa,3);assert.equal(cases.OCC.effectiveSettings.thermalEnabled,false);
  const dry=16*L/1000,fluid=Math.PI*(D-2*t)**2/4*L*1e-6;
  const root=c.inputs.geometry.nodes[0].id;
  for(const [id,mass] of [['OPE',dry],['HYD',dry+fluid],['OCC',dry]]){
   const frame=cases[id].frame;near(frame.results.totalMassKg,mass);
   near(Object.values(frame.results.nodeResults).reduce((sum,n)=>sum+n.reaction[2],0),mass*9.80665);
   assert.ok(frame.results.nodeResults[root]);
  }
  const actual=bundleLineEngineeringRecord(b,s,'AUTHORED');assert.deepEqual(actual.projectSpec.cases,c.inputs.cases);assert.equal(actual.details.result.results.cases.HYD.frame,cases.HYD.frame);
  assert.ok(actual.output.reactions.some(r=>r.caseId==='HYD'));assert.equal(actual.output.caseCoverage.HYD.pressureInput.internalMPa,3);assert.equal(actual.output.caseCoverage.OPE.pressureInput.internalMPa,2);assert.ok(bundleLineEngineeringRecord(b,s,'COMBINED').output.reactions.some(r=>r.caseId==='OPERATING'));
 }
});

import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {sharedProjectReview} from '../pipetools/js/project/sharedProjectReview.js';
for(const method of ['auto',PHYSICAL_METHOD,REFERENCE_METHOD]){
 const expected=method===REFERENCE_METHOD?REFERENCE_METHOD:PHYSICAL_METHOD;
 test('method '+method+' / Network inherited static',()=>{
  const sd=rack(method),state={settings:{showAdvanced3d:true},sectionDesigner:sd,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',solverId:'inherit-rack-static',sourceRackCaseId:'BASE',executionMode:'foreground'},pipeCatalogRows:[],flangeCatalogRows:[]};
  const input=prepareNetworkStaticInput(state),run=runNetworkForeground(state,input);assert.ok(run.result,run.warning);actualFrame(run.result.results.cases.BASE.frame,expected);
 });
 test('method '+method+' / Shared project review',()=>{
  const sd=rack(method),state={settings:{showAdvanced3d:true},sectionDesigner:sd,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',solverId:'inherit-rack-static',sourceRackCaseId:'BASE',executionMode:'foreground'},pipeCatalogRows:[],flangeCatalogRows:[]};
  const review=sharedProjectReview(state,{},'KERNEL_SHARED_REVIEW');assert.ok(review.details,review.html);actualFrame(review.details.result.results.cases.BASE.frame,expected);assert.equal(review.details.sourceId,'R');assert.equal(review.details.selectedCaseId,'BASE');assert.ok(review.output.reactions.some(r=>r.caseId==='BASE'));
 });
}

test('K2 standalone engineering record keeps declared zero and nonzero pressure separate from unknown',()=>{
 for(const method of [PHYSICAL_METHOD,REFERENCE_METHOD]){
  for(const value of [undefined,0,2]){
   const b=bundle(method);
   b.simpHeader={...b.simpHeader,thermalMode:'MECHANICAL_ONLY',pressureMPa:value,pressureAxialBasis:'MEMBRANE_ONLY'};
   const solved=solveSimplified(b),record=standaloneEngineeringRecord(b,solved);
   assert.ok(record,solved.error);
   const coverage=record.output.caseCoverage[solved.caseId],p=coverage.pressureInput;
   assert.equal(p.internalMPa,value??null);
   assert.equal(p.basis,value===undefined?'UNSPECIFIED':'DECLARED_CASE_INPUT');
   if(value!==undefined)assert.equal(p.axialBasis,'MEMBRANE_ONLY');
   assert.equal(record.details.result,solved.frame);
  }
 }
});

import {appendCaseFamily,appendNozzleCombination} from '../src/engine/frame/caseFamilies.js';
import {patchBasicCaseSpec} from '../pipetools/js/bundle/basicCodeEditor.js';
import {nozzleDecision,diagnoseDesign,designMetricChanges,measuredAlternatives} from '../pipetools/js/common/designDiagnosis.js';
import {prepareRackStudy,evaluateRackCandidate} from '../pipetools/js/bundle/rackDesignStudy.js';
test('R04-A explicit six case families reuse actual native solver and preserve authored cases',()=>{
 for(const method of [PHYSICAL_METHOD,REFERENCE_METHOD]){
  let cases=[];for(const family of ['OPERATING','SUSTAINED','EMPTY','FILLED','HYDROTEST','OCCASIONAL_PAIR'])cases=appendCaseFamily(cases,{id:family,family,pressureMPa:0,...(['FILLED','HYDROTEST'].includes(family)?{fluidDensityOverrideKgM3:1000}:{}),accelerationPlus:'0,0,-10000',accelerationMinus:'0,0,10000'});
  assert.equal(cases.length,7);const sd=rack(method);sd.globalSettings.rackCases=cases;const result=solveSectionStructural3d(sd,{}),actual=result.results.caseSet.lineCalculations.R.results.cases;
  for(const c of cases)assert.ok(actual[c.id]?.frame?.results?.nodeResults,c.id);
  assert.equal(actual.EMPTY.effectiveSettings.fluidDensityOverrideKgM3,0);assert.equal(actual.HYDROTEST.effectiveSettings.fluidDensityOverrideKgM3,1000);
  assert.equal(actual.SUSTAINED.effectiveSettings.thermalEnabled,false);assert.deepEqual(actual['OCCASIONAL_PAIR-'].effectiveSettings.accelerationMmS2,[0,0,10000]);
 }
});
test('R04-A generated native editor spec retains original properties, rejects duplicate and unspecified fluid',()=>{
 const original=JSON.stringify({edition:'NOMINAL_LINEAR_STATIC',cases:[{id:'existing',category:'OPERATING'}],ranges:[],codeProperties:{P:{material:'explicit'}}});
 const next=JSON.parse(patchBasicCaseSpec(original,'family',{id:'E',family:'EMPTY',pressureMPa:'0'}));
 assert.deepEqual(next.cases[0],{id:'existing',category:'OPERATING'});assert.equal(next.codeProperties.P.material,'explicit');
 assert.throws(()=>appendCaseFamily(next.cases,{id:'E',family:'EMPTY',pressureMPa:0}));assert.throws(()=>appendCaseFamily([],{id:'H',family:'HYDROTEST',pressureMPa:1}));
 assert.throws(()=>appendCaseFamily([],{id:'A',family:'OCCASIONAL_PAIR',accelerationPlus:'1,2',accelerationMinus:'1,2,3'}));
});
test('R04-B nozzle objective consumes actual rack result, missing vendor authority stays unknown',()=>{
 const sd=rack(REFERENCE_METHOD);
 const plan=prepareRackStudy(sd,{objective:'nozzle',maxNozzle:1});
 const missing=evaluateRackCandidate(sd,{}, {id:'R0',patch:{}},plan);assert.equal(missing.metrics.nozzle,null);assert.notEqual(missing.status,'WITHIN_SCREEN');
 sd.globalSettings.rackNozzlesJson=JSON.stringify([{id:'N',lineId:'R',nodeId:'N0',pointMm:[0,0,0],orientation:{radial:[1,0,0],longitudinal:[0,0,1]},allowables:{F_r:10000,F_l:10000,F_c:10000,M_r:1e8,M_l:1e8,M_c:1e8},allowableSource:'Declared benchmark',interactionMethod:'max'}]);
 const row=evaluateRackCandidate(sd,{}, {id:'R1',patch:{}},plan);
 assert.ok(row.decision.nozzle.coverage.expected>0);assert.ok(row.decision.nozzle.governing);near(row.metrics.nozzle,F/10000);
 assert.ok(row.violations.some(x=>x.includes('nozzle')));
 const issues=diagnoseDesign(row.decision);assert.ok(issues.some(x=>x.kind==='NOZZLE_EXCEEDS'));
});
test('R04-C comparison preserves unknown rather than implying improvement; incomplete vendor row not ranked',()=>{
 const d=nozzleDecision([{id:'A',status:'CALCULATED',allowableSource:'source',vendor:{ratio:1.2}},{id:'B',status:'PARTIAL',vendor:{ratio:.2}}]);
 assert.equal(d.complete,false);assert.equal(d.governing.ratio,1.2);
 const partial=nozzleDecision([{id:'C',status:'FAILED',allowableSource:'source',vendor:{ratio:1.5,missing:['F_l']},warnings:['Missing vendor allowable components: F_l']}]);assert.equal(partial.complete,false);assert.equal(partial.governing,null);assert.equal(partial.knownGoverning.ratio,1.5);
 assert.deepEqual(designMetricChanges({metrics:{force:10,clearance:2,nozzle:null}},{metrics:{force:5,clearance:1,nozzle:.5}},['force','clearance','nozzle']).map(x=>x.direction),['IMPROVED','WORSENED','UNKNOWN']);
});

test('R04-A four signed wrench families preserve native single states and apply explicit terms',()=>{
 const source=[{id:'N',nodeId:'N0'}],ids=['BASE','HOT','COLD'];
 let defs=source;
 for(const [family,id] of [['SINGLE','S'],['SUM','P'],['DIFFERENCE','D'],['WEIGHTED','W']])defs=appendNozzleCombination(defs,ids,{nozzleId:'N',family,id,from:'HOT',to:'COLD',factorA:'0.5',factorB:'-2'});
 assert.equal(source[0].combinations,undefined);assert.equal(defs[0].combinations.length,7);
 assert.deepEqual(defs[0].combinations.find(c=>c.id==='D').terms,[{caseId:'HOT',factor:1},{caseId:'COLD',factor:-1}]);
 assert.deepEqual(defs[0].combinations.find(c=>c.id==='W').terms,[{caseId:'HOT',factor:.5},{caseId:'COLD',factor:-2}]);
 assert.throws(()=>appendNozzleCombination(defs,ids,{nozzleId:'N',family:'WEIGHTED',id:'Q',from:'HOT',to:'COLD',factorA:'0.5'}));
 const sd=rack(REFERENCE_METHOD);sd.globalSettings.rackCases=[{id:'HOT',category:'OPERATING'},{id:'COLD',category:'SUSTAINED'}];sd.globalSettings.rackNozzlesJson=JSON.stringify(defs);
 const solved=solveSectionStructural3d(sd,{}),rows=solved.results.caseSet.derived.equipment,find=id=>rows.find(r=>r.combinationId===id);
 const h=find('HOT').wrench.forceN,c=find('COLD').wrench.forceN;
 for(let i=0;i<3;i++){near(find('S').wrench.forceN[i],h[i]);near(find('P').wrench.forceN[i],h[i]+c[i]);near(find('D').wrench.forceN[i],h[i]-c[i]);near(find('W').wrench.forceN[i],.5*h[i]-2*c[i]);}
});

test('R04-C measured corrective alternatives use actual evaluated design records and retain side effects',()=>{
 const base={metrics:{stress:10,force:100,clearance:2,nozzle:null}};
 const rows=[{id:'A',status:'WITHIN_SCREEN',metrics:{stress:8,force:110,clearance:3,nozzle:.5}},{id:'B',status:'UNASSESSED',metrics:{stress:5,force:50,clearance:4,nozzle:.1}},{id:'C',status:'WITHIN_SCREEN',metrics:{stress:1,force:1,clearance:10},realizationIssues:['not realized']}];
 const best=measuredAlternatives(base,rows,['stress','force','clearance','nozzle']);
 assert.equal(best.find(x=>x.key==='stress').id,'A');assert.deepEqual(best.find(x=>x.key==='stress').sideEffects,['force']);
 assert.equal(best.find(x=>x.key==='force').id,'B');assert.equal(best.find(x=>x.key==='force').status,'UNASSESSED');
 assert.equal(best.find(x=>x.key==='nozzle'),undefined);assert.ok(best.every(x=>x.id!=='C'));
});

import {appendSignedRange} from '../src/engine/frame/caseFamilies.js';
import {nativeRecipePatch} from '../pipetools/js/network3d/nativeCaseRecipes.js';
import {networkCaseSpec} from '../pipetools/js/network3d/analysisInputs.js';
import {nozzleStudyMetrics} from '../pipetools/js/common/designDiagnosis.js';
import {guidedStudyDraft} from '../pipetools/js/common/guidedStudy.js';
test('R04-D Network recipes preserve native and resolved case authority and signed range endpoints',()=>{
 const n={sourceMode:'editableRoute',cases:[{id:'H',category:'OPERATING',thermalEnabled:true,ax:0,ay:0,az:-9806.65}],range:{from:'',to:''}};
 const patch=nativeRecipePatch(n,n.cases,'family',{id:'E',family:'EMPTY',pressureMPa:0});const next={...n,...patch};
 const range=nativeRecipePatch(next,next.cases,'range',{id:'EH',from:'E',to:'H',displacementOnly:false});
 const spec=networkCaseSpec({...next,...range},{nodes:[],segments:[]});
 assert.equal(spec.cases[1].settings.fluidDensityOverrideKgM3,0);assert.deepEqual(spec.ranges,[{id:'EH',from:'E',to:'H',displacementOnly:false}]);
 const captured={sourceMode:'editableRoute',projectCaseSpec:{cases:[{id:'H',category:'OPERATING',settingsBasis:'RESOLVED',settings:{nodeOverrides:{N:{loads:{x:100}}},nodeLoadTerms:[{nodeId:'N',dof:'x',value:20}],thermalEnabled:true}}],ranges:[]}};
 const saved=JSON.stringify(captured),out=nativeRecipePatch(captured,[],'family',{id:'E',family:'EMPTY',pressureMPa:0,reference:'H'}).projectCaseSpec;
 assert.equal(JSON.stringify(captured),saved);assert.equal(out.cases[1].settingsBasis,'RESOLVED');assert.equal(out.cases[1].settings.nodeOverrides.N.loads.x,100);assert.equal(out.cases[1].settings.nodeLoadTerms.length,1);assert.equal(out.cases[1].settings.fluidDensityOverrideKgM3,0);
 assert.throws(()=>appendSignedRange([],['A'],{id:'R',from:'A',to:'A'}));assert.throws(()=>nativeRecipePatch({...n,rackPhysicalOwner:true},n.cases,'family',{id:'X',family:'SUSTAINED'}));
});
test('R04-E actual nozzle target uses same-row signed force and moment, unknown target stays unknown',()=>{
 const sd=rack(REFERENCE_METHOD);sd.globalSettings.rackNozzlesJson=JSON.stringify([{id:'N',lineId:'R',nodeId:'N0',pointMm:[0,0,0],orientation:{radial:[1,0,0],longitudinal:[0,0,1]},allowables:{F_r:10000,F_l:10000,F_c:10000,M_r:1e8,M_l:1e8,M_c:1e8},allowableSource:'Declared benchmark',interactionMethod:'max'}]);
 const plan=prepareRackStudy(sd,{objective:'nozzleForce',nozzleLine:'R',nozzleId:'N',nozzleCase:'BASE'}),r=evaluateRackCandidate(sd,{}, {id:'R1',patch:{}},plan);
 near(r.metrics.nozzleForce,F);near(r.metrics.nozzle,F/10000);assert.equal(r.decision.nozzleStudy.force.caseId,'BASE');near(Math.hypot(...r.decision.nozzleStudy.force.forceN),r.metrics.nozzleForce);
 const defs=JSON.parse(sd.globalSettings.rackNozzlesJson);delete defs[0].allowables.F_l;sd.globalSettings.rackNozzlesJson=JSON.stringify(defs);
 const mechanical=evaluateRackCandidate(sd,{}, {id:'R3',patch:{}},plan);near(mechanical.metrics.nozzleForce,F);assert.equal(mechanical.metrics.nozzle,null);
 const missing=evaluateRackCandidate(sd,{}, {id:'R2',patch:{}},{...plan,nozzleTarget:{id:'missing'}});assert.equal(missing.metrics.nozzleForce,null);assert.notEqual(missing.status,'WITHIN_SCREEN');
});
test('R04-F guided draft preserves explicit bounds and source, then actual native study accepts the configured variable',()=>{
 const sd=rack(REFERENCE_METHOD),draft={objective:'force',maxNozzle:1,physicalProfiles:'',maxWidth:10000},issue={kind:'NOZZLE_EXCEEDS',lineId:'R',id:'N',caseId:'BASE'};
 const next=guidedStudyDraft('rack',draft,issue,{field:'physicalProfiles',alternatives:'move,R,N1,2100,,,'},sd.lines);
 assert.equal(next.nozzleId,'N');assert.equal(next.maxWidth,10000);assert.equal(draft.physicalProfiles,'');assert.equal(prepareRackStudy(sd,next).physicalProfiles.length,2);
 assert.throws(()=>guidedStudyDraft('rack',draft,issue,{field:'heights',lineId:'R',alternatives:'1'},sd.lines));assert.throws(()=>guidedStudyDraft('rack',draft,{kind:'SOURCE_INCOMPLETE'},{field:'heights',alternatives:'1'},sd.lines));
});
