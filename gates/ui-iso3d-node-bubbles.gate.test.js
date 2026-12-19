import test from 'node:test';
import assert from 'node:assert/strict';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { createEmptyIsoDoc, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { isoBubbleOrigin, planIsoBubbleLayout } from '../pipetools/js/iso3d/isoNodeBubbles.js';
import { evaluateIsoPlacement } from '../pipetools/js/iso3d/isoPlacementPlan.js';
import { compileIsoToGeometry } from '../src/iso3d/isoSolverReadiness.js';
import { solveSpatialFrameKernel } from '../src/iso3d/solvers/engine/frame/solveSpatialFrame.js';

test('node bubbles choose one edit station, opposite-side clearance, and a docked fallback',()=>{
  const doc=createEmptyIsoDoc();
  const iso={doc,editMode:true};
  assert.equal(isoBubbleOrigin(iso),'N1');
  assert.equal(isoBubbleOrigin({...iso,editMode:false}),null);
  assert.equal(isoBubbleOrigin({...iso,gestureDraft:{kind:'addSupport'}}),null);
  const canvas={width:400,height:260}, anchor={x:360,y:130};
  const free=planIsoBubbleLayout(canvas,anchor,[]);
  assert.equal(free.docked,false);
  assert.ok(free.points.every(p=>p.x<anchor.x && p.x>23 && p.y>23 && p.y<237));
  assert.equal(planIsoBubbleLayout({width:240,height:74},{x:210,y:20},[]).docked,true);
});

test('custom rigid round-trips manual name and zero mass and contributes dry mass once',()=>{
  const doc=createEmptyIsoDoc();
  const iso={ doc };
  const input={ kind:'extend',type:'RIGID',nodeId:'N1',axis:'-Y',length:'750',customName:'Meter & spool',customMass:'12' };
  for (const fields of [{length:'0'},{customMass:'-1'},{customMass:''},{customName:' '}]) {
    assert.equal(evaluateIsoPlacement(iso,{...input,...fields}).ok,false);
    assert.equal(doc.segments.length,0);
  }
  for (const mass of [0,12]) {
    const result=evaluateIsoPlacement(iso,{...input,customMass:String(mass)});
    assert.ok(result.ok,result.error);
    assert.equal(undoIsoDoc(result.doc).segments.length,0);
    const anchored=applyNodeSupport(result.doc,'N1',{preset:'ANCHOR'}).doc;
    const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(anchored));
    const [piece]=reopened.segments;
    assert.equal(piece.type,'RIGID');
    assert.equal(piece.meta.rigid,true);
    assert.equal(piece.meta.customRigidName,'Meter & spool');
    assert.equal(piece.meta.massKg,mass);
    assert.equal(piece.meta.massSource,'manual');
    assert.equal(piece.meta.faceToFaceMm,750);
    assert.deepEqual(reopened.nodes.map(n=>[n.x,n.y,n.z]),[[0,0,0],[0,-750,0]]);
    const {geometry}=compileIsoToGeometry(reopened);
    const solved=solveSpatialFrameKernel(geometry,{accelerationMmS2:[0,0,-10000]});
    assert.ok(solved.results?.rigidResults,solved.warnings?.join(' '));
    assert.equal(solved.results.rigidResults[piece.id].mass.steelKg,mass);
    assert.ok(Math.abs(solved.results.nodeResults.N1.reaction[2]-mass*10)<1e-8);
  }
});
