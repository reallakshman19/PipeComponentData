import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ISO_MATERIAL_CODES, ISO_MATERIAL_REVISION, isoMaterialCode, matchIsoMaterial,
  isoMaterialChoice, isoMaterialRecord, isoMaterialInputs, validateIsoMaterialPack } from '../src/iso3d/isoMaterialLibrary.js';
import { validateEngineeringData, resolveSourceProperty } from '../src/iso3d/solvers/engine/props/engineeringData.js';
import { resolveMaterialProperties } from '../src/iso3d/solvers/engine/props/materialProps.js';
import { isoCaseAllowables } from '../src/iso3d/isoCaseAllowables.js';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { applyNodeSupport } from '../src/iso3d/isoSupportModel.js';
import { runIsoSolver, compileIsoToGeometry } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoCaseResults } from '../src/iso3d/isoCaseResultProjection.js';
import { extractExternalProcessMeta } from '../src/iso3d/isoUxmlAttrHelper.js';
import { planIsoTableEdit } from '../src/iso3d/isoModelTableEdit.js';
import { applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { fromIsoUxmlXml, toIsoPipingAdapterUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { buildAttrs } from '../src/iso3d/isoUxmlWriteAttributes.js';
import { isoSignedSupportVector, isoSupportLoadKinds } from '../pipetools/js/iso3d/isoSupportLoadView.js';
import { renderIsoCaseResultTables, renderLegacyIsoResultTables } from '../pipetools/js/iso3d/isoCaseResultViews.js';
import { nextIsoKeyboardNode, cancelIsoKeyboardAction } from '../pipetools/js/iso3d/isoNavigationKeys.js';
import { bindIsoMaterialControls, renderIsoMaterialControls } from '../pipetools/js/iso3d/isoMaterialControls.js';
import { ensureIsoMaterialCodes } from '../pipetools/js/iso3d/isoMaterialLoader.js';
import { renderIsoGestureSettings } from '../pipetools/js/iso3d/isoGestureSettings.js';

const read=path=>JSON.parse(readFileSync(new URL('../pipetools/data/iso-materials/v1/'+path,import.meta.url),'utf8'));
const packs=Object.fromEntries(ISO_MATERIAL_CODES.map(code=>[code,validateIsoMaterialPack(read('code-'+code+'.json'),code)]));
const cToF=c=>c*1.8+32;
const segment={id:'S1',type:'PIPE',material:'ASTM A106 Gr. B',diameter:120,thickness:8,
  meta:{materialNumber:'106',materialCode:'B31.3',tInstall:cToF(21),tOperate:cToF(204),internalMPa:0,fluidDensityKgM3:800,axialBasis:'MEMBRANE_ONLY'}};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const withModel=()=>{
  let doc=applyNodeSupport(extricateRouteFromNode(createEmptyIsoDoc(),{axis:'+X',lengthMm:2000}),'N1',{preset:'ANCHOR'}).doc;
  doc={...doc,segments:doc.segments.map(s=>({...s,...segment})),caseInputs:{OPE2:{enabled:true,tOperate:cToF(260)},operatingRange:true}};
  const data=isoMaterialInputs(doc,packs,'3');
  const config={bundledMaterialRegistry:data.registry,bundledMaterialAssignments:data.assignments,bundledMaterialIssues:data.issues};
  return {doc,data,config};
};

test('corrected source pack preserves every numeric code, record and temperature row',()=>{
  const manifest=read('manifest.json');
  assert.equal(manifest.revision,ISO_MATERIAL_REVISION);
  assert.equal(manifest.records,1592);assert.equal(manifest.rows,40615);
  assert.equal(Object.keys(manifest.codes).length,23);
  let rows=0, records=0;
  for(const [code,pack] of Object.entries(packs)){
    assert.equal(pack.materials.length,manifest.codes[code]);
    rows+=pack.materials.reduce((n,r)=>n+r.rows.length,0);records+=pack.materials.length;
    assert.deepEqual(pack.columns,['temperatureC','expansionPerC','allowableMPa','modulusMPa','yieldMPa','utsMPa']);
    const registry={schema:'engineering-material-data/v1',revision:ISO_MATERIAL_REVISION,
      sources:[{id:'iso-material-export-v1',title:'Authorized material library',edition:'Unspecified',reference:'Source',accessBasis:'USER_AUTHORIZED'}],
      materials:pack.materials.map(record=>isoMaterialRecord({record,code}))};
    assert.deepEqual(validateEngineeringData(registry),[]);
  }
  assert.equal(rows,manifest.rows);assert.equal(records,manifest.records);
  assert.throws(()=>validateIsoMaterialPack({...packs['3'],revision:'old'},'3'));
});

test('number, normalized name and explicit code resolve exactly; conflict and unsupported code fail closed',()=>{
  assert.equal(isoMaterialCode(segment),'3');
  const pack=packs['3'],number=matchIsoMaterial(pack,{material:'106'}),name=matchIsoMaterial(pack,{material:'ASTM A106 Gr. B'});
  assert.equal(number.record, name.record);assert.equal(number.record.number,106);
  assert.equal(matchIsoMaterial(pack,segment).record,number.record);
  assert.equal(matchIsoMaterial(pack,{...segment,material:'A53 Grade A'}).status,'UNMATCHED');
  assert.equal(matchIsoMaterial(pack,{material:'NOT A MATERIAL'}).status,'UNMATCHED');
  const bad=isoMaterialInputs({segments:[{...segment,meta:{...segment.meta,materialCode:'unsupported'}}]},packs,'3');
  assert.equal(bad.registry,null);assert.ok(bad.issues.S1);
  const duplicate={...pack,materials:[number.record,{...number.record,ordinal:99999}]};
  assert.equal(matchIsoMaterial(duplicate,{material:'106'}).status,'MAPPED');
  assert.equal(matchIsoMaterial({...duplicate,materials:[...duplicate.materials,{...number.record,ordinal:99998,name:'Different grade'}]},{material:'106'}).status,'AMBIGUOUS');
});

test('B31.3 source #106: Sc, OPE1/OPE2 Sh, Sy, E, density and differential expansion with provenance',()=>{
  const {doc,data,config}=withModel();
  const before=structuredClone(doc);
  const compiled=compileIsoToGeometry(doc,config).geometry.segments[0];
  const registry=data.registry;
  const result1=isoCaseAllowables([compiled],registry,'OPE1').S1;
  const result2=isoCaseAllowables([compiled],registry,'OPE2',doc.caseInputs.OPE2).S1;
  near(result1.sc.value,137.895);near(result1.sh.value,137.206);near(result2.sh.value,131);
  assert.equal(result1.provisional,true);assert.equal(result2.sh.source.provisional,true);
  const value=(p,t)=>resolveSourceProperty(registry,compiled.material,p,cToF(t),8).value;
  near(value('yieldStrength',204),206.153);near(value('elasticModulus',204),188920);
  near(value('density',204),7800);
  const thermal=resolveMaterialProperties(compiled.material,cToF(204),cToF(21),{engineeringData:registry,wallMm:8});
  near(thermal.thermalStrain,0.00001278*(204-21));
  assert.ok(thermal.warnings.some(s=>s.includes('relative to 21°C')));
  assert.equal(resolveSourceProperty(registry,compiled.material,'basicAllowable',cToF(620),8),null);
  assert.equal(resolveSourceProperty(registry,compiled.material,'ultimateStrength',cToF(204),8),null);
  const out=runIsoSolver(doc,'ISO_CASES',config),cases=projectIsoCaseResults(out);
  assert.equal(out.ok,true);assert.equal(cases.OPE1.ok,true);assert.equal(cases.OPE2.ok,true);
  near(cases.OPE1.allowables.S1.sh.value,137.206);near(cases.OPE2.allowables.S1.sh.value,131);
  near(cases.EXP2.allowables.S1.value,1.25*(137.895+131));
  assert.deepEqual(doc,before);
});

test('Properties loads the chosen code and assigns a grade only on Apply in Edit Mode',async t=>{
  const {doc}=withModel();
  const imported={...doc.segments[0],material:'A106 B',meta:{...doc.segments[0].meta,materialCode:'0'}};
  const state={activeModule:'3D Iso Draw',iso3d:{activeDrawer:'spec',editMode:false,solverConfig:{materialDataCode:'3'},
    doc:{...doc,segments:[imported]}}};
  t.mock.method(globalThis,'fetch',async url=>{
    const code=/code-(\d+)\.json$/.exec(url.pathname)[1];
    return {ok:true,json:async()=>packs[code]};
  });
  let loaded=0;
  await new Promise(resolve=>ensureIsoMaterialCodes(state,()=>{if (++loaded===2) resolve();}));
  const readOnly=renderIsoMaterialControls(state.iso3d,imported);
  assert.match(readOnly,/data-iso-material-grade disabled/);
  assert.match(readOnly,/A106 Grade B · C2MAT 3\/#106/);
  assert.match(readOnly,/Assigned code 0/);
  assert.doesNotMatch(renderIsoGestureSettings(state.iso3d),/data-iso-material-code/);
  const grade={value:'A106 Grade B · C2MAT 3/#106'};
  const apply={}, feedback={}, selectedCode={value:'3'};
  const elements={'[data-iso-material-code]':selectedCode,'[data-iso-material-grade]':grade,
    '[data-iso-apply-material]':apply,'[data-iso-material-feedback]':feedback};
  const changes=[];
  bindIsoMaterialControls({querySelector:key=>elements[key]},state,imported,doc=>changes.push(doc),()=>{});
  apply.onclick();
  assert.equal(changes.length,0);
  state.iso3d.editMode=true;
  grade.value='A106 B · C2MAT 0/#106';
  apply.onclick();
  assert.equal(changes.length,0);
  assert.match(feedback.textContent,/unique record/);
  grade.value='A106 Grade B · C2MAT 3/#106';
  grade.onchange();
  assert.equal(changes.length,0);
  apply.onclick();
  assert.equal(changes.length,1);
  const applied=changes[0].segments[0];
  assert.equal(applied.meta.materialCode,'3');
  assert.equal(applied.meta.materialNumber,'106');
  assert.equal(applied.material,'A106 Grade B');
  assert.equal(applied.thickness,imported.thickness);
  assert.equal(applied.meta.tOperate,imported.meta.tOperate);
  assert.equal(state.iso3d.doc.segments[0].meta.materialCode,'0');
});

test('mapped out-of-range hot allowable, unresolved declared material, and explicit override',()=>{
  const {doc,data,config}=withModel();
  const mapped=compileIsoToGeometry(doc,config).geometry.segments[0];
  const hot={...mapped,meta:{...mapped.meta,tOperate:cToF(650)}};
  assert.equal(isoCaseAllowables([hot],data.registry,'OPE1').S1.sh.value,null);
  const explicit={...hot,meta:{...hot.meta,hotAllowableMPa:123,caseAllowableSource:'Project verified fixture'}};
  assert.equal(isoCaseAllowables([explicit],data.registry,'OPE1').S1.sh.value,123);
  const unknown={...doc,segments:[{...segment,material:'MISSING',meta:{...segment.meta,materialNumber:'999999'}}]};
  const x=isoMaterialInputs(unknown,packs,'3');
  const bad=compileIsoToGeometry(unknown,{bundledMaterialIssues:x.issues}).geometry.segments[0];
  assert.equal(isoCaseAllowables([bad],null,'OPE1').S1.value,null);
});

test('external UXML number/name/code attributes are preserved and automatically resolve',()=>{
  const incoming=extractExternalProcessMeta({rawAttributes:{'MATERIAL-NAME':'A106 Grade B','MATERIAL-NUMBER':'106','PIPING-CODE':'ASME B31.3'}});
  assert.equal(incoming.material,'A106 Grade B');assert.equal(incoming.meta.materialNumber,'106');
  assert.equal(isoMaterialCode(incoming),'3');assert.equal(matchIsoMaterial(packs['3'],incoming).status,'MAPPED');
  const attrs=buildAttrs({...segment,...incoming},100,'LINE1');
  assert.equal(attrs.raw['MATERIAL-NUMBER'],'106');assert.equal(attrs.raw['PIPING-CODE'],'ASME B31.3');
  assert.equal(matchIsoMaterial(packs['3'],extractExternalProcessMeta({rawAttributes:attrs.raw})).status,'MAPPED');
  const numeric=extractExternalProcessMeta({rawAttributes:{'MAT-NO':'106','MATERIAL-CODE':'3'}});
  assert.equal(matchIsoMaterial(packs['3'],numeric).record.number,106);
});

test('support actions reverse all six components, independent defaults and unchanged solver values',()=>{
  const vector=[100,-200,300,4000,-5000,6000],before=vector.slice();
  assert.deepEqual(isoSupportLoadKinds({}).map(x=>x.key),['load']);
  assert.deepEqual(isoSupportLoadKinds({supportLoads:false,supportReactions:true}).map(x=>x.key),['reaction']);
  assert.deepEqual(isoSupportLoadKinds({supportLoads:false,supportReactions:false}),[]);
  assert.deepEqual(isoSignedSupportVector(vector,-1),[-100,200,-300,-4000,5000,-6000]);
  assert.deepEqual(isoSignedSupportVector([0],-1),[0,null,null,null,null,null]);
  const iso={doc:{nodes:[{id:'N1'}],segments:[]},overlay:{supportLoads:true,supportReactions:true}};
  const result={ok:true,caseId:'OPE1',nodeReactions:{N1:vector}};
  for(const html of [renderIsoCaseResultTables(iso,result,true),renderLegacyIsoResultTables(iso,result,true)]){
    assert.match(html,/Support loads · Load on support/);assert.match(html,/Support reactions · Load on pipe/);
    assert.match(html,/<td>-100<\/td><td>200<\/td><td>-300<\/td><td>-4<\/td><td>5<\/td><td>-6<\/td>/);
    assert.match(html,/<td>100<\/td><td>-200<\/td><td>300<\/td><td>4<\/td><td>-5<\/td><td>6<\/td>/);
  }
  assert.deepEqual(vector,before);
});

test('keyboard order is the model order, clamps at endpoints and Escape retires drafts',()=>{
  const nodes=[{id:'N10'},{id:'N1'},{id:'N9'}], doc={nodes,segments:[],selectedNodeId:'N1'};
  for(const [key,id] of [['Home','N10'],['End','N9'],['PageUp','N10'],['PageDown','N9']])assert.equal(nextIsoKeyboardNode(doc,key).id,id);
  assert.equal(nextIsoKeyboardNode({...doc,selectedNodeId:'N9'},'PageDown').id,'N9');
  assert.equal(nextIsoKeyboardNode({nodes:[]},'Home'),null);
  assert.equal(nextIsoKeyboardNode(doc,'Delete'),null);
  for(const editMode of [false,true]){
    const iso={doc,editMode,toolMode:'DRAW',drawToolArmed:true,gestureDraft:{kind:'route'},processDraft:{},dragPreview:{}};
    const next=cancelIsoKeyboardAction(iso);
    assert.equal(next.toolMode,'PICK');assert.equal(next.drawToolArmed,false);assert.equal(next.gestureDraft,null);
    assert.equal(next.processDraft,null);assert.equal(next.dragPreview,null);assert.equal(next.doc,doc);
  }
});

test('a selected C2MAT record replaces imported aliases and survives external UXML export',()=>{
  const wt=readFileSync(new URL('../pipetools/data/samples/WT01_C2.uxml',import.meta.url),'utf8');
  const incoming=wt.replaceAll('&quot;SCHEDULE&quot;', '&quot;MAT-NO&quot;:&quot;107&quot;,&quot;MATERIAL-CODE&quot;:&quot;0&quot;,&quot;SCHEDULE&quot;');
  const doc=fromIsoUxmlXml(incoming);
  const seg=doc.segments.find(seg=>seg.type==='PIPE'&&seg.meta.materialCode==='0');
  assert.ok(seg);
  const exact=matchIsoMaterial(packs['3'],segment).record;
  const value=isoMaterialChoice(exact,'3');
  for (const result of [
    planIsoTableEdit(doc,{ids:[seg.id],kind:'material',values:{material:value}}),
    applySegmentProcessProperties(doc,seg.id,{material:value},{cascade:false}),
  ]) {
    assert.ok(result.ok,result.error);
    const reimported=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(result.doc));
    const updated=reimported.segments.find(s=>s.meta.sourceComponentId===seg.meta.sourceComponentId);
    assert.equal(updated.meta.materialNumber,'106');
    assert.equal(updated.meta.materialCode,'3');
    assert.equal(matchIsoMaterial(packs['3'],updated).record,exact);
    assert.deepEqual(reimported.sourceMap.graph.supports,doc.sourceMap.graph.supports);
    const cleared=planIsoTableEdit(reimported,{ids:[updated.id],kind:'material',values:{material:''}});
    const reopened=fromIsoUxmlXml(toIsoPipingAdapterUxmlXml(cleared.doc)).segments.find(s=>s.meta.sourceComponentId===seg.meta.sourceComponentId);
    assert.equal(reopened.material,null);
    assert.equal(reopened.meta.materialNumber,undefined);
  }
  assert.equal(matchIsoMaterial(packs['3'],{material:'53',meta:{materialNumber:'106'}}).status,'UNMATCHED');
});

test('Escape clears a passive result selection without treating it as an edit draft',()=>{
  const doc={nodes:[],segments:[],selectedNodeId:null,selectedSegmentId:'S1'};
  const result=cancelIsoKeyboardAction({
    doc,editMode:false,toolMode:'DRAW',activeDrawer:'solver',gestureReadout:{mode:'stress'},
  });
  assert.equal(result.doc.selectedSegmentId,null);
  assert.equal(result.gestureReadout,null);
  assert.equal(result.activeDrawer,'solver');
});
