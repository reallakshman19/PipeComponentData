import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { circularCenterline } from '../src/engine/frame/circularCenterline.js';
import { buildRackProjectGeometry,solveRackProjectKernel } from '../src/engine/rack/rackProject.js';
import { componentRouteSourceIssue,copyRackComponentRoute,editComponentRoute,prepareComponentRoute } from '../pipetools/js/bundle/componentRouteModel.js';
import { runNetworkSolverJob } from '../pipetools/js/network3d/networkSolveJob.js';
import { createInitialSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';
import { renderPlanMiniMapSvg } from '../pipetools/js/sectionDesigner/planMiniMapSvg.js';
import { renderPlanViewDock } from '../pipetools/js/sectionDesigner/bottomHtml.js';
import { renderRackPlanSvg } from '../pipetools/js/sectionDesigner/rackPlanDrawing.js';
import { sectionReadouts } from '../pipetools/js/sectionDesigner/sectionReadouts.js';
import { renderSectionSvg } from '../pipetools/js/sectionDesigner/sectionSvg.js';
import { componentTableFixture } from '../tests/fixtures/componentTableFixture.mjs';

const read=path=>JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const bad=read('../fixtures/negative/pipetools-rack-component-inputs.json');
const assets={pipeRows:read('../data/normalized/pipes.json').rows,flangeRows:read('../data/normalized/flanges.json').rows};
const near=(actual,expected,tol=1e-6)=>assert.ok(Math.abs(actual-expected)<tol,`${actual} != ${expected}`);

test('A missing loop depth leaves the BM-03 section, plan and minimaps available',()=>{
  const sd=createInitialSectionDesignerState('bm03','auto'),state={sectionDesigner:sd,pipeCatalogRows:assets.pipeRows,flangeCatalogRows:assets.flangeRows};
  const {layoutResult,preview,viewState}=sectionReadouts(state);
  assert.ok(preview);
  assert.ok(layoutResult);
  assert.match(renderSectionSvg(layoutResult,sd.structuralSettings),/id="sd-section-svg"/);
  assert.match(renderRackPlanSvg(preview,sd,layoutResult),/id="sd-loop-plan-svg"/);
  assert.match(renderPlanViewDock(viewState,layoutResult,preview),/Tier 3/);
  const tier=layoutResult.layout.filter(item=>item.tier===2);
  const mini=renderPlanMiniMapSvg(tier,layoutResult.width_mm,sd.lines,{lines:[bad.loopDimensionsUnavailable]},340,preview);
  assert.match(mini,/L8.*H unavailable/);
});

test('The 3-tier rack reserves tier 2 and uses the same planar and raised routes in plan and analysis',()=>{
  const sd=createInitialSectionDesignerState('mixed3TierSupported','auto');
  const built=buildRackProjectGeometry(sd,assets),solved=solveRackProjectKernel(sd,assets);
  const tier2=built.layout.layout.filter(item=>item.tier===2);
  assert.deepEqual(tier2.map(row=>[row.isFutureSlot,row.gapWidth_mm]),[[true,2200]]);
  assert.deepEqual(built.layout.layout.filter(row=>row.tier===1&&!row.isFutureSlot).map(row=>row.id).sort(),['L1','L2']);
  near(built.layout.width_mm,2400);
  assert.deepEqual([...new Set(built.geometries.L1.nodes.map(n=>n.z))],[4736.5]);
  assert.deepEqual([...new Set(built.geometries.L2.nodes.map(n=>n.z))],[4709.55]);
  const [lower, upper] = [...new Set(built.geometries.L3.nodes.map(n=>n.z))];
  near(lower,10684.15);
  near(upper,12512.95);
  assert.deepEqual(solved.results.geometries,built.geometries);
  assert.deepEqual(Object.keys(solved.results.frameResults).sort(),['L1','L2','L3']);
  const section=renderSectionSvg(built.layout,sd.structuralSettings);
  assert.match(section,/FUTURE/i);
  const plan=renderRackPlanSvg(built,{...sd,ui:{...sd.ui,loopPlanTierFilter:'2'}},built.layout);
  assert.match(plan,/data-plan-reserve-tier="2"/);
  assert.doesNotMatch(plan,/data-loop-line-id/);
  const iso=renderRackPlanSvg(built,{...sd,ui:{...sd.ui,rackPlanProjection:'ISO',loopPlanTierFilter:'3'}},built.layout);
  assert.match(iso,/data-loop-line-id="L3" data-plan-spatial="true"/);
  assert.doesNotMatch(iso,/data-loop-line-id="L[12]"/);
  const envelope=buildRackProjectGeometry({...sd,structuralSettings:{...sd.structuralSettings,spacingMethod:'envelope'}},assets);
  assert.equal(envelope.layout.layout.find(item=>item.tier===2).gapWidth_mm,2200);
  const invalid=buildRackProjectGeometry({...sd,structuralSettings:{...sd.structuralSettings,emptyTierReserveMm:{2:bad.invalidReserveWidthMm}}},assets);
  assert.ok(invalid.layout.diagnostics.some(d=>d.code==='RACK_TIER_RESERVE_INVALID'));
  assert.equal(invalid.layout.layout.some(item=>item.tier===2),false);
});

test('Component inputs compile actual curvature, a connected tee, a tapered pipe and support loads',()=>{
  const draft=componentTableFixture(),prepared=prepareComponentRoute(draft);
  assert.deepEqual(prepared.errors,[]);
  const elbow=prepared.route.geometry.segments.find(s=>s.type==='ELBOW');
  const curve=circularCenterline([1000,0,0],[1150,150,0],elbow.meta.arc);
  near(curve.radiusMm,150);
  near(curve.sweepRad,Math.PI/2);
  const result=runNetworkSolverJob({method:'workspace-component-table',payload:{id:'TEST',route:prepared.route}});
  assert.ok(result.frame?.results?.nodeResults,result.error??result.warnings?.join(' '));
  const frames=result.frame.results;
  assert.ok(Object.hasOwn(frames.nodeResults,'N4'));
  const allFx=Object.values(frames.nodeResults).reduce((a,n)=>a+(n.reaction?.[0]??0),0);
  near(allFx,-1000);
  assert.ok(result.geometry.segments.find(s=>s.id==='M6').meta.outletOdMm===88.9);
  assert.equal(result.geometry.nodes.find(n=>n.id==='N7').meta.loads.z,0);
  const badElbow=editComponentRoute(draft,{kind:'elbow',id:'M2',key:'radiusMm',value:bad.elbowRadiusDoesNotSpanChordMm});
  assert.ok(prepareComponentRoute(badElbow).errors.some(e=>/chord/.test(e.message)));
  const badTee=editComponentRoute(draft,{kind:'member',id:'M5',key:'startNodeId',value:bad.teeStartWithoutTwoRunPipes});
  assert.ok(prepareComponentRoute(badTee).errors.some(e=>/opposing run pipes/.test(e.message)));
  const badReducer=editComponentRoute(draft,{kind:'outlet',id:'M6',key:'outletWallMm',value:bad.invalidOutletWallMm});
  assert.ok(prepareComponentRoute(badReducer).errors.some(e=>/outlet OD/.test(e.message)));
});

test('Editing a component draft leaves the rack source untouched and detects a stale source',()=>{
  const sd=createInitialSectionDesignerState('mixed3Tier','auto'),before=structuredClone(sd);
  const entry=copyRackComponentRoute(sd,assets,'L3'),node=entry.route.geometry.nodes.at(-1);
  const draft=editComponentRoute(entry.route,{kind:'node',id:node.id,key:'y',value:100});
  assert.equal(draft.geometry.nodes.at(-1).y,100);
  assert.equal(entry.route.geometry.nodes.at(-1).y,0);
  assert.deepEqual(sd,before);
  assert.equal(componentRouteSourceIssue(entry.source,sd,assets),'');
  assert.match(componentRouteSourceIssue(entry.source,{...sd,globalSettings:{...sd.globalSettings,anchorDistanceFt:101}},assets),/project or catalog changed/);
  assert.match(componentRouteSourceIssue(entry.source,sd,{...assets,flangeRows:assets.flangeRows.slice(1)}),/project or catalog changed/);
});
