import {assertOnlyAttachmentFractionChanges} from './iso-source-attachment-oracle.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialIso3dState, buildSampleZLoopDoc } from '../pipetools/js/iso3d/state.js';
import { toRangeUnit, fromLengthInput, rangeBoundsMm } from '../pipetools/js/iso3d/isoRangeEditHelper.js';
import { renderIsoBottomHud } from '../pipetools/js/iso3d/isoBottomHud.js';
import { applyIsoCanvasAction } from '../pipetools/js/iso3d/isoCanvasGestureActions.js';
import { isoGestureGeometryPlan } from '../pipetools/js/iso3d/isoGestureGeometryPlan.js';
import { isoStraightSpan } from '../src/iso3d/isoRouteEdits.js';
import { planIsoLength } from '../src/iso3d/isoGestureEdits.js';
import { fromIsoUxmlXml, parseIsoUxmlGraph, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { resizeIsoSegment, moveIsoNodeRigid } from '../src/iso3d/isoGeometryActions.js';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc, redoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { buildIsoDocFromRackProject } from '../src/iso3d/isoRackImporter.js';
import { RACK_PRESETS } from '../pipetools/js/sectionDesigner/defaults.js';
import { resolveSegmentOverlayInfo as info, buildIsoOverlayLegend as legend } from '../src/iso3d/isoOverlayModes.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { validateIsoTopology } from '../src/iso3d/isoTopology.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';

const wt=()=>fromIsoUxmlXml(fs.readFileSync('pipetools/data/samples/WT01_C2.uxml','utf8'));
const rack=()=>buildIsoDocFromRackProject(RACK_PRESETS.default,'L1');
const isoFor=(doc,id)=>({...createInitialIso3dState(),doc:{...doc,selectedSegmentId:id,selectedNodeId:null},editMode:true});
const editLength=(iso,seg)=>applyIsoCanvasAction(iso,{kind:'segment',seg},'length');
const near=(x,y,tol=0.001)=>assert.ok(Math.abs(x-y)<=tol,`${x} != ${y}`);
const xyz=n=>[n.x,n.y,n.z];

test('C1: actual rack 6096 mm span, exact unit conversions and one active length editor',()=>{
  const doc=rack(), seg=doc.segments.find(s=>s.type==='PIPE'&&Math.abs(isoStraightSpan(doc,s.id)?.lengthMm-6096)<.01);
  assert.ok(seg,'real rack span 6096 mm');
  for(const unit of ['mm','m','in','ft']){
    near(fromLengthInput(toRangeUnit(6096,unit),unit),6096);
    assert.ok(rangeBoundsMm(6096).max>=9500);
  }
  const state=isoFor(doc,seg.id);
  const edit=editLength(state,seg);
  assert.match(renderIsoBottomHud(edit),/Edit length.*value="6096"/s);
  assert.equal(edit.rangeLengthInput,state.rangeLengthInput);
  assert.doesNotMatch(renderIsoBottomHud(edit),/data-iso-add-leg/);
  const source=wt(), switched={...edit,doc:source};
  assert.equal(isoGestureGeometryPlan(switched),null);
  assert.match(renderIsoBottomHud(editLength(switched,source.segments[0])),/value="750.8"/);
});
test('C2: WT01 fixed Start/End preview, explicit restraint relocation, precision and Undo',()=>{
  const doc=wt(),seg=doc.segments[0],span=isoStraightSpan(doc,seg.id),before=JSON.stringify(doc);
  for(const fixedEnd of ['start','end']){
    const fixed=fixedEnd==='start'?span.a:span.b, target=span.lengthMm+.1;
    const preserved=planIsoLength(doc,seg.id,target,fixedEnd);
    assert.equal(preserved.ok,false);
    assert.equal(preserved.canRelocate,true);
    const r=planIsoLength(doc,seg.id,target,fixedEnd,false,undefined,undefined,{relocateSupports:true});
    assert.equal(r.ok,true,r.error);
    assert.equal(JSON.stringify(doc),before);
    assert.deepEqual(xyz(r.doc.nodes.find(n=>n.id===fixed.id)),xyz(fixed));
    near(isoStraightSpan(r.doc,seg.id).lengthMm,target);
    assert.equal(r.doc.history.past.length,doc.history.past.length+1);
    assert.deepEqual(undoIsoDoc(r.doc).nodes,doc.nodes);
    assert.deepEqual(redoIsoDoc(undoIsoDoc(r.doc)).nodes,r.doc.nodes);
    for(const other of doc.segments.filter(s=>s.id!==seg.id)){
      const len=d=>{
        const a=d.nodes.find(n=>n.id===other.startNodeId), b=d.nodes.find(n=>n.id===other.endNodeId);
        return Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
      };
      near(len(doc),len(r.doc),.002);
    }
  }
});
test('C3: unchanged edit neither pushes history nor marks stale, direct move still rejects',()=>{
  const doc=wt(), seg=doc.segments[0], state=editLength(isoFor(doc,seg.id),seg);
  const r=isoGestureGeometryPlan(state);
  assert.equal(r.unchanged,true);assert.equal(r.doc,state.doc);assert.equal(r.shiftedNodes,0);
  const n=doc.nodes[0];assert.equal(moveIsoNodeRigid(doc,n.id,xyz(n)).ok,false);
});
test('C4: rigid, closed-loop and View guard are atomic; stale node/segment preview removed',()=>{
  const doc=wt(),elbow=doc.segments.find(s=>s.type==='ELBOW');
  assert.equal(planIsoLength(doc,elbow.id,100,'start').ok,false);
  assert.equal(resizeIsoSegment(doc,elbow.id,{lengthMm:100}).ok,false);
  const live=editLength(isoFor(doc,'S1'),doc.segments[0]);
  const view={...live,editMode:false};
  assert.equal(isoGestureGeometryPlan(view),null);
  assert.doesNotMatch(renderIsoBottomHud(view),/data-iso-gesture-editor/);
  const picked=applyIsoCanvasAction({...live,reroutePreview:{ok:true}},{kind:'node',node:doc.nodes[0]},'inspect');
  assert.equal(picked.gestureDraft,null);assert.equal(picked.reroutePreview,null);
  let d=createEmptyIsoDoc();d=extricateRouteFromNode(d,{axis:'+X',lengthMm:1000});d=extricateRouteFromNode(d,{axis:'+Y',lengthMm:1000});
  d={...d,segments:[...d.segments,{...d.segments[0],id:'S3',startNodeId:d.nodes[2].id,endNodeId:d.nodes[0].id}]};
  const before=JSON.stringify(d);assert.match(planIsoLength(d,'S1',1200,'start',false,undefined,undefined,{relocateSupports:true}).error,/closed loop/i);assert.equal(JSON.stringify(d),before);
});
test('C5: actual rack wall 12.7 mm independent of P, exact OD and all source OD categories',()=>{
  const d=rack(),s=d.segments[0];
  assert.equal(s.thickness,12.7);assert.equal(info(s,d,null,'thickness').assigned,true);
  assert.match(info(s,d,null,'thickness').readout,/12\.7mm/);
  assert.match(info(s,d,null,'od').readout,/406\.4×12\.7/);
  assert.match(info(s,d,null,'wall').readout,/Set internal pressure/);
  const w=wt(),ods=[...new Set(w.segments.map(s=>Math.round((s.meta?.pipe?.od_mm??s.diameter)*10)/10))].filter(x=>x>0);
  const l=legend(w,null,'od');
  for(const od of ods)assert.ok(l.items.some(x=>x.label===`Ø${od}`),`missing ${od}`);
  const invalid={...s,thickness:0,meta:{...s.meta,pipe:{...s.meta.pipe,wall_mm:0}}};
  const unknown=legend({segments:[s,invalid]},null,'thickness');assert.equal(unknown.missing,1);assert.equal(unknown.items.at(-1).label,'1 Unset');
});
test('G1: independently hand-computed pressure utilization; null, zero and extra factor omissions are distinct',()=>{
  const d=rack(),s=structuredClone(d.segments[0]);
  const m=s.meta;Object.assign(m,{internalMPa:1.5,allowableMPa:137.9,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:1.5,millTolerance:12.5,source:'Explicit benchmark input'});
  const expected=(1.5*406.4/(2*(137.9+1.5*.4))+1.5)/.875/12.7*100;
  assert.equal(info(s,d,null,'wall').readout,`12.7mm · ${expected.toFixed(0)}%`);
  m.internalMPa=null;assert.match(info(s,d,null,'wall').readout,/Set internal pressure/);
  m.internalMPa=0;assert.equal(info(s,d,null,'wall').assigned,true);
  m.allowableMPa=null;assert.match(info(s,d,null,'wall').readout,/Set allowable stress/);
  m.allowableMPa=137.9;m.qualityFactor=null;assert.match(info(s,d,null,'wall').readout,/quality factor \(E\)/);assert.equal(info(s,d,null,'wall').assigned,false);
});
test('G2: actual solved sample arc projection preserves exact submembers and independent maxima',()=>{
  const {doc}=buildSampleZLoopDoc(), solved=runIsoSolver(doc,'spatial-frame-3d',{allowableMPa:137.9}), result=projectIsoSolveResult(solved);
  assert.equal(result.ok,true);
  const entries=Object.entries(result.elementStresses);
  for(const seg of doc.segments.filter(s=>s.type==='ELBOW')){
    const children=entries.filter(([id])=>id.startsWith(seg.id+'::arc:'));
    assert.ok(children.length>1);
    const stress=Math.max(...children.map(([,r])=>r.stressMPa));
    const ratios=children.map(([,r])=>r.ratio).filter(Number.isFinite);
    near(result.elementStresses[seg.id].stressMPa,stress);
    if(ratios.length){near(result.elementStresses[seg.id].ratio,Math.max(...ratios));assert.equal(info(seg,doc,result,'stress').assigned,true);}
    assert.ok(children.some(([id])=>id===result.elementStresses[seg.id].peakStressMemberId));
  }
  assert.ok(!result.governingSegmentId.includes('::arc:'));
});
test('Extra: rack generated supports have exact incident endpoint stations and two solve reopens',()=>{
  for(const doc of [rack(),buildIsoDocFromRackProject(RACK_PRESETS.mixed3TierSupported,'L3')]){
    const before=projectIsoSolveResult(runIsoSolver(doc,'AUTO'));let current=doc;
    for(let i=0;i<2;i++){
      const xml=toIsoUxmlXml(current,{format:'piping-adapter/v1'}),g=parseIsoUxmlGraph(xml);
      for(const support of g.supports){const h=support.hostCandidates[0];assert.equal(h.confidence,'EXPLICIT_ENGINEERING');
        const seg=g.segments.find(s=>s.id===h.segmentId),a=g.anchors.find(x=>x.id===seg.startAnchorId),b=g.anchors.find(x=>x.id===seg.endAnchorId),p=g.anchors.find(x=>x.id===support.supportAnchorId);
        const arr=o=>Array.isArray(o)?o:[o.x,o.y,o.z], v=arr(b.point).map((x,j)=>x-arr(a.point)[j]);
        const expected=arr(a.point).map((x,j)=>x+v[j]*h.stationMm/Math.hypot(...v));near(Math.hypot(...expected.map((x,j)=>x-arr(p.point)[j])),0,.002);
      }
      current=fromIsoUxmlXml(xml);const after=projectIsoSolveResult(runIsoSolver(current,'AUTO'));
      near(after.maxDispMm,before.maxDispMm,1e-4);near(after.maxStressMPa,before.maxStressMPa,1e-4);
    }
  }
});
test('24 actual WT01 free-end length variants × two external-format reopens; exact unrelated records',()=>{
  const original=wt(), source=original.sourceMap.graph;
  for(const [sid,movingId] of [['S9','N15'],['S35','N26']]){
    const s=original.segments.find(x=>x.id===sid),fixedEnd=s.endNodeId===movingId?'start':'end';
    for(const delta of [-100,-50,-20,-10,-1,-.1,.1,1,10,20,50,100]){
      const span=isoStraightSpan(original,sid);
      const r=planIsoLength(original,sid,span.lengthMm+delta,fixedEnd);assert.equal(r.ok,true,r.error);
      const parent=source.segments.find(x=>x.id===s.meta.sourceSegmentId);assert.ok(parent);
      let current=r.doc;
      for(let i=0;i<2;i++){
        const xml=toIsoUxmlXml(current,{format:'piping-adapter/v1'}),out=parseIsoUxmlGraph(xml);
        assert.equal(out.lossContract.length,0);assertOnlyAttachmentFractionChanges(out.components,source.components,out);
        assert.deepEqual(out.pipelines,source.pipelines);assert.deepEqual(out.ports,source.ports);
        for(const x of source.segments){
          const y=out.segments.find(y=>y.id===x.id);assert.ok(y);
          if(x.id===parent.id){const pt=id=>{const p=source.anchors.find(a=>a.id===id).point;return Array.isArray(p)?p:[p.x,p.y,p.z];};const a=pt(x.startAnchorId),b=pt(x.endAnchorId);near(y.length,Math.hypot(...b.map((v,j)=>v-a[j]))+delta,.002);}
          else assert.deepEqual(y,x);
        }
        for(const a of source.anchors){
          const b=out.anchors.find(x=>x.id===a.id);
          if(original.sourceMap.anchors[a.id]===movingId){
            const pt=o=>Array.isArray(o)?o:[o.x,o.y,o.z];
            near(Math.hypot(...pt(b.point).map((x,j)=>x-pt(a.point)[j])),Math.abs(delta),.002);
          }else assert.deepEqual(b,a);
        }
        assert.deepEqual(out.supports,source.supports);
        current=fromIsoUxmlXml(xml);
      }
    }
  }
});
test('12 real rack single/all exchange reopens preserve support coordinates, count and direction',()=>{
  for(const [preset,line] of [['default','L1'],['sixLine','L4'],['mixed3TierSupported','L3']]){
    for(const mode of [line,'__ALL__']){
      let d=buildIsoDocFromRackProject(RACK_PRESETS[preset],mode);
      const supportRows=doc=>doc.nodes.filter(n=>n.restraint&&n.restraint!=='FREE').map(n=>JSON.stringify([n.x,n.y,n.z,n.restraint])).sort();
      const expected=supportRows(d), groups=validateIsoTopology(d).summary.groupCount;
      for(let i=0;i<2;i++){
        const xml=toIsoUxmlXml(d,{format:'piping-adapter/v1'}),g=parseIsoUxmlGraph(xml);
        assert.equal(g.supports.length,expected.length);
        d=fromIsoUxmlXml(xml);
        assert.equal(validateIsoTopology(d).summary.groupCount,groups,'separate rack lines may coincide but must not connect');
        assert.deepEqual(supportRows(d),expected,`${preset}/${mode} cycle ${i+1}`);
      }
    }
  }
});
