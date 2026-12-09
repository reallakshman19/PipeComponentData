import test from 'node:test';import assert from 'node:assert/strict';
import {resolveAuxiliaryGeometry,resolveNozzleSource,validateAuxiliaryData} from '../src/engine/project/auxiliaryData.js';
import {solveFlexibilityCases,solveCanonicalFlexibility} from '../src/engine/flexibility/canonicalProject.js';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
const item=(id,family,x)=>({id,family,source:'Analytical comparison input',locator:'Benchmark '+id,...x}),records=[
item('F','FLUID',{identity:'fluid A',temperatureF:70,pressureMPa:0,densityKgM3:1000}),
item('I','INSULATION',{identity:'layer A',thicknessMm:10,densityKgM3:100}),
item('M','COMPONENT_MASS',{componentType:'PIPE',configuration:'test spool',geometry:{odMm:100,wallMm:5,lengthMm:1000},massKg:20}),
item('S','LINEAR_SUPPORT',{identity:'spring A',axes:'GLOBAL',springs:{z:1000}}),
item('N','NOZZLE_ALLOWABLE',{equipmentIdentity:'E',connectionIdentity:'N1',interactionMethod:'max',allowables:Object.fromEntries(['F_r','F_l','F_c','M_r','M_l','M_c'].map(k=>[k,1000]))}),
item('P','PIPE_SECTION',{identity:'section A',odMm:100,wallMm:5})],data={revision:'test-1',records};
const settings={auxiliaryData:data,modulusMPa:200000,shearModulusMPa:80000,poisson:.25,thermalEnabled:false,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,-10000],pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',tOperate:70};
const geo=(refs={},meta={},nodeMeta={})=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE',meta:nodeMeta}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Explicit',meta:{componentConfiguration:'test spool',auxiliaryRefs:refs,...meta}}]});
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),a+' != '+b),resolve=(g,s=settings)=>resolveAuxiliaryGeometry(g,s),m=x=>x.geometry.segments[0].meta;
const paired=(g,s=settings)=>[solveCanonicalFlexibility(g,s),solveSpatialFrameKernel(g,s)];
const base=Math.PI*5*95*7850e-6,fluid=Math.PI*45**2*1000e-6,ins=Math.PI*10*110*100e-6;
for(const [key,id,expected] of [['fluid','F',base+fluid],['insulation','I',base+ins],['componentMass','M',20],['section','P',base]])test('E5 paired physical '+key,()=>{for(const r of paired(geo({[key]:id}))){near(r.results.totalMassKg,expected);near(r.results.nodeResults.A.reaction[2],expected*10);}});
test('E5 paired combined mass contributions independent',()=>{for(const r of paired(geo({fluid:'F',insulation:'I',componentMass:'M',section:'P'})))near(r.results.totalMassKg,20+fluid+ins);});
test('E5 paired exact support spring',()=>{const g=geo({}, {},{supportRecordId:'S',supportIdentity:'spring A',loads:{z:-1000}}),s={...settings,accelerationMmS2:[0,0,0]};const [a,b]=paired(g,s);near(a.results.nodeResults.B.displacement[2],b.results.nodeResults.B.displacement[2]);near(a.results.nodeResults.B.reaction[2],-1000*a.results.nodeResults.B.displacement[2]);assert.ok(a.results.nodeResults.B.reaction[2]>0);});
test('E5 fluid state mismatch',()=>{const r=resolve(geo({fluid:'F'}),{...settings,tOperate:100});assert.equal(m(r).fluidDensityKgM3,undefined);assert.ok(r.warnings.length);});
test('E5 fluid pressure mismatch',()=>assert.ok(resolve(geo({fluid:'F'}),{...settings,pressureMPa:2}).warnings.length));
test('E5 fluid case override precedes source',()=>assert.equal(m(resolve(geo({fluid:'F'}),{...settings,fluidDensityOverrideKgM3:0})).fluidDensityKgM3,undefined));
test('E5 explicit member fluid zero',()=>assert.equal(m(resolve(geo({fluid:'F'},{fluidDensityKgM3:0}))).fluidDensityKgM3,0));
test('E5 explicit insulation thickness mismatch',()=>{const r=resolve(geo({insulation:'I'},{insulationMm:5}));assert.equal(m(r).insulationMm,5);assert.ok(r.warnings.length);});
test('E5 explicit insulation density preserved',()=>assert.equal(m(resolve(geo({insulation:'I'},{insulationDensityKgM3:200}))).insulationDensityKgM3,200));
test('E5 explicit zero mass precedes registry',()=>assert.equal(m(resolve(geo({componentMass:'M'},{massKg:0}))).massKg,0));
test('E5 wrong component construction',()=>assert.ok(resolve(geo({componentMass:'M'},{componentConfiguration:'other'})).warnings.length));
test('E5 source mass cannot duplicate partition',()=>{const r=resolve(geo({componentMass:'M'},{massOwnerId:'owner'}));assert.equal(m(r).massKg,undefined);assert.ok(r.warnings.length);});
test('E5 mismatched support identity',()=>assert.ok(resolve(geo({}, {},{supportRecordId:'S',supportIdentity:'other'})).warnings.length));
test('E5 explicit zero spring override preserved',()=>{const r=resolve(geo({}, {},{supportRecordId:'S',supportIdentity:'spring A'}),{...settings,nodeOverrides:{B:{springs:{z:0}}}});assert.equal(r.geometry.nodes[1].meta.springs.z,undefined);});
test('E5 section conflict retained',()=>{const g=geo({section:'P'});g.segments[0].diameter=110;const r=resolve(g);assert.equal(r.geometry.segments[0].diameter,110);assert.ok(r.warnings.length);});
test('E5 missing section resolved exactly',()=>{const g=geo({section:'P'});delete g.segments[0].diameter;delete g.segments[0].thickness;assert.equal(resolve(g).geometry.segments[0].diameter,100);});
const nozzle={id:'N1',allowableRecordId:'N',equipmentIdentity:'E',connectionIdentity:'N1'};
test('E5 nozzle exact identity source',()=>{const r=resolveNozzleSource(nozzle,data);assert.equal(r.definition.allowables.F_r,1000);assert.equal(r.definition.auxiliarySource.id,'N');});
test('E5 nozzle wrong equipment',()=>assert.equal(resolveNozzleSource({...nozzle,equipmentIdentity:'other'},data).definition.allowables,undefined));
test('E5 nozzle explicit allowable precedence',()=>assert.deepEqual(resolveNozzleSource({...nozzle,allowables:{F_r:123}},data).definition.allowables,{F_r:123}));
test('E5 invalid/duplicate registry retained as warning',()=>{assert.deepEqual(validateAuxiliaryData(data),[]);const r=resolve(geo({fluid:'F'}),{...settings,auxiliaryData:{revision:'bad',records:[records[0],records[0]]}});assert.ok(r.warnings.length);assert.equal(m(r).fluidDensityKgM3,undefined);});
test('E5 wrong record family no substitution',()=>assert.ok(resolve(geo({fluid:'I'})).warnings.length));

test('E5 pressure precedence follows common member case ownership',()=>{const g=geo({fluid:'F'},{sourceMemberId:'PARENT',pressure:{internalMPa:2}});assert.equal(m(resolve(g,{...settings,pressureOverrides:{PARENT:{internalMPa:0}}})).fluidDensityKgM3,1000);});
test('E5 fixed support does not claim inactive source spring',()=>{const g=geo({}, {},{supportRecordId:'S',supportIdentity:'spring A'});g.nodes[1].restraint='ANCHOR';const r=resolve(g);assert.equal(r.geometry.nodes[1].meta.auxiliarySupport,null);assert.ok(r.warnings.length);});
test('E5 paired nozzle schedule resolves exact source and actual signed reaction',()=>{const g=geo({}, {},{loads:{x:100}}),s={...settings,accelerationMmS2:[0,0,0],nozzleDefinitions:[{...nozzle,nodeId:'A',orientation:{radial:[1,0,0],longitudinal:[0,1,0]}}]},req={geometry:g,baseSettings:s,cases:[{id:'C'}]};for(const r of [solveFlexibilityCases(req),solvePipingLoadCasesKernel(req)]){const x=r.results.equipment.rows[0];assert.equal(x.auxiliarySource.id,'N');near(x.wrench.forceN[0],100);}});

test('E7 unrelated invalid fluid does not erase exact spring or other valid data',()=>{const r=resolve(geo({fluid:'F'}, {},{supportRecordId:'S',supportIdentity:'spring A'}),{...settings,auxiliaryData:{revision:'mixed',records:[{...records[0],densityKgM3:-1},records[3]]}});assert.equal(m(r).fluidDensityKgM3,undefined);assert.equal(r.geometry.nodes[1].meta.springs.z,1000);assert.ok(r.warnings.some(w=>w.includes('Invalid or duplicate')));});
test('E7 all copies of ambiguous identity excluded; unrelated source survives',()=>{const r=resolve(geo({fluid:'F'}, {},{supportRecordId:'S',supportIdentity:'spring A'}),{...settings,auxiliaryData:{revision:'duplicate',records:[records[0],{...records[0],densityKgM3:900},records[3]]}});assert.equal(m(r).fluidDensityKgM3,undefined);assert.equal(r.geometry.nodes[1].meta.springs.z,1000);});
