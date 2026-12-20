import test from 'node:test';
import assert from 'node:assert/strict';
import { renderIsoEditDrawerHtml } from '../pipetools/js/iso3d/isoEditDrawer.js';
import fs from 'node:fs';
import {fromIsoUxmlXml} from '../src/iso3d/isoUxmlCodec.js';
import {createInitialIso3dState,serializeIso3dSession,restoreIso3dSession} from '../pipetools/js/iso3d/state.js';
import {isoProcessDisplay,convertIsoProcessDraft,setIsoProcessDraft,getIsoProcessDraft} from '../pipetools/js/iso3d/isoProcessDraft.js';
import {renderProcessSheetHtml,renderSupportSheetHtml} from '../pipetools/js/iso3d/isoSheets.js';
import {renderIsoGestureSettings} from '../pipetools/js/iso3d/isoGestureSettings.js';
import {renderIsoRangeBarHtml} from '../pipetools/js/iso3d/isoThumbControls.js';
import {renderIso3dStripHtml} from '../pipetools/js/iso3d/renderControls.js';
import {resolveSegmentOverlayInfo} from '../src/iso3d/isoOverlayModes.js';
import {screenDeltaToWorldAxis} from '../src/iso3d/isoCamera.js';
const xml=fs.readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
const state=()=>({iso3d:{...createInitialIso3dState(),doc:fromIsoUxmlXml(xml)}});
test('geometry drawer opens for a node without a selected pipe or a jog preview',()=>{
 const iso=createInitialIso3dState();
 iso.doc.selectedNodeId=iso.doc.nodes[0].id;
 const html=renderIsoEditDrawerHtml(iso);
 assert.match(html,/data-iso-edit-drawer/);
 assert.match(html,/data-iso-node-x/);
 assert.doesNotMatch(html,/data-iso-apply-resize/);
});
test('actual workbench process HTML displays source units, preserves changed draft and leaves untouched process fields alone',()=>{
 const s=state(),iso=s.iso3d,old={tempUnit:'F',pressureUnit:'MPa'},newUnits={tempUnit:'C',pressureUnit:'bar'};
 iso.solverConfig={...iso.solverConfig,...newUnits};
 const h=renderProcessSheetHtml(iso);
 assert.match(h,/data-proc="tOperate" value="250"/);assert.match(h,/data-proc="internalMPa" value="15"/);
 assert.equal(isoProcessDisplay('allowableMPa',120,newUnits),120);
 const draft={tOperate:'392',internalMPa:'1.5',externalMPa:''};
 const converted=convertIsoProcessDraft(draft,old,newUnits);
 setIsoProcessDraft(s,'S1',converted);
 assert.match(renderProcessSheetHtml(s.iso3d),/data-proc="tOperate" value="200"/);
 assert.deepEqual(convertIsoProcessDraft(converted,newUnits,old),draft);
 assert.deepEqual(getIsoProcessDraft({...s.iso3d,doc:fromIsoUxmlXml(xml)},'S1'),{});
 assert.equal(s.iso3d.doc.segments[0].meta.tOperate,482);
});
test('View toolbar shows locked fitting controls and configurable gestures survive session serialization',()=>{
 const s=state(),iso=s.iso3d;
 assert.equal(renderIsoRangeBarHtml(iso,iso.doc.segments[0]),'');
 assert.match(renderIso3dStripHtml(iso),/data-iso-comp="VALVE"[^>]*disabled/);
 iso.editMode=true;iso.gestureSettings={moveSlopPx:8,holdMs:700,doubleTapMs:500,stepMm:25};
 assert.match(renderIsoRangeBarHtml(iso,iso.doc.segments[0]),/data-iso-add-leg/);
 assert.match(renderIsoGestureSettings(iso),/data-iso-gesture="stepMm"[^>]*value="25"/);
 const restored=restoreIso3dSession(JSON.parse(JSON.stringify(serializeIso3dSession(iso))));
 assert.deepEqual(restored.gestureSettings,iso.gestureSettings);
 assert.deepEqual(restored.doc.sourceMap.graph,iso.doc.sourceMap.graph);
 assert.match(renderSupportSheetHtml(iso),/data-sup="stiffnessNPerMm" value=""/);
});
test('no green ratio can be invented from stress alone; wall check missing inputs remains unassigned',()=>{
 const seg=state().iso3d.doc.segments[0],doc={segments:[seg]};
 const info=resolveSegmentOverlayInfo(seg,doc,{elementStresses:{[seg.id]:{stressMPa:80,ratio:null}}},'stress');
 assert.equal(info.assigned,false);assert.match(info.readout,/No allowable/);
 assert.equal(resolveSegmentOverlayInfo({...seg,meta:{...seg.meta,allowableMPa:120}},doc,null,'wall').assigned,false);
});
test('locked axis rejects wrong signed screen drag and end-on projection',()=>{
 const cam={yawDeg:0,pitchDeg:0,zoom:.1,target:[0,0,0],panX:0,panY:0};
 // +X projects to screen right; +Y is end-on at this camera orientation.
 assert.equal(screenDeltaToWorldAxis(-50,0,cam,{lockedAxis:'+X',stepMm:25}),null);
 assert.equal(screenDeltaToWorldAxis(50,0,cam,{lockedAxis:'+Y',stepMm:25}),null);
 assert.equal(screenDeltaToWorldAxis(50,0,cam,{lockedAxis:'+X',stepMm:25}).lengthMm,500);
});
