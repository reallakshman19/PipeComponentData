import {assertOnlyAttachmentFractionChanges} from './iso-source-attachment-oracle.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createInitialIso3dState, buildSampleZLoopDoc } from '../pipetools/js/iso3d/state.js';
import { syncIsoRangeForSelection, switchRangeMode, pipeRangeGeometry, rangeBoundsMm, updateRangeInput, applyBottomResize, fromRangeUnit } from '../pipetools/js/iso3d/isoRangeEditHelper.js';
import { renderIsoRangeBarHtml } from '../pipetools/js/iso3d/isoThumbControls.js';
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
const isoFor=(doc,id,unit='mm')=>syncIsoRangeForSelection({...createInitialIso3dState(),doc:{...doc,selectedSegmentId:id,selectedNodeId:null},editMode:true,rangeUnit:unit});
const near=(x,y,tol=0.001)=>assert.ok(Math.abs(x-y)<=tol,`${x} != ${y}`);
const xyz=n=>[n.x,n.y,n.z];

test('C1: actual rack 6096 mm selection, exact units, separate Add draft and model switch',()=>{
  const doc=rack(), s=doc.segments.find(s=>s.type==='PIPE'&&Math.abs(pipeRangeGeometry(isoFor(doc,s.id))?.length-6096)<.01);
  assert.ok(s,'real rack span 6096 mm');
  for(const unit of ['mm','m','in','ft']){
    let iso=isoFor(doc,s.id,unit); near(fromRangeUnit(iso),6096); assert.ok(rangeBoundsMm(iso).max>=9500);
    const html=renderIsoRangeBarHtml(iso,s);assert.match(html,/data-iso-bottom-resize/);assert.doesNotMatch(html,/data-iso-add-leg/);
    iso=switchRangeMode(iso,'add');assert.match(renderIsoRangeBarHtml(iso,s),/data-iso-add-leg/);
    assert.equal(syncIsoRangeForSelection(iso),iso,'unrelated redraw preserves manual Add');
    const next=syncIsoRangeForSelection({...iso,doc:{...wt(),selectedSegmentId:'S1',selectedNodeId:null}},true);
    near(fromRangeUnit(next),750.8);assert.equal(next.rangeBarMode,'resize');
  }
});
test('C2: fixed Start/End previews and 0.1 mm actual precision edit with no precommit history',()=>{
  const doc=wt(),s=doc.segments.find(x=>x.id==='S1');
  for(const fixedEnd of ['start','end']){
    let iso={...isoFor(doc,s.id),resizeFixedEnd:fixedEnd};
    const g=pipeRangeGeometry(iso),before=JSON.stringify(doc), target=g.length+0.1;
    iso=updateRangeInput(iso,target);const p=iso.dragPreview;
    assert.equal(p.fromNodeId,g.fixed.id);near(Math.hypot(...p.to.map((x,i)=>x-p.from[i])),target);
    assert.equal(JSON.stringify(doc),before);
    const r=applyBottomResize(iso);assert.equal(r.ok,true,r.error);
    const n=r.doc.nodes.find(n=>n.id===g.fixed.id);assert.deepEqual(xyz(n),xyz(g.fixed));
    near(pipeRangeGeometry(isoFor(r.doc,s.id)).length,target);
    assert.equal(r.doc.history.past.length,doc.history.past.length+1);
    assert.deepEqual(undoIsoDoc(r.doc).nodes,doc.nodes);
    assert.deepEqual(redoIsoDoc(undoIsoDoc(r.doc)).nodes,r.doc.nodes);
    // Full connected translation must not change another member length.
    for(const other of doc.segments.filter(x=>x.id!==s.id)){
      const coord=(d,id)=>xyz(d.nodes.find(n=>n.id===id));
      const len=d=>Math.hypot(...coord(d,other.startNodeId).map((x,i)=>x-coord(d,other.endNodeId)[i]));
      near(len(doc),len(r.doc),.002);
    }
  }
});
test('C3: unchanged edit neither pushes history nor marks stale, direct move still rejects',()=>{
  const doc=wt(), iso=isoFor(doc,'S1');
  const r=applyBottomResize(iso);assert.equal(r.unchanged,true);assert.equal(r.doc,doc===iso.doc?doc:iso.doc);assert.equal(r.shiftedNodes,0);
  const n=doc.nodes[0];assert.equal(moveIsoNodeRigid(doc,n.id,xyz(n)).ok,false);
});
test('C4: rigid, closed-loop and View guard are atomic; stale node/segment preview removed',()=>{
  const doc=wt(), elbow=doc.segments.find(s=>s.type==='ELBOW');let iso=isoFor(doc,elbow.id);
  assert.equal(applyBottomResize(iso).ok,false);assert.equal(resizeIsoSegment(doc,elbow.id,{lengthMm:100}).ok,false);
  iso=updateRangeInput(isoFor(doc,'S1'),1000);assert.ok(iso.dragPreview);
  assert.equal(applyBottomResize({...iso,editMode:false}).ok,false);
  assert.equal(renderIsoRangeBarHtml({...iso,editMode:false},doc.segments[0]),'');
  const changed=syncIsoRangeForSelection({...iso,reroutePreview:{ok:true},doc:{...iso.doc,selectedNodeId:doc.nodes[0].id}});
  assert.equal(changed.dragPreview,null);assert.equal(changed.reroutePreview,null);assert.equal(changed.rangeBarMode,'add');
  let d=createEmptyIsoDoc();d=extricateRouteFromNode(d,{axis:'+X',lengthMm:1000});d=extricateRouteFromNode(d,{axis:'+Y',lengthMm:1000});
  d={...d,segments:[...d.segments,{...d.segments[0],id:'S3',startNodeId:d.nodes[2].id,endNodeId:d.nodes[0].id}]};
  const before=JSON.stringify(d);assert.match(resizeIsoSegment(d,'S1',{lengthMm:1200}).error,/closed loop/i);assert.equal(JSON.stringify(d),before);
});
test('C5: actual rack wall 12.7 mm independent of P, exact OD and all source OD categories',()=>{
  const d=rack(),s=d.segments[0];
  assert.equal(s.thickness,12.7);assert.equal(info(s,d,null,'thickness').assigned,true);
  assert.match(info(s,d,null,'thickness').readout,/12\.7mm/);
  assert.match(info(s,d,null,'od').readout,/406\.4×12\.7/);
  assert.match(info(s,d,null,'wall').readout,/Need P/);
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
  m.internalMPa=null;assert.match(info(s,d,null,'wall').readout,/Need P/);
  m.internalMPa=0;assert.equal(info(s,d,null,'wall').assigned,true);
  m.allowableMPa=null;assert.match(info(s,d,null,'wall').readout,/Need S/);
  m.allowableMPa=137.9;m.qualityFactor=null;assert.match(info(s,d,null,'wall').readout,/E/);assert.equal(info(s,d,null,'wall').assigned,false);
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
      const iso={...isoFor(original,sid),resizeFixedEnd:fixedEnd},g=pipeRangeGeometry(iso);
      const r=applyBottomResize(updateRangeInput(iso,g.length+delta));assert.equal(r.ok,true,r.error);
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
