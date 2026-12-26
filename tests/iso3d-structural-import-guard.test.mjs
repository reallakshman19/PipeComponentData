import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fromIsoUxmlXml,parseIsoUxmlGraph,serializeIsoUxmlGraph,toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { mapUxmlSegmentType } from '../src/iso3d/isoUxmlAttrHelper.js';
import { importIsoUxmlFile } from '../pipetools/js/iso3d/isoMockLoader.js';
import { rich,native,wt01,mixedUxml } from './fixtures/iso-structural-import-fixtures.mjs';
const hash=text=>createHash('sha256').update(text).digest('hex');
const reject=(text,mixed=false)=>assert.throws(()=>fromIsoUxmlXml(text),e=>{
  assert.equal(e.code,'UXML_DOMAIN_UNSUPPORTED');assert.equal(e.mixed,mixed);
  assert.match(e.message,/Existing sketch unchanged/);assert.match(e.message,/piping-only UXML/);return true;
});
test('actual SteelSections current rich v1 and native v2.1 structural exports are refused with exact source IDs',()=>{
  assert.equal(hash(rich),'7ede56d382c93c9bc9d79d57207bdbea2f82e6f74c69d4c8dbbbe6e234433a6d');
  assert.equal(hash(native),'5c079a99309de755b10b4a181a8f1d6066f362293340cb98d3c2e8faed6cf07b');
  assert.throws(()=>fromIsoUxmlXml(rich),e=>{
    assert.equal(e.code,'UXML_DOMAIN_UNSUPPORTED');assert.equal(e.mixed,false);
    assert.equal(e.unsupportedItems.length,8);
    assert.deepEqual(e.unsupportedItems.map(x=>x.id),parseIsoUxmlGraph(rich).components.map(c=>c.id));
    assert.match(e.message,/STEEL-MEMBER/);return true;
  });
  assert.throws(()=>fromIsoUxmlXml(native),e=>{
    assert.equal(e.code,'UXML_DOMAIN_UNSUPPORTED');assert.match(e.message,/UXML_SCHEMA_UNSUPPORTED/);
    assert.deepEqual(e.unsupportedItems.map(x=>x.id),['H','G','E']);return true;
  });
});
test('mixed actual WT01 and one steel item is held atomically, with its exact unsupported ID',()=>{
  assert.throws(()=>fromIsoUxmlXml(mixedUxml()),e=>{
    assert.equal(e.code,'UXML_DOMAIN_UNSUPPORTED');assert.equal(e.mixed,true);
    assert.deepEqual(e.unsupportedItems.map(x=>x.id),['steel:C1']);
    assert.match(e.message,/Mixed piping and unsupported data/);return true;
  });
});
test('exact token classification does not reinterpret STEEL, custom tee-like tokens, or arbitrary unknowns as piping',()=>{
  for(const type of ['STEEL-MEMBER','STEEL','STEELOLET','XTEE','NOT_A_PIPE','UNKNOWN'])assert.throws(()=>mapUxmlSegmentType(type,type),/UXML_DOMAIN_UNSUPPORTED/);
  assert.throws(()=>mapUxmlSegmentType('RIGID_AXIS','UNKNOWN'),/UXML_DOMAIN_UNSUPPORTED/);
  assert.equal(mapUxmlSegmentType('RIGID_AXIS','UNKNOWN',{type:'UNKNOWN',rawAttributes:{SOURCE:'cii-to-uxml','CII-ELEMENT-TYPE':'RIGID'}}),'PIPE');
  for(const [seg,comp,want] of [['TEE_MAIN_RUN','TEE','TEE'],['OLET_BRANCH','WELDOLET','OLET'],['BEND_CHORD','BEND','ELBOW'],['PIPE_AXIS','PIPE','PIPE'],['RIGID_AXIS','RIGID','RIGID']])
    assert.equal(mapUxmlSegmentType(seg,comp),want);
});
test('structural role, steel section, conflicting canonical claims and unsupported segment type cannot bypass the guard',()=>{
  const mutate=fn=>{const g=parseIsoUxmlGraph(wt01);fn(g);return serializeIsoUxmlGraph(g);};
  for (const edit of [
    g=>g.components[0].rawAttributes['STEEL-SECTION']='UB 127x76x13',
    g=>g.components[0].type='STEEL-MEMBER',
    g=>g.components[0].normalizedType='TEE',
    g=>g.components[0].draftingRole={discipline:'STRUCTURAL_PRIMARY'},
    g=>g.segments[0].type='STEEL-MEMBER_AXIS',
    g=>g.segments[0].type='XTEE',
    g=>g.ports[0].role='STEEL-MEMBER_END_1',
    g=>g.header.steelSectionsAnalysisExchange={version:'historical'},
    g=>{g.components[0].type='UNKNOWN';g.components[0].normalizedType='UNKNOWN';g.components[0].normalized.type='UNKNOWN';},
  ])reject(mutate(edit),true);
});
test('same exact native piping WT01 geometry, source dimensions, material and roundtrip preserved',()=>{
  const doc=fromIsoUxmlXml(wt01), round=fromIsoUxmlXml(toIsoUxmlXml(doc));
  assert.equal(doc.nodes.length,40);assert.equal(doc.segments.length,39);
  assert.equal(doc.segments.filter(s=>s.type==='ELBOW'&&s.meta.arc).length,4);
  assert.equal(doc.segments[0].material,'A106-B');
  assert.equal(doc.segments[0].meta.tOperate,482);assert.equal(doc.segments[0].meta.internalMPa,1.5);
  assert.equal(doc.nodes.filter(n=>n.meta?.unresolvedSourceSpring).length,1);
  assert.deepEqual(JSON.parse(JSON.stringify(round.nodes)),JSON.parse(JSON.stringify(doc.nodes)));assert.deepEqual(JSON.parse(JSON.stringify(round.segments)),JSON.parse(JSON.stringify(doc.segments)));
});
test('UI loader rejection retains exact model, camera, selection, result, solver config and history identities',async()=>{
  const doc=fromIsoUxmlXml(wt01), camera={x:1}, result={status:'historical'}, solverConfig={mode:'AUTO'};
  const state={iso3d:{doc,camera,result,solverConfig,selected:'S2',infoBanner:'old',savedProject:{doc}}};
  let loaded=0,renders=0;
  for (const text of [rich,native,mixedUxml()]) {
    await importIsoUxmlFile({name:'guard.uxml',text:async()=>text},state,()=>loaded++,()=>renders++);
    assert.equal(loaded,0);assert.equal(state.iso3d.doc,doc);assert.equal(state.iso3d.camera,camera);
    assert.equal(state.iso3d.result,result);assert.equal(state.iso3d.solverConfig,solverConfig);
    assert.equal(state.iso3d.selected,'S2');assert.equal(state.iso3d.savedProject.doc,doc);
    assert.match(state.iso3d.errorBanner,/Existing sketch unchanged/);assert.equal(state.iso3d.infoBanner,null);
  }
  assert.equal(renders,3);
});