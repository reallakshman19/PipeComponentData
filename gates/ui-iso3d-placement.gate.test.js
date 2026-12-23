import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { createEmptyIsoDoc, extricateRouteFromNode, insertInlineComponent, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { applyManualSectionToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { applyNodeSupport } from '../src/iso3d/isoProcessAndSupportModel.js';
import { isoCatalogInlineLength } from '../src/iso3d/isoCatalogDimensions.js';
import { currentIsoPlacement, defaultIsoCatalogFilters, isoCatalogContext, isoRowsForContext, rememberIsoCatalogChoice } from '../pipetools/js/iso3d/isoCatalogContext.js';
import { chooseIsoDrawTool } from '../pipetools/js/iso3d/isoBottomActions.js';
import { renderIsoRangeBarHtml } from '../pipetools/js/iso3d/isoThumbControls.js';
import { evaluateIsoPlacement } from '../pipetools/js/iso3d/isoPlacementPlan.js';
import { segmentBodyAndGlyphSvg, supportGlyphSvg } from '../pipetools/js/iso3d/isoSymbols.js';
import { renderIsoCanvasLabels } from '../pipetools/js/iso3d/isoCanvasLabels.js';
import { compileIsoToGeometry, evaluateIsoReadiness } from '../src/iso3d/isoSolverReadiness.js';
import { modelRestraint } from '../src/iso3d/solvers/engine/frame/supportPresets.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';

function valveFaceFixture() {
  const read = file => JSON.parse(fs.readFileSync(`data/normalized/${file}`,'utf8')).rows;
  const pick = rows => rows.find(r=>r.nps==='10'&&r.classRating==='150'&&r.subtype==='WN');
  const rf = pick(read('flanges-expanded.json')), rtj = pick(read('flanges-rtj-expanded.json'));
  const base = {...createEmptyIsoDoc(),activeDefaults:{diameter:273.05,thickness:9.27,schedule:'40'}};
  const route = extricateRouteFromNode(base,{axis:'+Y',lengthMm:400,type:'VALVE'});
  const valve = {...route.segments[0],meta:{...route.segments[0].meta,faceToFaceMm:400,classRating:'150',facing:'RF',endType:'FLANGED'}};
  return { doc:{...route,segments:[valve]},rf,rtj };
}

test('adding the real 10-inch Class 150 flange uses its 100 mm length and the open valve face direction',()=>{
  const {doc,rf,rtj} = valveFaceFixture();
  const catalog = {pipeRows:[{nps:'10',schedule:'STD',odMm:273,wallMm:9.27}]};
  const iso = {doc:{...doc,activeNodeId:'N1'},catalog,editMode:true,drawType:'PIPE'};
  const armed = chooseIsoDrawTool(iso,'FLANGE');
  assert.equal(armed.doc.selectedNodeId,'N2');
  const html = renderIsoRangeBarHtml(armed);
  assert.match(html,/Add flange at N2/);
  assert.doesNotMatch(html,/data-iso-range-len/);
  const draft = {kind:'valveFlange',type:'FLANGE',nodeId:'N2',axis:'+X',length:'2000',nodes:doc.nodes,segments:doc.segments,selectedSegmentId:null,selectedNodeId:'N2'};
  const isoDraft = {...armed,placementDraft:draft};
  assert.deepEqual(isoRowsForContext([rf,rtj],isoCatalogContext(isoDraft,doc.segments[0])),[rf]);
  assert.match(evaluateIsoPlacement(isoDraft,draft).error,/Choose a matching flange/);
  assert.match(evaluateIsoPlacement(isoDraft,{...draft,row:rtj}).error,/RF facing/);
  assert.match(evaluateIsoPlacement(isoDraft,{...draft,row:{...rf,classRating:'300'}}).error,/Class 150/);
  const result = evaluateIsoPlacement(isoDraft,{...draft,row:rf});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.lengthMm,100);
  assert.deepEqual(result.doc.nodes.at(-1),{id:'N3',x:0,y:500,z:0,meta:{}});
  const flange = result.doc.segments.at(-1);
  assert.equal(flange.startNodeId,'N2');
  assert.equal(flange.meta.massKg,24);
  assert.equal(flange.diameter,273.05);
  assert.equal(flange.meta.schedule,'40');
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  assert.match(evaluateIsoPlacement({...isoDraft,doc:result.doc},{...draft,row:rf}).error,/already has a flange/);
});

test('an occupied valve face takes the flange length from the existing pipe and preserves its far joint',()=>{
  const {doc,rf} = valveFaceFixture();
  const evaluate = route=>evaluateIsoPlacement({doc:route,catalog:{pipeRows:[]}},{kind:'valveFlange',type:'FLANGE',nodeId:'N2',row:rf});
  const straight = extricateRouteFromNode(doc,{axis:'+Y',lengthMm:600});
  const result = evaluate(straight);
  assert.equal(result.ok,true,result.error);
  assert.deepEqual(result.doc.nodes.find(n=>n.id==='N3'),straight.nodes.at(-1));
  assert.deepEqual(result.doc.segments[0],doc.segments[0]);
  assert.deepEqual(result.doc.segments.slice(1).map(s=>[s.type,s.startNodeId,s.endNodeId]),[['FLANGE','N2','N4'],['PIPE','N4','N3']]);
  assert.equal(result.doc.nodes.find(n=>n.id==='N4').y,500);
  assert.deepEqual(undoIsoDoc(result.doc).segments,straight.segments);
  const pipe = straight.segments[1];
  const reversed = {...straight,segments:[straight.segments[0],{...pipe,startNodeId:pipe.endNodeId,endNodeId:pipe.startNodeId}]};
  const reverseResult = evaluate(reversed);
  assert.equal(reverseResult.ok,true,reverseResult.error);
  assert.equal(reverseResult.doc.segments.find(s=>s.id===reverseResult.componentSegmentId).endNodeId,'N2');
  assert.equal(reverseResult.doc.nodes.find(n=>n.id===reverseResult.doc.activeNodeId).y,500);
  assert.match(evaluate(extricateRouteFromNode(doc,{axis:'-X',lengthMm:600})).error,/must be in line/);
  assert.match(evaluate(extricateRouteFromNode(doc,{axis:'+Y',lengthMm:50})).error,/50 mm available/);
});

test('500 mm fitting snaps at exact start, centre and end stations or resizes the whole 1000 mm pipe', () => {
  const doc = extricateRouteFromNode(createEmptyIsoDoc(), { axis:'+X', lengthMm:1000 });
  const placements = [['start', [0, 500]], ['centre', [250, 750]], ['end', [500, 1000]], ['replace', [0, 500]]];
  for (const [snap, expected] of placements) {
    const { doc:next, componentSegmentId } = insertInlineComponent(doc, 'S1', { type:'VALVE', lengthMm:500, snap });
    const valve = next.segments.find(s => s.id === componentSegmentId);
    assert.deepEqual([valve.startNodeId, valve.endNodeId].map(id => next.nodes.find(n => n.id === id).x), expected);
    assert.equal(next.nodes.find(n => n.id === 'N2').x, snap === 'replace' ? 500 : 1000);
    assert.deepEqual(undoIsoDoc(next).segments, doc.segments);
    assert.deepEqual(undoIsoDoc(next).nodes, doc.nodes);
  }
  assert.throws(() => insertInlineComponent(doc, 'S1', { lengthMm:1001, snap:'centre' }), /longer/);
  const anchored = applyNodeSupport(doc, 'N2', { preset:'ANCHOR' }).doc;
  assert.throws(() => insertInlineComponent(anchored, 'S1', { lengthMm:500, snap:'replace' }), /supported or fixed node N2/);
  assert.equal(anchored.nodes.find(n => n.id === 'N2').x, 1000);
});

test('valve defaults use connected size and declared class, then remember compatible catalogue choices', () => {
  const rows = JSON.parse(fs.readFileSync('data/normalized/valves-ball-expanded.json', 'utf8')).rows;
  const sample = rows.find(row => row.nps === '0+1/2' && row.classRating === '150' && row.facing === 'RF');
  assert.equal(isoCatalogInlineLength(sample), 108);
  assert.equal(isoCatalogInlineLength({ ...sample, facing:'RTJ' }), null);
  assert.equal(isoCatalogInlineLength({ componentType:'FLANGE', subtype:'WN', hubXMm:172, wnLengthMm:91 }), 91);
  assert.equal(isoCatalogInlineLength({ componentType:'FLANGE', subtype:'WN', hubXMm:172 }), null);
  const saved = rememberIsoCatalogChoice({}, 'VALVE', { subtype:'BALL', classRating:'300' });
  const context = { type:'VALVE', sizeSource:{ diameter:21.3 }, preceding:{ meta:{ classRating:'150' } } };
  const pipeRows = [{ odMm:21.3, nps:'0+1/2' }];
  assert.deepEqual(defaultIsoCatalogFilters(context, saved.fittingPreferences, 'VALVE', rows, pipeRows), { component:'VALVE', nps:'0+1/2', classRating:'150', subtype:'BALL' });
  assert.equal(defaultIsoCatalogFilters({ ...context, preceding:null }, saved.fittingPreferences, 'VALVE', rows, pipeRows).classRating, '300');
  const unavailable = defaultIsoCatalogFilters({ ...context, sizeSource:{ diameter:10.3 } }, saved.fittingPreferences, 'VALVE', rows, [{ odMm:10.3, nps:'0+1/8' }]);
  assert.deepEqual(unavailable, { component:'VALVE', nps:'0+1/8', classRating:'150' });
  assert.equal(rows.some(row => row.nps === unavailable.nps && row.classRating === unavailable.classRating), false);
  const doc = extricateRouteFromNode(createEmptyIsoDoc(), { axis:'+X', lengthMm:1000 });
  const draft = { kind:'inline', type:'VALVE', segmentId:'S1', snap:'centre', length:'500', nodes:doc.nodes, segments:doc.segments, selectedSegmentId:'S1', selectedNodeId:null };
  const iso = { doc, editMode:true, placementDraft:draft };
  assert.equal(evaluateIsoPlacement(iso, draft).doc.segments.length, 3);
  assert.equal(doc.segments.length, 1);
  assert.equal(currentIsoPlacement({ ...iso, editMode:false }), null);
  assert.equal(currentIsoPlacement({ ...iso, doc:{ ...doc, nodes:[...doc.nodes] } }), null);
});

test('reducer previews the smaller remainder, elbow uses its corner ports, and rests use a distinct symbol', () => {
  const straight = extricateRouteFromNode(createEmptyIsoDoc(), { axis:'+X', lengthMm:1000 });
  const doc = applyManualSectionToSegment(straight, 'S1', { odMm:114.3, wallMm:6.02 }).doc;
  const row = { id:'R1', componentType:'REDUCER', odMm:114.3, wallMm:6.02, outletOdMm:60.3, outletWallMm:3.91, overallLengthMm:120 };
  const reducer = evaluateIsoPlacement({ doc, catalog:{ pipeRows:[] } }, { kind:'inline', type:'REDUCER', segmentId:'S1', snap:'centre', row });
  assert.equal(reducer.ok, true, reducer.error);
  assert.deepEqual(reducer.doc.segments.map(s => [s.type, s.diameter]), [['PIPE',114.3],['REDUCER',114.3],['PIPE',60.3]]);
  const extended = extricateRouteFromNode(doc, { axis:'+X', lengthMm:800 });
  const pending = { kind:'inline', type:'REDUCER', segmentId:'S1', snap:'centre', row };
  assert.match(evaluateIsoPlacement({ doc:extended, catalog:{ pipeRows:[] } }, pending).error, /downstream pipe must match/);
  const turn = extricateRouteFromNode(doc, { axis:'+Y', lengthMm:1000 });
  const elbowRow = { componentType:'FITTING', subtype:'ELBOW_90', odMm:114.3, wallMm:6.02, centerToEndMm:150 };
  const fitting = { kind:'node', type:'ELBOW', nodeId:'N2', row:elbowRow };
  const installed = evaluateIsoPlacement({ doc:turn, catalog:{ pipeRows:[] } }, fitting);
  assert.equal(installed.ok, true, installed.error);
  const bend = installed.doc.segments.find(s => s.id === installed.fittedSegmentId);
  assert.deepEqual([bend.startNodeId,bend.endNodeId].map(id => { const n = installed.doc.nodes.find(n => n.id === id); return [n.x,n.y,n.z]; }), [[850,0,0],[1000,150,0]]);
  assert.match(evaluateIsoPlacement({ doc:turn, catalog:{ pipeRows:[] } }, { ...fitting, row:{ ...elbowRow, angleDeg:45 } }).error, /90° elbow/);
  assert.match(supportGlyphSvg({ id:'rest', restraint:'VERTICAL' }, { x:0,y:0 }), /data-iso-hold-down-symbol/);
  assert.match(supportGlyphSvg({ id:'anchor', restraint:'ANCHOR' }, { x:0,y:0 }), /data-iso-anchor-symbol/);
});

test('rest allows lift-off and hold down fixes Z, including combined guide and line-stop presets after UXML reopen', () => {
  const pipe = extricateRouteFromNode(createEmptyIsoDoc(), { axis:'+X', lengthMm:1000 });
  const rows = [
    ['REST', [], true], ['REST_GUIDE', ['y'], true], ['REST_STOP', ['x'], true], ['REST_GUIDE_STOP', ['x','y'], true],
    ['VERTICAL', ['z'], false], ['HOLD_DOWN_GUIDE', ['y','z'], false], ['HOLD_DOWN_STOP', ['x','z'], false], ['HOLD_DOWN_GUIDE_STOP', ['x','y','z'], false],
  ];
  for (const [preset, axes, liftOff] of rows) {
    const initial = applyNodeSupport(pipe, 'N2', { preset });
    assert.equal(initial.ok, true, initial.error);
    for (const doc of [initial.doc, fromIsoUxmlXml(toIsoUxmlXml(initial.doc)), fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(initial.doc))]) {
      const { geometry, baseSettings } = compileIsoToGeometry(doc);
      const node = geometry.nodes.find(n => n.meta.isoSupport?.preset === preset);
      assert.ok(node, `Missing ${preset} on reopen`);
      assert.deepEqual(Object.keys(modelRestraint(node)).filter(axis => modelRestraint(node)[axis]).sort(), axes);
      assert.equal(baseSettings.contacts?.length ?? 0, liftOff ? 1 : 0);
      if (liftOff) {
        const [contact] = baseSettings.contacts;
        assert.deepEqual([contact.axis,contact.sign,contact.frictionCoefficient], ['z',1,0]);
      }
      assert.match(supportGlyphSvg(node, { x:20,y:40 }), new RegExp(`data-iso-vertical-lock="${liftOff ? 'unilateral' : 'bilateral'}"`));
    }
  }
  const riser = extricateRouteFromNode(createEmptyIsoDoc(), { axis:'+Z', lengthMm:1000 });
  assert.match(applyNodeSupport(riser, 'N2', { preset:'REST_STOP' }).error, /prevents lift-off/);
  const combined = applyNodeSupport(pipe, 'N2', { preset:'HOLD_DOWN_GUIDE_STOP' }).doc;
  const released = applyNodeSupport(combined, 'N2', { preset:'FREE' }).doc.nodes[1];
  assert.equal(Object.values(modelRestraint(released)).some(Boolean), false);
});

test('gap sides map to inward solver normals and the displayed axis in Y-up and end-on views', () => {
  const pipe = extricateRouteFromNode(createEmptyIsoDoc(), { axis:'+X', lengthMm:1000 });
  const guide = [{ axis:'Y', neg:5, pos:3 }];
  const assigned = applyNodeSupport(pipe, 'N2', { preset:'GUIDE', clearances:guide });
  assert.equal(assigned.ok, true, assigned.error);
  const basis = { X:[1,0], Y:[0,.8], Z:[0,-1] };
  const glyph = supportGlyphSvg(assigned.doc.nodes[1], { x:12,y:15 }, basis, 'Y');
  assert.match(glyph, /data-iso-restraint-axis="Z"/);
  assert.match(glyph, /data-iso-side="\+Z" data-iso-gap="5"/);
  assert.match(glyph, /data-iso-side="−Z" data-iso-gap="3"/);
  assert.match(glyph, /−Z 3 mm \/ \+Z 5 mm/);
  assert.match(supportGlyphSvg(assigned.doc.nodes[1], { x:0,y:0 }, { ...basis,Y:[0,0] }), /data-iso-end-on/);
  for (const doc of [assigned.doc, fromIsoUxmlXml(toIsoUxmlXml(assigned.doc)), fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(assigned.doc))]) {
    const { geometry, baseSettings } = compileIsoToGeometry(doc);
    assert.deepEqual(baseSettings.contacts.map(c => [c.axis,c.sign,c.gapMm]), [['y',1,5],['y',-1,3]]);
    assert.equal(Object.values(modelRestraint(geometry.nodes.find(n => n.meta.isoSupport))).some(Boolean), false);
  }
  const rest = applyNodeSupport(pipe, 'N2', { preset:'REST', clearances:[{ axis:'Z', neg:2, pos:'free' }] }).doc;
  assert.deepEqual(compileIsoToGeometry(rest).baseSettings.contacts.map(c => [c.axis,c.sign,c.gapMm]), [['z',1,2]]);
  const restGlyph = supportGlyphSvg(rest.nodes[1], { x:0,y:0 }, basis, 'Y');
  assert.match(restGlyph, /data-iso-side="−Y" data-iso-gap="2"/);
  assert.doesNotMatch(restGlyph, /data-iso-side="\+Y"/);
  const zero = applyNodeSupport(pipe, 'N2', { preset:'STOP', clearances:[{ axis:'X', neg:0, pos:0 }] }).doc;
  assert.equal(modelRestraint(zero.nodes[1]).x, true);
  assert.equal(compileIsoToGeometry(zero).baseSettings.contacts, undefined);
  assert.match(supportGlyphSvg(zero.nodes[1], { x:0,y:0 }, basis), /data-iso-side="\+X" data-iso-gap="0"/);
  assert.equal(applyNodeSupport(pipe, 'N2', { preset:'GUIDE', clearances:[{ axis:'X', neg:3, pos:5 }] }).ok, false);
  assert.equal(applyNodeSupport(pipe, 'N2', { preset:'GUIDE', clearances:[{ axis:'Y', neg:-3, pos:5 }] }).ok, false);
  assert.equal(applyNodeSupport(pipe, 'N2', { preset:'REST', clearances:[{ axis:'Z', neg:2, pos:2 }] }).ok, false);
  const unresolved = applyNodeSupport(pipe, 'N2', { preset:'STOP', clearances:[{ axis:'X', neg:null, pos:'free' }] }).doc;
  assert.ok(evaluateIsoReadiness(unresolved, 'spatial-frame-3d').blockers.some(s => /N2 is unresolved/.test(s)));
  assert.ok(evaluateIsoReadiness(unresolved, 'AUTO').blockers.some(s => /N2 is unresolved/.test(s)));
});

test('WT01 unsigned guide gap remains visible and blocks support-dependent screening', () => {
  const doc = fromIsoUxmlXml(fs.readFileSync('pipetools/data/samples/WT01_C2.uxml', 'utf8'));
  const node = doc.nodes.find(n => n.meta?.isoSupport?.supportLabel === 'S-05');
  assert.deepEqual(node.meta.isoSupport.unconfirmedGaps, [{ role:'guide', mm:3 }]);
  assert.deepEqual(node.meta.contacts.map(c => [c.axis,c.gapMm]), [['z',0]]);
  assert.match(supportGlyphSvg(node, { x:0,y:0 }), /Guide gap 3 mm · side unconfirmed/);
  assert.ok(evaluateIsoReadiness(doc, 'spatial-frame-3d').blockers.some(s => s.includes(`at ${node.id} is unresolved`)));
});

test('support marks reflect restraint direction and fitting silhouettes stay legible on wide or end-on pipe', () => {
  const pt = { x:40, y:60 };
  const symbol = restraint => supportGlyphSvg({ id:'N1', restraint }, pt, [0,1]);
  assert.match(symbol('VERTICAL'), /data-iso-vertical-lock="bilateral"/);
  assert.match(symbol('GUIDE_X'), /data-iso-vertical-lock="bilateral"/);
  assert.doesNotMatch(symbol('GUIDE_Z'), /data-iso-vertical-lock/);
  assert.doesNotMatch(symbol('STOP_Y'), /data-iso-vertical-lock/);
  assert.equal(symbol('FREE'), '');
  assert.match(symbol('FRICTION_SHOE'), /data-iso-vertical-lock="unilateral"/);
  assert.match(supportGlyphSvg({ id:'N1', meta:{ unresolvedSourceSpring:{ id:'S1' } } }, pt), /stiffness unset/);
  const fitting = (type, subtype, end = { x:80,y:10 }) => segmentBodyAndGlyphSvg({ type, meta:{ subtype } }, { x:0,y:0 }, end, 18, '#14b8a6', { hasSpecs:true, isSelected:true });
  assert.match(fitting('VALVE','BALL'), /data-iso-valve-symbol="ball"/);
  assert.match(fitting('VALVE','SWING_CHECK'), /data-iso-valve-symbol="check"/);
  assert.match(fitting('FLANGE','BLIND'), /data-iso-flange-symbol="blind"/);
  assert.match(fitting('REDUCER','ECCENTRIC'), /data-iso-reducer-symbol="eccentric"/);
  assert.doesNotMatch(fitting('VALVE','BALL',{ x:0,y:0 }), /NaN|Infinity/);
  const label = { id:'S2', x:140, y:-10, anchorY:14, text:'S2 · L 203 mm · 25 kg', priority:5 };
  const viewport = { width:320, height:228 }, node = { x:140, y:13 };
  const { svg:labelSvg } = renderIsoCanvasLabels([label], viewport, [node]);
  assert.match(labelSvg, /data-iso-label-for="S2"/);
  assert.ok(Number(labelSvg.match(/ y="([\d.]+)"/)[1]) - 13 >= node.y + 9, 'label clears the node glyph');
  assert.equal(renderIsoCanvasLabels([{ ...label, anchorY:-2 }], viewport, [node]).svg, '');
});
