import test from 'node:test';
import assert from 'node:assert/strict';
import {immutableCatalogSnapshot,catalogContentKey,packSolverPayload,restoreSolverPayload,solverInputKey} from '../pipetools/js/network3d/solveCache.js';
import {planExecution,calculationWork} from '../pipetools/js/common/calculationExecution.js';
const geometry=n=>({segments:Array.from({length:n},(_,id)=>({id}))});
test('C2 configurable automatic execution and explicit choice',()=>{const payload={geometry:geometry(100),cases:[{},{}]};assert.equal(calculationWork(payload),200);assert.equal(planExecution({requested:'auto',payload}).actual,'worker');assert.equal(planExecution({requested:'auto',payload,policy:{autoWorkerThresholdMs:500}}).actual,'foreground');assert.equal(planExecution({requested:'auto',payload,measuredMsPerUnit:.1}).actual,'foreground');assert.equal(planExecution({requested:'foreground',payload}).actual,'foreground');assert.equal(planExecution({requested:'worker',payload,policy:{workerFallback:'report'}}).allowFallback,false);});
test('C2 real catalog snapshots immutable and changed mutable sources invalidate',()=>{const rows=[{id:'P',nested:{wall:5}}],snapshot=immutableCatalogSnapshot(rows),old=catalogContentKey(snapshot);rows[0].nested.wall=6;assert.equal(snapshot[0].nested.wall,5);assert.notEqual(catalogContentKey(rows),old);assert.ok(Object.isFrozen(snapshot[0].nested));assert.notEqual(solverInputKey('X',{},rows),solverInputKey('X',{},snapshot));});
test('C2 shared catalog paths roundtrip without erasing independent case rows or undefined',()=>{const rows=[{id:'P'}],payload={baseSettings:{componentRows:rows},cases:[{settings:{componentRows:[...rows]}},{settings:{componentRows:[{id:'Q'}]}}],optional:undefined,value:Infinity};const packed=packSolverPayload(payload,rows);assert.equal(packed.catalogPaths.length,2);assert.equal(packed.payload.baseSettings.componentRows,null);const restored=restoreSolverPayload(structuredClone(packed.payload),packed.catalogPaths,rows);assert.deepEqual(restored,payload);assert.equal(restored.baseSettings.componentRows,rows);assert.equal(restored.cases[1].settings.componentRows[0].id,'Q');});

import {createInitialBundleState} from '../pipetools/js/bundle/bundleState.js';
import {solveSimplified} from '../pipetools/js/bundle/bundleMath.js';
import {createInitialSectionDesignerState} from '../pipetools/js/sectionDesigner/state.js';
import {solveSectionStructural3d} from '../pipetools/js/sectionDesigner/structuralFrameView.js';
import {solveLinkedRackStatic} from '../pipetools/js/bundle/linkedRackStatic.js';
import {rackJobInput,simplifiedJobInput} from '../pipetools/js/common/workspaceExecution.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
test('C2 actual common workspace adapters preserve original solver and source assets',()=>{
 const b=createInitialBundleState({bundleUnits:'Imperial'});b.units='Imperial';b.simpHeader={...b.simpHeader,nps:'4',sch:'40',temp:300,installTemp:70,sa:30000,mat:'Carbon Steel',staticAnalysisMethod:'auto',sectionRef:{id:'explicit',nps:4,schedule:'40',odMm:114.3,wallMm:6.02},materialProps:{E_psi:200000/.006894757293168,expansionInPer100ft:1.44,warnings:[]}};b.simpSegments=[{id:'S',axis:'X',len:10}];
 const expected=solveSimplified(b),actual=runNetworkSolverJob(simplifiedJobInput(b));assert.ok(actual.valid);assert.deepEqual(actual,expected);
 const sd=createInitialSectionDesignerState(),settings={...actual.frameSettings,staticAnalysisMethod:'auto',componentRows:[],catalogAuthority:'FROZEN'};
 sd.lines=[{...sd.lines[0],id:'R',sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,physicalRoute:{schema:'rack-physical-route/v1',geometry:actual.geometry,settings}}];sd.selectedLineId='R';sd.globalSettings={...sd.globalSettings,frameSettings:settings,bays:[{id:'B',spanFt:10}],rackCases:[],rackRanges:[]};
 const assets={pipeRows:[],flangeRows:[]};const rack=runNetworkSolverJob(rackJobInput(sd,assets));assert.deepEqual(rack,solveSectionStructural3d(sd,assets));assert.ok(rack.results.frameResults.R.results.nodeResults);
 const linked=runNetworkSolverJob(rackJobInput(sd,assets,true));assert.deepEqual(linked,solveLinkedRackStatic(sd,'BASE',assets));assert.ok(linked.frame.results.nodeResults);
});
