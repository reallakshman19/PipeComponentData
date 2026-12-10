import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCanonicalFlexibility,solveCanonicalFlexibility,solveFlexibilityCases} from '../src/engine/flexibility/canonicalProject.js';
import {createDefaultEngine} from '../src/engine/index.js';
import {SAMPLE_ORTHO_3D,SAMPLE_BRANCH_TEE} from '../pipetools/js/network3d/samples.js';
const E=200000,G=80000,D=100,t=5,L=1000,A=Math.PI*(D*D-(D-2*t)**2)/4,I=Math.PI*(D**4-(D-2*t)**4)/64;
const settings={modulusMPa:E,shearModulusMPa:G,poisson:.25,thermalEnabled:false,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0]};
const geometry=()=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:L,y:0,z:0,restraint:'FREE',meta:{loads:{z:-1000}}}],segments:[{id:'P',startNodeId:'A',endNodeId:'B',type:'PIPE',diameter:D,thickness:t,material:'Explicit',meta:{}}]});
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b)),a+' != '+b);
const usable=r=>{assert.ok(r.results?.nodeResults,r.warnings.join('; '));return r.results;};
test('canonical inputs to common solver: signed bending and deflection',()=>{const g=geometry(),r=usable(solveCanonicalFlexibility(g,settings));near(r.nodeResults.A.reaction[2],1000);near(r.nodeResults.A.reaction[4],-1e6);near(r.nodeResults.B.displacement[2],-1000*L**3/(3*E*I));assert.equal(r.physicalProject.nodes.length,2);assert.equal(r.physicalProject.members.length,1);});
test('catalog-resolved weight and unknown dry density not silently assumed',()=>{const g=geometry();g.nodes[1].meta={};g.segments[0].meta={massKg:20};let r=usable(solveCanonicalFlexibility(g,{...settings,accelerationMmS2:[0,0,-10000]}));near(r.nodeResults.A.reaction[2],200);near(r.nodeResults.A.reaction[4],-100000);near(r.totalMassKg,20);delete g.segments[0].meta.massKg;const p=solveCanonicalFlexibility(g,{...settings,densityKgM3:undefined,accelerationMmS2:[0,0,-10000]});assert.equal(p.status,'PARTIAL');assert.equal(p.results.inputRecords.P.mass.steelKg,null);near(p.results.nodeResults.A.reaction[2],0);});
test('native pressure extension with explicit closed-end ownership',()=>{const g=geometry();g.nodes[1].meta={};const r=usable(solveCanonicalFlexibility(g,{...settings,pressure:{internalMPa:2,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'}}));const sigma=2*(D-2*t)**2/(D**2-(D-2*t)**2);near(r.nodeResults.B.displacement[0],L*(1-2*.25)*sigma/E);near(r.inputRecords.P.pressure.axialMembraneMPa,sigma);assert.ok(r.memberResults.P.stations[0].pressureCombined);});
test('explicit point COG applies actual lever arm without splitting geometry',()=>{const g=geometry();g.nodes[1].meta={};g.segments[0].meta={massKg:20,massCenterFraction:.25,massCenterOffsetMm:[0,100,0]};const r=usable(solveCanonicalFlexibility(g,{...settings,accelerationMmS2:[0,0,-10000]}));near(r.nodeResults.A.reaction[2],200);near(r.nodeResults.A.reaction[4],-50000);near(r.nodeResults.A.reaction[3],20000);assert.equal(r.physicalProject.nodes.length,2);});
test('case policy and registry: sustained vs operating thermal',()=>{const g=geometry();g.nodes[1].meta={};g.nodes[1].restraint='ANCHOR';const spec={geometry:g,baseSettings:{...settings,thermalEnabled:true,thermalStrain:.001},cases:[{id:'SUS',category:'SUSTAINED'},{id:'OPE',category:'OPERATING'}]};const r=solveFlexibilityCases(spec);near(usable(r.results.cases.SUS.frame).nodeResults.A.reaction[0],0);near(usable(r.results.cases.OPE.frame).nodeResults.A.reaction[0],E*A*.001);const p=createDefaultEngine().runSolver('physical-flexibility-cases',spec);assert.equal(p.methodId,'PHYSICAL_FORCE_FLEXIBILITY_CASES');near(p.results.cases.OPE.frame.results.nodeResults.A.reaction[0],E*A*.001);});
test('actual shipped orthogonal and tee geometry execute independent method',()=>{for(const g of [SAMPLE_ORTHO_3D,SAMPLE_BRANCH_TEE]){const r=usable(solveCanonicalFlexibility(g,{...settings,thermalEnabled:true,thermalStrain:.001}));assert.equal(r.physicalProject.members.length,g.segments.length);assert.equal(r.physicalProject.nodes.length,g.nodes.length);near(r.diagnostics.relativeEquilibriumResidual,0);}});
test('catalog exact pipe section overrides stale dimensions',()=>{const g=geometry();g.segments[0].meta={catalogRowId:'PIPE|TEST',useCatalogSection:true};const p=compileCanonicalFlexibility(g,{...settings,componentRows:[{id:'PIPE|TEST',componentType:'PIPE',odMm:114.3,wallMm:6.02}]});near(p.project.members[0].section.OD,114.3);near(p.project.members[0].section.wall,6.02);});

import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
test('D30 C2 six additional independent static hand witnesses through both production methods',()=>{
 const N=1234,M=2468000,K=4000,eps=.001,q=Math.PI*(D*D-(D-2*t)**2)/4*7850*1e-8,P=3,pressureSigma=P*(D-2*t)**2/(D*D-(D-2*t)**2);
 const cases=[
  {name:'axial force',meta:{loads:{x:N}},check:r=>{near(r.A.reaction[0],-N);near(r.B.displacement[0],N*L/(E*A));}},
  {name:'cantilever transverse force',meta:{loads:{z:-N}},check:r=>{near(r.A.reaction[2],N);near(r.A.reaction[4],-N*L);near(r.B.displacement[2],-N*L**3/(3*E*I));}},
  {name:'end torsion',meta:{loads:{rx:M}},check:r=>{near(r.A.reaction[3],-M);near(r.B.rotation?.[0]??r.B.displacement[3],M*L/(G*2*I));}},
  {name:'uniform weight',meta:{},settings:{accelerationMmS2:[0,0,-10000]},check:r=>{near(r.A.reaction[2],q*L);near(r.A.reaction[4],-q*L*L/2);near(r.B.displacement[2],-q*L**4/(8*E*I));}},
  {name:'thermal spring',meta:{springs:{x:K}},settings:{thermalEnabled:true,thermalStrain:eps},check:r=>{const u=eps*L/(1+K*L/(E*A));near(r.B.displacement[0],u);near(r.A.reaction[0],K*u);near(r.B.reaction[0],-K*u);}},
  {name:'closed end pressure extension',meta:{},settings:{pressure:{internalMPa:P,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'}},check:r=>{near(r.B.displacement[0],L*(1-2*.25)*pressureSigma/E);near(r.A.reaction[0],0);}},
 ];
 for(const solve of [solveCanonicalFlexibility,solveSpatialFrameKernel])for(const c of cases){const model=geometry();model.nodes[1].meta=c.meta;const out=solve(model,{...settings,...c.settings});assert.ok(out.results?.nodeResults,c.name+': '+out.warnings.join('; '));c.check(out.results.nodeResults);}
 console.log('D30_ANALYTIC_WITNESSES 6 additional x2 methods; combine with Stage42 thermal witnesses');
});
