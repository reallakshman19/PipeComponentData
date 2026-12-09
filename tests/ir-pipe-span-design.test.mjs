import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {enumerateSupportDesigns,designConstraints,validateDesignLayout,evaluateSupportDesign,rankSupportDesigns,protectedSupport} from '../pipetools/js/pipeSpan/supportOptimization.js';
import {parseBatchRows,assessBatchRow} from '../pipetools/js/pipeSpan/batchSizing.js';
import {calculatePipeSpan,listPipeSpanRows} from '../pipetools/js/pipeSpan/calculate.js';
import {governingLocation} from '../pipetools/js/pipeSpan/governingLocation.js';
import {buildPhysicalPlot} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {mapSectionLineToSpanPatch} from '../pipetools/js/pipeSpan/continuousModel.js';
import {rackLineSource,rackStudyStale,createRackSpanStudy,restoreRackSpanStudy} from '../pipetools/js/pipeSpan/rackSpanExchange.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const near=(a,b,tol=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b);
const base={...handSamples[2].input,componentLoads:[],sectionOverrides:[],pointLoads:[],continuousSpansCsv:'12',overhangM:0,thermalAxialMode:'OFF',supportPositionsCsv:'0,12',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true}},fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5}}};
const settings={gridM:1,minimumSpacingM:1,maxAlternatives:12,maxAdded:2,excludedRegions:'5.5,6.5',newSupportType:'BEARING',newLateral:'',objective:'MIN_RATIO',maxAppliedLof:'',minFrequencyHz:'',movableUids:[]};
const a=analyzeSpan(base),model=a.model,plans=enumerateSupportDesigns(model,base,settings);
test('CF design candidates preserve existing locked supports and exclude forbidden stations',()=>{
 assert.ok(plans.length>=10);assert.equal(plans[0].id,'EXISTING');assert.equal(plans.length,new Set(plans.map(p=>JSON.stringify(p.positions))).size);
 const c=designConstraints(model,settings);
 for(const p of plans.slice(1)){assert.ok(validateDesignLayout(model,p.positions,c));for(const s of model.supports)assert.ok(p.positions.some(x=>x.uid===s.supportUid&&x.chainageMm===s.chainageMm));assert.ok(p.positions.filter(x=>x.uid===null).every(x=>x.chainageMm<5500||x.chainageMm>6500));}
});
test('CF actual 10+ arrangements × 3 gravity cases, closed form baseline and equilibrium',()=>{
 const result=plans.map(p=>evaluateSupportDesign(base,{},p,settings)),ranked=rankSupportDesigns(result,settings.objective);
 assert.ok(result.length*3>=30);assert.ok(result.every(p=>p.cases.length===3));
 const D=200,t=10,d=D-2*t,L=12000,E=210000,I=Math.PI/64*(D**4-d**4),q=Math.PI/4*((D*D-d*d)*7850+d*d*1000)*9.81/1e9;
 near(result[0].cases[0].deflectionMm,5*q*L**4/(384*E*I));near(result[0].cases[0].bending,q*L**2/8/(2*I/D)/40);
 for(const r of result)for(const c of r.cases){assert.equal(c.status,'CALCULATED');assert.ok(Math.abs(c.forceResidualN)<1e-5);}
 assert.ok(ranked[0].worstRatio<result[0].worstRatio);assert.ok(ranked[0].supportCount>2);
 console.log('DESIGN_NUMERIC_PROOF '+JSON.stringify({layouts:result.length,caseEvaluations:result.length*3,baseline:result[0].worstRatio,best:ranked[0].worstRatio,bestPositions:ranked[0].positions.map(x=>x.chainageMm/1000),bestDisposition:ranked[0].disposition}));
});
test('CF special support cannot be removed or moved even if requested',()=>{
 const i={...base,supportPositionsCsv:'0,4,12',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true,axialFixed:true,lateralRestraint:'PIN'},S3:{twoWay:true}}},m=analyzeSpan(i).model,s=m.supports[1];
 assert.ok(protectedSupport(s));const p=enumerateSupportDesigns(m,i,{...settings,movableUids:[s.supportUid]});
 assert.ok(p.every(x=>x.positions.some(q=>q.uid===s.supportUid&&q.chainageMm===4000)));
});
test('CF partial FIT and undefined data not ranked as meeting selected targets',()=>{
 const p=evaluateSupportDesign({...base,fitCases:{}},{},plans[0],{...settings,maxAppliedLof:1});assert.equal(p.disposition,'PARTIAL');assert.ok(p.cases[0].missing.includes('FIT'));
});
test('GF existing layout analysis is nonmutating and explicit apply keeps physical IDs',()=>{
 const original=JSON.stringify(base),plan=plans.find(p=>p.positions.length===3),before=model.supports.map(s=>s.supportUid);
 const next=analyzeSpan({...base,...plan.patch});assert.equal(JSON.stringify(base),original);assert.ok(before.every(id=>next.model.supports.some(s=>s.supportUid===id)));assert.equal(next.model.endMm,model.endMm);
});
test('GF impossible new separation retains baseline rather than scanning invalid grid',()=>{
 const r=enumerateSupportDesigns(model,base,{...settings,minimumSpacingM:13,gridM:.000001});assert.equal(r.length,1);assert.equal(r[0].constraintMatch,false);
});
test('E06 governing SVG taper stress agrees with calculation, not midpoint Z',()=>{
 const i={...base,continuousSpansCsv:'6',supportPositionsCsv:'0,6',sectionOverrides:[{kind:'REDUCER',startM:0,endM:6,odMm:200,wallMm:10,endOdMm:100,endWallMm:5,divisions:1}]},x=analyzeSpan(i),plot=buildPhysicalPlot(x.model,x.result);
 const max=Math.max(Math.abs(plot.extremes.stressMPa.min.stressMPa),Math.abs(plot.extremes.stressMPa.max.stressMPa));near(max,Math.abs(x.stress.peakStress.stressMPa));
 const g=governingLocation(x,'STRESS');near(g.stationMm,x.stress.peakUtilization.chainageMm);near(g.value,x.stress.peakUtilization.utilization);
});
test('E06 governing mode location is global mode shape peak, not local frequency',()=>{
 const cases=compareGravityCases(base,{},a,true),v=cases[0].vibration,p=governingLocation(a,'MODE1',v);near(p.value,v.frequency.modes[0].frequencyHz);assert.ok(p.stationMm>=0&&p.stationMm<=model.endMm);assert.match(p.label,/global/);
});
test('E07 rack study transfer temperature conversion, no assumed gravity bays',()=>{
 const line={id:'L1',sizeNps:8,schedule:'40',odMm:200,wallMm:10,material:'Carbon Steel',service:'Water',insulationThk:0,tOperate:302,tInstall:68},patch=mapSectionLineToSpanPatch(line,{},{});near(patch.temperatureC,150);near(patch.installationTemperatureC,20);assert.equal(Object.hasOwn(patch,'continuousSpansCsv'),false);
 const i={...base,...patch,modulusBasis:'USER_ENTERED'},x=analyzeSpan(i),cases=compareGravityCases(i,{},x,true),study=createRackSpanStudy(i,{}, {name:'Rack study'},cases,x.model);
 assert.equal(study.lineId,'L1');assert.equal(study.cases.length,3);assert.equal(study.cases[0].supports.length,2);near(study.cases[0].supports[0].reactionN,x.supports[0].reactionN);
 assert.equal(rackStudyStale(study,line,{}),false);assert.equal(rackStudyStale(study,{...line,tOperate:400},{}),true);
 const restored=restoreRackSpanStudy(study,'L1');assert.equal(restored.input.linkedSectionLineId,'L1');assert.deepEqual(restored.input.rackLineSource,rackLineSource(line,{}));assert.throws(()=>restoreRackSpanStudy(study,'L2'));
 near(analyzeSpan(restored.input,restored.assets).result.totalForceN,x.result.totalForceN);
});
test('E08 batch catalogue sizing three cases retains service and row identity',()=>{
 const row=listPipeSpanRows().find(r=>r.nps===8)??listPipeSpanRows()[0],entries=parseBatchRows([row.nps+','+row.schedule+',WATER',row.nps+','+row.schedule+',CUSTOM,850','bad'].join('\n'));
 assert.equal(entries.length,3);const r=assessBatchRow(base,{},entries[0],'LEGACY'),s=assessBatchRow(base,{},entries[1],'LEGACY');
 assert.equal(r.status,'CALCULATED');assert.equal(s.status,'CALCULATED');assert.equal(r.cases.length,3);assert.equal(s.cases.length,3);
 const expected=calculatePipeSpan({...base,customRow:null,nps:row.nps,schedule:row.schedule,geometrySource:'LEGACY',service:'CUSTOM',customFluidDensityKgM3:850,gravityCase:'OPERATING',fitCases:{}});near(s.cases[0].spacingM,expected.governingSpanM);assert.equal(assessBatchRow(base,{},entries[2],'LEGACY').status,'UNDEFINED');
});
