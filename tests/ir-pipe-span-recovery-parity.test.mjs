import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeSpan,inspectSpanStation} from '../pipetools/js/pipeSpan/spanAnalysis.js';
import {buildPhysicalPlot,renderPhysicalBeamSvg} from '../pipetools/js/svg/pipeSpanPhysical.js';
import {signedLoadBands} from '../src/engine/screening/beamIntervals.js';
import {createSpanProject} from '../pipetools/js/pipeSpan/project.js';
import {spanReportData,spanCsv,spanHtmlReport} from '../pipetools/js/pipeSpan/report.js';
import {handSamples} from './pipe-span-hand-fixtures.mjs';

const L=6000,g=9.81;
export const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const base={...handSamples[2].input,pointLoads:[],componentLoads:[],distributedLoads:[],continuousSpansCsv:'6',overhangM:0,supportPositionsCsv:'0,6',supportLayoutMode:'EXPLICIT',supportOverrides:{'S1 (Anchor)':{twoWay:true},S2:{twoWay:true}},youngsModulusNmm2:200000,hydrotestModulusNmm2:200000,emptyModulusNmm2:200000,modulusBasis:'USER_ENTERED',testFluidDensityKgM3:1200,thermalAxialMode:'OFF',temperatureC:20,hydrotestTemperatureC:20,emptyTemperatureC:20,frequencyElementsPerSpan:8};
const q0=rho=>g*Math.PI*(.05*.95*7850+.9**2*rho/4)*.4**2/1000;
const fixture=(r,n,c='OPERATING')=>({...base,gravityCase:c,sectionOverrides:[{physicalUid:'taper',kind:'REDUCER',startM:0,endM:6,odMm:400,wallMm:20,endOdMm:400/r,endWallMm:20/r,divisions:n}]});
const upward=(input,q)=>({...input,distributedLoads:[{physicalUid:'external',startM:0,endM:6,caseName:'ALL',ownership:'EXTERNAL_FORCE',forceNPerM:q*1000}]});
const absPeak=(plot,k)=>Math.max(Math.abs(plot.extremes[k].min[k]),Math.abs(plot.extremes[k].max[k]));
function oracle(r,rho,extra=0){
 const h=1/r-1,q=q0(rho),F=q*L*(1+h+h*h/3)+extra*L,J=q*L*L*(.5+2*h/3+h*h/4)+extra*L*L/2,RA=F-J/L;
 const V=x=>RA-q*(x+h*x*x/L+h*h*x**3/(3*L*L))-extra*x;
 const M=x=>RA*x-q*(x*x/2+h*x**3/(3*L)+h*h*x**4/(12*L*L))-extra*x*x/2;
 return {h,q,F,J,RA,V,M};
}
function parsedExtrema(svg,k){return [...svg.matchAll(/data-extreme="([^"]+)" data-series="([^"]+)" data-value="([^"]+)" data-chainage-mm="([^"]+)"/g)].filter(m=>m[2]===k).map(m=>({side:m[1],value:Number(m[3]),x:Number(m[4])}));}
for(const [r,n] of [[1.5,1],[2,1],[4,1],[4,2],[4,8],[2,4],[2,8],[1.5,4],[.5,1],[.5,4]])for(const [c,rho] of [['OPERATING',1000],['HYDROTEST',1200],['EMPTY',0]])test('C05 taper diagram parity '+r+'/'+n+'/'+c,()=>{
 const input=fixture(r,n,c),a=analyzeSpan(input),p=buildPhysicalPlot(a.model,a.result),o=oracle(r,rho),svg=renderPhysicalBeamSvg(a.model,a.result);
 assert.equal(a.result.status,'CALCULATED');near(a.result.totalForceN,o.F);near(a.result.reactionsBySiteId.S2,o.J/L);
 near(absPeak(p,'momentNmm'),Math.abs(a.result.maxMoment.momentNmm));near(absPeak(p,'displacementMm'),Math.abs(a.result.maxDisplacement.displacementMm));
 for(const k of ['momentNmm','displacementMm','shearN','stressMPa']){
  const e=parsedExtrema(svg,k);assert.equal(e.length,2);
  for(const v of e){near(v.value,p.extremes[k][v.side][k]);near(v.x,p.extremes[k][v.side].chainageMm);}
 }
 for(const m of p.members)for(const s of m){// For zero end moments use a dimensional roundoff allowance of 0.0001 N mm.
  assert.ok(Math.abs(s.momentNmm-o.M(s.chainageMm))<=1e-4+1e-7*Math.abs(o.M(s.chainageMm)));near(s.shearN,o.V(s.chainageMm));}
 assert.ok(p.members.flat().length>=33);assert.doesNotMatch(svg,/NaN|Infinity/);
});
for(const r of [1.5,2,4])for(const n of [1,2,4,8,16])test('C05 zero resultant signed density '+r+'/'+n,()=>{
 const initial=oracle(r,1000),extra=-initial.F/L,o=oracle(r,1000,extra),input=upward(fixture(r,n),extra),a=analyzeSpan(input);
 assert.equal(a.result.status,'CALCULATED');const p=buildPhysicalPlot(a.model,a.result),bands=signedLoadBands(a.model.solverInput.loads),svg=renderPhysicalBeamSvg(a.model,a.result);
 const x=L*(Math.sqrt(-extra/o.q)-1)/o.h,expected=Math.min(o.V(0),o.V(x),o.V(L));
 near(a.result.totalForceN,0,1e-6);near(a.result.totalForceFirstMomentNmm,o.J);near(a.result.reactionsBySiteId.S2,o.J/L);
 near(Math.min(...a.result.memberResults.flatMap(e=>e.stations.map(s=>s.shearN))),expected);near(p.extremes.shearN.min.shearN,expected);
 near(bands.reduce((s,b)=>s+b.forceN,0),0,1e-6);near(bands.reduce((s,b)=>s+b.firstMomentNmm,0),o.J);
 assert.ok(bands.some(b=>b.sign===1)&&bands.some(b=>b.sign===-1));assert.match(svg,/data-load-sign="1"/);assert.match(svg,/data-load-sign="-1"/);
});
test('CF C05 original missed shear station and exported representations',()=>{
 const input=upward(fixture(4,1),-1.1),a=analyzeSpan(input),o=oracle(4,1000,-1.1),x=L*(Math.sqrt(1.1/o.q)-1)/o.h,V=o.V(x);
 const p=buildPhysicalPlot(a.model,a.result),report=spanReportData(createSpanProject(input),a),html=spanHtmlReport(report,a),csv=spanCsv(report);
 near(V,-665.0460363514417);near(p.extremes.shearN.min.shearN,V);near(p.extremes.shearN.min.chainageMm,x);near(inspectSpanStation(a,x)[0].shearN,V);
 const station=report.stress.stations.find(s=>Math.abs(s.chainageMm-x)<1e-6);assert.ok(station);near(station.shearN,V);
 const htmlMin=parsedExtrema(html,'shearN').find(v=>v.side==='min');near(htmlMin.value,V);near(htmlMin.x,x);
 const shear=csv.split('\r\n').filter(s=>s.startsWith('"STATION",')).map(s=>s.split('","')).filter(r=>r[5]==='Shear').map(r=>Number(r[6]));near(Math.min(...shear),V);
 console.log('RECOVERY_PARITY_PROOF '+JSON.stringify({x,V,svg:htmlMin,report:station.shearN,csv:Math.min(...shear)}));
});
test('GF C05 true cancellation and uniform load legacy path',()=>{
 const l=[{startMm:0,endMm:6000,forceN:100},{startMm:0,endMm:6000,forceN:-100}];assert.equal(signedLoadBands(l).length,0);
 const a=analyzeSpan({...base,sectionOverrides:[]}),p=buildPhysicalPlot(a.model,a.result),q=q0(1000)/4,I=Math.PI/64*(200**4-180**4);
 near(p.extremes.displacementMm.min.displacementMm,-5*q*L**4/(384*200000*I));
});
test('GF C05 point discontinuities and support jump remain distinct',()=>{
 const a=analyzeSpan({...base,sectionOverrides:[],pointLoads:[{chainageM:3,forceN:1000,momentNmm:250000}]}),p=buildPhysicalPlot(a.model,a.result),left=p.members.find(m=>m.at(-1).chainageMm===3000).at(-1),right=p.members.find(m=>m[0].chainageMm===3000)[0];
 near(left.shearN-right.shearN,1000);near(Math.abs(left.momentNmm-right.momentNmm),250000);near(left.displacementMm,right.displacementMm);
});

import {solveCommonStatic} from '../src/engine/flexibility/staticDispatch.js';
import {nominalFiberStress} from '../src/engine/props/nominalFiberStress.js';
test('R03 E twelve straight span/common method closed-form comparisons',()=>{
 let n=0;
 for(const Lm of [4,6])for(const [caseName,rho] of [['OPERATING',1000],['HYDROTEST',1200],['EMPTY',0]]){
  const input={...base,continuousSpansCsv:String(Lm),supportPositionsCsv:'0,'+Lm,gravityCase:caseName,sectionOverrides:[]},a=analyzeSpan(input),D=200,t=10,L=Lm*1000,E=200000,I=Math.PI*(D**4-(D-2*t)**4)/64,Z=2*I/D,q=9.81*Math.PI*(t*(D-t)*7850+(D-2*t)**2*rho/4)*1e-9;
  const expected={R:q*L/2,M:q*L*L/8,deflection:5*q*L**4/(384*E*I),stress:q*L*L/(8*Z)};
  near(a.result.totalForceN,q*L);near(Math.abs(a.result.maxMoment.momentNmm),expected.M);near(Math.abs(a.result.maxDisplacement.displacementMm),expected.deflection);near(Math.abs(a.stress.peakStress.stressMPa),expected.stress);
  for(const method of ['physical-flexibility-cases','piping-load-cases']){
   const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'FREE',meta:{sketcherSupport:{restraint:{x:true,y:true,z:true,rx:true}}}},{id:'B',x:L,y:0,z:0,restraint:'FREE',meta:{sketcherSupport:{restraint:{y:true,z:true}}}}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:D,thickness:t,material:'Explicit',meta:{}}]};
   const f=solveCommonStatic(geometry,{staticAnalysisMethod:method,modulusMPa:E,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:rho,insulationMm:0,thermalEnabled:false,accelerationMmS2:[0,0,-9810],pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'});
   near(f.results.nodeResults.A.reaction[2],expected.R);near(f.results.nodeResults.B.reaction[2],expected.R);
   const m=(f.results.memberResults??f.results.elementResults).P;near(m.nominalMaxEquivalentStressMPa,expected.stress);n++;
  }
 }
 assert.equal(n,12);assert.deepEqual(nominalFiberStress(-100,30,0),{topMPa:-70,bottomMPa:-130,absoluteMPa:130,vonMisesMPa:130});console.log('R03_E_SPAN_PARITY PASS '+n);
});

import {createSpanAnalysisCache} from '../pipetools/js/pipeSpan/analysisCache.js';
test('R03 E actual span fresh/cached performance: 45 paired samples, no time threshold',()=>{
 const rows=[],assets={pipeRows:[],componentRows:[]};
 for(const spans of [10,50,100])for(const gravityCase of ['OPERATING','HYDROTEST','EMPTY']){
  const input={...base,continuousSpansCsv:Array(spans).fill(2).join(','),supportPositionsCsv:Array.from({length:spans+1},(_,i)=>2*i).join(','),gravityCase,sectionOverrides:[]},cache=createSpanAnalysisCache(),warm=cache.get(input,assets).analysis;
  assert.equal(warm.result.status,'CALCULATED');
  for(let repeat=0;repeat<5;repeat++){
   let start=performance.now();const fresh=analyzeSpan(input,assets);const freshMs=performance.now()-start;
   start=performance.now();const hit=cache.get(input,assets).analysis;const cachedMs=performance.now()-start;
   assert.strictEqual(hit,warm);near(fresh.result.totalForceN,hit.result.totalForceN);near(fresh.result.maxMoment.momentNmm,hit.result.maxMoment.momentNmm);
   rows.push({spans,gravityCase,repeat,freshMs,cachedMs});
  }
  assert.equal(cache.stats().static,1);
  cache.get({...input,customRow:{...input.customRow,thicknessMm:11}},assets);assert.equal(cache.stats().static,2);
 }
 assert.equal(rows.length,45);console.log('R03_E_SPAN_TIMINGS '+JSON.stringify(rows));
});
