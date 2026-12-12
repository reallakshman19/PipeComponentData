import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { solveLoop,solveSimplified } from '../pipetools/js/bundle/bundleMath.js';
import { createInitialBundleState } from '../pipetools/js/bundle/bundleState.js';
import { bundleMaterialChoices,bundleScheduleChoices } from '../pipetools/js/bundle/bundlePropertyOptions.js';
import { resolveBundleMaterial } from '../pipetools/js/bundle/bundleProperties.js';
import { guidedCriterion,guidedRackBaseline,prepareGuidedRackStudy } from '../pipetools/js/bundle/rackGuidedStudy.js';
import { rackCandidate,solveRackStudy } from '../pipetools/js/bundle/rackDesignStudy.js';
import { makeDesignProposal,rackCatalogRevision } from '../pipetools/js/common/designProposals.js';
import { applySectionRackProposal } from '../pipetools/js/sectionDesigner/sectionProposals.js';
import { reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { rackJobInput,simplifiedJobInput } from '../pipetools/js/common/workspaceExecution.js';
import { runNetworkSolverJob } from '../pipetools/js/network3d/networkSolveJob.js';
import { groupSolverDiagnostics } from '../pipetools/js/common/solverDiagnostics.js';
import { staticMethodOptions } from '../pipetools/js/common/analysisMethodView.js';
import { renderRouteDrawing } from '../pipetools/js/network3d/routeView.js';
import { stationChart } from '../pipetools/js/network3d/stationView.js';
import { REFERENCE_METHOD } from '../src/engine/project/analysisMethod.js';
import { cantilever,cantileverBundle,guidedRackFixture } from '../tests/fixtures/solverWorkspaceFixture.mjs';

const read = path => JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const negative=read('../fixtures/negative/pipetools-workspace-choices.json');
const assets={pipeRows:read('../data/normalized/pipes.json').rows,flangeRows:read('../data/normalized/flanges.json').rows};
const loop=patch=>{
  const b=createInitialBundleState({bundleUnits:'Imperial'});
  return {...b,pipeCatalogRows:assets.pipeRows,loop:{...b.loop,shape:'U',...patch}};
};
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} ≠ ${expected}`);

test('Kellogg worksheet is a four-elbow archive and new studies use physical analysis',()=>{
  const physical=solveLoop(loop());
  assert.ok(physical.valid,physical.error);
  assert.equal(physical.empiricalComparison?.methodId,'LEGACY_WORKBOOK');
  const archived=solveLoop(loop({model:'LEGACY_WORKBOOK'}));
  assert.equal(archived.methodId,'LEGACY_WORKBOOK');
  near(archived.governingStressDisplay,physical.empiricalComparison.stressDisplay);
  for(const [inputs,reason] of [
    [negative.archivedZ,/four-elbow U-loop/],
    [negative.zeroGuide,/positive guide distance/],
    [negative.shortTangent,/positive tangent lengths/],
    [negative.blankAllowable,/positive allowable stress/],
  ]){
    const invalid=solveLoop(loop({model:'LEGACY_WORKBOOK',...inputs}));
    assert.equal(invalid.status,'NOT_APPLICABLE');
    assert.equal(invalid.governingStressDisplay,undefined);
    assert.match(invalid.error,reason);
  }
  assert.ok(solveLoop(loop({shape:'Z'})).physical);
  assert.equal(solveLoop(loop({shape:'Z'})).empiricalComparison,null);
});

test('Loop applicability and calculation agree on material failure; geometry still draws',()=>{
  const b=loop(negative.unmappedAlloy), properties=resolveBundleMaterial(b.loop,220,70);
  near(properties.ec,29.2);
  const choices=bundleMaterialChoices(b,b.loop);
  assert.match(choices.options,/value="Alloys N02200, N02201, N06625" selected>/);
  assert.match(choices.issues[0].message,/no mapped thermal expansion curve/);
  for(const [inputs,reason] of [
    [negative.unmappedAlloy,/no mapped thermal expansion curve/],
    [negative.missingModulus,/Elastic modulus is unavailable/],
    [negative.temperatureRange,/outside that range/],
  ]){
    const result=solveLoop(loop(inputs));
    assert.equal(result.valid,false);
    assert.match(result.error,reason);
    assert.ok(result.canvasDims.route.nodes.length);
  }
  const zero=solveLoop(loop({materialProps:{E_psi:29200000,referenceE_psi:29200000,expansionInPer100ft:0}}));
  assert.ok(zero.valid,zero.error);
  assert.equal(zero.netExpDisplay,0);
  assert.match(bundleScheduleChoices({nps:'4',sch:'UNAVAILABLE'},assets.pipeRows).html,/value="UNAVAILABLE" selected>.*dimensions unavailable/);
});

function executeWorker(job){
  const url=new URL('../pipetools/js/network3d/networkSolveWorker.js',import.meta.url).href;
  const worker=new Worker(`
    const { parentPort, workerData } = require('node:worker_threads');
    globalThis.postMessage = data => parentPort.postMessage(data);
    globalThis.addEventListener = (_, handler) => parentPort.on('message', data => handler({data}));
    import(workerData).then(() => parentPort.postMessage({ready:true}));
  `,{eval:true,workerData:url});
  const result=new Promise((resolve,reject)=>{
    worker.on('error',reject);
    worker.on('message',message=>{
      if(message.ready)worker.postMessage({...job,id:1,catalogRevision:1});
      else if(message.error)reject(Error(message.error));
      else if(message.result)resolve(message.result);
    });
  });
  return result.finally(()=>worker.terminate());
}

test('Beam-element FEA cantilever matches the hand calculation in foreground and worker',async()=>{
  assert.doesNotMatch(staticMethodOptions('auto'),/Beam-element FEA/);
  assert.match(staticMethodOptions('auto',true),/value="piping-load-cases".*Beam-element FEA/);
  assert.match(staticMethodOptions(REFERENCE_METHOD),/selected disabled>Beam-element FEA · stored method/);
  const b=cantileverBundle();
  const {lengthMm:L,diameterMm:D,wallMm:t,modulusMPa:E,forceN:P}=cantilever;
  const I=Math.PI/64*(D**4-(D-2*t)**4);
  for(const result of [solveSimplified(b),await executeWorker(simplifiedJobInput(b))]){
    assert.ok(result.valid,result.error);
    assert.equal(result.methodId,REFERENCE_METHOD);
    near(result.actualEndDisplacement[2],P*L**3/(3*E*I));
    near(result.signedReactions[0].reaction[2],-P);
  }
});

test('Diagnostics retain errors and group load coverage and member assumptions by cause',()=>{
  const rows=groupSolverDiagnostics({
    diagnostics:[{severity:'ERROR',message:'Temperature required.',field:'temp'}],
    warnings:['S0: Poisson ratio 0.3 screening convention.','S4: Poisson ratio 0.3 screening convention.',
      'S0: FLUID_DENSITY_UNKNOWN','S4: One or more fluid mass inputs unavailable; known applied mass only.','Clearance is incomplete.'],
  });
  assert.deepEqual(rows.map(r=>r.kind),['Error','Assumption','Load coverage','Warning']);
  for(const group of rows.slice(1,3))assert.deepEqual(group.members,['S0','S4']);
  assert.equal(rows[0].field,'temp');
});

test('Guided rack candidates use the owner baseline, cases, bay and imported geometry',()=>{
  const project=guidedRackFixture(), result=runNetworkSolverJob(rackJobInput(project,assets));
  const original=structuredClone(project);
  const base=guidedRackBaseline(project,assets,result);
  assert.ok(Number.isFinite(base.row.metrics.force));
  assert.equal(guidedCriterion(base.row,'force',base.limits),'Unassessed');
  assert.equal(result.results.actualLineIds[0],'ACTUAL');
  assert.ok(result.results.caseSet.cases.COLD);
  assert.equal(prepareGuidedRackStudy(project,result,{lineId:'L1'}).plan,null,'real bay selection required');
  assert.equal(prepareGuidedRackStudy(project,result,{lineId:'ACTUAL',bayId:'SOUTH'}).plan,null);
  const {plan}=prepareGuidedRackStudy(project,result,{lineId:'L1',bayId:'SOUTH'});
  assert.equal(plan.count,4);
  const heightLimited={...project,globalSettings:{...project.globalSettings,maxLoopHeightFt:9}};
  const fits=prepareGuidedRackStudy(heightLimited,result,{lineId:'L1',bayId:'SOUTH'}).plan.guidedCandidates;
  assert.equal(fits.length,3);
  assert.ok(fits.every(candidate=>!candidate.label.startsWith('Loop leg (Y) +')));
  const study=solveRackStudy(project,assets,plan);
  assert.deepEqual(study.baseline.metrics,base.row.metrics);
  assert.equal(study.rows.length,4);
  assert.ok(new Set(study.rows.map(r=>r.metrics.stress)).size>1);
  for(const entry of study.rows){
    const candidate=rackCandidate(project,entry.patch);
    assert.deepEqual(candidate.lines[1],original.lines[1]);
    assert.deepEqual(candidate.globalSettings.rackCases,original.globalSettings.rackCases);
    assert.deepEqual(Object.keys(candidate.lines[0].loopOverrides.bayDimensions),['SOUTH']);
    assert.equal(candidate.lines[0].fluidDensityKgM3,0);
    assert.equal(candidate.lines[0].tInstall,0);
  }
  const proposal={...makeDesignProposal('rack',project,study.rows[0],'fixture'),catalogRevision:rackCatalogRevision(assets)};
  const s={sectionDesigner:project,bundleState:{designProposals:[proposal]},pipeCatalogRows:assets.pipeRows,flangeCatalogRows:assets.flangeRows};
  const applied=applySectionRackProposal(s,proposal.id);
  assert.deepEqual(applied.lines,rackCandidate(project,proposal.patch).lines);
  assert.deepEqual(reduceSectionDesignerState(applied,{type:'UNDO_RACK_DESIGN'}).lines,original.lines);
  const stale=applySectionRackProposal({...s,sectionDesigner:applied},proposal.id);
  assert.match(stale.designRackMessage,/inputs changed/);
  assert.deepEqual(stale.lines,applied.lines);
  const changedCatalog=applySectionRackProposal({...s,pipeCatalogRows:assets.pipeRows.slice(1)},proposal.id);
  assert.match(changedCatalog.designRackMessage,/catalog revision changed/);
  assert.deepEqual(changedCatalog.lines,original.lines);
  assert.deepEqual(project,original);
});

test('Compact plot preserves a constant negative value, zero and missing intervals',()=>{
  const html=stationChart(negative.missingStation,'axialN');
  assert.match(html,/Axial force · -3,497.8 N/);
  assert.match(html,/class="station-zero"/);
  assert.equal((html.match(/<polyline/g)??[]).length,2);
  assert.match(html,/<details [^>]*data-station-rows>/);
});

test('Linked drawing shows the actual elbow sample path and accessible row targets',()=>{
  const geometry={nodes:[{id:'A',x:100,y:0,z:0},{id:'B',x:0,y:100,z:0}],segments:[
    {id:'ELBOW-1',startNodeId:'A',endNodeId:'B',meta:{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2}}}
  ]};
  const svg=renderRouteDrawing(geometry,null,null,{routeView:'XY'},{id:'linked-route-svg',keyboard:true,supportIds:new Set(['A'])});
  const points=svg.match(/<polyline points="([^"]+)"/)[1].split(' ');
  assert.ok(points.length>2);
  assert.match(svg,/<g data-route-member-hit="ELBOW-1".*aria-label="Member ELBOW-1"/);
  assert.match(svg,/data-route-node-hit="A".*aria-label="Support A"/);
});
