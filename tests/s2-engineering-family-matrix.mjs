import assert from 'node:assert/strict';
import {benchmarks} from '../src/validation/staticBenchmarkReferences.js';
import {solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
const near=(a,b,t=1e-6)=>Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b));
const axes=['Fx','Fy','Fz','Mx','My','Mz'];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function runS2FamilyMatrix(){
 const fixture=benchmarks.find(x=>x.id==='B6'),geometry=structuredClone(fixture.geometry),tip=geometry.nodes.find(n=>n.id==='T'),valve=geometry.nodes.find(n=>n.id==='V');
 // Explicit measured geometry, five source families incl. developed elbow,
 // tapered reducer, rigid valve/flange. A branched load path is retained.
 const cases=[['MECH','OPERATING',1,0,0],['SUS','SUSTAINED',2,0,0],['OPE','OPERATING',3,.001,0],['OCC','OCCASIONAL',-2,0,0],['HYD','HYDROTEST',4,0,1000],['COLD','OPERATING',-1,-.0005,0]].map(([id,category,f,strain,density])=>{
  const loads={T:{x:310*f,y:-170*f,z:230*f,rx:14000*f,ry:-12000*f,rz:19000*f},V:{x:-130*f,y:110*f,z:-90*f,rx:-7000*f,ry:13000*f,rz:-15000*f}};
  return {id,category,settings:{thermalEnabled:strain!==0,caseThermalStrain:strain,fluidDensityOverrideKgM3:density,accelerationMmS2:[0,0,0],nodeOverrides:Object.fromEntries(Object.entries(loads).map(([id,loads])=>[id,{loads}]))}};
 });
 const ranges=[{id:'R1',from:'COLD',to:'OPE'},{id:'R2',from:'MECH',to:'OCC'},{id:'R3',from:'COLD',to:'HYD'}],base={modulusMPa:200000,shearModulusMPa:200000/2.6,poisson:.3,thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',accelerationMmS2:[0,0,0],densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,arcMaxAngleDeg:1,linearSolver:'sparse'};
 const report=[],failures=[],rangeReport=[],diagnostics=[];
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const out=solveCommonCases({geometry,baseSettings:{...base,staticAnalysisMethod:method},cases,ranges});
  for(const c of cases){const r=out.results.cases[c.id].frame.results;if(!r?.nodeResults){failures.push({method,caseId:c.id,missing:'nodeResults',warnings:out.results.cases[c.id].frame.warnings});continue;}const F=[0,0,0],M=[0,0,0];for(const n of [tip,valve]){const load=c.settings.nodeOverrides[n.id].loads,f=[load.x,load.y,load.z],m=cross([n.x,n.y,n.z],f);for(let i=0;i<3;i++){F[i]+=f[i];M[i]+=m[i]+[load.rx,load.ry,load.rz][i];}}
   const a=r.nodeResults.A.reaction;const comparisons=[...F,...M].map((v,i)=>({axis:axes[i],actual:a[i],expected:-v,error:a[i]+v,passed:near(a[i],-v)}));for(const q of comparisons)if(!q.passed)failures.push({method,caseId:c.id,...q});const families=new Set();for(const source of geometry.segments){const covered=r.memberResults?!!r.memberResults[source.id]:!!(r.componentResults?.[source.id]||r.elementResults?.[source.id]||r.rigidResults?.[source.id]);if(!covered)failures.push({method,caseId:c.id,source:source.id,missing:'recovery'});else families.add(source.type);}
   if(families.size!==5)failures.push({method,caseId:c.id,missing:'five families'});report.push({method,caseId:c.id,category:c.category,families:[...families],reaction:a,expected:[...F,...M].map(v=>-v),comparisons,sourceRows:geometry.segments.length,freeResidualMax:r.freeResidualMax??null,equilibrium:r.equilibriumWrench??r.diagnostics??null});
  }
  for(const range of ranges){const row=out.results.ranges[range.id];const from=report.find(x=>x.method===method&&x.caseId===range.from),to=report.find(x=>x.method===method&&x.caseId===range.to),comparisons=from&&to?to.reaction.map((v,i)=>({axis:axes[i],actual:v-from.reaction[i],expected:to.expected[i]-from.expected[i],passed:near(v-from.reaction[i],to.expected[i]-from.expected[i])})):[];const passed=!!row&&row.status!=='UNDEFINED'&&Object.keys(row.members??{}).length>0&&comparisons.length===6&&comparisons.every(x=>x.passed);rangeReport.push({method,range:range.id,status:row?.status,memberCount:Object.keys(row?.members??{}).length,comparisons,passed});if(!passed)failures.push({method,range:range.id,comparisons,rangeStatus:row?.status});}
 }
 const ope=cases.find(c=>c.id==='OPE');
 for(const arcMaxAngleDeg of [1,3,5])for(const linearSolver of ['sparse','dense'])for(const loadMode of ['combined','mechanical','thermal']){
  const settings={...ope.settings,thermalEnabled:loadMode!=='mechanical',...(loadMode==='thermal'?{nodeOverrides:Object.fromEntries([tip,valve].map(n=>[n.id,{loads:Object.fromEntries(['x','y','z','rx','ry','rz'].map(k=>[k,0]))}]))}:{} )};
  const result=solveCommonCases({geometry,baseSettings:{...base,staticAnalysisMethod:'piping-load-cases',arcMaxAngleDeg,linearSolver},cases:[{...ope,settings}]}).results.cases.OPE.frame,r=result.results;
  diagnostics.push({arcMaxAngleDeg,linearSolver,loadMode,status:result.status,reaction:r?.nodeResults?.A?.reaction??null,expected:loadMode==='thermal'?[0,0,0,0,0,0]:report.find(x=>x.caseId==='OPE')?.expected,freeResidualMax:r?.freeResidualMax??null,equilibrium:r?.equilibriumWrench??null,meshElements:Object.keys(r?.elementResults??{}).length,warnings:result.warnings});
 }
 console.log('S2_FAMILY_COMPLETE '+JSON.stringify({rows:report,ranges:rangeReport,failures,diagnostics}));
 assert.equal(report.length,12);assert.equal(failures.length,0,JSON.stringify(failures));return report;
}
