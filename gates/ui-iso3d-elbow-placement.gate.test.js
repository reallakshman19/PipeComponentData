import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateIsoPlacement } from '../pipetools/js/iso3d/isoPlacementPlan.js';
import { isoCatalogContext,isoRowsForContext,defaultIsoCatalogFilters } from '../pipetools/js/iso3d/isoCatalogContext.js';
import { renderIsoBulkTopologyFields } from '../pipetools/js/iso3d/isoBulkTopologyView.js';
import { planIsoBulkTopologyForm } from '../pipetools/js/iso3d/isoBulkTopologyPlan.js';
import { isoLineNo } from '../src/iso3d/isoDesignations.js';
import { fromIsoUxmlXml,toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { pipeRows,reviewedCornerDoc } from '../tests/iso-fitting-review-fixture.mjs';

const row45={id:'BW45',componentType:'FITTING',subtype:'ELBOW_45',nps:'8',schedule:'40',centerToEndMm:127};
const row90={...row45,id:'BW90',subtype:'ELBOW_90'};
const socket={...row45,id:'SW45',endType:'SOCKET_WELD',schedule:'9000'};
const catalog={pipeRows,fittingRows:[row45,row90,socket]};

test('canvas and Bulk Fixes derive a 45° elbow from the same pipe directions',()=>{
  const doc=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(reviewedCornerDoc()));
  const draft={type:'ELBOW',kind:'node',nodeId:'N2',nodes:doc.nodes,segments:doc.segments,
    selectedSegmentId:doc.selectedSegmentId,selectedNodeId:doc.selectedNodeId};
  const iso={doc,catalog,placementDraft:draft,editMode:true};
  const context=isoCatalogContext(iso,doc.segments[0]);
  assert.equal(context.turn,45);
  assert.deepEqual(isoRowsForContext(catalog.fittingRows,context).map(r=>r.id),[row45.id,socket.id]);
  const filters=defaultIsoCatalogFilters(context,{ELBOW:{pressureRating:'9000',subtype:'ELBOW_90'}},'FITTING',catalog.fittingRows,pipeRows);
  assert.equal(filters.schedule,'40');
  assert.equal(filters.subtype,'ELBOW_45');
  assert.equal(filters.pressureRating,undefined);
  assert.match(evaluateIsoPlacement(iso,{...draft,row:row90}).error,/corner turns 45°/);
  assert.match(evaluateIsoPlacement(iso,{...draft,row:socket}).error,/45° angle matches.*connection-specific/);
  assert.match(evaluateIsoPlacement(iso,{...draft,row:row45}).error,/Choose the elbow’s Line No/);
  const chosen=doc.segments[1];
  const fit=evaluateIsoPlacement(iso,{...draft,row:row45,elbowOwner:chosen.id});
  assert.ok(fit.ok,fit.error);
  assert.match(fit.detail,/45°.*C2E 127 mm/);
  assert.deepEqual(undoIsoDoc(fit.doc).segments,doc.segments);
  const fitted=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(fit.doc)).segments.find(s=>s.type==='ELBOW');
  assert.equal(isoLineNo(fitted),isoLineNo(chosen));
  assert.ok(Math.abs(fitted.meta.arc.sweepRad-Math.PI/4)<1e-8);
  const fields=renderIsoBulkTopologyFields(iso,{},catalog);
  assert.match(fields,/data-iso-bulk-skip-elbow="N2"/);
  assert.match(fields,/From pipe directions · 45°/);
  assert.match(fields,/name="owner:N2"/);
  assert.doesNotMatch(fields,/value="BW90"|value="SW45"/);
  const bulk=planIsoBulkTopologyForm(doc,{'corner:N2':true,'owner:N2':chosen.id},catalog);
  assert.match(bulk.rows[0].detail,/45°.*1.5D proposed/);
  assert.equal(isoLineNo(bulk.doc.segments.find(s=>s.type==='ELBOW')),isoLineNo(chosen));
});

test('a right-angle corner still accepts a compatible 90° catalogue elbow',()=>{
  const base=reviewedCornerDoc();
  const doc={...base,nodes:base.nodes.map(n=>n.id==='N3'?{...n,x:0}:n),
    segments:base.segments.map(s=>({...s,meta:{...s.meta,lineNo:'RUN-A'}}))};
  const fit=evaluateIsoPlacement({doc,catalog},{type:'ELBOW',kind:'node',nodeId:'N2',row:row90});
  assert.ok(fit.ok,fit.error);
  assert.ok(Math.abs(fit.doc.segments.find(s=>s.type==='ELBOW').meta.arc.sweepRad-Math.PI/2)<1e-8);
});
