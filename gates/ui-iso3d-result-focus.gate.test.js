import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { applyIsoCanvasAction, deleteIsoAction, primaryIsoAction, secondaryIsoAction, selectIsoCanvasTarget } from '../pipetools/js/iso3d/isoCanvasGestureActions.js';
import { isoBubbleSelection } from '../pipetools/js/iso3d/isoBubbleSelection.js';
import { isoPeakResult, renderIsoPeakMarker, resolveIsoPeakMarker } from '../pipetools/js/iso3d/isoPeakMarker.js';
import { fitIsoInspectorPopup } from '../pipetools/js/iso3d/isoInspectorLayout.js';

const layIsoPipe = lengthMm => {
  const doc = extricateRouteFromNode(createEmptyIsoDoc(),{ axis:'+X',lengthMm });
  return { ...doc,segments:doc.segments.map(s=>({...s,diameter:88.9,thickness:5.49,meta:{schedule:'STD',tOperate:350,internalMPa:1.5}})) };
};

test('result focus suppresses editing gestures and actual geometry selection restores them',()=>{
  const doc=layIsoPipe(2000), seg=doc.segments[0];
  const iso={doc, editMode:true, toolMode:'PICK', overlay:{colorMode:'stress'},
    job:{status:'DONE',result:{ok:true,elementStresses:{S1:{stressMPa:80}}}}};
  const hit={kind:'result',seg,mode:'stress'};
  const result=applyIsoCanvasAction(iso,hit,primaryIsoAction(iso,hit));
  assert.equal(isoBubbleSelection(result),null);
  assert.equal(deleteIsoAction(result),result);
  assert.match(result.gestureReadout.readout,/80/);
  const details=applyIsoCanvasAction(iso,hit,secondaryIsoAction(iso,hit));
  assert.equal(details.activeDrawer,'solver');
  assert.equal(isoBubbleSelection(details),null);
  const picked=selectIsoCanvasTarget(result,{kind:'segment',seg});
  assert.deepEqual(isoBubbleSelection(picked).actions,['length']);
  assert.equal(isoBubbleSelection({...picked,editMode:false}),null);
});

test('peak markers use the solved interior elbow station and hide stale and unlocated peaks',()=>{
  const doc=layIsoPipe(2000), id='S1::arc-node:1', start={id:'N1',x:100,y:0,z:0};
  doc.segments[0].meta.arc={centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2};
  const result={ok:true,governingSegmentId:'S1',maxStressMPa:96.6,maxDispMm:3,maxDispNodeId:id,
    nodeDisplacements:{[id]:[3,0,0]},arcStations:{S1:[{nodeId:id,t:.5}]}};
  const view={width:400,height:400}, camera={yawDeg:0,pitchDeg:0,zoom:1,basis:{right:[1,0,0],up:[0,1,0],forward:[0,0,1]}};
  const projection={view,renderNodes:[start],segProj:[{id:'S1',a:{x:300,y:200},b:{x:200,y:100}}]};
  const iso={doc,camera,overlay:{colorMode:'stress',heatmap:true,displaced:true,dispScaleMode:5,dispPhase:1},job:{status:'DONE',result}};
  const peak=isoPeakResult(iso,'disp'), marker=resolveIsoPeakMarker(iso,peak,projection);
  assert.ok(Math.abs(marker.point.x-(215+100*Math.SQRT1_2))<1e-10);
  assert.ok(Math.abs(marker.point.y-(200-100*Math.SQRT1_2))<1e-10);
  assert.match(renderIsoPeakMarker({...iso,peakFocus:peak},projection),/data-iso-peak-marker="disp".*S1::arc-node:1/);
  const stress=isoPeakResult(iso,'stress');
  assert.match(renderIsoPeakMarker({...iso,peakFocus:stress},projection),/M300.00 200.00 L200.00 100.00/);
  assert.equal(renderIsoPeakMarker({...iso,peakFocus:peak,job:{...iso.job,status:'STALE'}},projection),'');
  const unknown={...peak,id:'missing'};
  assert.equal(resolveIsoPeakMarker(iso,unknown,projection),null);
});

test('floating inspector stays reachable when its old size and position overflow a phone viewport',()=>{
  const saved={x:940,y:310,width:450,height:480};
  assert.deepEqual(fitIsoInspectorPopup(saved,{width:390,height:360}),{x:8,y:8,width:374,height:344});
  assert.deepEqual(fitIsoInspectorPopup({x:-40,y:-8,width:10,height:20},{width:390,height:360}),{x:8,y:8,width:260,height:180});
});
