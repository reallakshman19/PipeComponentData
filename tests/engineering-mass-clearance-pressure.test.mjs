import test from 'node:test';
import assert from 'node:assert/strict';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {clearanceModel,minimumClearance,closestSegments} from '../src/engine/rack/clearance.js';
import {massScheduleCsv} from '../src/engine/frame/appliedMassProperties.js';
import {supportCaseRecords} from '../src/engine/frame/supportEngineering.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const node=(id,x,y=0,z=0,extra={})=>({id,x,y,z,restraint:id==='A'?'ANCHOR':'FREE',...extra});
const member=(id,a,b,extra={})=>({id,startNodeId:a,endNodeId:b,type:'PIPE',diameter:100,thickness:5,material:'Carbon Steel',...extra,meta:{modulusMPa:200000,explicitModulusOverride:true,thermalStrain:0,explicitStrainOverride:true,fluidDensityKgM3:0,densityKgM3:7850,...extra.meta}});
const settings={accelerationMmS2:[0,0,-10000],modulusMPa:200000,thermalEnabled:false,componentRows:[]};
const g={unit:'mm',nodes:[node('A',0),node('B',1000)],segments:[member('P','A','B')]};
const sum=(a,b)=>a.map((x,i)=>x+b[i]);
function integrate(f,n=10000){let s=f(0)+f(1);for(let i=1;i<n;i++)s+=(i%2?4:2)*f(i/n);return s/(3*n);}
test('E04 C1 three explicitly specified fluid states, mass, COG and support gravity agree with hand calculation',()=>{
 const cases=[['EMPTY',0],['OPE',800],['HYD',1000]].map(([id,rho])=>({id,category:id==='HYD'?'HYDROTEST':'OPERATING',settings:{fluidDensityOverrideKgM3:rho}})),r=solvePipingLoadCasesKernel({geometry:g,baseSettings:settings,cases});
 for(const c of cases){const f=r.results.cases[c.id].frame,m=f.results.massProperties,dry=Math.PI/4*(100**2-90**2)*.001*7850/1000,fluid=Math.PI/4*90**2*.001*c.settings.fluidDensityOverrideKgM3/1000,expected=dry+fluid;
 near(m.knownDryComponentKg,dry);near(m.fluidKg,fluid);near(m.knownMassKg,expected);near(m.centerMm[0],500);near(m.deltaKg,0);near(m.gravityForceN[2],-10*expected);near(f.results.nodeResults.A.reaction[2],10*expected);near(f.results.nodeResults.A.reaction[4],-500*10*expected);assert.equal(m.rows[0].count,1);}
 assert.match(massScheduleCsv(Object.fromEntries(cases.map(c=>[c.id,r.results.cases[c.id].frame.results.massProperties]))),/Developed length mm/);
});
test('E04 C2 independent tapered mass and first moment plus eccentric rigid and nodal mass',()=>{
 const L=600,geom={unit:'mm',nodes:[node('A',0),node('B',L),node('C',1000,0,0,{meta:{massKg:5}})],segments:[member('R','A','B',{type:'REDUCER',diameter:219.1,thickness:8.18,meta:{outletOdMm:114.3,outletWallMm:6.02,fluidDensityKgM3:1000}}),member('V','B','C',{type:'VALVE',meta:{rigid:true,massKg:20,fluidMassKg:2,massCenterFraction:.5,massCenterOffsetMm:[0,100,0]}})]};
 const profile=t=>{const od=219.1+(114.3-219.1)*t,wt=8.18+(6.02-8.18)*t,id=od-2*wt;return Math.PI/4*((od**2-id**2)*7850+id**2*1000)*L*1e-9;},M=integrate(profile),Mx=L*integrate(t=>t*profile(t)),f=solveSpatialFrameKernel(geom,settings),m=f.results.massProperties;
 near(m.knownMassKg,M+27);near(m.firstMomentKgMm[0],Mx+22*800+5*1000);near(m.firstMomentKgMm[1],22*100);near(m.unclassifiedKg,5);near(m.deltaKg,0);near(f.results.nodeResults.A.reaction[3],m.firstMomentKgMm[1]*10);near(f.results.nodeResults.A.reaction[4],-m.firstMomentKgMm[0]*10);
});
test('E04 C3 six physical families, subdivided owner and mesh mass do not multiply quantity',()=>{
 const geom={unit:'mm',nodes:[node('A',0),node('B',500),node('C',1000),node('D',1200,200),node('E',1200,800),node('F',1200,1000),node('G',1200,1200),node('H',1200,800,500)],segments:[member('P1','A','B',{meta:{massOwnerId:'PIPE-X',massKg:10,massScope:'OWNER'}}),member('P2','B','C',{meta:{massOwnerId:'PIPE-X',massKg:10,massScope:'OWNER'}}),member('EL','C','D',{type:'ELBOW',meta:{arc:{centerMm:[1000,200,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1}}),member('R','D','E',{type:'REDUCER',meta:{outletOdMm:80,outletWallMm:4}}),member('T','E','H',{type:'TEE',meta:{massKg:12}}),member('V','E','F',{type:'VALVE',meta:{rigid:true,massKg:20,fluidMassKg:0}}),member('FL','F','G',{type:'FLANGE',meta:{rigid:true,massKg:10,fluidMassKg:0}})]};
 for(const angle of [5,15]){const f=solveSpatialFrameKernel(geom,{...settings,arcMaxAngleDeg:angle}),m=f.results.massProperties;assert.equal(m.rows.filter(r=>r.kind==='PHYSICAL_COMPONENT').length,6);near(m.rows.find(r=>r.id==='PIPE-X').knownMassKg,10);near(m.rows.find(r=>r.id==='PIPE-X').count,1);near(m.deltaKg,0);near(f.results.nodeResults.A.reaction[2],-m.gravityForceN[2]);near(f.results.nodeResults.A.reaction[3],-m.gravityMomentOriginNmm[0]);near(f.results.nodeResults.A.reaction[4],-m.gravityMomentOriginNmm[1]);}
});
const arcG={unit:'mm',nodes:[node('A',1000),node('B',0,1000)],segments:[member('EL','A','B',{type:'ELBOW',meta:{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1}})]};
const obstacle=(x,y,z0,z1,od)=>({unit:'mm',nodes:[node('X',x,y,z0),node('Y',x,y,z1)],segments:[member('OBS','X','Y',{diameter:od,thickness:od/10})]});
test('E05 C4 physical quarter arc detects collision missed by chord; sagitta bound is conservative',()=>{
 const x=1000/Math.sqrt(2),other=clearanceModel(obstacle(x,x,-100,100,20)),a=clearanceModel(arcG,null,32),hit=minimumClearance(a,other);
 assert.equal(a.pieces.length,32);assert.ok(hit.clearanceMm<=-60&&hit.clearanceMm>=-60.31,hit.clearanceMm);const chord={...arcG,segments:[{...arcG.segments[0],meta:{...arcG.segments[0].meta,arc:undefined}}]};assert.ok(minimumClearance(clearanceModel(chord),other).clearanceMm>200);
});
test('E05 C5 local reducer radius and explicit flange envelope alter the correct station',()=>{
 const taper={...g,segments:[member('R','A','B',{type:'REDUCER',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5}})]},hit=minimumClearance(clearanceModel(taper,null,64),clearanceModel(obstacle(1000,100,-10,10,20)));
 assert.ok(hit.clearanceMm>38&&hit.clearanceMm<=40,hit.clearanceMm);
 const flange={...g,segments:[member('F','A','B',{type:'FLANGE',meta:{envelopeOdMm:300}})]};near(minimumClearance(clearanceModel(flange),clearanceModel(obstacle(500,160,-10,10,50))).clearanceMm,-15);
});
test('E05 C6 solved arc envelope follows actual displacement and child mesh',()=>{
 const f=solveSpatialFrameKernel(arcG,{...settings,arcMaxAngleDeg:5,nodeOverrides:{B:{loads:{z:-1000}}}}),cold=clearanceModel(arcG,null,16),hot=clearanceModel(arcG,f,16),coldSolved=clearanceModel(arcG,solveSpatialFrameKernel(arcG,{...settings,accelerationMmS2:[0,0,0],arcMaxAngleDeg:5}),16);
 assert.ok(hot.pieces.length>=36);near(hot.pieces.at(-1).b[2],f.results.nodeResults.B.displacement[2]);near(cold.pieces.at(-1).b[2],0);near(coldSolved.pieces.at(-1).b[2],0);assert.ok(hot.pieces.some(p=>p.a[0]>700&&p.a[1]>600));
});
test('E05 G1 indexed capsule minimum equals all-pairs signed result with substantial pruning',()=>{
 const pieces=(y,n)=>Array.from({length:n},(_,i)=>({id:'P'+i,a:[i*1000,y,0],b:[i*1000+200,y,0],radius:40,t0:0,t1:1})),a={pieces:pieces(0,128)},b={pieces:pieces(200,128)};b.pieces[77]={...b.pieces[77],a:[77000,10,0],b:[77200,10,0]};
 let exact=Infinity;for(const p of a.pieces)for(const q of b.pieces)exact=Math.min(exact,closestSegments(p.a,p.b,q.a,q.b).distanceMm-p.radius-q.radius);
 const r=minimumClearance(a,b);near(r.clearanceMm,exact);near(r.clearanceMm,-70);assert.ok(r.evaluatedPairs<r.possiblePairs/4);
});
test('E04 G2 missing rigid weight remains unknown and does not become zero dry mass',()=>{
 const geom={...g,segments:[member('V','A','B',{type:'VALVE',meta:{rigid:true,fluidMassKg:0}})]},f=solveSpatialFrameKernel(geom,settings),m=f.results.massProperties;
 assert.equal(m.complete,false);assert.equal(m.rows[0].dryKg,null);near(m.deltaKg,0);
});
const taperG={...g,segments:[member('R','A','B',{type:'REDUCER',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5}})]};
const pressureSettings={...settings,accelerationMmS2:[0,0,0],poisson:.3,taperPressureModel:'LOCAL_CYLINDER_SCREEN',pressure:{internalMPa:2,axialBasis:'CLOSED_END_EXTENSION'}};
test('E06 C7 proportional taper has exact local-cylinder free strain and retains shell limitation',()=>{
 const f=solveSpatialFrameKernel(taperG,pressureSettings),sigma=2*.81/.19,delta=1000*.4*sigma/200000;near(f.results.nodeResults.B.displacement[0],delta);near(f.results.elementResults.R.pressure.meanClosedEndAxialMPa,sigma);assert.equal(f.status,'PARTIAL');assert.ok(f.warnings.some(w=>w.includes('conical shell stresses')));
});
test('E06 C8 restrained variable-ratio taper matches independent pressure and axial flexibility quadrature',()=>{
 const geom={...taperG,nodes:taperG.nodes.map(n=>({...n,restraint:'ANCHOR'})),segments:[member('R','A','B',{type:'REDUCER',diameter:219.1,thickness:8.18,meta:{outletOdMm:114.3,outletWallMm:6.02}})]},area=t=>{const od=219.1+(114.3-219.1)*t,wt=8.18+(6.02-8.18)*t,id=od-2*wt;return {A:Math.PI/4*(od**2-id**2),sigma:2*id**2/(od**2-id**2)};},eps=.4/200000*integrate(t=>area(t).sigma),EA=200000/integrate(t=>1/area(t).A),f=solveSpatialFrameKernel(geom,pressureSettings);
 near(f.results.nodeResults.A.reaction[0],EA*eps);near(f.results.nodeResults.B.reaction[0],-EA*eps);
});
test('E06 C9 frame-owned axial pressure uses only transverse Poisson strain; factors scale once',()=>{
 for(const factor of [0,.5,1]){const f=solveSpatialFrameKernel(taperG,{...pressureSettings,caseMechanicalFactor:factor,pressure:{internalMPa:2,axialBasis:'AXIAL_INCLUDED_IN_FRAME'}});near(f.results.nodeResults.B.displacement[0],-1000*.6*(2*.81/.19)*factor/200000);}
});
test('E06 G3 closed-end extension plus explicit thrust is not silently counted twice',()=>{
 const f=solveSpatialFrameKernel(taperG,{...pressureSettings,pressureThrusts:[{nodeId:'B',forceN:[1000,0,0]}]});near(f.results.elementResults.R.pressureStrain,0);near(f.results.nodeResults.A.reaction[0],-1000);assert.ok(f.warnings.some(w=>w.includes('may duplicate thrust')));
});
test('E06 G4 opt-out and equal-section limiting case',()=>{
 const plain=solveSpatialFrameKernel(taperG,{...pressureSettings,taperPressureModel:'MECHANICAL_ONLY'});near(plain.results.nodeResults.B.displacement[0],0);
 const same={...taperG,segments:[member('R','A','B',{type:'REDUCER',meta:{outletOdMm:100,outletWallMm:5}})]},f=solveSpatialFrameKernel(same,pressureSettings),pipe=solveSpatialFrameKernel(g,pressureSettings);near(f.results.nodeResults.B.displacement[0],pipe.results.nodeResults.B.displacement[0]);
});
test('E03 G3 solved support directions cover anchor, rest, guide, line stop and spring families',()=>{
 const nodes=[node('A',0),node('R',1000,0,0,{restraint:'VERTICAL'}),node('G',2000,0,0,{restraint:'GUIDE_X'}),node('S',3000,0,0,{restraint:'STOP_X'}),node('T',4000,0,0,{meta:{springs:{z:50}}})],geometry={unit:'mm',nodes,segments:nodes.slice(1).map((n,i)=>member('P'+i,nodes[i].id,n.id))},f=solveSpatialFrameKernel(geometry,settings),rows=supportCaseRecords(geometry,{OPE:f});
 for(const [id,family] of [['A','ANCHOR'],['R','REST'],['G','GUIDE'],['S','LINE_STOP'],['T','SPRING']])assert.ok(rows.find(r=>r.nodeId===id)?.families.includes(family),id);
});

test('D29 C1 five component families, missing/invalid/explicit dimensions retain known-model gaps',()=>{
 const parallel={...g,nodes:g.nodes.map(n=>({...n,y:200}))};
 for(const family of ['VALVE','FLANGE','TEE','OLET','REDUCER'])for(const mode of ['missing','invalid','known']){
  const field=family==='REDUCER'?'outletOdMm':'envelopeOdMm',value=family==='REDUCER'?200:400;
  const geom={...g,segments:[member('F','A','B',{type:family,meta:mode==='missing'?{}:{[field]:mode==='invalid'?-1:value}})]};
  const hit=minimumClearance(clearanceModel(geom),clearanceModel(parallel));
  near(hit.clearanceMm,mode==='known'?(family==='REDUCER'?50:-50):100);
  assert.equal(hit.coverage.state,mode==='known'?'COMPLETE_FOR_MODEL':'PARTIAL');
  if(mode!=='known')assert.equal(hit.coverage.issues[0].segmentId,'F');
 }
});
test('D29 C2 known, invalid and missing arc coverage retains numeric chord screen',()=>{
 const other=clearanceModel(obstacle(1000/Math.sqrt(2),1000/Math.sqrt(2),-100,100,20));
 for(const mode of ['known','invalid','missing']){
  const geom={...arcG,segments:arcG.segments.map(s=>({...s,meta:{...s.meta,arc:mode==='known'?s.meta.arc:mode==='invalid'?{...s.meta.arc,sweepRad:1}:undefined}}))};
  const hit=minimumClearance(clearanceModel(geom),other);
  assert.equal(hit.coverage.state,mode==='known'?'COMPLETE_FOR_MODEL':'PARTIAL');assert.ok(mode==='known'?hit.clearanceMm<0:hit.clearanceMm>200);
 }
});
test('D29 G1 source envelope precedence, source immutability and legacy numeric result',()=>{
 const geom={...g,segments:[member('F','A','B',{type:'FLANGE',meta:{envelopeOdMm:300}})]},prior=JSON.stringify(geom),other=clearanceModel({...g,nodes:g.nodes.map(n=>({...n,y:200}))});
 const model=clearanceModel(geom,null,8,{F:{envelopeOdMm:400}}),hit=minimumClearance(model,other);near(hit.clearanceMm,-50);assert.equal(hit.coverage.state,'COMPLETE_FOR_MODEL');assert.equal(JSON.stringify(geom),prior);
 const archived=minimumClearance({pieces:model.pieces},other);near(archived.clearanceMm,-50);assert.equal(archived.coverage.state,'PARTIAL');
});

import {buildClearanceBasis} from '../src/engine/rack/clearanceBasis.js';
import {createClearanceIndexSession} from '../src/engine/rack/clearanceIndex.js';
import {solveCanonicalFlexibility} from '../src/engine/flexibility/canonicalProject.js';
test('D29 C1 shared resolved physical and frame envelope uses actual case insulation and exact sourced flange diameter',()=>{
 const id='FLANGE|WN|NPS4|CL150|METRIC',flange=member('F','A','B',{type:'FLANGE',meta:{catalogRowId:id,massKg:10,fluidMassKg:0,rigid:true}}),model={...g,segments:[flange]},row={id,componentType:'FLANGE',flangeOdMm:400,valueBasis:{flangeOdMm:'SOURCE_VALUE'},source:'Explicit analytical catalog fixture',sourceRow:7,datasetVersion:'analytical-input'},opts={...settings,componentRows:[row],accelerationMmS2:[0,0,0],insulationMm:20,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'},other=clearanceModel({...g,nodes:g.nodes.map(n=>({...n,y:200}))});
 for(const solve of [solveCanonicalFlexibility,solveSpatialFrameKernel]){
  const out=solve(model,opts),b=out.results.clearanceBasis.F;
  assert.equal(b.envelopeOdMm,400);assert.equal(b.insulationMm,20);assert.equal(b.source.body.sourceRow,7);
  const hit=minimumClearance(clearanceModel(model,null,8,out.results.clearanceBasis),other);
  near(hit.clearanceMm,-70);assert.equal(hit.criticalSources[0].body.catalogRowId,id);
 }
 const absent=buildClearanceBasis([flange],{componentRows:[{...row,source:null}]});assert.equal(absent.F.envelopeOdMm,null);
 const duplicate=buildClearanceBasis([flange],{componentRows:[row,row]});assert.equal(duplicate.F.envelopeOdMm,null);
 const valve={...flange,type:'VALVE'};assert.equal(buildClearanceBasis([valve],{componentRows:[row]}).F.envelopeOdMm,null);
 const explicit={...flange,meta:{...flange.meta,envelopeOdMm:300}};assert.equal(buildClearanceBasis([explicit],{componentRows:[row]}).F.envelopeOdMm,300);
});
test('D31 G1 scoped index reuse gives exact native pair parity and fresh edit result, 2/5/10 models',()=>{
 for(const n of [2,5,10]){
  const models=Array.from({length:n},(_,i)=>({pieces:Array.from({length:128},(_,j)=>({id:'S'+j,a:[j*300,i*200,0],b:[j*300+100,i*200,0],radius:50,t0:0,t1:1}))})),session=createClearanceIndexSession();
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const a=models[i],b=models[j];assert.deepEqual(minimumClearance(a,b,session),minimumClearance(a,b));}
  assert.equal(session.statistics().builds,n);assert.equal(session.statistics().hits,n*(n-1)-n);
  const edited={pieces:models[1].pieces.map(p=>({...p,a:[p.a[0],20,0],b:[p.b[0],20,0]}))};
  near(minimumClearance(models[0],edited,createClearanceIndexSession()).clearanceMm,-80);
 }
});

import {solveFlexibilityCases} from '../src/engine/flexibility/canonicalProject.js';
import {recoverPhysicalStation,physicalMotionSampler} from '../src/engine/flexibility/recovery.js';
test('D32-V actual displaced clearance: twelve method, load and insulation configurations',()=>{
 let count=0;
 const base={...settings,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',shearModulusMPa:80000,poisson:.25,fluidDensityKgM3:0,insulationMm:0};
 const parallel={...g,nodes:g.nodes.map(n=>({...n,y:180}))};
 for(const method of ['frame','physical'])for(const load of ['TIP','GRAVITY','COMBINED'])for(const insulationMm of [0,25]){
  const cfg={...base,insulationMm,accelerationMmS2:load==='TIP'?[0,0,0]:[0,0,-10000]};
  const geom={...g,nodes:g.nodes.map(n=>n.id==='B'?{...n,meta:{loads:load==='GRAVITY'?{}:{z:-1000,ry:50000}}}:n)};
  const f=method==='frame'?solveSpatialFrameKernel(geom,cfg):solveFlexibilityCases({geometry:geom,baseSettings:cfg,cases:[{id:'C',category:'OPERATING'}]}).results.cases.C.frame;
  const model=clearanceModel(geom,f,8),other=clearanceModel(parallel,null,8),hit=minimumClearance(model,other);
  assert.equal(model.coverage.state,'COMPLETE_FOR_MODEL');assert.equal(model.geometryAccuracy.state,'MODEL_INTERPOLATION_CAPSULE_BOUND');assert.equal(hit.geometryAccuracy.state,'MODEL_CAPSULE_BOUND');
  assert.ok(Number.isFinite(hit.clearanceMm));assert.ok(hit.clearanceMm<=80-insulationMm+1e-7);
  if(method==='physical'){const record=f.results.memberResults.P,sampler=physicalMotionSampler(record);assert.equal(sampler.polynomial,true);
   for(let i=0;i<=24;i++){const x=record.lengthMm*i/24,expected=recoverPhysicalStation(record,x),actual=sampler.at(x);assert.deepEqual(actual.pointMm,expected.pointMm);assert.deepEqual(actual.displacement,expected.displacement);}}
  count++;
 }
 assert.equal(count,12);
});
test('D32-V actual curved physical motion remains explicitly numerical',()=>{
 const f=solveFlexibilityCases({geometry:arcG,baseSettings:{...settings,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',shearModulusMPa:80000,poisson:.25,insulationMm:0},cases:[{id:'C',category:'OPERATING'}]}).results.cases.C.frame;
 const m=clearanceModel(arcG,f,8);assert.ok(m.pieces.length);assert.equal(m.geometryAccuracy.state,'NUMERICAL_ADAPTIVE');
});
