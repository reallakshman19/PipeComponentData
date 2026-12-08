import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {resolveDrawingFocus} from '../pipetools/js/pipeSpan/drawingSelection.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {createPipeSpanActions} from '../pipetools/js/pipeSpan/componentCatalog.js';
import {editSupportLayout} from '../pipetools/js/pipeSpan/supportLayout.js';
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
