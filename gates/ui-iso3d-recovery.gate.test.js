import test from 'node:test';
import assert from 'node:assert/strict';
import { extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { isoProjectSnapshot, readIsoProject, saveIsoProjectBaseline } from '../pipetools/js/iso3d/isoProjectState.js';
import { allowIsoReplacement, hasUnsavedIsoWork } from '../pipetools/js/iso3d/isoWorkProtection.js';

function drawnIso() {
  const iso=createInitialIso3dState();
  return {...iso,doc:extricateRouteFromNode(iso.doc,{axis:'+X',lengthMm:1500})};
}

test('selection and Undo back to the checkpoint leave a clean sketch',()=>{
  const iso=drawnIso();
  assert.equal(hasUnsavedIsoWork(iso),true);
  const undone={...iso,doc:{...undoIsoDoc(iso.doc),selectedNodeId:null}};
  assert.equal(hasUnsavedIsoWork(undone),false);
  const saved=saveIsoProjectBaseline(iso);
  assert.equal(hasUnsavedIsoWork({...saved,doc:{...saved.doc,selectedSegmentId:'S1'}}),false);
  assert.equal(serializeIso3dSession(saved).recovery,null);
});

test('local backup keeps the edited sketch, its baseline and pending process values',()=>{
  const iso=drawnIso();
  iso.processDraft={segId:'S1',segments:iso.doc.segments,values:{internalMPa:'1.25'}};
  const session=JSON.parse(JSON.stringify(serializeIso3dSession(iso)));
  const restored=restoreIso3dSession(session);
  assert.equal(restored.doc.nodes[1].x,1500);
  assert.equal(restored.savedProject.doc.segments.length,0);
  assert.equal(restored.processDraft.segments,restored.doc.segments);
  assert.equal(restored.processDraft.values.internalMPa,'1.25');
  assert.equal(hasUnsavedIsoWork(restored),true);
  const stale={...restored,doc:{...restored.doc,segments:[...restored.doc.segments]}};
  assert.equal(serializeIso3dSession(stale).recovery.drafts,null);
});

test('a cancelled replacement preserves the sketch and invalid project connections are rejected',()=>{
  const iso=drawnIso(), previous=globalThis.window;
  const prompts=[];
  globalThis.window={confirm:message=>{prompts.push(message);return false;}};
  try {
    assert.equal(allowIsoReplacement(iso,'Open UXML'),false);
    assert.equal(allowIsoReplacement(saveIsoProjectBaseline(iso),'Open UXML'),true);
    assert.equal(prompts.length,1);
    assert.match(prompts[0],/Open UXML.*Unsaved changes/);
  } finally {
    if (previous===undefined) delete globalThis.window;
    else globalThis.window=previous;
  }
  const saved=isoProjectSnapshot(iso);
  const reopened=readIsoProject(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(reopened,saved);
  const invalid={...saved,doc:{...saved.doc,segments:[{...saved.doc.segments[0],endNodeId:'unknown'}]}};
  assert.throws(()=>readIsoProject(invalid),/missing connection/);
});
