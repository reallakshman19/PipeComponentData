import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {resolveDrawingFocus} from '../pipetools/js/pipeSpan/drawingSelection.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {createPipeSpanActions} from '../pipetools/js/pipeSpan/componentCatalog.js';
import {editSupportLayout,reconcileSupportChainages,reconcileAutomaticLayout} from '../pipetools/js/pipeSpan/supportLayout.js';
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

test('critical: same-count automatic bay edit carries restraint identity; topology change does not guess',()=>{
  const input={...base,continuousSpansCsv:'3,3',supportOverrides:{S2:{fixedRotation:true}},spanEIOverrides:{0:2,1:3}};
  const a=analyzeSpan(input),patch=reconcileAutomaticLayout(a.model,input,'2,4');
  assert.equal(patch.supportLayoutMode,'AUTO');assert.equal(patch.supportPositionsCsv,'');assert.equal(patch.supportOverrides.S2.fixedRotation,true);
  const b=analyzeSpan({...input,...patch});assert.equal(b.model.supports[1].chainageMm,2000);assert.equal(b.model.supports[1].supportUid,a.model.supports[1].supportUid);
  const changed=reconcileAutomaticLayout(a.model,input,'1,2,3');
  assert.equal(changed.supportOverrides.S3.fixedRotation,true);assert.equal(changed.supportOverrides.S2.fixedRotation,undefined);
  assert.deepEqual(changed.spanEIOverrides,{2:3});assert.match(changed.supportIdentityNotice,/stiffness zones/);
});
test('general: automatic reset from explicit layout matches chainages, and is undoable',()=>{
  const input={...base,continuousSpansCsv:'3,3',supportPositionsCsv:'0,1,3,6',supportLayoutMode:'EXPLICIT',supportOverrides:{S3:{fixedRotation:true}}};
  const a=analyzeSpan(input),state={spanInput:input,settings:{pipeSpanDefaults:{}}},actions=createPipeSpanActions(state,'',()=>{},base);
  const patch=reconcileAutomaticLayout(a.model,input,'3,3',true);actions.commitSpanSupportEdit(patch);
  assert.equal(state.spanInput.supportOverrides.S2.fixedRotation,true);assert.equal(state.spanInput.supportPositionsCsv,'');
  actions.undoSpanSupportEdit();assert.equal(state.spanInput.supportPositionsCsv,'0,1,3,6');actions.redoSpanSupportEdit();assert.equal(state.spanInput.supportLayoutMode,'AUTO');
});
test('critical: explicit reducer split preserves adjacent pipe attributes and never invents endpoints',async()=>{
  const {splitPipeForReducer}=await import('../pipetools/js/pipeSpan/variableSectionView.js');
  const pipe={kind:'PIPE',startM:0,endM:6,odMm:200,wallMm:10,material:'SS'},reducer={kind:'REDUCER',startM:2,endM:3,odMm:200,wallMm:10,endOdMm:100,endWallMm:5};
  const records=[pipe,reducer],out=splitPipeForReducer(records,1,6).records;
  assert.deepEqual(out,[{...pipe,endM:2},reducer,{...pipe,startM:3}]);assert.equal(records.length,2);
  assert.equal(splitPipeForReducer([pipe,{...reducer,startM:5,endM:7}],1,6).records.length,2);
});
test('critical: explicitly selected material curve drives modulus and expansion; density and allowable not fabricated',async()=>{
  const {calculatePipeSpan}=await import('../pipetools/js/pipeSpan/calculate.js');
  const key='Austenitic steels (TP304, 310, 316, 321, 347)';
  const input={...base,material:'CS',materialGrade:'TP316',materialCurveKey:key,materialPropertySource:'Project material sheet',temperatureC:(70-32)/1.8,modulusBasis:'MATERIAL_TABLE',steelDensityGcm3:7.99,allowableStressNmm2:35};
  const x=calculatePipeSpan(input);assert.equal(x.status,'CALCULATED');assert.match(x.engineering.modulusSource,/Austenitic steels/);assert.equal(x.engineering.materialProperties.densityGcm3,7.99);assert.equal(x.engineering.materialProperties.allowableMPa,35);
  assert.equal(calculatePipeSpan({...input,materialCurveKey:'UNKNOWN'}).status,'UNDEFINED');
  const a=analyzeSpan({...input,thermalAxialMode:'FREE',installationTemperatureC:(70-32)/1.8,temperatureC:(100-32)/1.8});assert.equal(a.thermal.status,'CALCULATED');assert.match(a.thermal.cells[0].source,/Austenitic Stainless/);
});
test('critical: finite component bending EI independently modifies response without changing gravity',()=>{
  const mass={kind:'VALVE',chainageM:3,massKg:100,massMode:'ADDITIONAL'},input={...base,componentLoads:[mass]},a=analyzeSpan(input),EI=a.model.sections[0].EI_Nmm2;
  const b=analyzeSpan({...input,componentLoads:[{...mass,stiffnessMode:'USER_EI',stiffnessLengthM:2,bendingEI_Nmm2:10*EI,stiffnessSource:'Vendor EI'}]});
  assert.equal(b.result.status,'CALCULATED');assert.ok(Math.abs(b.result.totalForceN-a.result.totalForceN)<1e-7);
  const s=b.model.sections.find(s=>s.stiffnessBasis==='COMPONENT_USER_EI');assert.equal(s.startMm,2000);assert.equal(s.endMm,4000);assert.equal(s.EI_Nmm2,10*EI);assert.equal(s.stiffnessSource,'Vendor EI');
  assert.ok(Math.abs(b.result.maxDisplacement.displacementMm)<Math.abs(a.result.maxDisplacement.displacementMm));
  assert.ok(b.stress.stations.some(s=>s.stressBasis==='NOMINAL_PIPE_SCREEN'));
});
test('general: overlapping and incomplete component stiffness retain input without an invented EI',()=>{
  const mass={kind:'VALVE',chainageM:3,massKg:100,massMode:'ADDITIONAL',stiffnessMode:'USER_EI',stiffnessLengthM:2,bendingEI_Nmm2:1e12};
  assert.notEqual(analyzeSpan({...base,componentLoads:[{...mass,bendingEI_Nmm2:null}]}).result.status,'CALCULATED');
  assert.notEqual(analyzeSpan({...base,componentLoads:[mass,{...mass,chainageM:3.5}]}).result.status,'CALCULATED');
});
