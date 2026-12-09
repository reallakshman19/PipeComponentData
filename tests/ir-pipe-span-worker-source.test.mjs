import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {createMaterialSnapshot,inspectMaterialSnapshot,compareMaterialSnapshots,materialTable,materialContentFingerprint} from '../pipetools/js/pipeSpan/materialSnapshot.js';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {calculatePipeSpan} from '../pipetools/js/pipeSpan/calculate.js';
import {analyzeSpan} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {enumerateSupportDesigns,evaluateSupportDesign,rankSupportDesigns} from '../pipetools/js/pipeSpan/supportOptimization.js';
import {runStudyTasks} from '../pipetools/js/pipeSpan/studyTasks.js';
import {createSpanAnalysisCache} from '../pipetools/js/pipeSpan/analysisCache.js';
import {spanReportData,spanCsv} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
const base={...handSamples[2].input,componentLoads:[],sectionOverrides:[],pointLoads:[],continuousSpansCsv:'12',overhangM:0,thermalAxialMode:'OFF',supportPositionsCsv:'0,12',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true}},fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5}},frequencyElementsPerSpan:4};
const settings={gridM:.1,minimumSpacingM:.2,maxAlternatives:10,maxAdded:2,excludedRegions:'5.5,6.5',newSupportType:'BEARING',newLateral:'',objective:'MIN_RATIO',maxAppliedLof:'',minFrequencyHz:'',movableUids:[]};
function editedSnapshot(){
 const s=structuredClone(createMaterialSnapshot()),key=s.modulusKeys.CS,i=s.modulus.values[key].findIndex(v=>Number.isFinite(v)&&v>0),t=s.modulus.temperatures[i];
 s.modulus.values[key][i]*=.9;return {s,key,t,i};
}
test('CF material edit is detected while saved modulus remains the calculation source',()=>{
 const {s,t}=editedSnapshot(),input={...base,material:'CS',materialCurveKey:'FAMILY',modulusBasis:'MATERIAL_TABLE',temperatureC:(t-32)/1.8};
 const a=analyzeSpan(input,{materialCurves:s}),live=analyzeSpan(input),audit=inspectMaterialSnapshot(s);
 assert.equal(audit.status,'EDITED');assert.equal(audit.fingerprintMatch,false);
 near(a.basis.engineering.E,.9*live.basis.engineering.E);assert.ok(a.warnings.some(w=>w.includes('recorded fingerprint')));
 const comparison=compareMaterialSnapshots(s,'CS',[{name:'Operating',temperatureC:input.temperatureC}]);const p=comparison.properties.find(p=>p.kind==='modulus');near(p.current,live.basis.engineering.E);near(p.saved,a.basis.engineering.E);near(p.delta,p.current-p.saved);
 const project=parseSpanProject(JSON.stringify(createSpanProject(input,{materialCurves:s})));near(analyzeSpan(project.input,project.assets).basis.engineering.E,a.basis.engineering.E);assert.equal(inspectMaterialSnapshot(project.assets.materialCurves).status,'EDITED');
 assert.match(spanCsv(spanReportData(project,a)),/"EDITED"/);
});
test('CF alias mapping uses saved explicit null, never live fallback',()=>{
 const s=structuredClone(createMaterialSnapshot());s.modulusKeys.CS=null;
 assert.equal(materialTable({materialCurveSnapshot:s},'CS','modulus').key,null);assert.ok(inspectMaterialSnapshot(s).aliasChanges.some(x=>x.name==='CS'));
 const a=analyzeSpan({...base,material:'CS',materialCurveKey:'FAMILY',modulusBasis:'MATERIAL_TABLE',temperatureC:20},{materialCurves:s});assert.equal(a.result.status,'UNDEFINED');
});
test('CF malformed table not treated as verified; explicit manual E remains usable',()=>{
 const s=structuredClone(createMaterialSnapshot());s.modulus.values={};
 assert.equal(inspectMaterialSnapshot(s).status,'INVALID');assert.equal(materialTable({materialCurveSnapshot:s},'CS','modulus').table,null);
 const a=analyzeSpan({...base,modulusBasis:'USER_ENTERED'},{materialCurves:s});assert.equal(a.result.status,'CALCULATED');assert.ok(a.warnings.some(w=>w.includes('malformed or empty')));
});
test('GF intact snapshot and legacy missing fingerprint classified without overwriting',()=>{
 const s=structuredClone(createMaterialSnapshot());assert.equal(inspectMaterialSnapshot(s).status,'MATCH');delete s.contentFingerprint;
 assert.equal(inspectMaterialSnapshot(s).status,'UNVERIFIED');assert.ok(s.modulus.values);
});
test('GF edited source with recomputed fingerprint not mistaken for current source',()=>{
 const {s}=editedSnapshot();s.contentFingerprint=materialContentFingerprint(s.modulus,s.expansion);const a=inspectMaterialSnapshot(s);assert.equal(a.fingerprintMatch,true);assert.equal(a.status,'DIFFERENT');
});
test('CF dependency reuse and invalidation for input, catalog and material content',()=>{
 const cache=createSpanAnalysisCache(),input={...base},assets={pipeRows:[],componentRows:[],materialCurves:structuredClone(createMaterialSnapshot())};
 const a=cache.get(input,assets);const cases=a.getCases();const b=cache.get({...input},{...assets});assert.equal(a.analysis,b.analysis);assert.equal(cases,b.getCases());assert.deepEqual(cache.stats(),{static:1,details:0,cases:1});
 input.continuousSpansCsv='8';input.supportPositionsCsv='0,8';assert.notEqual(cache.get(input,assets).analysis,a.analysis);
 const c=cache.get(input,assets);assets.pipeRows=[{id:'changed'}];assert.notEqual(cache.get(input,assets).analysis,c.analysis);
 const d=cache.get(input,assets);const {key,i}=editedSnapshot();assets.materialCurves.modulus.values[key][i]*=.9;assert.notEqual(cache.get(input,assets).analysis,d.analysis);
 assert.equal(cache.stats().static,4);
});
for(const count of [10,50,100])test('worker task iterator '+count+' layouts / '+count*3+' case evaluations',()=>{
 const s={...settings,maxAlternatives:count-1},a=analyzeSpan(base),plans=enumerateSupportDesigns(a.model,base,s),t=performance.now();
 const results=[...runStudyTasks({kind:'DESIGN',input:base,assets:{},settings:s})].map(r=>r.result),ms=performance.now()-t;
 assert.equal(results.length,count);assert.equal(plans.length,count);assert.ok(results.every(x=>x.cases.length===3));
 for(const i of [0,count-1])assert.deepEqual(results[i],evaluateSupportDesign(base,{},plans[i],s));
 const best=rankSupportDesigns(results,s.objective)[0];assert.ok(best.worstRatio<results[0].worstRatio);
 console.log('STUDY_TASK_PROOF '+JSON.stringify({layouts:count,cases:count*3,elapsedMs:ms,baseline:results[0].worstRatio,best:best.worstRatio}));
});

test('CF project JSON cannot forge a trusted material audit',()=>{
 const {s,t}=editedSnapshot(),i={...base,material:'CS',materialCurveKey:'FAMILY',modulusBasis:'MATERIAL_TABLE',temperatureC:(t-32)/1.8};
 const a=calculatePipeSpan(i,undefined,{materialCurves:s,materialSnapshotAudit:{status:'MATCH',warnings:[]}});assert.equal(a.engineering.materialProperties.curveIntegrity,'EDITED');assert.ok(a.warnings.some(w=>w.includes('recorded fingerprint')));
});
test('GF stale callback retains the original revision after mutable caller edit',()=>{
 const cache=createSpanAnalysisCache(),i={...base},assets={pipeRows:[],componentRows:[]};const old=cache.get(i,assets),expected=old.getCases();i.continuousSpansCsv='8';i.supportPositionsCsv='0,8';const next=cache.get(i,assets);assert.notEqual(next.analysis.model.endMm,old.analysis.model.endMm);assert.deepEqual(old.getCases(),expected);
});
