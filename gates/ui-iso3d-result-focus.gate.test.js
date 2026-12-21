import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { applyIsoCanvasAction, deleteIsoAction, primaryIsoAction, secondaryIsoAction, selectIsoCanvasTarget } from '../pipetools/js/iso3d/isoCanvasGestureActions.js';
import { isoBubbleSelection } from '../pipetools/js/iso3d/isoBubbleSelection.js';
import { isoPeakResult, renderIsoPeakMarker, resolveIsoPeakMarker } from '../pipetools/js/iso3d/isoPeakMarker.js';
import { fitIsoInspectorPopup } from '../pipetools/js/iso3d/isoInspectorLayout.js';
import { buildIsoOverlayLegend, resolveSegmentOverlayInfo } from '../src/iso3d/isoOverlayModes.js';
import { isoNodeLabel, isoPieceLabel } from '../pipetools/js/iso3d/isoLabelOptions.js';
import { createInitialIso3dState, serializeIso3dSession, restoreIso3dSession } from '../pipetools/js/iso3d/state.js';

test('each operating temperature legend shows literal populated values with independent label choices',()=>{
  const segments=[{id:'S1',meta:{tOperate:248,sourceComponentId:'A'}},
    {id:'S2',meta:{tOperate:248,sourceComponentId:'B'}},{id:'S3',meta:{tOperate:248}}];
  const doc={segments,sourceMap:{graph:{units:{temperature:'C'},components:[
    {id:'A',rawAttributes:{'TEMPERATURE-2':50}},{id:'B',rawAttributes:{'TEMPERATURE-2':60}},
  ]}}};
  const units={tempUnit:'C'};
  const legend=mode=>buildIsoOverlayLegend(doc,null,mode,'',units);
  assert.deepEqual(legend('temp').items.map(item=>item.label),['120 °C']);
  assert.deepEqual(legend('temp2').items.map(item=>item.label),['50 °C','60 °C']);
  assert.equal(legend('temp2').missing,1);
  assert.notEqual(legend('temp2').items[0].color,legend('temp2').items[1].color);
  assert.equal(resolveSegmentOverlayInfo(segments[1],doc,null,'temp2',null,units).color,legend('temp2').items[1].color);
  assert.equal(resolveSegmentOverlayInfo(segments[2],doc,null,'temp2',null,units).assigned,false);
  doc.caseInputs={OPE2:{memberOverrides:{S2:{tOperate:122}}}};
  assert.deepEqual(legend('temp2').items.map(item=>item.label),['50 °C']);
  const state=createInitialIso3dState();
  const saved=serializeIso3dSession({...state,overlay:{colorMode:'temp2',labelFields:['nodeName','length']}});
  assert.deepEqual(restoreIso3dSession(saved).overlay.labelFields,['nodeName','length']);
  assert.equal(restoreIso3dSession({...saved,colorMode:'support'}).overlay.colorMode,'stress');
  const node={id:'N1',meta:{nodeName:'Intake'}},support={kind:'REST',name:'Rest'};
  assert.equal(isoNodeLabel(node,support,new Set(['nodeName','support'])),'Intake · Rest');
  assert.equal(isoNodeLabel(node,support,new Set()),'');
  assert.deepEqual(isoPieceLabel({id:'S1',diameter:88.9,thickness:5.49,meta:{schedule:'STD'}},1500,new Set(['section','length'])),
    {text:'S1 · Ø88.9 mm Sch STD (5.49 mm wall) · 1.5 m',hit:'length'});
});

import { scheduleIsoLivePreview, startIsoSolveJob } from '../pipetools/js/iso3d/isoSolveJob.js';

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

test('the full solve locks editing only for a fresh calculated result',t=>{
  const prior=globalThis.Worker;
  t.after(()=>{if(prior===undefined)delete globalThis.Worker;else globalThis.Worker=prior;});
  let worker;
  globalThis.Worker=class {
    constructor(){worker=this;this.events={};}
    addEventListener(event,listener){this.events[event]=listener;}
    postMessage(request){this.request=request;}
    terminate(){}
    resolve(result){
      const {id,kind,inputFingerprint}=this.request;
      this.events.message({data:{id,kind,inputFingerprint,...result}});
    }
  };
  const make=()=>({iso3d:{...createInitialIso3dState(),doc:layIsoPipe(2000),editMode:true,toolMode:'DRAW',drawToolArmed:true}});
  const rerender=()=>{},calculated={ok:true,out:{ok:true},projected:{ok:true}};
  const solved=make();
  startIsoSolveJob(solved,rerender);
  assert.equal(solved.iso3d.editMode,true);
  worker.resolve(calculated);
  assert.equal(solved.iso3d.editMode,false);
  assert.equal(solved.iso3d.toolMode,'PICK');
  assert.equal(solved.iso3d.drawToolArmed,false);
  const preview=make();
  scheduleIsoLivePreview(preview,preview.iso3d.doc,rerender);
  worker.resolve(calculated);
  assert.equal(preview.iso3d.editMode,true);
  const stale=make();
  startIsoSolveJob(stale,rerender);
  stale.iso3d.doc={...stale.iso3d.doc,segments:[...stale.iso3d.doc.segments]};
  worker.resolve(calculated);
  assert.equal(stale.iso3d.job.status,'STALE');
  assert.equal(stale.iso3d.editMode,true);
  const error=make();
  startIsoSolveJob(error,rerender);
  worker.resolve({ok:false,error:'Fixture worker error'});
  assert.equal(error.iso3d.job.status,'ERROR');
  assert.equal(error.iso3d.editMode,true);
  const staged=make();
  startIsoSolveJob(staged,rerender);
  staged.iso3d.processDraft={values:{tOperate:200}};
  worker.resolve(calculated);
  assert.equal(staged.iso3d.job.status,'STALE');
  assert.equal(staged.iso3d.processDraft.values.tOperate,200);
});
