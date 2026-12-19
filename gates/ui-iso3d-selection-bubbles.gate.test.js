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
