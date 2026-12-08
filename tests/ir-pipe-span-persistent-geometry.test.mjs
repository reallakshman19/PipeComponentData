import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,inspectSpanStation} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {renderContinuousSpanRegions} from '../pipetools/js/pipeSpan/continuousView.js';
import {editSupportLayout} from '../pipetools/js/pipeSpan/supportLayout.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const base={...handSamples[2].input,componentLoads:[],continuousSpansCsv:'6',overhangM:0,service:'CUSTOM',customFluidDensityKgM3:850};
const run=(patch={},assets={})=>analyzeSpan({...base,...patch},assets);
const svg=a=>renderPhysicalBeamSvg(a.model,a.result);
const geometryOnly=a=>{assert.notEqual(a.result.status,'CALCULATED');const h=svg(a);assert.match(h,/data-solution="UNDEFINED"/);assert.match(h,/<svg /);assert.doesNotMatch(h,/data-series=|NaN|Infinity/);assert.deepEqual(inspectSpanStation(a,3000),[]);return h;};
test('critical: blank operating density retains nominal pipe, supports, known point load and export, never stale response',()=>{
 const a=run({customFluidDensityKgM3:null,pointLoads:[{chainageM:3,forceN:100},{chainageM:4,forceN:null}],componentLoads:[{kind:'VALVE',chainageM:2,massKg:null}]}),h=geometryOnly(a);
 assert.match(h,/data-pipe-profile="true" data-start-od-mm="200" data-end-od-mm="200"/);
 assert.equal((h.match(/data-support-id=/g)||[]).length,2);assert.match(h,/data-span-target="span"/);
 assert.match(h,/data-force-n="100"/);assert.equal((h.match(/data-load-undefined="point"/g)||[]).length,2);
 assert.match(h,/Distributed load undefined/);assert.match(h,/Enter operating fluid density/);assert.doesNotMatch(h,/data-reaction-n="[0-9.-]+"/);
 const view=renderContinuousSpanRegions({spanInput:{...base,customFluidDensityKgM3:null}},a.basis,a);assert.match(view.drawing,/id="span-export-svg"/);
 assert.equal(a.model.solverInput,null);assert.equal(a.model.sections.length,0);
});
test('critical: unsupported temperature preserves true reducer endpoint geometry, not stale EI',()=>{
 const a=run({modulusBasis:'MATERIAL_TABLE',temperatureC:1000,sectionOverrides:[{kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:100,endWallMm:5,divisions:8}]}),h=geometryOnly(a);
 assert.match(h,/data-pipe-profile="true" data-start-od-mm="200" data-end-od-mm="100"/);assert.equal(a.model.solverInput,null);
 assert.ok(a.model.drawingSections.every(s=>s.displayOnly&&!Object.hasOwn(s,'EI_Nmm2')));
});
test('critical: missing endpoint catalogue data cannot render stale explicit taper',()=>{
 const a=run({sectionOverrides:[{kind:'REDUCER',geometrySource:'ENDPOINT_DB',nps:8,schedule:'40',endNps:4,endSchedule:'40',startM:3,endM:6,odMm:219.1,wallMm:8.18,endOdMm:114.3,endWallMm:6.02}]},{pipeRows:[{id:'8-40',nps:8,schedule:'40',odMm:219.1,wallMm:8.18}]});
 const h=geometryOnly(a);assert.match(h,/data-geometry-unknown="true"/);assert.doesNotMatch(h,/data-end-od-mm="114.3"/);assert.match(h,/data-start-od-mm="200" data-end-od-mm="200"/);
});
test('critical: invalid wall retains known OD but never draws a fictitious bore',()=>{
 const a=run({customRow:{...base.customRow,thicknessMm:120}}),h=geometryOnly(a);assert.match(h,/data-pipe-profile="true"/);assert.match(h,/Wall \/ bore undefined/);assert.doesNotMatch(h,/data-span-target="bore"/);
});
test('critical: invalid support geometry does not replace explicit locations with auto supports',()=>{
 const a=run({supportLayoutMode:'EXPLICIT',supportPositionsCsv:'5,1'}),h=geometryOnly(a);
 assert.deepEqual(a.model.supports.map(s=>s.chainageMm),[5000,1000]);assert.match(h,/data-support-id="S2" data-reaction-n="" data-released="false" data-chainage-mm="1000"/);
 const b=run({continuousSpansCsv:'6,-2,4'}),z=geometryOnly(b);assert.match(z,/data-geometry-scaled="false"/);assert.doesNotMatch(z,/data-pipe-profile|data-support-id/);
});
test('general: moving support before density entry and saving preserve declaration; restoration matches hand calculation',()=>{
 const a=run({customFluidDensityKgM3:null}),patch=editSupportLayout(a.model,{...base,customFluidDensityKgM3:null},{type:'MOVE',siteId:'S2',chainageMm:5000});
 const p=parseSpanProject(JSON.stringify(createSpanProject({...base,customFluidDensityKgM3:null,...patch})));
 const b=analyzeSpan(p.input,p.assets);geometryOnly(b);assert.equal(b.model.supports[1].chainageMm,5000);
 const report=spanReportData(p,b);assert.equal(report.basis.engineering,null);assert.equal(report.declaredGeometry[0].startOdMm,200);assert.match(spanHtmlReport(report,b),/DECLARED GEOMETRY/);
 const c=run({customFluidDensityKgM3:850}),I=Math.PI*(200**4-180**4)/64,q=(Math.PI*(200**2-180**2)/4*7850+Math.PI*180**2/4*850)*9.81/1e9;
 assert.equal(c.result.status,'CALCULATED');assert.ok(Math.abs(c.result.maxMoment.momentNmm-q*6000**2/8)<1e-5);assert.ok(Math.abs(c.result.maxDisplacement.displacementMm+5*q*6000**4/(384*210000*I))<1e-9);assert.match(svg(c),/data-series="momentNmm"/);
});
test('general: unsolved contact does not erase known gravity; no numerical reaction is invented',()=>{
 const a=run({supportLayoutMode:'EXPLICIT',supportPositionsCsv:''}),h=geometryOnly(a);assert.equal(a.model.distributedKnown,true);assert.match(h,/N\/m/);assert.doesNotMatch(h,/data-support-id/);assert.equal(a.result.maxMoment,undefined);
});
test('general: replacement mass remains gross when displaced pipe weight is undefined',()=>{
 const a=run({customFluidDensityKgM3:null,componentLoads:[{kind:'VALVE',chainageM:3,massKg:100,massMode:'REPLACE',lengthM:1}]}),h=geometryOnly(a);
 assert.equal(a.model.components[0].removedN,null);assert.equal(a.model.components[0].netForceN,null);assert.match(h,/gross 981 N/);
});
