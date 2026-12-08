import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpanProject,parseSpanProject,effectiveSpanAssets,applySpanProject,saveSpanProject,readSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {analyzeSpan,compareGravityCases,inspectSpanStation} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {editSupportLayout} from '../pipetools/js/pipeSpan/supportLayout.js';
import {spanReportData,spanCsv,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
const base={customRow:{nps:8,schedule:'CUSTOM',odMm:200,thicknessMm:10,insulationMm:0},service:'WATER',insulation:'BARE',continuousSpansCsv:'6',overhangM:0};
const close=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),`${a} != ${b}`);
const w=9.81*Math.PI/4*(7850*(200**2-180**2)+1000*180**2)/1e6;
const fluid=9.81*Math.PI/4*1000*180**2/1e6;
const I=Math.PI/64*(200**4-180**4);
const db={id:'p40',nps:'12',schedule:'40',odMm:323.8,wallMm:10.31,source:'source.csv'};
const valve={id:'v',componentType:'VALVE',weights:{waferKg:{value:34.09,basis:'SOURCE_VALUE'}},source:'valve.csv'};
const assets={pipeRows:[db,{id:'other',nps:'8',schedule:'40',odMm:219.1,wallMm:8.18}],componentRows:[valve,{id:'other',componentType:'VALVE'}]};
const complex={...base,sectionOverrides:[{startM:3,endM:6,geometrySource:'DB',nps:12,schedule:'40',youngsModulusNmm2:180000}],componentLoads:[{kind:'VALVE',chainageM:4,massSource:'DB',sourceId:'v',weightKey:'weights.waferKg'}],supportPositionsCsv:'0,3,6',supportOverrides:{S2:{gapMm:5,stiffnessNPerMm:1000}},pointLoads:[{chainageM:2,forceN:100}]};
test('project roundtrip preserves inputs, selected source rows and independently recalculated mechanics',()=>{
  const p=createSpanProject(complex,assets,{name:'Line A',reference:'Rev 02'}),q=parseSpanProject(JSON.stringify(p));
  assert.deepEqual(q,p);assert.equal(q.assets.pipeRows.length,1);assert.equal(q.assets.componentRows.length,1);
  const before=analyzeSpan(complex,assets),after=analyzeSpan(q.input,q.assets);
  assert.equal(before.result.status,'CALCULATED');assert.deepEqual(after.result,before.result);
  assert.deepEqual(after.stress,before.stress);
});
test('reopen does not adopt altered live source dimensions or mass',()=>{
  const p=createSpanProject(complex,assets),state={pipeCatalogRows:[{...db,wallMm:9.53}],spanComponentRows:[{...valve,weights:{waferKg:{value:50,basis:'SOURCE_VALUE'}}}]};
  applySpanProject(state,p);const r=analyzeSpan(state.spanInput,effectiveSpanAssets(state));
  close(r.model.sections.find(s=>s.sourceId==='p40').wallMm,10.31);close(r.model.components[0].massKg,34.09);
  assert.equal(state.pipeCatalogRows[0].wallMm,9.53);
});
test('conflicting or absent selected source records remain conflicting or absent after serialization',()=>{
  for(const rows of [[],[db,{...db,id:'conflict',wallMm:9.53}]]){
    const p=createSpanProject(complex,{...assets,pipeRows:rows});const q=parseSpanProject(JSON.stringify(p));
    assert.equal(q.assets.pipeRows.length,rows.length);assert.equal(analyzeSpan(q.input,q.assets).result.status,'UNDEFINED');
  }
});
test('invalid engineering data saves and reopens without fabricated calculation',()=>{
  const p=createSpanProject({...base,continuousSpansCsv:'6,-2',componentLoads:[{kind:'VALVE',chainageM:2,massKg:null}]});
  const q=parseSpanProject(JSON.stringify(p));assert.equal(q.input.continuousSpansCsv,'6,-2');assert.equal(q.input.componentLoads[0].massKg,null);
  assert.equal(analyzeSpan(q.input,q.assets).result.status,'UNDEFINED');
  const a=analyzeSpan(q.input,q.assets),report=spanReportData(q,a);
  assert.match(spanHtmlReport(report,a),/UNDEFINED/);assert.doesNotMatch(spanHtmlReport(report,a),/data-series=/);
});
test('browser storage explicit save and restore retains project and reports quota failure',()=>{
  const p=createSpanProject(complex,assets),data=new Map(),storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)};
  assert.equal(readSpanProject(storage),null);assert.equal(saveSpanProject(p,storage).ok,true);assert.deepEqual(readSpanProject(storage),p);
  assert.equal(saveSpanProject(p,{setItem(){throw Error('quota');}}).ok,false);
});
test('unsupported project schema and malformed collection rejected without changing existing state',()=>{
  assert.throws(()=>parseSpanProject('{"schema":"other"}'));const p=createSpanProject(base);
  assert.throws(()=>parseSpanProject(JSON.stringify({...p,input:{...p.input,sectionOverrides:[null]}})));
  const raw=JSON.stringify(p).replace('"input":{','"input":{"__proto__":{"injected":true},');
  assert.equal(Object.hasOwn(parseSpanProject(raw).input,'__proto__'),false);assert.equal({}.injected,undefined);
});
test('independent gravity cases conserve empty and test fluid weights without changing input',()=>{
  const input={...base,service:'VAPOUR',vapourDensityKgM3:20,testFluidDensityKgM3:1100};
  const copy=JSON.stringify(input),cases=compareGravityCases(input);
  assert.equal(JSON.stringify(input),copy);assert.ok(cases.every(c=>c.status==='CALCULATED'));
  const [o,h,e]=cases;close(o.totalForceN-e.totalForceN,6*fluid*.02);close(h.totalForceN-e.totalForceN,6*fluid*1.1);
});
test('gross replacement requires case-specific mass and preserves exact net accounting',()=>{
  const c={kind:'VALVE',massMode:'REPLACE',massKg:100,chainageM:3,lengthM:1,emptyMassKg:80};
  const input={...base,componentLoads:[c]},[o,h,e]=compareGravityCases(input);
  close(o.totalForceN,5*w+981);close(e.totalForceN,5*(w-fluid)+784.8);assert.equal(h.status,'UNDEFINED');assert.equal(h.maxMomentNmm,null);
  assert.equal(analyzeSpan({...input,gravityCase:'HYDROTEST'}).result.status,'UNDEFINED');
  const filled=compareGravityCases({...base,componentLoads:[{...c,hydrotestMassKg:110}]});
  close(filled[1].totalForceN,5*w+1079.1);
});
test('station inspector solves exact polynomial and returns both sides of a concentrated load',()=>{
  const a=analyzeSpan({...base,pointLoads:[{chainageM:3,forceN:1000}]});
  const at=inspectSpanStation(a,3000);assert.equal(at.length,2);close(at[0].shearN-at[1].shearN,1000);
  close(at[0].momentNmm,at[1].momentNmm);close(at[0].displacementMm,at[1].displacementMm);
  close(at[0].momentNmm,w*6000**2/8000+1000*6000/4);
  const x=1234,uniform=analyzeSpan(base),one=inspectSpanStation(uniform,x)[0],q=w/1000,L=6000;
  close(one.displacementMm,-q*x*(L**3-2*L*x*x+x**3)/(24*210000*I));
  assert.deepEqual(inspectSpanStation(a,-1),[]);
});
test('support graphical insertion move and deletion preserve restraint identity',()=>{
  const input={...base,supportPositionsCsv:'0,3,6',supportOverrides:{S2:{gapMm:7,stiffnessNPerMm:321}}};
  let a=analyzeSpan(input),patch=editSupportLayout(a.model,input,{type:'ADD',chainageMm:1500});
  assert.equal(patch.supportPositionsCsv,'0,1.5,3,6');assert.equal(patch.supportOverrides.S3.gapMm,7);
  const next={...input,...patch};a=analyzeSpan(next);
  patch=editSupportLayout(a.model,next,{type:'MOVE',siteId:'S3',chainageMm:5000});
  assert.equal(patch.supportPositionsCsv,'0,1.5,5,6');assert.equal(patch.supportOverrides.S3.stiffnessNPerMm,321);
  const moved={...next,...patch};a=analyzeSpan(moved);
  patch=editSupportLayout(a.model,moved,{type:'REMOVE',siteId:'S2'});assert.equal(patch.supportOverrides.S2.gapMm,7);
  assert.throws(()=>editSupportLayout(a.model,moved,{type:'MOVE',siteId:'S3',chainageMm:6000}));
});
test('support removal permits undefined mechanical state and supports re-addition',()=>{
  let input={...base,supportPositionsCsv:'0',supportLayoutMode:'EXPLICIT'},a=analyzeSpan(input);
  input={...input,...editSupportLayout(a.model,input,{type:'REMOVE',siteId:'S1 (Anchor)'})};a=analyzeSpan(input);
  assert.equal(a.model.supports.length,0);assert.equal(a.result.status,'NO_SUPPORT');
  const patch=editSupportLayout(a.model,input,{type:'ADD',chainageMm:2000});assert.equal(patch.supportPositionsCsv,'2');
});
test('engineering reports use same solved model, escape user labels and preserve missing results',()=>{
  const input={...base,componentLoads:[{kind:'VALVE',chainageM:3,massMode:'REPLACE',massKg:100,lengthM:1,label:'=2+2 <script>'}]};
  const a=analyzeSpan(input),p=createSpanProject(input,{}, {name:'<test>',reference:'rev'}),cases=compareGravityCases(input,{},a),report=spanReportData(p,a,cases);
  assert.deepEqual(report.result,a.result);const html=spanHtmlReport(report,a),csv=spanCsv(report);
  assert.match(html,/&lt;test&gt;/);assert.doesNotMatch(html,/<script>/);assert.match(html,/data-series="stressMPa"/);
  assert.match(csv,/"'=2\+2 <script>"/);assert.match(csv,/"HYDROTEST".*"UNDEFINED"/);
  assert.equal(report.cases[1].maxMomentNmm,null);assert.equal(JSON.parse(JSON.stringify(report)).result.status,'CALCULATED');
});
