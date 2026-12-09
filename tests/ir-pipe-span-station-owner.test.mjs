import test from 'node:test';
import assert from 'node:assert/strict';
import {solvePhysicalBeam} from '../src/engine/screening/physicalBeam.js';
import {recoverSectionStress,recoverSupportBearing} from '../pipetools/js/pipeSpan/variableSections.js';
import {analyzeAxialThermal} from '../pipetools/js/pipeSpan/axialThermal.js';
import {resolveDistributedLoads} from '../pipetools/js/pipeSpan/distributedLoads.js';
import {distributedLoadCoverage} from '../pipetools/js/pipeSpan/loadCoverage.js';
import {caseResponse,caseResponseCoverage,gravityCaseEnvelope} from '../pipetools/js/pipeSpan/caseEnvelope.js';
import {governingMetrics} from '../pipetools/js/pipeSpan/governingMetrics.js';
import {inspectSpanStation,analyzeSpan,compareGravityCases} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {resolveDrawingFocus} from '../pipetools/js/pipeSpan/drawingSelection.js';
import {spanCsv,spanReportData,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';
const L=6000,a=L/2,E=200000,D=200,t=10,I=Math.PI/64*(D**4-(D-2*t)**4),Z=2*I/D,g=9.81;
const near=(x,y,tol=1e-7)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol*Math.max(1,Math.abs(y)),x+' != '+y);
const gravity=rho=>Math.PI/4*((D*D-(D-2*t)**2)*7850+(D-2*t)**2*rho)*g/1e9;
// Hand oracle: equal-span three-moment compatibility with a central couple.
// M_left=-q*a^2/8+C/2, M_right=-q*a^2/8-C/2. Evaluate both faces
// and stationary M in each bay; only apply axial stress in the restrained bay.
function reference(q,C,side,temp){
 const ML=-q*a*a/8+C/2,MR=-q*a*a/8-C/2,RA=q*a/2+ML/a,RC=q*a/2+MR/a,rows=[];
 for(const [name,m,v,offset] of [['LEFT',0,RA,0],['RIGHT',MR,q*a-RC,a]]){
  const ax=side===name||side==='BOTH'?-E*10e-6*temp:0,xs=[0,a];if(v/q>0&&v/q<a)xs.push(v/q);
  for(const x of xs){const M=m+v*x-q*x*x/2;rows.push({x:x+offset,value:Math.abs(ax)+Math.abs(M/Z)});}
 }
 return {RA,RC,peak:rows.reduce((a,b)=>a.value>b.value?a:b)};
}
function run(loads,side='LEFT',temp=50,warnings=[]){
 const s={id:'SEG1',physicalUid:'pipe1',kind:'PIPE',startMm:0,endMm:L,odMm:D,wallMm:t,effectiveWallMm:t,EI_Nmm2:E*I,sectionModulusMm3:Z,allowableStressMPa:200,calculation:{input:{installationTemperatureC:0,thermalExpansionMicroPerC:10,insulation:'BARE'},row:{odMm:D,thicknessMm:t},engineering:{temperatureC:temp,E,effectiveWallMm:t},constants:{bearingLengthMm:100,bearingBaseMmFor42In:16.5,bearingBaseOdMm:1067,allowableIndentationStressNmm2:67}}};
 const supports=[{siteId:'A',chainageMm:0,twoWay:true,axialFixed:side==='LEFT'||side==='BOTH'},{siteId:'B',chainageMm:a,twoWay:true,axialFixed:true},{siteId:'C',chainageMm:L,twoWay:true,axialFixed:side==='RIGHT'||side==='BOTH'}];
 const model={sections:[s],supports,endMm:L,geometryValid:true,distributedLoadWarnings:warnings,solverInput:{sections:[s],supports,loads}},result=solvePhysicalBeam(model.solverInput),stress=recoverSectionStress(model,result),thermal=analyzeAxialThermal({thermalAxialMode:'RESTRAINTS',combinedNormalStressLimitMPa:106},model,result,stress);
 return {model,result,stress,thermal,loadCoverage:distributedLoadCoverage(model),supports:supports.map(x=>({...x,reactionN:result.reactionsBySiteId[x.siteId],bearing:recoverSupportBearing(model,x,result.reactionsBySiteId[x.siteId])}))};
}
for(const [c,rho] of [['OPERATING',1000],['HYDROTEST',1200],['EMPTY',0]])for(const C of [-2000000,2000000])for(const side of ['LEFT','RIGHT'])for(const temp of [-50,50])test('C08 combined face '+[c,C,side,temp].join('/'),()=>{
 const q=gravity(rho),u=run([{startMm:0,endMm:L,forceN:q*L},{chainageMm:a,momentNmm:C,forceN:0}],side,temp),o=reference(q,C,side,temp),v=u.thermal.peakCombined;
 near(v.absoluteMPa,o.peak.value);near(v.chainageMm,o.peak.x);near(u.result.reactionsBySiteId.A,o.RA);near(u.result.reactionsBySiteId.C,o.RC);assert.equal(u.thermal.combinedExceeds,o.peak.value>106);
 assert.ok(v.memberEndMm>v.memberStartMm);assert.ok(v.axialCellEndMm>v.axialCellStartMm);
});
for(const c of ['OPERATING','HYDROTEST','EMPTY'])for(const scope of ['OPERATING','ALL'])for(const ownership of ['','EXTERNAL_FORCE'])test('C08 partial coverage '+[c,scope,ownership||'omitted'].join('/'),()=>{
 const d=resolveDistributedLoads([{physicalUid:'D-1',startM:2,endM:4,forceNPerM:1000,caseName:scope,ownership}],L,c),u=run([{startMm:0,endMm:L,forceN:L},...d.loads],'LEFT',50,d.warnings);
 const partial=ownership===''&&(c===scope||scope==='ALL'),applied=ownership!==''&&(c===scope||scope==='ALL'),co=caseResponseCoverage(u),r=caseResponse(u),c1={name:c,status:u.result.status,response:r,responseCoverage:co,thermalStatus:u.thermal.status,maxDisplacementMm:u.result.maxDisplacement.displacementMm,loadCoverage:u.loadCoverage};
 near(u.result.totalForceN,applied?8000:6000);assert.equal(u.result.status,'CALCULATED');assert.equal(u.loadCoverage.status,partial?'PARTIAL':'COMPLETE');assert.equal(co.axialReaction,'CALCULATED');assert.equal(co.bendingUtilization,partial?'PARTIAL':'CALCULATED');assert.equal(governingMetrics(c1).find(x=>x.key==='DEFLECTION').coverage,partial?'PARTIAL':'CALCULATED');assert.equal(gravityCaseEnvelope([c1]).status,partial?'PARTIAL':'AVAILABLE');
});
for(const C of [-4000000,-2000000,-1000000,1000000,4000000])for(const P of [-500,500])test('C08 one-sided station '+C+'/'+P,()=>{
 const u=run([{startMm:0,endMm:L,forceN:L},{chainageMm:a,momentNmm:C,forceN:P}]),rows=u.stress.stations.filter(s=>s.chainageMm===a),at=inspectSpanStation(u,a);assert.equal(rows.length,2);assert.equal(at.length,2);
 const left=rows.find(s=>s.side==='LEFT'),right=rows.find(s=>s.side==='RIGHT');near(left.momentNmm-right.momentNmm,C);near(left.displacementMm,right.displacementMm);
 for(const x of rows){const p=at.find(y=>y.side===x.side);near(p.momentNmm,x.momentNmm);assert.equal(x.memberStartMm,p.memberStartMm);assert.equal(x.memberEndMm,p.memberEndMm);}
 const rr={project:{input:{gravityCase:'OPERATING'}},status:u.result.status,loadCoverage:u.loadCoverage,basis:{},sections:[],loads:u.model.solverInput.loads,supports:[],components:[],stress:u.stress,thermal:u.thermal,cases:[],warnings:[]};
 const csv=spanCsv(rr).split('\r\n').filter(x=>x.startsWith('"STATION","SEG1","OPERATING","3000"')&&x.includes('"Moment"')).map(x=>x.slice(1,-1).split('","'));assert.equal(csv.length,2);assert.deepEqual(new Set(csv.map(x=>x[10])),new Set(['LEFT','RIGHT']));assert.match(renderPhysicalBeamSvg(u.model,u.result),/data-station-side=/);
});
for(const [C,side] of [[0,'LEFT'],[2000000,'BOTH']])test('GF C08 valid continuous combination '+C+'/'+side,()=>{
 const u=run([{startMm:0,endMm:L,forceN:L},{chainageMm:a,momentNmm:C,forceN:0}],side);near(u.thermal.peakCombined.absoluteMPa,reference(1,C,side,50).peak.value);
});
test('C08 actual analysis, report coverage, vibration and contributor focus',()=>{
 const input={...handSamples[2].input,componentLoads:[],pointLoads:[{chainageM:3,forceN:0,momentNmm:2000000}],continuousSpansCsv:'6',overhangM:0,supportPositionsCsv:'0,3,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true,axialFixed:true},S2:{twoWay:true,axialFixed:true},S3:{twoWay:true}},thermalAxialMode:'RESTRAINTS',installationTemperatureC:0,temperatureC:50,thermalExpansionMicroPerC:10,youngsModulusNmm2:E,modulusBasis:'USER_ENTERED',frequencyElementsPerSpan:8,fitCases:{OPERATING:{phase:'LIQUID',velocityMps:5,supportClass:'FLEXIBLE'}},distributedLoads:[{physicalUid:'D-1',startM:0,endM:4,forceNPerM:100,caseName:'ALL',ownership:'EXTERNAL_FORCE'},{physicalUid:'D-2',startM:2,endM:6,forceNPerM:-50,caseName:'ALL',ownership:'EXTERNAL_FORCE'},{physicalUid:'D-3',startM:1,endM:2,forceNPerM:1000,caseName:'OPERATING',ownership:''}]};
 const a1=analyzeSpan(input),cases=compareGravityCases(input,{},a1,true),r=spanReportData(createSpanProject(input),a1,cases),html=spanHtmlReport(r,a1),csv=spanCsv(r),svg=renderPhysicalBeamSvg(a1.model,a1.result);
 assert.equal(r.status,'CALCULATED');assert.equal(r.loadCoverage.status,'PARTIAL');assert.equal(r.envelope.status,'PARTIAL');assert.equal(cases[0].vibration.frequency.status,'PARTIAL');assert.equal(cases[0].vibration.fit.status,'PARTIAL');assert.equal(cases[1].loadCoverage.status,'COMPLETE');assert.equal(cases[2].loadCoverage.status,'COMPLETE');
 assert.match(html,/Recovered stations \(one-sided\)/);assert.match(html,/Distributed load coverage: PARTIAL/);assert.match(csv,/"Distributed load coverage","PARTIAL"/);assert.match(svg,/PARTIAL LOADS/);
 const routes=[...svg.matchAll(/data-load-uids="([^"]+)"/g)].map(m=>m[1].replaceAll('&quot;','"')).map(loadUids=>resolveDrawingFocus({spanTarget:'distributed',loadUids,chainageMm:'3000'},a1.model));
 assert.ok(routes.some(r=>r.loadIndices?.length===2&&r.editor==='loads'));assert.ok(routes.some(r=>r.loadIndices?.length===1&&r.selector.includes('forceNPerM')));
 console.log('STATION_OWNERSHIP_PROOF '+JSON.stringify({combined:r.thermal.peakCombined,loadCoverage:r.loadCoverage.status,caseCoverage:cases.map(c=>({name:c.name,load:c.loadCoverage.status,frequency:c.vibration.frequency.status})),routes:routes.map(r=>r.loadIndices??[])}));
});
