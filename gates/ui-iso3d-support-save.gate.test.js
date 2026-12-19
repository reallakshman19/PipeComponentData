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

const w=()=>fromIsoUxmlXml(readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8'));
const one=(doc,id)=>doc.nodes.find(n=>n.id===id);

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

test('saved ticks accept committed zero and reject a blank, invalid number or uncommitted draft',()=>{
  assert.equal(isIsoSavedValue(0),true);
  assert.equal(isIsoSavedValue(''),false);
  assert.equal(matchesIsoSavedValue(1000,'1000.0',{numeric:true}),true);
  assert.equal(matchesIsoSavedValue(1000,'1500',{numeric:true}),false);
  assert.equal(matchesIsoSavedValue(1000,'1000',{numeric:true,badInput:true}),false);
  assert.equal(matchesIsoSavedValue(undefined,'1000',{numeric:true}),false);
  assert.equal(matchesIsoSavedValue('free','unset'),false);
});
