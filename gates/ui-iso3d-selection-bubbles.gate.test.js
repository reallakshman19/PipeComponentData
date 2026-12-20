import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { normalizeRows } from '../pipetools/js/loaders/rowNormalizer.js';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { isoNodeFittingContext, planIsoNodeTrim, planIsoTeeBranch } from '../src/iso3d/isoNodeFittingPlan.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { validateIsoTopology } from '../src/iso3d/isoTopology.js';
import { assignCatalogRowToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { isoStraightSpan } from '../src/iso3d/isoRouteEdits.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { applyIsoCanvasAction, isoCanvasSelection, primaryIsoAction } from '../pipetools/js/iso3d/isoCanvasGestureActions.js';
import { isoBubbleSelection } from '../pipetools/js/iso3d/isoBubbleSelection.js';
import { evaluateIsoPlacement } from '../pipetools/js/iso3d/isoPlacementPlan.js';
import { beginIsoPlacement, pickIsoPlacementRow } from '../pipetools/js/iso3d/isoPlacementControls.js';
import { compactIsoFitting } from '../pipetools/js/iso3d/isoCompactFitting.js';
import { planIsoCompactHudPosition } from '../pipetools/js/iso3d/isoCompactCanvasHud.js';
import { compactIsoSupport } from '../pipetools/js/iso3d/isoCompactSupport.js';
import { isoCatalogContext, isoCatalogTarget, rememberIsoCatalogChoice } from '../pipetools/js/iso3d/isoCatalogContext.js';
import { applyIsoSupportGesturePlan } from '../pipetools/js/iso3d/isoGestureSupport.js';

const read=family=>{
  const raw=JSON.parse(fs.readFileSync(new URL('../data/normalized/'+family+'.json',import.meta.url),'utf8'));
  return normalizeRows(Array.isArray(raw)?raw:raw.rows);
};
const pipes=read('pipes'), fittings=read('fittings'), reducers=read('reducers');
const pipe8=pipes.find(s=>s.nps==='8' && s.schedule==='40');
const route=(axis='+X')=>{
  const start=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:1800});
  const doc=extricateRouteFromNode(start,{axis,lengthMm:1000});
  return assignCatalogRowToSegment(doc,'S1',pipe8,{cascade:true}).doc;
};
const state=doc=>({doc,editMode:true,toolMode:'PICK',catalog:{pipeRows:pipes}});
const node=(doc,id)=>doc.nodes.find(n=>n.id===id);
const fixed=(before,after)=>before.nodes.forEach(n=>assert.deepEqual(node(after,n.id),n));

test('a reducing tee selected at a two-pipe station creates the configured third leg',()=>{
  const start=extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:1800});
  const raw=extricateRouteFromNode(start,{axis:'+X',lengthMm:1000});
  const pipe=pipes.find(row=>row.nps==='12' && row.schedule==='60') ?? pipes.find(row=>row.nps==='12');
  const doc=assignCatalogRowToSegment(raw,'S1',pipe,{cascade:true}).doc;
  const selected=applyIsoCanvasAction(state(doc),{kind:'node',node:node(doc,'N2')},'inspect');
  const runtime={iso3d:selected};
  beginIsoPlacement(runtime,{kind:'node',type:'TEE',nodeId:'N2'},()=>{});
  assert.equal(runtime.iso3d.placementDraft.branchAxis,'+Y');
  const row=fittings.find(item=>item.id==='FITTING|TEE_REDUCING|NPS12x10|SCH10|METRIC');
  runtime.iso3d.placementDraft={...runtime.iso3d.placementDraft,branchAxis:'-Z',branchLength:'1250'};
  assert.equal(pickIsoPlacementRow(runtime,doc.segments[0],row,()=>{}),true);
  const choice=runtime.iso3d.placementDraft;
  assert.deepEqual([choice.branchAxis,choice.branchLength],['-Z','1250']);
  assert.ok(choice.result.ok,choice.result.error);
  assert.equal(choice.result.runCutMm,254);
  assert.equal(choice.result.branchCutMm,241);
  assert.equal(choice.result.branchRemainderMm,1009);
  assert.equal(choice.result.doc.nodes.find(n=>n.id===choice.result.doc.activeNodeId).z,-1250);
  const wrongAxis=evaluateIsoPlacement(runtime.iso3d,{...choice,branchAxis:'+X'});
  assert.match(wrongAxis.error,/perpendicular/);
});

test('the compact canvas panel stays clear of the preview at desktop and phone widths',()=>{
  const anchor={x:175,y:185}, preview=[{x:205,y:160},{x:240,y:145}];
  for (const width of [375,1000]) {
    const [x,y]=planIsoCompactHudPosition({width,height:390},anchor,320,180,preview);
    assert.ok(x>=6 && x+320<=width-6 && y>=6 && y+180<=384);
    for (const p of [anchor,...preview]) {
      assert.ok(p.x<x-14 || p.x>x+334 || p.y<y-14 || p.y>y+194);
    }
  }
});

test('the canvas fitting picker uses the defined class and remembers only an applied subtype',()=>{
  const doc=route(), rows=read('flanges');
  const iso=applyIsoCanvasAction(state(doc),{kind:'node',node:node(doc,'N3')},'inspect');
  const draft={kind:'extend',type:'FLANGE',compact:true,nodeId:'N3',axis:'+X',nodes:doc.nodes,segments:doc.segments,selectedNodeId:'N3',selectedSegmentId:null};
  const load=(rating,options={})=>{
    const ready={...iso,...options,defaultPipeClass:rating,placementDraft:options.placementDraft ?? draft};
    const context=isoCatalogContext(ready,isoCatalogTarget(ready));
    return {...ready,catalog:{...ready.catalog,rows,contextKey:context.key}};
  };
  const rated=load('600');
  const setup=compactIsoFitting(rated);
  assert.equal(setup.nps,'8');
  assert.equal(setup.classRating,'600');
  assert.ok(setup.types.includes('WN') && setup.types.includes('BLIND'));
  const rf=rows.find(row=>row.id==='FLANGE|WN|NPS8|CL600|METRIC');
  const applied=evaluateIsoPlacement(rated,{...draft,row:rf});
  assert.ok(applied.ok,applied.error);
  assert.equal(isoStraightSpan(applied.doc,applied.componentSegmentId).lengthMm,applied.lengthMm);
  assert.equal(applied.doc.history.past.length,doc.history.past.length+1);
  const saved=rememberIsoCatalogChoice(rated,'FLANGE',{placedSubtype:'BLIND',subtype:'WN',classRating:'150'});
  assert.equal(compactIsoFitting(load('600',saved)).subtype,'BLIND');
  assert.deepEqual(compactIsoFitting(load('',saved)).variants,[]);
  const cap=setup.types.includes('BLIND') && rows.find(row=>row.nps==='8' && row.classRating==='600' && row.subtype==='BLIND');
  assert.ok(evaluateIsoPlacement(rated,{...draft,row:cap}).ok);
  const inner=applyIsoCanvasAction(iso,{kind:'node',node:node(doc,'N2')},'inspect');
  const inline={...draft,kind:'inline',nodeId:'N2',trimNodeId:'N2',segmentId:'S2',selectedNodeId:'N2'};
  const joint=load('600',{...inner,placementDraft:inline});
  assert.ok(!compactIsoFitting(joint).types.includes('BLIND'));
  assert.match(evaluateIsoPlacement(joint,{...inline,row:cap}).error,/open pipe end/);
  assert.equal(compactIsoFitting({...rated,doc:{...rated.doc,nodes:[...rated.doc.nodes]}}),null);
});

test('compact supports require a guide axis at a turn and preserve existing bearing and guide gaps',()=>{
  const doc=route('+Y'), id='N2';
  const choose=(model,choice,axis)=>compactIsoSupport({
    ...state(model),drawingUpAxis:'Y',gestureDraft:{ id,kind:'editSupport',compact:true,choice,axis,nodes:model.nodes,segments:model.segments },
  });
  const guide=choose(doc,'REST_GUIDE');
  assert.equal(guide.plan,null);
  assert.deepEqual(guide.options.map(option=>option.label),['Guide Z','Guide X']);
  const ready=choose(doc,'REST_GUIDE','X');
  assert.ok(ready.plan);
  const rows=ready.plan.rows.map(row=>({...row,neg:row.role==='rest'?3:2}));
  const result=applyIsoSupportGesturePlan(state(doc),ready.plan,rows);
  assert.ok(result.ok,result.error);
  assert.equal(result.doc.history.past.length,doc.history.past.length+1);
  assert.deepEqual(choose(result.doc,'REST_GUIDE').plan.rows,rows);
  assert.match(choose(result.doc,'REST').error,/existing guide clearance/);
  const anchor=applyNodeSupport(doc,id,{preset:'ANCHOR'}).doc;
  assert.equal(choose(anchor,'REST').plan,null);
});

test('edit single-pick exposes the ruler and keeps the exact split station',()=>{
  const doc=route(), iso=state(doc);
  const hit={kind:'segment',seg:doc.segments[1],t:.36};
  assert.equal(primaryIsoAction(iso,hit),'inspect');
  const selected=applyIsoCanvasAction(iso,hit,'inspect');
  assert.deepEqual(isoBubbleSelection(selected).actions,['length']);
  assert.equal(selected.gestureDraft,null);
  const picked=isoCanvasSelection(selected);
  const split=applyIsoCanvasAction(selected,picked,'split');
  assert.equal(split.gestureDraft.station,'360');
  assert.equal(isoBubbleSelection(split),null);
  const joint=applyIsoCanvasAction(iso,{kind:'node',node:node(doc,'N2')},'inspect');
  assert.deepEqual(isoBubbleSelection(joint).actions,['support','rigids','TEE']);
  const end=applyIsoCanvasAction(iso,{kind:'node',node:node(doc,'N3')},'inspect');
  assert.deepEqual(isoBubbleSelection(end).actions,['pipe','support','rigids']);
  assert.equal(isoBubbleSelection({...end,editMode:false}),null);
  const cornerDoc=route('+Y');
  const corner=applyIsoCanvasAction(state(cornerDoc),{kind:'node',node:node(cornerDoc,'N2')},'inspect');
  assert.deepEqual(isoBubbleSelection(corner).actions,['support','rigids','ELBOW']);
});

test('node cut-back starts on either chosen pipe face, protects a supported node, and rejects overlong or corner placement',()=>{
  const doc=applyNodeSupport(route(),'N2',{preset:'REST'}).doc;
  for(const [span,expected] of [['S1',1300],['S2',500]]) {
    const result=planIsoNodeTrim(doc,'N2',span,'VALVE',500);
    assert.ok(result.ok,result.error);
    fixed(doc,result.doc);
    const fitted=isoStraightSpan(result.doc,result.componentSegmentId);
    assert.ok([fitted.a.id,fitted.b.id].includes('N2'));
    assert.equal(fitted.lengthMm,500);
    assert.equal(result.beforeMm+result.afterMm,expected);
    assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
    const exchanged=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc));
    assert.ok(exchanged.nodes.some(n=>n.x===1800 && n.meta.isoSupport?.preset==='REST'));
  }
  for(const d of [0,1001]) assert.equal(planIsoNodeTrim(doc,'N2','S2','VALVE',d).ok,false);
  assert.equal(planIsoNodeTrim(route('+Y'),'N2','S2','VALVE',200).ok,false);
  const corner=state(route('+Y'));
  assert.equal(evaluateIsoPlacement(corner,{kind:'inline',type:'VALVE',segmentId:'S2',cornerNodeId:'N2',snap:'start',length:'200'}).ok,false);
});

test('catalogued node reducer trims a straight span and sizes the downstream remainder',()=>{
  const doc=route();
  const row=reducers.find(r=>r.id==='REDUCER|CONCENTRIC|NPS8|NPS6|SCH40');
  const draft={bubble:true,kind:'inline',type:'REDUCER',segmentId:'S2',trimNodeId:'N2',length:'152'};
  assert.equal(evaluateIsoPlacement(state(doc),draft).ok,false);
  const result=evaluateIsoPlacement(state(doc),{...draft,row});
  assert.ok(result.ok,result.error);
  fixed(doc,result.doc);
  const reducer=result.doc.segments.find(s=>s.id===result.componentSegmentId);
  assert.equal(reducer.type,'REDUCER');
  const tail=result.doc.segments.find(s=>s.startNodeId===reducer.endNodeId);
  assert.equal(reducer.meta.outletOdMm,168);
  assert.equal(tail.diameter,reducer.meta.outletOdMm);
  assert.equal(isoStraightSpan(result.doc,tail.id).lengthMm,848);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
});

test('reducing tee creates a branch with verified outlet sizing, keeps run ends, and commits once',()=>{
  const doc=route(), row=fittings.find(r=>r.id==='FITTING|TEE_REDUCING|NPS8x6|SCH40|METRIC');
  const draft={nodeId:'N2',branchAxis:'+Z',branchLength:'1000',row};
  const result=planIsoTeeBranch(doc,draft,{pipeRows:pipes});
  assert.ok(result.ok,result.error);
  assert.deepEqual([result.runCutMm,result.branchCutMm,result.branchRemainderMm],[178,168,832]);
  assert.deepEqual(node(result.doc,'N1'),node(doc,'N1'));
  assert.deepEqual(node(result.doc,'N3'),node(doc,'N3'));
  const branch=isoStraightSpan(result.doc,result.branchPipeId);
  assert.deepEqual([branch.seg.diameter,branch.lengthMm,branch.b.z],[168.3,832,1000]);
  assert.equal(result.fittedSegmentIds.length,3);
  assert.equal(validateIsoTopology(result.doc).ok,true);
  assert.equal(result.doc.history.past.length,doc.history.past.length+1);
  assert.deepEqual(undoIsoDoc(result.doc).nodes,doc.nodes);
  const supported=applyNodeSupport(doc,'N2',{preset:'REST'}).doc;
  for(const [base,change] of [[route('+Y'),{}],[supported,{}],[doc,{branchAxis:'+X'}],[doc,{branchLength:168}]]) {
    assert.equal(planIsoTeeBranch(base,{...draft,...change},{pipeRows:pipes}).ok,false);
  }
  assert.equal(isoNodeFittingContext(doc,node(doc,'N2')).straight,true);
});
