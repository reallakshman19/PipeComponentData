import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateIsoReadiness } from '../src/iso3d/isoSolverReadiness.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { focusIsoSupport, renderIsoSupportIssueList } from '../pipetools/js/iso3d/isoSupportFocus.js';
import { primaryIsoAction, secondaryIsoAction } from '../pipetools/js/iso3d/isoCanvasGestureActions.js';
import { renderIsoGapControls } from '../pipetools/js/iso3d/isoGapControls.js';
import { renderSupportSheetHtml } from '../pipetools/js/iso3d/isoSheets.js';
import { isIsoSavedValue, matchesIsoSavedValue } from '../pipetools/js/iso3d/isoSavedFields.js';
import { isoSupportPresentation } from '../src/iso3d/isoSupportPresentation.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { createInitialIso3dState, restoreIso3dSession, serializeIso3dSession } from '../pipetools/js/iso3d/state.js';
import { renderIsoGestureSettings } from '../pipetools/js/iso3d/isoGestureSettings.js';

const w=()=>fromIsoUxmlXml(readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8'));
const one=(doc,id)=>doc.nodes.find(n=>n.id===id);
const zeroGaps={assumeUndefinedSupportGaps:true};

test('WT01 links locate the exact unresolved guide clearance and spring',()=>{
  const doc=w(), ready=evaluateIsoReadiness(doc,'spatial-frame-3d');
  for (const [id,role] of [['N33','guide'],['N34','spring']]) {
    const blocker=ready.blockers.find(message=>message.includes(id));
    assert.deepEqual(ready.supportLinks[blocker],{nodeId:id,role});
    const source=ready.warnings.find(message=>message.startsWith(id==='N33'?'S-05:SUPPORT':'S-06:SUPPORT'));
    assert.deepEqual(ready.supportLinks[source],{nodeId:id,role});
    assert.match(renderIsoSupportIssueList([blocker],ready.supportLinks),new RegExp('data-iso-focus-support="'+id+'"'));
  }
  const iso={doc,editMode:true,toolMode:'DRAW',camera:{panX:2,panY:3}};
  const proj={view:{width:380,height:240},nodeProj:new Map([['N33',{x:20,y:30}]])};
  const focused=focusIsoSupport(iso,'N33','guide',proj);
  assert.equal(focused.doc.selectedNodeId,'N33');
  assert.equal(focused.activeDrawer,'support');
  assert.equal(focused.toolMode,'PICK');
  assert.deepEqual(focused.camera,{panX:172,panY:93});
  assert.equal(focused.doc.nodes,doc.nodes);
  assert.equal(focusIsoSupport(iso,'not-a-node','guide',proj),iso);
  assert.equal(primaryIsoAction(iso,{kind:'support',node:one(doc,'N33')}),'inspectSupport');
  assert.equal(secondaryIsoAction(iso,{kind:'support',node:one(doc,'N33')}),'addSupport');
});

test('assigning WT01 guide sides and saving 1000 N/mm resolves only the corresponding blocker',()=>{
  const doc=w(), node=one(doc,'N33'), original=node.meta.isoSupport;
  const iso={doc,catalog:{supportRows:[]},editMode:true,drawingUpAxis:'Z'};
  const gaps=renderIsoGapControls(iso,node,isoSupportPresentation(node),false);
  assert.match(gaps,/aria-label="Use 3 mm on .Y side"/);
  assert.doesNotMatch(gaps,/data-iso-saved-value="3"/);
  assert.equal(applyNodeSupport(doc,'N34',{preset:'SPRING',stiffnessNPerMm:0}).ok,false);
  const filled=applyNodeSupport(doc,'N33',{...original,unconfirmedGaps:[],clearances:
    original.clearances.map(row=>row.role==='guide'?{...row,neg:3,pos:'free'}:row)});
  assert.equal(filled.ok,true);
  const guideOnly=evaluateIsoReadiness(filled.doc,'spatial-frame-3d');
  assert.ok(guideOnly.blockers.some(message=>message.includes('N34')));
  assert.ok(!guideOnly.blockers.some(message=>message.includes('N33')));
  assert.ok(!guideOnly.warnings.some(message=>message.startsWith('S-05:SUPPORT')));
  const spring=applyNodeSupport(filled.doc,'N34',{preset:'SPRING',stiffnessNPerMm:1000,supportLabel:'S-06'});
  assert.equal(spring.ok,true);
  assert.equal(one(spring.doc,'N34').meta.springs.z,1000);
  assert.equal(evaluateIsoReadiness(spring.doc,'spatial-frame-3d').ready,true);
  assert.equal(one(undoIsoDoc(spring.doc),'N34').meta.unresolvedSourceSpring.id,'S-06:SUPPORT');
  const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(spring.doc));
  const at=id=>{
    const original=one(doc,id);
    return reopened.nodes.find(node=>['x','y','z'].every(axis=>Math.abs(node[axis]-original[axis])<1e-6));
  };
  assert.equal(at('N34')?.meta.springs.z,1000);
  assert.deepEqual(at('N33')?.meta.isoSupport.clearances.find(row=>row.role==='guide'),{role:'guide',axis:'Y',neg:3,pos:'free'});
  const html=renderSupportSheetHtml({...iso,doc:spring.doc});
  assert.match(html,/data-sup="stiffnessNPerMm" value="1000"\s+data-iso-saved-value="1000"/);
});

test('the optional WT01 zero-gap basis applies to the solve and preserves the source gap',()=>{
  const doc=w(), original=structuredClone(doc);
  const settings={...createInitialIso3dState(),doc,solverConfig:zeroGaps};
  const restored=restoreIso3dSession(serializeIso3dSession(settings));
  assert.equal(restored.solverConfig.assumeUndefinedSupportGaps,true);
  assert.match(renderIsoGestureSettings(restored),/data-iso-zero-gap-default[^>]+checked/);
  assert.doesNotMatch(renderIsoGestureSettings(createInitialIso3dState()),/data-iso-zero-gap-default[^>]+checked/);
  const ready=evaluateIsoReadiness(doc,'AUTO',zeroGaps);
  const strict=evaluateIsoReadiness(doc,'AUTO');
  assert.deepEqual(ready.blockers,strict.blockers.filter(message=>!message.includes('N33')));
  assert.ok(ready.blockers.some(message=>message.includes('N34')));
  const warning=ready.warnings.find(message=>message.includes('N33'));
  assert.match(warning,/assumed 0 mm.+Imported 3 mm/);
  assert.deepEqual(ready.supportLinks[warning],{nodeId:'N33',role:'guide'});
  assert.equal(one(ready.geometry,'N33').meta.sketcherSupport.restraint.y,true);
  assert.deepEqual(one(ready.geometry,'N33').meta.contacts,one(strict.geometry,'N33').meta.contacts);
  const node=one(doc,'N33');
  const html=renderIsoGapControls(settings,node,isoSupportPresentation(node),false);
  assert.match(html,/Check assumes 0 mm on −Y \/ \+Y/);
  assert.match(html,/aria-label="Use 3 mm on .Y side"/);
  assert.doesNotMatch(html,/data-iso-gap-value="Y-(neg|pos)"[^>]+value="0"/);
  assert.deepEqual(doc,original);
  assert.equal(toIsoPipingAdapterUxmlXml(doc),toIsoPipingAdapterUxmlXml(original));

  const spring=applyNodeSupport(doc,'N34',{preset:'SPRING',stiffnessNPerMm:1000,supportLabel:'S-06'});
  const out=runIsoSolver(spring.doc,'ISO_CASES',zeroGaps);
  assert.ok(out.raw?.results?.cases?.OPE1?.frame?.results);
  const receipt=out.contactAnalysis.sourceMappingChanges.find(row=>row.nodeId==='N33');
  assert.deepEqual(receipt.changes.find(change=>change.field==='guideClearanceMm'),
    {field:'guideClearanceMm',source:3,mapped:{negative:0,positive:0}});

  const invalid=evaluateIsoReadiness(doc,'AUTO',{assumeUndefinedSupportGaps:'true'});
  assert.ok(invalid.blockers.some(message=>message.includes('N33')));
  assert.ok(invalid.blockers.some(message=>message.includes('Choose whether undefined support gaps')));
});

test('zero-gap fallback fills only the unset side and preserves gaps and free travel',()=>{
  const doc=w(), original=one(doc,'N33').meta.isoSupport;
  for (const pos of [2.5,'free']) {
    const edit=applyNodeSupport(doc,'N33',{...original,unconfirmedGaps:[],clearances:
      original.clearances.map(row=>row.role==='guide'?{...row,neg:null,pos}:row)});
    assert.ok(edit.ok);
    const ready=evaluateIsoReadiness(edit.doc,'AUTO',zeroGaps);
    const node=one(ready.geometry,'N33');
    assert.deepEqual(node.meta.isoSupport.clearances.find(row=>row.role==='guide'),
      {role:'guide',axis:'Y',neg:0,pos});
    assert.equal(node.meta.sketcherSupport.restraint.y,undefined);
    assert.deepEqual(node.meta.contacts.filter(contact=>contact.axis==='y').map(({sign,gapMm})=>[sign,gapMm]),
      pos==='free'?[[1,0]]:[[1,0],[-1,2.5]]);
  }
});

test('saved ticks accept committed zero and reject a blank, invalid number or uncommitted draft',()=>{
  assert.equal(isIsoSavedValue(0),true);
  assert.equal(isIsoSavedValue(''),false);
  assert.equal(matchesIsoSavedValue(1000,'1000.0',{numeric:true}),true);
  assert.equal(matchesIsoSavedValue(1000,'1500',{numeric:true}),false);
  assert.equal(matchesIsoSavedValue(1000,'1000',{numeric:true,badInput:true}),false);
  assert.equal(matchesIsoSavedValue(undefined,'1000',{numeric:true}),false);
  assert.equal(matchesIsoSavedValue('free','unset'),false);
});
