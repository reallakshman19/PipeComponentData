import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fromIsoUxmlXml, parseIsoUxmlGraph, toIsoUxmlXml, isoDocToPipingAdapterGraph } from '../src/iso3d/isoUxmlCodec.js';
import { applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { extricateRouteFromNode, splitSegmentAtFraction, undoIsoDoc, redoIsoDoc } from '../src/iso3d/isoRouteModel.js';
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
test('C4: unsupported source split is explicitly disclosed; resulting edited model can be exported',()=>{
 const d=splitSegmentAtFraction(load(),'S1',0.5).doc,g=isoDocToPipingAdapterGraph(d);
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
