import {assertOnlyAttachmentFractionChanges} from './iso-source-attachment-oracle.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fromIsoUxmlXml, parseIsoUxmlGraph, toIsoUxmlXml, isoDocToPipingAdapterGraph, serializeIsoUxmlGraph } from '../src/iso3d/isoUxmlCodec.js';
import { applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { extricateRouteFromNode, splitSegmentAtFraction, insertInlineComponent, undoIsoDoc, redoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import {applyNodeSupport} from '../src/iso3d/isoSupportModel.js';
import {moveIsoNodeRigid} from '../src/iso3d/isoGeometryActions.js';
const xml=fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const source=parseIsoUxmlGraph(xml);
const load=()=>fromIsoUxmlXml(xml);
const save=d=>toIsoUxmlXml(d,{format:'piping-adapter/v1',now:'2026-12-17T00:00:00Z'});
const keys=['components','anchors','ports','segments','supports','pipelines','mappings','topologyHints','rayEvidence','lossContract','diagnostics'];
test('C1: two real WT01 exchanges retain every decoded physical record, host and line',()=>{
 let d=load();
 for(let i=0;i<2;i++){
  const out=save(d), graph=parseIsoUxmlGraph(out);
  for(const key of keys) assert.deepEqual(graph[key],source[key],key);
  d=fromIsoUxmlXml(out);
  assert.equal(d.nodes.length,40);assert.equal(d.segments.length,39);
 }
});
test('C2: adding a real branch retains original records and source line; new length 1700 mm',()=>{
 const d=extricateRouteFromNode(load(),{fromNodeId:'N26',axis:'+X',lengthMm:1700,type:'PIPE'});
 const g=parseIsoUxmlGraph(save(d));
 for(const key of keys) assert.deepEqual(g[key].slice(0,source[key].length),source[key],key);
 assert.equal(g.components.length,37);assert.equal(g.components.at(-1).pipelineRef,'WT01-B2');
 assert.equal(g.segments.at(-1).length,1700);
 assert.equal(g.lossContract.length,0);
 const restored=parseIsoUxmlGraph(save(fromIsoUxmlXml(save(d))));
 assert.deepEqual(restored.components,g.components);
});
test('C3: actual process edit converts 392 F to 200 C without changing other source components',()=>{
 const d=applySegmentProcessProperties(load(),'S1',{tOperate:392},{cascade:false}).doc;
 const g=parseIsoUxmlGraph(save(d));
 assert.equal(g.components[0].rawAttributes['TEMPERATURE-1'],200);
 assert.deepEqual(g.components.slice(1),source.components.slice(1));
 assert.deepEqual(g.supports,source.supports);assert.deepEqual(g.anchors,source.anchors);
 assert.equal(fromIsoUxmlXml(save(d)).segments[0].meta.tOperate,392);
});
test('C4: deliberate straight split rebuilds one source parent while retaining neighbouring fittings and line',()=>{
 const d=splitSegmentAtFraction(load(),'S1',0.5).doc,g=isoDocToPipingAdapterGraph(d);
 assert.equal(g.lossContract.length,0);assert.equal(g.components.length,37);
 assert.deepEqual(g.components.slice(1,36),source.components.slice(1));
 assert.equal(g.segments[0].length,375.4);assert.equal(g.segments.at(-1).length,375.4);
 assert.equal(g.components.at(-1).pipelineRef,'WT01-A');
 assert.deepEqual(g.supports,source.supports);
 const reopened=parseIsoUxmlGraph(save(fromIsoUxmlXml(save(d))));
 for(const key of keys)assert.deepEqual(g[key],reopened[key],key);
});
test('C4b: unsupported inline replacement remains exportable with explicit source loss receipt',()=>{
 const d=insertInlineComponent(load(),'S1',{type:'VALVE',lengthMm:150}).doc,g=isoDocToPipingAdapterGraph(d);
 assert.ok(g.lossContract.some(x=>x.code==='SOURCE_RECONSTRUCTION_LIMITED'));
 assert.ok(g.components.some(x=>x.pipelineRef==='WT01-A'));
 assert.ok(g.components.some(x=>x.pipelineRef==='WT01-B2'));
 assert.ok(save(d).includes('SOURCE_RECONSTRUCTION_LIMITED'));
});
test('C5: missing source spring stiffness is not silently substituted',()=>{
 const d=load();
 assert.ok(d.importWarnings.some(x=>/spring.*stiffness/i.test(x)));
 assert.deepEqual(isoDocToPipingAdapterGraph(d).supports,source.supports);
 assert.equal(d.nodes.filter(n=>n.meta?.springs&&Object.values(n.meta.springs).some(x=>x===1000)).length,0);
});
test('G1: 40 edits, 40 undos, 40 redos retain model geometry and source identity',()=>{
 const initial=load();let d=initial;
 for(let i=0;i<40;i++) d=extricateRouteFromNode(d,{axis:'+X',lengthMm:123,type:'PIPE'});
 const final=d;
 for(let i=0;i<40;i++) d=undoIsoDoc(d);
 assert.deepEqual(d.nodes,initial.nodes);assert.deepEqual(d.segments,initial.segments);
 assert.deepEqual(isoDocToPipingAdapterGraph(d).components,source.components);
 for(let i=0;i<40;i++) d=redoIsoDoc(d);
 assert.deepEqual(d.nodes,final.nodes);assert.deepEqual(d.segments,final.segments);
});
test('G2: two-generation append does not duplicate physical IDs',()=>{
 let d=extricateRouteFromNode(load(),{fromNodeId:'N26',axis:'+X',lengthMm:1700,type:'PIPE'});
 d=fromIsoUxmlXml(save(d));d=extricateRouteFromNode(d,{axis:'+Z',lengthMm:2300,type:'PIPE'});
 const g=isoDocToPipingAdapterGraph(d);
 for(const key of ['components','anchors','ports','segments','supports']) assert.equal(new Set(g[key].map(x=>x.id)).size,g[key].length,key);
 assert.equal(g.components.length,38);
});

test('C3b: contradictory host station cannot attach an imported support to another pipe',()=>{
 const altered=structuredClone(source);altered.supports[0].hostCandidates[0].stationMm+=160;
 const d=fromIsoUxmlXml(serializeIsoUxmlGraph(altered));
 assert.ok(d.importWarnings.some(x=>x.includes('S-01:SUPPORT')&&x.includes('disagree')));
 assert.ok(!d.nodes.some(n=>n.meta?.isoSupport?.supportLabel===altered.supports[0].componentId));
 assert.deepEqual(isoDocToPipingAdapterGraph(d).supports,altered.supports);
});

test('C2b: actual WT01-B2 free endpoint length edit retains source fittings, both hosted supports and all other lines',()=>{
 const d=load(),moved=moveIsoNodeRigid(d,'N26',[-300,6000,4000]);
 assert.equal(moved.ok,true);
 const g=parseIsoUxmlGraph(save(moved.doc)),parent=d.segments.find(s=>s.id==='S35').meta.sourceComponentId;
 assert.equal(g.lossContract.length,0);assertOnlyAttachmentFractionChanges(g.components,source.components,g);
 assert.deepEqual(g.ports,source.ports);assert.deepEqual(g.supports,source.supports);
 const segment=g.segments.find(s=>s.componentId===parent);assert.equal(segment.length,3170);
 assert.deepEqual(g.segments.filter(s=>s.componentId!==parent),source.segments.filter(s=>s.componentId!==parent));
 const reopened=fromIsoUxmlXml(save(moved.doc));assert.ok(reopened.nodes.some(n=>n.x===-300&&n.y===6000&&n.z===4000));
 assert.deepEqual(parseIsoUxmlGraph(save(reopened)).anchors,g.anchors);
});

test('C3c: virtual guide station exports one support but no extra pipe, with host station and two exact reopens',()=>{
 const d=load(),split=splitSegmentAtFraction(d,'S1',.5,{virtualStation:true});
 const assigned=applyNodeSupport(split.doc,split.splitNodeId,{preset:'GUIDE'});
 assert.equal(assigned.ok,true);
 assigned.doc.history=split.doc.history;
 const g=parseIsoUxmlGraph(save(assigned.doc));
 assert.equal(g.lossContract.length,0);assert.equal(g.components.filter(c=>c.type==='PIPE').length,source.components.filter(c=>c.type==='PIPE').length);
 assert.equal(g.supports.length,12);assert.deepEqual(g.components.slice(0,36),source.components);
 assert.deepEqual(g.supports.slice(0,11),source.supports);
 const host=g.supports.at(-1).hostCandidates[0];assert.equal(host.componentId,source.components[0].id);assert.equal(host.stationMm,375.4);
 let reopen=fromIsoUxmlXml(save(assigned.doc));const node = reopen.nodes.find(n=>n.x===375.4 && n.meta?.isoSupport?.preset==='HOLD_DOWN_GUIDE');
 assert.ok(node);
 assert.deepEqual(node.meta.sketcherSupport.restraint, { z:true, y:true });
 for(let i=0;i<2;i++){const r=parseIsoUxmlGraph(save(reopen));for(const key of keys)assert.deepEqual(r[key],g[key]);reopen=fromIsoUxmlXml(save(reopen));}
 assert.deepEqual(undoIsoDoc(assigned.doc).segments,d.segments);
});
