import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fromIsoUxmlXml, isoDocToPipingAdapterGraph, parseIsoUxmlGraph, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { isoTableEditTargets, planIsoTableEdit } from '../src/iso3d/isoModelTableEdit.js';
import { undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { isoModelTableRows } from '../pipetools/js/iso3d/isoModelTableRows.js';

const wt = fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const source = parseIsoUxmlGraph(wt);
const bySeg = (doc,id)=>doc.segments.find(s=>s.id===id);

test('model table applies process, wall and service as one Undo and keeps WT01 source neighbours',()=>{
  const doc=fromIsoUxmlXml(wt);
  const result=planIsoTableEdit(doc,{ids:['S1'],kind:'process',values:{
    tOperate:'392', internalMPa:'0', corrosionMm:'1.4', service:'Condensate', axialBasis:'OPEN_END',
  }});
  assert.ok(result.ok,result.error);
  assert.equal(result.doc.history.past.length,1);
  const edited=bySeg(result.doc,'S1'), original=bySeg(doc,'S1');
  assert.deepEqual([edited.meta.tOperate,edited.meta.internalMPa,edited.meta.corrosionMm],[392,0,1.4]);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  assert.deepEqual(result.doc.activeDefaults,doc.activeDefaults);
  const graph=isoDocToPipingAdapterGraph(result.doc);
  const c=graph.components.find(item=>item.id===original.meta.sourceComponentId);
  const originalNeighbours=source.components.filter(item=>item.id!==c.id);
  assert.equal(graph.header.axes.version,'uxml-axes/1');
  assert.deepEqual(graph.components.filter(item=>item.id!==c.id),originalNeighbours);
  assert.deepEqual(graph.anchors,source.anchors);
  assert.deepEqual(graph.supports,source.supports);
  assert.equal(c.rawAttributes['TEMPERATURE-1'],200);
  assert.equal(c.rawAttributes['PRESSURE-1'],0);
  assert.equal(c.rawAttributes.SERVICE,'Condensate');
  const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc));
  const re=bySeg(reopened,'S1').meta;
  assert.deepEqual([re.tOperate,re.internalMPa,re.corrosionMm,re.service,re.axialBasis],[392,0,1.4,'Condensate','OPEN_END']);
  const clear=planIsoTableEdit(reopened,{ ids:['S1'],kind:'process',values:{internalMPa:''} });
  assert.ok(clear.ok);
  assert.equal(bySeg(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(clear.doc)),'S1').meta.internalMPa,undefined);
});

test('manual section round-trips measured dimensions, exact material text and a single physical pipe',()=>{
  const doc=fromIsoUxmlXml(wt);
  const result=planIsoTableEdit(doc,{ids:['S1'],kind:'section',values:{odMm:'220',wallMm:'8.5',schedule:'40S',material:'A312 TP316'}});
  assert.ok(result.ok,result.error);
  const graph=isoDocToPipingAdapterGraph(result.doc);
  const edited=bySeg(doc,'S1').meta.sourceComponentId;
  assert.deepEqual(graph.components.filter(c=>c.id!==edited),source.components.filter(c=>c.id!==edited));
  assert.deepEqual(graph.segments,source.segments);
  const re=bySeg(fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc)),'S1');
  assert.deepEqual([re.diameter,re.thickness,re.meta.schedule,re.material],[220,8.5,'40S','A312 TP316']);
});

test('batch edit includes shared source spans and rejects invalid fields atomically',()=>{
  const doc=fromIsoUxmlXml(wt);
  const shared=doc.segments.find(seg=>seg.meta?.sourceComponentId && doc.segments.filter(s=>s.meta?.sourceComponentId===seg.meta.sourceComponentId).length>1);
  assert.ok(shared);
  const siblings=isoTableEditTargets(doc,[shared.id]);
  assert.ok(siblings.length>1);
  const result=planIsoTableEdit(doc,{ids:[shared.id,'S1'],kind:'process',values:{insulationMm:'21'}});
  assert.ok(result.ok,result.error);
  assert.equal(result.doc.history.past.length,1);
  for(const seg of siblings) assert.equal(bySeg(result.doc,seg.id).meta.insulationMm,21);
  assert.equal(bySeg(result.doc,'S1').meta.insulationMm,21);
  assert.deepEqual(undoIsoDoc(result.doc).segments,doc.segments);
  const input={ ids:['S1','S2'],kind:'process' };
  for(const values of [{corrosionMm:'-1'},{millTolerance:'99',corrosionMm:'1.2'},{internalMPa:'1e999'}, {bogus:1}])
    assert.equal(planIsoTableEdit(doc,{...input,values}).ok,false);
  assert.equal(planIsoTableEdit(doc,{ids:['S1'],kind:'section',values:{wallMm:'400'}}).ok,false);
  assert.equal(doc.history.past.length,0);
});

test('table projects drawing axes and unresolved restraints from source',()=>{
  const doc=fromIsoUxmlXml(wt);
  const z=isoModelTableRows({doc,drawingUpAxis:'Z'}),y=isoModelTableRows({doc,drawingUpAxis:'Y'});
  assert.equal(z.pieces.length,39);
  assert.equal(z.nodes.length,40);
  assert.ok(z.restraints.some(r=>r.status==='Stiffness unset'));
  const nz=z.nodes.find(node=>node.z!==0 || node.y!==0),ny=y.nodes.find(node=>node.id===nz.id);
  assert.deepEqual([ny.x,ny.y,ny.z],[nz.x,nz.z,-nz.y]);
});
