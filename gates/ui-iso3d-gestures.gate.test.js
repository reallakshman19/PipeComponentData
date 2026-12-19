import test from 'node:test';
import assert from 'node:assert/strict';
import { planIsoLength, planIsoNodeMove, planIsoRemoval, planIsoSplit } from '../src/iso3d/isoGestureEdits.js';
import { isoStraightSpan } from '../src/iso3d/isoRouteEdits.js';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { isoSupportGesturePlan } from '../pipetools/js/iso3d/isoGestureSupport.js';
import { applyIsoCanvasAction, isoCtrlDragNode, primaryIsoAction, secondaryIsoAction, selectIsoCanvasTarget } from '../pipetools/js/iso3d/isoCanvasGestureActions.js';
import { chooseIsoDrawTool } from '../pipetools/js/iso3d/isoBottomActions.js';
import { renderIsoRangeBarHtml } from '../pipetools/js/iso3d/isoThumbControls.js';
import { isoBottomHudContext, renderIsoBottomHud } from '../pipetools/js/iso3d/isoBottomHud.js';
import { renderIsoStepperBarHtml } from '../pipetools/js/iso3d/isoStepperBar.js';
import { isoGestureGeometryPlan } from '../pipetools/js/iso3d/isoGestureGeometryPlan.js';
import { isoSplitPreview, readIsoSplitDistance, splitStationAtPoint } from '../pipetools/js/iso3d/isoSplitPreview.js';
import { renderIsoEditDrawerHtml } from '../pipetools/js/iso3d/isoEditDrawer.js';
import { renderProcessSheetHtml } from '../pipetools/js/iso3d/isoSheets.js';
import { segmentBodyAndGlyphSvg } from '../pipetools/js/iso3d/isoSymbols.js';
import { createInitialIso3dState, buildSampleZLoopDoc } from '../pipetools/js/iso3d/state.js';
import { automaticIsoRouteAxis } from '../src/iso3d/isoAutomaticRouteAxis.js';
import { previewRangeInput } from '../pipetools/js/iso3d/isoRangeEditHelper.js';
import { autoCarveCornerElbow } from '../src/iso3d/isoAutoFitting.js';
import { planIsoElbowRadius } from '../src/iso3d/isoElbowRadiusEdit.js';
import { planIsoBranchRotation } from '../src/iso3d/isoBranchRotationEdit.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';

const layIsoPipe = lengthMm => {
  const doc = extricateRouteFromNode(createEmptyIsoDoc(),{ axis:'+X',lengthMm });
  return { ...doc,segments:doc.segments.map(s=>({...s,diameter:88.9,thickness:5.49,meta:{schedule:'STD',tOperate:350,internalMPa:1.5}})) };
};

test('split keeps spec and process and can be undone as one action',()=>{
  const doc = layIsoPipe(2000);
  const result = planIsoSplit(doc,'S1',650);
  assert.equal(result.ok,true);
  assert.equal(isoStraightSpan(result.doc,'S1').lengthMm,650);
  assert.equal(isoStraightSpan(result.doc,'S2').lengthMm,1350);
  assert.deepEqual(result.doc.segments.map(s=>s.meta),[doc.segments[0].meta,doc.segments[0].meta]);
  assert.equal(result.doc.nodes.at(-1).restraint,undefined);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  assert.equal(planIsoSplit(doc,'S1',10).ok,false);
  assert.equal(planIsoSplit({...doc,segments:[{...doc.segments[0],type:'ELBOW'}]},'S1',650).ok,false);
});

test('moves and installed lengths preserve route guards and undo',()=>{
  const doc = layIsoPipe(2000);
  assert.match(planIsoNodeMove(doc,'N1',[100,0,0]).error,/fixed/);
  assert.match(planIsoNodeMove(doc,'N2',[0,0,0]).error,/zero length/);
  const moved = planIsoNodeMove(doc,'N2',[1800,0,0]);
  assert.equal(moved.ok,true);
  assert.equal(moved.doc.segments.length,1);
  assert.deepEqual(undoIsoDoc(moved.doc).nodes,doc.nodes);
  const valve = {...doc,segments:[{...doc.segments[0],type:'VALVE',meta:{faceToFaceMm:2000,massKg:100}}]};
  assert.equal(planIsoLength(valve,'S1',1700,'end',true,110).ok,false);
  const hardware = planIsoLength(valve,'S1',1700,'start',true,110);
  assert.equal(hardware.ok,true);
  assert.equal(isoStraightSpan(hardware.doc,'S1').lengthMm,1700);
  assert.equal(hardware.doc.segments[0].meta.massKg,110);
  assert.equal(hardware.doc.segments[0].meta.catalogFaceToFaceMm,2000);
  assert.equal(hardware.doc.segments[0].meta.catalogMassKg,100);
  assert.deepEqual(undoIsoDoc(hardware.doc).segments,valve.segments);
  const imported = fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(hardware.doc)).segments[0].meta;
  assert.equal(imported.faceToFaceMm,1700);
  assert.equal(imported.massKg,110);
  assert.equal(imported.massSource,'manual');
  const reducer = {...doc,segments:[{...doc.segments[0],type:'REDUCER',meta:{subtype:'ECCENTRIC'}}]};
  assert.equal(planIsoLength(reducer,'S1',2000,'start',true,null,'top').doc.segments[0].meta.eccentricFlatSide,'top');
  const anchor = applyNodeSupport(doc,'N2',{preset:'ANCHOR'}).doc;
  assert.equal(planIsoRemoval(anchor,'segment','S1').ok,false);
});

test('adding and removing one restraint preserves the bearing gap',()=>{
  const rest = { role:'rest',axis:'Z',neg:2,pos:'free' };
  const doc = applyNodeSupport(layIsoPipe(2000),'N2',{preset:'REST',clearances:[rest]}).doc;
  const draft = { kind:'addSupport',id:'N2',choice:'GUIDE' };
  const result = isoSupportGesturePlan({doc,drawingUpAxis:'Y'},draft);
  assert.equal(result.kind,'REST_GUIDE');
  assert.deepEqual(result.rows[0],rest);
  const combo = applyNodeSupport(doc,'N2',{preset:result.kind,clearances:[rest,{ role:'guide',axis:'Y',neg:3,pos:5 }]}).doc;
  const remove = isoSupportGesturePlan({doc:combo,drawingUpAxis:'Y'},{kind:'removeSupport',id:'N2',role:'guide'});
  assert.equal(remove.kind,'REST');
  assert.deepEqual(remove.rows,[rest]);
  assert.match(isoSupportGesturePlan({doc,drawingUpAxis:'Y'},{...draft,choice:'REST'}).error,/already exists/);
});

test('view-mode and overlay actions cannot dispatch route edits',()=>{
  const doc = layIsoPipe(2000), hit = {kind:'segment',seg:doc.segments[0],t:.325};
  assert.equal(secondaryIsoAction({doc,editMode:false},hit),'inspect');
  assert.equal(applyIsoCanvasAction({doc,editMode:false},hit,'split').gestureDraft,null);
  assert.equal(primaryIsoAction({doc,editMode:true},hit),'length');
  assert.equal(secondaryIsoAction({doc,editMode:true},hit),'split');
  assert.equal(secondaryIsoAction({doc,editMode:true},{...hit,kind:'length'}),'length');
  assert.equal(secondaryIsoAction({doc,editMode:true,overlay:{colorMode:'pressure'}},{...hit,kind:'result'}),'process');
});

test('elbow radius and tee branch turns preview tangent geometry and respect fixed ports',()=>{
  const corner = extricateRouteFromNode(layIsoPipe(2000),{ fromNodeId:'N2', axis:'+Y',lengthMm:1000 });
  const elbow = autoCarveCornerElbow(corner,'N2');
  assert.equal(elbow.ok,true);
  const result = planIsoElbowRadius(elbow.doc,elbow.carvedSegmentId,350);
  assert.equal(result.ok,true,result.error);
  const fitted = result.doc.segments.find(s=>s.id===elbow.carvedSegmentId);
  assert.equal(fitted.meta.bendRadiusMm,350);
  assert.equal(fitted.meta.arc.sweepRad,Math.PI/2);
  assert.equal(planIsoElbowRadius(elbow.doc,elbow.carvedSegmentId,1200).ok,false);
  const tee = extricateRouteFromNode(corner,{fromNodeId:'N2',axis:'+X',lengthMm:2000});
  const rotated = planIsoBranchRotation(tee,'N2',90);
  assert.equal(rotated.ok,true,rotated.error);
  const branchEnd = rotated.doc.nodes.find(n=>n.id==='N3');
  assert.ok(Math.abs(branchEnd.y)<1e-6);
  assert.equal(Math.abs(branchEnd.z),1000);
  const fixed = applyNodeSupport(tee,'N3',{preset:'ANCHOR'}).doc;
  assert.equal(planIsoBranchRotation(fixed,'N2',90).ok,false);
});

test('guide plus line stop round-trips with independent directional gaps',()=>{
  const rows = [{ role:'guide',axis:'Y',neg:3,pos:5 },{ role:'stop',axis:'X',neg:1,pos:0 }];
  const doc = applyNodeSupport(layIsoPipe(2000),'N2',{preset:'GUIDE_STOP',clearances:rows}).doc;
  const imported = fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(doc));
  assert.ok(imported.nodes.some(n=>n.meta?.isoSupport?.preset==='GUIDE_STOP'),JSON.stringify(imported.importWarnings));
  assert.deepEqual(imported.nodes.find(n=>n.meta?.isoSupport?.preset==='GUIDE_STOP').meta.isoSupport.clearances,rows);
});

test('valves and flanges render their own silhouettes without pipe or selection strokes',()=>{
  for (const type of ['VALVE','FLANGE']) {
    for (const isSelected of [true,false]) {
      const svg = segmentBodyAndGlyphSvg({type},{x:10,y:30},{x:270,y:115},9,'#38bdf8',{isSelected,hasSpecs:true});
      assert.match(svg,new RegExp(`data-iso-${type.toLowerCase()}-symbol`));
      assert.doesNotMatch(svg,/<line\b|stroke-dasharray/);
      assert.match(svg,isSelected ? /stroke="#facc15"/ : /stroke="#38bdf8"/);
    }
  }
  assert.match(segmentBodyAndGlyphSvg({type:'PIPE'},{x:0,y:0},{x:80,y:0},9,'#38bdf8',{hasSpecs:true}),/<line\b/);
});

test('the lower strip distinguishes a pipe, a fitting, its outlet node and an armed placement',()=>{
  const state = { ...createInitialIso3dState(),editMode:true,drawType:'VALVE',doc:layIsoPipe(1800) };
  assert.match(renderIsoBottomHud(state),/data-iso-canvas-command="length"/);
  assert.doesNotMatch(renderIsoBottomHud(state),/data-iso-gesture-editor|data-iso-add-leg/);
  const placement = renderIsoRangeBarHtml(chooseIsoDrawTool(state,'FLANGE'));
  assert.match(placement,/Place FLANGE/);
  assert.doesNotMatch(placement,/data-iso-add-leg/);
  const valve = { ...state.doc.segments[0],type:'VALVE',meta:{massKg:30} };
  const installed = { ...state,doc:{...state.doc,segments:[valve]} };
  const hardware = renderIsoRangeBarHtml(installed);
  assert.match(hardware,/S1 · VALVE/);
  assert.match(hardware,/1800 mm · 30 kg/);
  assert.doesNotMatch(hardware,/data-iso-len-slider|\+ Add VALVE/);
  const node = installed.doc.nodes.at(-1);
  const outlet = applyIsoCanvasAction(installed,{kind:'node',node},'extend');
  assert.match(renderIsoStepperBarHtml(outlet),/iso-stepper-pill">N2/);
  assert.match(renderIsoRangeBarHtml(outlet),/From N2[\s\S]*\+ Add PIPE/);
});

test('one resize planner keeps fixed ends, previews moving support nodes and clears stale selection',()=>{
  const {doc} = buildSampleZLoopDoc();
  const state = { ...createInitialIso3dState(),doc,editMode:true,activeDrawer:'process' };
  const hit = {kind:'segment',seg:doc.segments.find(seg=>seg.id==='S1')};
  const armed = applyIsoCanvasAction(state,hit,'length');
  assert.equal(armed.gestureDraft.length,'2695.2');
  assert.equal(isoGestureGeometryPlan(armed).unchanged,true);
  assert.match(renderIsoEditDrawerHtml(armed),/data-iso-open-length/);
  assert.doesNotMatch(renderIsoEditDrawerHtml(armed),/data-iso-resize-len|2695\.2000000/);
  const atLength = { ...armed,gestureDraft:{ ...armed.gestureDraft,length:'3500' } };
  const plan = isoGestureGeometryPlan(atLength);
  assert.deepEqual(plan.movingSupports,['N5']);
  assert.equal(plan.shiftedNodes,5);
  assert.equal(isoStraightSpan(plan.doc,'S1').lengthMm,3500);
  assert.deepEqual(plan.doc.nodes.find(n=>n.id==='N1'),doc.nodes.find(n=>n.id==='N1'));
  const denied = isoGestureGeometryPlan({...atLength,gestureDraft:{...atLength.gestureDraft,fixedEnd:'end'}});
  assert.equal(denied.ok,false);
  assert.equal(denied.canRelocate,true);
  assert.match(denied.error,/N1 is fixed/);
  const locked = {...doc,nodes:doc.nodes.map(n=>n.id==='N5' ? {...n,meta:{...n.meta,fixed:true}} : n)};
  assert.equal(planIsoLength(locked,'S1',3500,'start',false,undefined,undefined,{relocateSupports:true}).ok,false);
  const next = selectIsoCanvasTarget(atLength,{kind:'segment',seg:doc.segments.find(seg=>seg.id==='S4')});
  assert.equal(isoGestureGeometryPlan(next),null);
  assert.equal(next.activeDrawer,'process');
  assert.match(renderProcessSheetHtml(next),/data-iso-process-sheet="S4"/);
});

test('the node dot extends a route while its support symbol opens Supports',()=>{
  const {doc} = buildSampleZLoopDoc();
  const state = { ...createInitialIso3dState(),doc,editMode:true,activeDrawer:'process' };
  const hit = {kind:'node',node:doc.nodes.find(node=>node.id==='N5')};
  const route = {...state,toolMode:'DRAW'};
  assert.equal(primaryIsoAction(route,hit),'extend');
  const preview = applyIsoCanvasAction(route,hit,'extend');
  assert.equal(preview.dragPreview.fromNodeId,'N5');
  assert.equal(preview.doc.segments,doc.segments);
  assert.equal(preview.gestureDraft,null);
  assert.equal(preview.activeDrawer,'process');
  assert.equal(primaryIsoAction({...state,toolMode:'SUPPORT'},hit),'editSupport');
  const glyph={...hit,kind:'support'};
  assert.equal(primaryIsoAction(route,glyph),'inspectSupport');
  const inspected=applyIsoCanvasAction(route,glyph,'inspectSupport');
  assert.equal(inspected.activeDrawer,'support');
  assert.equal(inspected.doc.selectedNodeId,hit.node.id);
  assert.equal(inspected.doc.segments,doc.segments);
  assert.equal(applyIsoCanvasAction({...route,editMode:false},hit,'extend').dragPreview,null);
});

test('Ctrl+drag starts at the picked node or active route station and stays locked in View',()=>{
  const doc = layIsoPipe(1800), node = doc.nodes[0];
  const ctrl = {ctrlKey:true,pointerType:'mouse',button:0}, state = {doc,editMode:true};
  assert.equal(isoCtrlDragNode(state,{kind:'node',node},ctrl).id,'N1');
  assert.equal(isoCtrlDragNode(state,{kind:'canvas'},ctrl).id,'N2');
  assert.equal(isoCtrlDragNode(state,{kind:'segment',seg:doc.segments[0]},ctrl),null);
  assert.equal(isoCtrlDragNode({...state,editMode:false},{kind:'node',node},ctrl),null);
  assert.equal(isoCtrlDragNode(state,{kind:'node',node},{...ctrl,ctrlKey:false}),null);
});

test('the HUD gives a gesture draft one panel and keeps route actions bound to their target',()=>{
  const state={ ...createInitialIso3dState(),editMode:true,doc:layIsoPipe(20726) };
  const pipe={kind:'segment',seg:state.doc.segments[0],t:.25};
  const single=applyIsoCanvasAction(state,pipe,primaryIsoAction(state,pipe));
  const ruler=applyIsoCanvasAction(single,pipe,'length');
  const double=applyIsoCanvasAction(state,pipe,secondaryIsoAction(state,pipe));
  assert.equal(isoBottomHudContext(single).mode,'selection');
  assert.match(renderIsoBottomHud(ruler),/Edit length · S1[\s\S]+value="20726"/);
  assert.equal(isoBottomHudContext(double).mode,'canvas-picker');
  assert.equal(renderIsoBottomHud(double),'');
  assert.equal(isoSplitPreview(double).input,'5181.5');
  const stale={...double,doc:{...double.doc,segments:[...double.doc.segments]}};
  assert.equal(isoBottomHudContext(stale).mode,'selection');
  assert.doesNotMatch(renderIsoBottomHud(stale),/data-iso-gesture-editor/);
  const tool=chooseIsoDrawTool(state,'VALVE');
  assert.equal(primaryIsoAction(tool,pipe),'place');
  assert.equal(secondaryIsoAction(tool,pipe),'place');
  assert.equal(isoBottomHudContext(tool).mode,'tool');
  const view={...tool,editMode:false};
  assert.equal(isoBottomHudContext(view).mode,'view');
  assert.doesNotMatch(renderIsoBottomHud(view),/data-iso-bottom-place|data-iso-add-leg/);
  const endpoint=state.doc.nodes.at(-1);
  const route=applyIsoCanvasAction(state,{kind:'node',node:endpoint},'extend');
  assert.equal(isoBottomHudContext(route).mode,'route');
  assert.match(renderIsoBottomHud(route),/From N2[\s\S]+data-iso-add-leg/);
  assert.match(renderIsoBottomHud(route),/data-iso-hud-undo/);
  assert.doesNotMatch(renderIsoBottomHud(route),/data-iso-len-slider|data-iso-gesture-editor/);
  assert.match(renderIsoBottomHud({...route,hudMoreKey:isoBottomHudContext(route).key}),/data-iso-len-slider/);
});

test('split preview projects along the pipe, reverses the distance datum and commits only valid stations',()=>{
  const doc=layIsoPipe(1000);
  doc.segments[0].meta={...doc.segments[0].meta,rating:'600',lineNo:'L-100'};
  const original={...createInitialIso3dState(),editMode:true,doc};
  const picked=applyIsoCanvasAction(original,{kind:'segment',seg:original.doc.segments[0],t:.3},'split');
  const initial=isoSplitPreview(picked);
  const fromEnd={...initial.draft,splitFromEnd:true};
  assert.deepEqual([initial.input,isoSplitPreview({...picked,gestureDraft:fromEnd}).input],['300','700']);
  const precise=readIsoSplitDistance(fromEnd,1000,'456.125');
  assert.equal(isoSplitPreview({...picked,gestureDraft:precise}).station,543.875);
  const a={x:0,y:0}, b={x:80,y:60};
  assert.equal(splitStationAtPoint(a,b,{x:55,y:10},1000),500);
  assert.equal(splitStationAtPoint(a,b,{x:140,y:130},1000),979.999);
  assert.equal(splitStationAtPoint(a,{x:1,y:1},{x:140,y:130},1000),null);
  for (const text of ['','0','1001','abc']) {
    const invalid=isoSplitPreview({...picked,gestureDraft:readIsoSplitDistance(fromEnd,1000,text)});
    assert.ok(invalid.error);
    assert.equal(planIsoSplit(picked.doc,'S1',invalid.station).ok,false);
  }
  const split=planIsoSplit(picked.doc,'S1',Number(precise.station));
  assert.ok(split.ok);
  assert.equal(split.doc.nodes.at(-1).x,543.875);
  assert.equal(split.doc.history.past.length,picked.doc.history.past.length+1);
  assert.deepEqual(split.doc.segments.map(seg=>seg.meta),[picked.doc.segments[0].meta,picked.doc.segments[0].meta]);
  assert.deepEqual(undoIsoDoc(split.doc).segments,picked.doc.segments);
  assert.equal(isoSplitPreview({...picked,editMode:false}),null);
});

test('automatic axis extends the most recent leg with its sign and respects explicit directions',()=>{
  const blank=createEmptyIsoDoc();
  assert.equal(automaticIsoRouteAxis(blank,'N1'),'+X');
  const base=layIsoPipe(2000);
  const turn=extricateRouteFromNode(base,{axis:'-Y',lengthMm:1000});
  const iso={ ...createInitialIso3dState(),doc:turn,editMode:true,drawToolArmed:true,lockedAxis:'AUTO',
    rangeLengthInput:'500',rangeUnit:'mm',inputMode:'AXIS',drawingUpAxis:'Y' };
  assert.equal(automaticIsoRouteAxis(turn,turn.activeNodeId),'-Y');
  assert.equal(automaticIsoRouteAxis(turn,'N1'),'-X');
  assert.equal(automaticIsoRouteAxis(undoIsoDoc(turn),'N2'),'+X');
  assert.deepEqual(previewRangeInput(iso).to,[2000,-1500,0]);
  assert.deepEqual(previewRangeInput({...iso,lockedAxis:'+Z'}).to,[2000,-1000,500]);
  assert.match(renderIsoRangeBarHtml(iso),/Auto \(\+Z\)/);
  const invalid={ ...base,segments:[{...base.segments[0],endNodeId:'missing'}] };
  assert.equal(automaticIsoRouteAxis(invalid,invalid.activeNodeId),'+X');
});

test('automatic axis uses an elbow port tangent instead of its chord',()=>{
  const base=layIsoPipe(2000), turn=extricateRouteFromNode(base,{axis:'-Z',lengthMm:1000});
  const carved=autoCarveCornerElbow(turn,'N2');
  assert.ok(carved.ok,carved.error);
  const elbow=carved.doc.segments.find(seg=>seg.type==='ELBOW');
  const onlyElbow={ ...carved.doc, segments:[elbow] };
  assert.equal(automaticIsoRouteAxis(onlyElbow,elbow.startNodeId),'-X');
  assert.equal(automaticIsoRouteAxis(onlyElbow,elbow.endNodeId),'-Z');
});
