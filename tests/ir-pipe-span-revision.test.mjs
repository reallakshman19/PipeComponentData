import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpanProject,parseSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {compareSpanRevisions} from '../pipetools/js/pipeSpan/revisionComparison.js';
import {activeGoverningMetrics,governingMetrics} from '../pipetools/js/pipeSpan/governingMetrics.js';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {analyzeSpanVibration} from '../pipetools/js/pipeSpan/spanVibration.js';
import {runStudyTasks} from '../pipetools/js/pipeSpan/studyTasks.js';
import {createMaterialSnapshot} from '../pipetools/js/pipeSpan/materialSnapshot.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
const base={...handSamples[2].input,componentLoads:[],sectionOverrides:[],pointLoads:[],continuousSpansCsv:'6',supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',thermalAxialMode:'OFF',fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5}},frequencyElementsPerSpan:4};
const p=(input=base,assets={},reference='A')=>createSpanProject(input,assets,{name:'Revision test',reference});
const metric=(r,name,key)=>r.cases.find(c=>c.name===name).metrics.find(m=>m.key===key);
test('CF uniform 6m to 12m revision: independent length scaling, all gravity cases',()=>{
 const a=p(),b=p({...base,continuousSpansCsv:'12',supportPositionsCsv:'0,12'},{},'B'),r=compareSpanRevisions(a,b);
 for(const n of ['OPERATING','HYDROTEST','EMPTY']){
  const s=metric(r,n,'STRESS'),d=metric(r,n,'DEFLECTION'),f=metric(r,n,'MODE1');
  near(s.after.value,4*s.before.value);near(d.after.value,16*d.before.value);near(f.after.value,.25*f.before.value,2e-5);
  near(d.delta,d.after.value-d.before.value);assert.equal(s.comparison,'COMPARABLE');
 }
 assert.equal(r.cases.length,3);assert.ok(r.inputChanges.some(x=>x.field==='continuousSpansCsv'));
});
test('CF explicit support identity moved without falsely creating/deleting it',()=>{
 const i={...base,supportIdentityRecords:[{uid:'left',siteId:'S1 (Anchor)',chainageMm:0},{uid:'right',siteId:'S2',chainageMm:6000}],supportOverrides:{S2:{twoWay:true}}};
 const j={...i,supportPositionsCsv:'0,5',supportIdentityRecords:[i.supportIdentityRecords[0],{...i.supportIdentityRecords[1],chainageMm:5000}]};
 const r=compareSpanRevisions(p(i),p(j)),s=r.entityChanges.filter(x=>x.collection==='supports');
 assert.equal(s.length,1);assert.equal(s[0].id,'SAVED_UID:right');assert.equal(s[0].change,'MODIFIED');assert.ok(s[0].fields.some(f=>f.field==='chainageMm'&&f.before===6000&&f.after===5000));
});
test('CF untracked support move is not treated as a proven identity match',()=>{
 const r=compareSpanRevisions(p(),p({...base,supportPositionsCsv:'0,5'})),s=r.entityChanges.filter(x=>x.collection==='supports');
 assert.ok(s.some(x=>x.change==='REMOVED'&&x.id==='CHAINAGE:6000'));assert.ok(s.some(x=>x.change==='ADDED'&&x.id==='CHAINAGE:5000'));
});
test('CF invalid current case keeps unknown and no delta, not fabricated zero',()=>{
 const r=compareSpanRevisions(p(),p({...base,continuousSpansCsv:'6,-2'}));
 for(const c of r.cases){assert.equal(c.afterStatus,'UNDEFINED');for(const m of c.metrics){assert.equal(m.after.value,null);assert.equal(m.delta,null);}}
});
test('CF own saved DB source dimensions affect results and are reported',()=>{
 const h=handSamples[0],a=p(h.input,h.assets),b=p(h.input,{...h.assets,pipeRows:h.assets.pipeRows.map(r=>({...r,wallMm:9.53}))},'B'),r=compareSpanRevisions(a,b);
 assert.ok(r.sourceChanges.some(s=>s.collection==='pipeRows'));assert.notEqual(metric(r,'OPERATING','STRESS').before.value,metric(r,'OPERATING','STRESS').after.value);
});
test('CF edited material differs while baseline/current source snapshots remain unchanged',()=>{
 const s=structuredClone(createMaterialSnapshot()),key=s.modulusKeys.CS,i=s.modulus.temperatures.findIndex((t,k)=>t>=300&&Number.isFinite(s.modulus.values[key][k]));s.modulus.values[key][i]*=.9;
 const input={...base,modulusBasis:'MATERIAL_TABLE',temperatureC:(s.modulus.temperatures[i]-32)/1.8},a=p(input),b=p(input,{materialCurves:s}),before=JSON.stringify([a,b]),r=compareSpanRevisions(a,b);
 assert.equal(JSON.stringify([a,b]),before);assert.ok(r.sourceChanges.some(x=>x.collection==='materialCurves'&&x.after.status==='EDITED'));near(metric(r,'OPERATING','DEFLECTION').after.value,metric(r,'OPERATING','DEFLECTION').before.value/.9);
});
test('GF metadata and key order do not produce engineering field changes',()=>{
 const a=p(),b={...a,metadata:{name:'Renamed',reference:'B'},input:Object.fromEntries(Object.entries(a.input).reverse())},r=compareSpanRevisions(a,b);
 assert.equal(r.inputChanges.length,0);assert.equal(r.entityChanges.length,0);assert.equal(r.sourceChanges.length,0);
 for(const c of r.cases)for(const m of c.metrics)if(Number.isFinite(m.delta))near(m.delta,0);
});
test('GF actual study iterator parity and serialized comparison reproducibility',()=>{
 const a=p(),b=p({...base,additionalWeightNPerM:50}),r=compareSpanRevisions(a,b),items=[...runStudyTasks({kind:'REVISION',baseline:a,current:b})];assert.equal(items.length,1);assert.deepEqual(items[0].result,r);
 const j=JSON.parse(JSON.stringify(r));assert.deepEqual(compareSpanRevisions(parseSpanProject(JSON.stringify(j.baseline)),parseSpanProject(JSON.stringify(j.current))),r);
});
test('GF active governing panel retains signed-response magnitude, partial and pending state',()=>{
 const a=analyzeSpan(base),pending=activeGoverningMetrics(a),v=analyzeSpanVibration(base,a),ready=activeGoverningMetrics(a,v);
 assert.equal(pending.length,6);assert.equal(pending.find(x=>x.key==='FIT').coverage,'PENDING');assert.equal(pending.find(x=>x.key==='MODE1').value,null);
 near(ready.find(x=>x.key==='DEFLECTION').value,Math.abs(a.result.maxDisplacement.displacementMm));near(ready.find(x=>x.key==='FIT').value,v.fit.governingApplied.appliedLof);
 near(ready.find(x=>x.key==='MODE1').value,v.frequency.modes[0].frequencyHz);assert.equal(ready.find(x=>x.key==='STABILITY').coverage,'NOT_APPLICABLE');
});
for(const h of handSamples)test('Integrated '+h.id+' three-case six-quantity revision parity',()=>{
 const a=p(h.input,h.assets),r=compareSpanRevisions(a,a),cases=compareGravityCases(a.input,a.assets,analyzeSpan(a.input,a.assets),true);
 for(const c of cases){const row=r.cases.find(x=>x.name===c.name),m=governingMetrics(c);assert.equal(row.metrics.length,6);assert.deepEqual(row.metrics.map(x=>x.before),m);assert.deepEqual(row.metrics.map(x=>x.after),m);for(const x of row.metrics)if(Number.isFinite(x.delta))near(x.delta,0);}
});
