import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {resolveDrawingFocus} from '../pipetools/js/pipeSpan/drawingSelection.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {createPipeSpanActions} from '../pipetools/js/pipeSpan/componentCatalog.js';
import {editSupportLayout,reconcileSupportChainages} from '../pipetools/js/pipeSpan/supportLayout.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const base={...handSamples[2].input,componentLoads:[],continuousSpansCsv:'6',overhangM:0};
const taper={kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:100,endWallMm:5,divisions:8};
test('critical: semantic drawing focus follows actual section ownership, not mesh ordinal',()=>{
 const a=analyzeSpan({...base,sectionOverrides:[taper]});assert.equal(a.result.status,'CALCULATED');
 const svg=renderPhysicalBeamSvg(a.model,a.result);assert.match(svg,/data-span-target="reducer"/);assert.match(svg,/data-pipe-profile="true" data-start-od-mm="200" data-end-od-mm="100"/);
 assert.equal((svg.match(/data-pipe-profile="true"/g)||[]).length,1);assert.equal((svg.match(/data-span-mesh-line="true"/g)||[]).length,8);
 assert.equal(resolveDrawingFocus({spanTarget:'wall',recordIndex:'0'},a.model).selector,'[data-section-index="0"][data-section-field="wallMm"]');
 assert.equal(resolveDrawingFocus({spanTarget:'span',bayIndex:'0'},a.model).selector,'[data-span-bay-index="0"]');
});
test('critical: DB endpoint reducer snapshots preserve both source records and true endpoint dimensions',()=>{
 const input={...base,sectionOverrides:[{...taper,geometrySource:'ENDPOINT_DB',nps:8,schedule:'40',endNps:4,endSchedule:'40'}]};
 const assets={pipeRows:[{id:'8-40',nps:8,schedule:'40',odMm:219.1,wallMm:8.18},{id:'4-40',nps:4,schedule:'40',odMm:114.3,wallMm:6.02}]};
 const p=parseSpanProject(JSON.stringify(createSpanProject(input,assets)));assert.equal(p.assets.pipeRows.length,2);
 const a=analyzeSpan(p.input,p.assets);assert.equal(a.result.status,'CALCULATED',a.warnings.join('; '));assert.equal(a.model.sections[0].startOdMm,219.1);assert.ok(Math.abs(a.model.sections.at(-1).endOdMm-114.3)<1e-9);
 assert.equal(analyzeSpan(input,{pipeRows:assets.pipeRows.slice(0,1)}).result.status,'UNDEFINED');
});
test('critical: move and history preserve unrelated geometry and restraint ownership',()=>{
 const input={...base,supportPositionsCsv:'0,3,6',supportLayoutMode:'EXPLICIT',supportOverrides:{S2:{fixedRotation:true}}},state={spanInput:input,settings:{pipeSpanDefaults:{}}};
 const a=analyzeSpan(input),actions=createPipeSpanActions(state,'',()=>{},base);
 const patch=editSupportLayout(a.model,input,{type:'MOVE',siteId:'S2',chainageMm:4500});
 actions.commitSpanSupportEdit(patch);assert.equal(state.spanInput.supportPositionsCsv,'0,4.5,6');assert.equal(state.spanInput.supportOverrides.S2.fixedRotation,true);
 actions.updateSpanInput({allowableStressNmm2:50});actions.undoSpanSupportEdit();assert.equal(state.spanInput.supportPositionsCsv,'0,3,6');assert.equal(state.spanInput.allowableStressNmm2,50);
 actions.redoSpanSupportEdit();assert.equal(state.spanInput.supportPositionsCsv,'0,4.5,6');assert.equal(state.spanInput.supportOverrides.S2.fixedRotation,true);
});
test('general: changed reducer endpoint alters mass and stiffness; equal endpoints retain uniform physics',()=>{
 const a=analyzeSpan({...base,sectionOverrides:[taper]}),b=analyzeSpan({...base,sectionOverrides:[{...taper,endOdMm:200,endWallMm:10}]}),c=analyzeSpan(base);
 assert.ok(a.result.totalForceN<b.result.totalForceN);assert.ok(a.model.sections.at(-1).EI_Nmm2<a.model.sections[0].EI_Nmm2);
 assert.ok(Math.abs(b.result.totalForceN-c.result.totalForceN)<1e-7);
 assert.ok(Math.abs(b.result.maxDisplacement.displacementMm-c.result.maxDisplacement.displacementMm)<1e-7);
});
test('general: visual focus cannot mutate a project and unknown entities do not resolve',()=>{
 const a=analyzeSpan(base),snapshot=JSON.stringify(a.model);
 for(const spanTarget of ['span','overhang','left-overhang','section','od','wall','bore','reducer','insulation','support','reaction','distributed','component','point','curve','extreme'])assert.ok(resolveDrawingFocus({spanTarget,recordIndex:'0',bayIndex:'0',siteId:'S2',chainageMm:'3000'},a.model));
 assert.equal(resolveDrawingFocus({spanTarget:'unknown'},a.model),null);assert.equal(JSON.stringify(a.model),snapshot);
});

test('critical: bulk support insertion preserves fixed restraint at its actual chainage and project identity',()=>{
  const input={...base,supportPositionsCsv:'0,3,6',supportLayoutMode:'EXPLICIT',supportOverrides:{S2:{fixedRotation:true,gapMm:5}}};
  const a=analyzeSpan(input),uid=a.model.supports[1].supportUid;
  const patch=reconcileSupportChainages(a.model,input,'0,1,3,6');
  assert.equal(patch.supportOverrides.S3.fixedRotation,true);assert.equal(patch.supportOverrides.S2.fixedRotation,undefined);
  const p=parseSpanProject(JSON.stringify(createSpanProject({...input,...patch})));
  const b=analyzeSpan(p.input,p.assets);
  assert.equal(b.model.supports[2].supportUid,uid);assert.equal(b.model.supports[2].chainageMm,3000);
  assert.equal(new Set(b.model.supports.map(s=>s.supportUid)).size,4);
});
test('critical: ambiguous replacement does not silently transplant restraint properties',()=>{
  const input={...base,supportPositionsCsv:'0,2,4,6',supportOverrides:{S2:{fixedRotation:true},S3:{gapMm:9}}};
  const a=analyzeSpan(input),patch=reconcileSupportChainages(a.model,input,'0,1,5,6');
  assert.equal(patch.supportOverrides.S2.fixedRotation,undefined);assert.equal(patch.supportOverrides.S3.gapMm,undefined);
  assert.match(patch.supportIdentityNotice,/unmatched identities/);
});
test('critical: invalid text draft retains support ownership on correction',()=>{
  const input={...base,supportPositionsCsv:'0,3,6',supportOverrides:{S2:{fixedRotation:true}}};
  const a=analyzeSpan(input),patch=reconcileSupportChainages(a.model,input,'0,6,3');
  const draft={...input,...patch},b=analyzeSpan(draft);
  assert.notEqual(b.result.status,'CALCULATED');assert.equal(patch.supportPositionsCsv,'0,6,3');
  const fixed=reconcileSupportChainages(b.model,draft,'0,3,6');assert.equal(fixed.supportOverrides.S2.fixedRotation,true);
  assert.equal(fixed.supportIdentityRecords[1].uid,a.model.supports[1].supportUid);
});
test('critical: explicit stiffness gaps never borrow base EI',async()=>{
  const {solvePhysicalBeam}=await import('../src/engine/screening/physicalBeam.js');
  const input={supports:[{siteId:'A',chainageMm:0,twoWay:true},{siteId:'B',chainageMm:6000,twoWay:true}],loads:[{startMm:0,endMm:6000,forceN:6000}],EI_Nmm2:1e12};
  assert.equal(solvePhysicalBeam(input).status,'CALCULATED');
  assert.equal(solvePhysicalBeam({...input,sections:[{startMm:0,endMm:2000,EI_Nmm2:1e12},{startMm:4000,endMm:6000,EI_Nmm2:1e12}]}).status,'UNDEFINED');
});
test('general: section insertion uses real vacant intervals and leaves a draft when full',async()=>{
  const {nextSectionInterval}=await import('../pipetools/js/pipeSpan/variableSectionView.js');
  assert.deepEqual(nextSectionInterval([{startM:0,endM:2},{startM:4,endM:6}],6),{startM:2,endM:4});
  assert.deepEqual(nextSectionInterval([{startM:0,endM:6}],6),{startM:null,endM:null});
});
test('general: bare pipe keeps potential insulation separate from active weight',async()=>{
  const {activeWeightBreakdown}=await import('../pipetools/js/pipeSpan/weights.js');
  const row={odMm:200,thicknessMm:10,insulationMm:40},constants={steelDensityGcm3:7.85,waterDensityKgM3:1000,insulationDensityKgM3:150};
  const a=activeWeightBreakdown(row,{insulation:'BARE'},constants,1000),b=activeWeightBreakdown(row,{insulation:'INSULATED'},constants,1000);
  assert.equal(a.activeInsulationWeightNPerM,0);assert.ok(a.insulationWeightNPerM>0);
  assert.ok(Math.abs(b.totalWeightNPerM-a.totalWeightNPerM-b.activeInsulationWeightNPerM)<1e-9);
});
