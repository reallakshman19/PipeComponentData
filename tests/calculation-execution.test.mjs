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

import {jsonChunks,csvChunks,resultBlob,writeResultChunks} from '../pipetools/js/network3d/resultSerialization.js';
import {calculationRecord} from '../src/engine/frame/calculationRecord.js';
import {signedReactionCsv,signedReactionCsvRows} from '../src/engine/frame/staticResults.js';
import {massScheduleCsv,massScheduleCsvRows} from '../src/engine/frame/appliedMassProperties.js';
import {supportExtremaCsv,supportExtremaCsvRows,supportExtrema} from '../src/engine/frame/supportExtrema.js';
import {createStaticSolveCache} from '../pipetools/js/network3d/solveCache.js';
test('EMP V3-E snapshot preserves detached aliases, nonfinite occurrence diagnostics and JSON bytes',async()=>{
 const shared={node:'N🌐',values:[0,-0,2.5,undefined]},invalid={value:Infinity},record=calculationRecord({workspace:'NETWORK_3D',geometry:{shared},inputs:{shared,invalid},result:{shared,invalid},outputs:{shared}});
 assert.equal(record.geometry.shared,record.result.shared);assert.notEqual(record.geometry.shared,shared);
 assert.match(record.warnings[0],/\$\.inputs\.invalid\.value/);assert.match(record.warnings[0],/\$\.result\.invalid\.value/);
 assert.equal(record.result.invalid.value,null);
 const expected=JSON.stringify(record),chunks=[...jsonChunks(record,19)];assert.equal(chunks.join(''),expected);assert.equal(await resultBlob(chunks,'application/json').text(),expected);
 const cycle={};cycle.a=cycle;assert.throws(()=>[...jsonChunks(cycle)],/Circular/);
 const raw={x:[undefined,,NaN,-0,'\u0000','🌐'],skip:undefined,date:new Date('2020-01-01T00:00:00Z')};assert.equal([...jsonChunks(raw,7)].join(''),JSON.stringify(raw));
});
test('EMP V3-E actual signed CSV, mass and support extrema rows preserve exact original bytes',()=>{
 const reactions=[{caseId:'C',nodeId:'=N',status:'CALCULATED',pointMm:[1,2,3],forceN:[-2,3,4],momentNmm:[5,-6,7]}],groups=supportExtrema(reactions),mass={C:{rows:[{id:'M',kind:'PHYSICAL_COMPONENT',count:1,memberIds:['M'],sections:[{type:'PIPE',material:'ASME',odMm:100,wallMm:5,developedLengthMm:1000}],knownMassKg:10,dryKg:10,fluidKg:0,insulationKg:0,unclassifiedKg:0,centerMm:[0,0,0],sources:[{source:'explicit'}],inputIssues:[]}]}};
 for(const [rows,expected] of [[signedReactionCsvRows(reactions),signedReactionCsv(reactions)],[supportExtremaCsvRows(groups),supportExtremaCsv(groups)],[massScheduleCsvRows(mass),massScheduleCsv(mass)]])assert.equal([...csvChunks(rows,10)].join(''),expected);
 assert.match(signedReactionCsv(reactions),/"'=N"/);assert.match(signedReactionCsv(reactions),/,-2,3,4,5,-6,7,/);assert.match(massScheduleCsv(mass),/"ASME"/);
});
test('EMP V3-E superseded foreground cache releases ownership; writer propagates actual write errors',async()=>{
 let calls=0;const cache=createStaticSolveCache(()=>({value:++calls})),owner={};assert.equal(cache(owner,'x',{}).result.value,1);assert.equal(cache(owner,'x',{}).reused,true);cache.release(owner);assert.equal(cache(owner,'x',{}).result.value,2);
 // Native WritableStream sink with a real error, not a substituted production worker.
 const received=[];const stream=new WritableStream({write(part){received.push(part);}}),writer=stream.getWriter();await writeResultChunks(writer,jsonChunks({a:[1,2,3]},2));assert.equal(received.join(''),'{"a":[1,2,3]}');
 const bad=new WritableStream({write(){throw Error('write failed');}}).getWriter();await assert.rejects(writeResultChunks(bad,['abc']),/write failed/);
});
