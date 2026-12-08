import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateFIT,fitFactor,fitSupportClass} from '../pipetools/js/pipeSpan/fitScreening.js';
import {resolveFitZones,zoneClass,summarizeFitRows} from '../pipetools/js/pipeSpan/fitAssessment.js';
// Frozen values calculated separately in Python from the pinned CRF-4-1
// workbook d7d4c1a773fe1b2e9791f258b2b7a07e95bdc41e: sheet 13,
// R52:AB54, U34:U42, Y35:Y37 and AB35:AB37. Valid source domains only.
// Four small-diameter Fv values also agree with cached workbook cells.
// This verifies transcription/numerics, not independent code-edition approval.
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-11*Math.max(1,Math.abs(b)),a+' != '+b);
const factors=[[168.3,21.9456,"STIFF",96734.9662170771],[168.3,21.9456,"MEDIUM_STIFF",51628.7207635041],[168.3,21.9456,"MEDIUM",28904.1922448336],[400,10,"MEDIUM",10611.0315430587],[168.3,21.9456,"FLEXIBLE",9009.97359590083],[400,10,"FLEXIBLE",2418.14100944963]];
const cases=[["LIQUID","STIFF",168.3,21.9456,0.258438090978385],["LIQUID","MEDIUM_STIFF",168.3,21.9456,0.48422660159483],["LIQUID","MEDIUM",168.3,21.9456,0.864926436561069],["LIQUID","FLEXIBLE",168.3,21.9456,2.77470291493129],["GAS","STIFF",400,10,0.00645751782474782],["GAS","MEDIUM_STIFF",400,10,0.0144283971724304],["GAS","MEDIUM",400,10,0.0266555340380308],["GAS","FLEXIBLE",400,10,0.116967005385262],["MULTIPHASE","STIFF",168.3,21.9456,0.216996835364341],["MULTIPHASE","MEDIUM_STIFF",168.3,21.9456,0.406579539987762],["MULTIPHASE","MEDIUM",168.3,21.9456,0.726233113881055],["MULTIPHASE","FLEXIBLE",400,10,0.0997298762171449]];
const advanced=[[168.3,21.9456,16007.311134529193,56.22430853228185],[400,10,4884.792236527927,184.2452977364935]];
const process={
 LIQUID:{densityKgM3:1000,velocityMps:5},
 GAS:{densityKgM3:5,velocityMps:20,gasViscosityPaS:.00002},
 MULTIPHASE:{gasMassKgHr:10000,liquidMassKgHr:10000,gasDensityKgM3:5,liquidDensityKgM3:1000}
};
for(const [D,t,k,expected] of factors)test('FIT source standard factor '+k+' D='+D,()=>near(fitFactor(D,t,k).fv,expected));
for(const [phase,supportClass,odMm,wallMm,expected] of cases)test('FIT absolute '+phase+' '+supportClass,()=>{
 const x=calculateFIT({phase,supportClass,odMm,wallMm,spanM:15,...process[phase]});assert.equal(x.status,'CALCULATED');near(x.lof,expected);
});
for(const [odMm,wallMm,fv,lof] of advanced)test('FIT advanced factor and absolute LOF D='+odMm,()=>{
 near(fitFactor(odMm,wallMm,'FLEXIBLE',2).fv,fv);
 const x=calculateFIT({phase:'LIQUID',supportClass:'FLEXIBLE',odMm,wallMm,spanM:20,densityKgM3:1000,velocityMps:30,frequencyHz:2});near(x.refinedLof,lof);
});
test('CF source lower and upper advanced applicability; standard stays available',()=>{
 for(const frequencyHz of [.99,1,1.000001,2,3,3.000001,4]){
   const x=calculateFIT({odMm:168.3,wallMm:21.9456,spanM:15,phase:'LIQUID',densityKgM3:1000,velocityMps:30,frequencyHz});
   assert.equal(x.status,'CALCULATED');assert.equal(Number.isFinite(x.refinedLof),frequencyHz>1&&frequencyHz<=3);
   assert.equal(!!fitFactor(168.3,21.9456,'FLEXIBLE',frequencyHz),frequencyHz>1&&frequencyHz<=3);
 }
 assert.equal(fitFactor(168.3,21.9456,'STIFF',2),null);
});
test('CF workbook OD gap not interpolated; unresolved process preserves geometry',()=>{
 for(const D of [219,219.1,250,272.9,273]){
  const x=calculateFIT({odMm:D,wallMm:10,spanM:20,phase:'LIQUID',densityKgM3:1000,velocityMps:30});
  assert.equal(x.status,D===219||D===273?'CALCULATED':'UNDEFINED');assert.equal(x.odMm,D);assert.equal(x.spanM,20);
 }
 const x=calculateFIT({odMm:200,wallMm:10,spanM:4});
 assert.equal(x.status,'UNDEFINED');assert.equal(x.odMm,200);assert.equal(x.wallMm,10);assert.equal(x.spanM,4);assert.equal(x.lof,null);
});
test('CF longest effective span is default; local zone explicitly provisional',()=>{
 const model={endMm:12000,supports:[0,2000,12000].map((chainageMm,i)=>({chainageMm,siteId:'s'+i}))},r={};
 const whole=resolveFitZones(model,r),local=resolveFitZones(model,r,{assessmentBasis:'LOCAL_ZONE'});
 assert.deepEqual(whole.map(z=>z.assessmentSpanM),[10,10]);
 assert.equal(zoneClass(whole[0],{odMm:168.3}).category,'FLEXIBLE');
 assert.deepEqual(local.map(z=>z.assessmentSpanM),[2,10]);assert.equal(zoneClass(local[0],{odMm:168.3}).category,'STIFF');assert.equal(zoneClass(local[0],{odMm:168.3}).provisional,true);
});
test('GF applied envelope includes unrefined rows and unavailable coverage',()=>{
 const s=summarizeFitRows([{status:'CALCULATED',lof:8,refinedLof:2},{status:'CALCULATED',lof:4,refinedLof:null},{status:'UNDEFINED',lof:null}]);
 assert.equal(s.governing.lof,8);assert.equal(s.governingRefined.refinedLof,2);assert.equal(s.governingApplied.appliedLof,4);assert.equal(s.governingApplied.appliedLofBasis,'STANDARD');assert.equal(s.status,'PARTIAL');
 assert.deepEqual(s.coverage,{totalRows:3,calculatedRows:2,refinedRows:1,standardRows:1});
});
test('GF workbook class boundaries and valid cached examples',()=>{
 const bounds=[5.07260090806,7.27502495746,9.62872705648];fitSupportClass(168.3,5).boundaries.forEach((x,i)=>near(x,bounds[i]));
 const gas=calculateFIT({phase:'GAS',odMm:168.3,wallMm:21.9456,spanM:4,densityKgM3:5,velocityMps:91.440789671632203,gasViscosityPaS:.00002});near(gas.lof,.061119733747772478);
 const multi=calculateFIT({phase:'MULTIPHASE',odMm:711.2,wallMm:12.7,spanM:15,supportClass:'MEDIUM_STIFF',gasMassKgHr:53482,liquidMassKgHr:828796,gasDensityKgM3:18,liquidDensityKgM3:965.96});near(multi.lof,.078961440630319582);
});
