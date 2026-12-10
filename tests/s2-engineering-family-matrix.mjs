import assert from 'node:assert/strict';
import {benchmarks} from '../src/validation/staticBenchmarkReferences.js';
import {solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
const near=(a,b,t=1e-6)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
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
 const report=[];
 for(const method of ['physical-flexibility-cases','piping-load-cases']){
  const out=solveCommonCases({geometry,baseSettings:{...base,staticAnalysisMethod:method},cases,ranges});
  for(const c of cases){const r=out.results.cases[c.id].frame.results;assert.ok(r?.nodeResults,JSON.stringify(out.results.cases[c.id].frame.warnings));const F=[0,0,0],M=[0,0,0];for(const n of [tip,valve]){const load=c.settings.nodeOverrides[n.id].loads,f=[load.x,load.y,load.z],m=cross([n.x,n.y,n.z],f);for(let i=0;i<3;i++){F[i]+=f[i];M[i]+=m[i]+[load.rx,load.ry,load.rz][i];}}
   const a=r.nodeResults.A.reaction;[...F,...M].forEach((v,i)=>near(a[i],-v));const families=new Set();for(const source of geometry.segments){const covered=r.memberResults?!!r.memberResults[source.id]:!!(r.componentResults?.[source.id]||r.elementResults?.[source.id]||r.rigidResults?.[source.id]);assert.ok(covered,method+'/'+c.id+'/'+source.id);families.add(source.type);}
   assert.equal(families.size,5);report.push({method,caseId:c.id,category:c.category,families:[...families],reaction:a,expected:[...F,...M].map(v=>-v),sourceRows:geometry.segments.length});
  }
  for(const range of ranges){const row=out.results.ranges[range.id];assert.ok(row&&Object.keys(row.members??{}).length,method+'/'+range.id);assert.notEqual(row.status,'UNDEFINED');}
 }
 assert.equal(report.length,12);return report;
}
