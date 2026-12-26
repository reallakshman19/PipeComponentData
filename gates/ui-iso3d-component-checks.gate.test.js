import test from 'node:test';
import assert from 'node:assert/strict';
import {projectIsoSolveResult} from '../src/iso3d/isoResultProjection.js';

test('branch projection ranks legs independently of the frame peak',()=>{
  const result=projectIsoSolveResult({ok:true,status:'PARTIAL',solverId:'branch-screening',raw:{results:{
    frame:{results:{elementResults:{A:{nominalMaxEquivalentStressMPa:300}}}},
    legResults:[{segmentId:'A',stressMPa:41,ratio:0.3},{segmentId:'B',stressMPa:71,ratio:1.1}]
  }}});
  assert.equal(result.governingSegmentId,'B');
  assert.equal(result.maxStressMPa,71);
  assert.equal(result.maxRatio,1.1);
});
import {recoverReducer,recoverRigid} from '../src/iso3d/solvers/engine/frame/componentRecovery.js';
import {hotspotTemplate,hotspotIssue} from '../src/iso3d/solvers/engine/frame/rigidHotspots.js';
import {weldingElbowFactors,BEND_SCREEN} from '../src/iso3d/solvers/engine/props/bendFactors.js';
import {componentSuggestions} from '../src/iso3d/isoComponentSuggestions.js';
import {fieldPaths,items,templates} from '../pipetools/js/iso3d/isoEngineeringCatalog.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y);
const pressure={internalMPa:2,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'};
const load=positionMm=>({positionMm,axialN:0,bendingResultantNmm:0,torsionNmm:0});
const member={pressure,lengthMm:200,recoverySection:{taper:{start:{od:120,effectiveWall:5},end:{od:80,effectiveWall:5}}},
 sectionRecovery:{sections:[load(0),load(100),load(200)]}};
test('taper uses local pressure and radius at each station and reports the governing fiber',()=>{
 const result=recoverReducer(member,{concentric:true,normalWallMm:3,coneLengthMm:150});
 assert.equal(result.count,3);assert.equal(result.peak.positionMm,0);
 // Closed end axial = p*a²/(b²-a²). At the bore the principal differences
 // give VM = sqrt(3)*p*b²/(b²-a²).
 near(result.peak.result.governing.vonMisesMPa,Math.sqrt(3)*2*60**2/(60**2-55**2));
 near(result.membrane.hoopMPa,2*57.5/3*Math.hypot(150,20)/150);
 near(result.membrane.meridionalMPa,result.membrane.hoopMPa/2);
 assert.equal(recoverReducer(member).membrane,null);
 assert.equal(recoverReducer({...member,pressure:{...pressure,axialBasis:'UNSPECIFIED'}}).status,'UNAVAILABLE');
 assert.equal(recoverReducer(member,{coneLengthMm:210}).status,'UNAVAILABLE');
 const reversed={...member,recoverySection:{taper:{start:member.recoverySection.taper.end,end:member.recoverySection.taper.start}}};
 assert.equal(recoverReducer(reversed).peak.positionMm,200);
});
const section={diameter:100,thickness:10,meta:{rigidSection:{enabled:true,allowableMPa:1},pressure:{...pressure,internalMPa:0}}};
const wrench={startPointMm:[0,0,0],endPointMm:[0,100,0],forceAtRootN:[0,10000,0],momentAtRootNmm:[0,0,0]};
test('root recovery resolves axial, bending and torsion without adding a second transport arm',()=>{
 const axial=recoverRigid(section,wrench);
 near(axial.stressMPa,10000/(Math.PI*900));
 assert.equal(axial.status,'FAILED');
 const pureT=recoverRigid(section,{...wrench,forceAtRootN:[0,0,0],momentAtRootNmm:[0,1e5,0]});
 const Z=Math.PI*(100**4-80**4)/3200;
 near(pureT.stressMPa,Math.sqrt(3)*1e5/(2*Z));
 near(recoverRigid(section,{...wrench,momentAtRootNmm:[1e5,0,0]}).stressMPa,axial.stressMPa+1e5/Z);
 assert.equal(recoverRigid(section,{...wrench,kinematicOnly:true}),null);
 assert.equal(recoverRigid({...section,thickness:55},wrench).status,'UNAVAILABLE');
});
test('signed local hotspot coefficients must be sourced and complete, including zeros',()=>{
 const h=hotspotTemplate();
 assert.ok(hotspotIssue(h));Object.assign(h,{name:'A',source:'Test matrix',allowableMPa:10});
 assert.ok(hotspotIssue(h));
 for(const row of Object.values(h.coefficients))for(const k in row)row[k]=0;
 h.coefficients.xx.Fy=.003;h.coefficients.xx.internalMPa=-5;h.coefficients.xy.Fy=.001;
 assert.equal(hotspotIssue(h),null);
 const result=recoverRigid({...section,meta:{pressure,rigidSection:{allowableMPa:100,rigidHotspots:[h]}}},wrench);
 near(result.stressMPa,Math.sqrt(20**2+3*10**2));
 assert.equal(result.status,'FAILED');assert.equal(result.root.status,'PARTIAL');
});
test('45 degree and rigid end screen is opt-in and distinct from the 90 degree rule',()=>{
 const input={odMm:100,wallMm:5,bendRadiusMm:150,sweepRad:Math.PI/4,pressureCorrection:'NO',rigidEnds:1};
 assert.equal(weldingElbowFactors(input).factors,null);
 const f=weldingElbowFactors({...input,method:BEND_SCREEN}).factors;
 near(f.flexibilityInPlane,1.65/f.h*f.h**(1/6));
 near(f.sifInPlane,.9/f.h**(2/3)*f.h**(1/6));
 assert.equal(weldingElbowFactors({...input,method:BEND_SCREEN,sweepRad:.1}).factors,null);
 assert.equal(weldingElbowFactors({...input,method:BEND_SCREEN,pressureCorrection:'YES'}).factors,null);
});
test('arc suggestions accept uniform translation, reject distorted source and expose typed fields',()=>{
 const nodes=[{id:'A',x:0,y:100,z:0},{id:'B',x:10,y:110,z:0}];
 const segment={id:'E',type:'ELBOW',startNodeId:'A',endNodeId:'B',meta:{sourceComponentId:'c'}};
 const anchors=['EP1','CP','EP2'].map((role,i)=>({role,componentId:'c',point:{x:i?10:0,y:i===2?10:0,z:0}}));
 const doc={nodes,segments:[segment],sourceMap:{graph:{anchors}}};
 near(componentSuggestions(doc)[0].patch.arc.sweepRad,Math.PI/2);
 nodes[1].x=11;assert.deepEqual(componentSuggestions(doc),[]);
 for(const k of ['rigidSection','reducerSection','bendFactors','bendRigidCorrection']){
  assert.ok(fieldPaths.Members.includes('meta.'+k));assert.ok(templates[k]());
 }
 assert.ok(items.rigidHotspots().coefficients.zx);
});
import {waterDensity} from '../src/iso3d/isoWaterDensity.js';
import {B31J_BEND} from '../src/iso3d/solvers/engine/props/bendFactors.js';
import {fittingContext} from '../src/iso3d/solvers/engine/project/resolvedFittingProperties.js';

test('IF97 at three independent water states and no guessed phase at saturation',()=>{
 for(const [t,rho] of [[248,943.8059757437217],[356,887.4058406894964],[482,7.054176229084939]])
  near(waterDensity(t,1.601325),rho);
 assert.equal(waterDensity(212,.101325),null);
 assert.equal(waterDensity(1000,1),null);
});
test('suggestions preserve explicit empty service, manual mass and project density',()=>{
 const nodes=[{id:'a',x:0,y:0,z:0},{id:'b',x:0,y:0,z:200}];
 const meta={service:'Water',tOperate:482,internalMPa:1.5,rigid:true};
 const doc={nodes,segments:[{id:'s',type:'VALVE',diameter:100,thickness:10,startNodeId:'a',endNodeId:'b',meta}]};
 const proposal=()=>componentSuggestions(doc)[0].patch;
 near(proposal().fluidDensityKgM3,7.054176229084939);
 near(proposal().fluidVolumeMm3,Math.PI*40**2*200);
 assert.equal(componentSuggestions(doc,{fluidDensityKgM3:0})[0].patch.fluidDensityKgM3,undefined);
 meta.fluidDensityKgM3=0;meta.fluidMassKg=10;
 assert.equal(proposal().fluidDensityKgM3,undefined);
 assert.equal(proposal().fluidVolumeMm3,undefined);
});
test('welding bend uses Figure 1-5 for actual end count and rejects Note 3',()=>{
 const input={odMm:100,wallMm:5,bendRadiusMm:150,sweepRad:Math.PI/4,pressureCorrection:'NO',method:B31J_BEND};
 for(const ends of [0,1,2]){
  const f=weldingElbowFactors({...input,rigidEnds:ends}).factors;
  near(f.flexibilityInPlane,1.65/f.h*f.h**(ends/6));
  near(f.sifOutOfPlane,Math.max(1,.75/f.h**(2/3)*f.h**(ends/6)));
 }
 assert.equal(weldingElbowFactors({...input,flexibilityOption:'NOTE3_130'}).factors,null);
 const ctx=fittingContext({segments:[{type:'RIGID',startNodeId:'A',endNodeId:'B',meta:{massBasis:'Kinematic offset only'}},
  {type:'FLANGE',startNodeId:'C',endNodeId:'D'}]});
 assert.deepEqual([...ctx.rigidNodes],['C','D']);
});
test('annular neutral-axis shear alone can govern, and incomplete body data stays partial',()=>{
 const r=recoverRigid(section,{...wrench,forceAtRootN:[10000,0,0]});
 near(r.stressMPa,Math.sqrt(3)*10000*(50**2+50*40+40**2)/(3*Math.PI/4*(50**4-40**4)));
 assert.equal(r.status,'FAILED');
 const h=hotspotTemplate();
 for(const row of Object.values(h.coefficients))for(const k in row)row[k]=0;
 Object.assign(h,{name:'Test',source:'Unit load calculation',allowableMPa:50});
 h.coefficients.xx.Fy=.002;
 const spec={allowableMPa:100,rigidHotspots:[h],coverageVerified:true};
 const run=()=>recoverRigid({...section,meta:{...section.meta,rigidSection:spec}},wrench);
 assert.equal(run().status,'PARTIAL');
 spec.coverageSource='Synthetic qualification';assert.equal(run().status,'CALCULATED');
 h.allowableMPa=10;assert.equal(run().status,'FAILED');
 spec.allowableMPa=1;h.allowableMPa=50;assert.equal(run().status,'FAILED');
});

import {rigidInsulationKg,resolveMassInputs,resolveRigidFluidMass} from '../src/iso3d/solvers/engine/props/massInputBasis.js';
import {rigidWeight} from '../src/iso3d/solvers/engine/frame/rigidLinks.js';

test('rigid cavity follows case density and optional insulation uses a separate envelope',()=>{
 const meta={massKg:10,fluidDensityKgM3:700,fluidVolumeMm3:1e7,insulationMm:50,insulationDensityKgM3:100};
 const inputs=resolveMassInputs(meta);
 near(resolveRigidFluidMass(meta,inputs).kg,7);
 near(resolveRigidFluidMass(meta,resolveMassInputs(meta,{fluidDensityOverrideKgM3:1000})).kg,10);
 assert.equal(rigidInsulationKg(meta,inputs,1000),null);
 meta.insulationOdMm=300;
 near(rigidInsulationKg(meta,inputs,1000),Math.PI*(.2**2-.15**2)*100);
});
test('zero-volume kinematic offset has no fluid term including hydrotest',()=>{
 const a={x:0,y:0,z:0},b={x:0,y:0,z:10};
 const arm={id:'R',type:'RIGID',meta:{massKg:0,fluidMassKg:0,fluidVolumeMm3:0,massBasis:'Kinematic offset only'}};
 for(const config of [{},{fluidDensityOverrideKgM3:1000}]){
  const mass=rigidWeight(arm,a,b,[0,0,-9810],config);
  assert.equal(mass.totalKg,0);
  assert.equal(mass.inputIssues.some(k=>k.startsWith('FLUID_')),false);
 }
});

import {axisymmetricSolid} from '../src/iso3d/solvers/engine/frame/axisymmetricSolid.js';
import {suggestedSolid,solidIssue,localSolid,rigidLoad} from '../src/iso3d/solvers/engine/frame/localSolid.js';

test('axisymmetric Q4 against Lamé through-wall VM under internal and external pressure',()=>{
 for(const [a,b,n] of [[100,110,6],[40,60,6],[40,100,12]]){
  const profile=Array.from({length:9},(_,i)=>({z:i*10,inner:a,outer:b}));
  const B=8*a*a*b*b/(b*b-a*a);
  let error=0;
  axisymmetricSolid(profile,n,.3,10,2,0,({r},[z,rad,h,s])=>{
   const vm=Math.sqrt(((z-rad)**2+(rad-h)**2+(h-z)**2)/2+3*s*s);
   error=Math.max(error,Math.abs(vm/(Math.sqrt(3)*B/r**2)-1));
  });
  assert.ok(error<.05,String(error));
 }
});

test('constant hydrostatic pressure on tapered walls balances end tractions, and invalid meshes fail closed',()=>{
 const shape=[{z:0,inner:30,outer:40},{z:80,inner:45,outer:60}];
 axisymmetricSolid(shape,6,.29,5,5,0,(_,v)=>{
  v.slice(0,3).forEach(x=>near(x,-5));near(v[3],0);
 });
 assert.throws(()=>axisymmetricSolid([...shape].reverse(),6,.3,5,0,0,()=>{}));
 const spec=suggestedSolid({...section,type:'RIGID'});
 assert.equal(solidIssue(spec),null);
 spec.solidStations[1].fraction=0;
 assert.ok(solidIssue(spec));
 assert.equal(localSolid(spec,100,pressure,()=>({})).status,'UNAVAILABLE');
});

test('local solid axial patch, profile order, mesh convergence and existing failure retention',()=>{
 const profile=suggestedSolid({...section,type:'RIGID'});
 const r=recoverRigid({...section,meta:{...section.meta,localSolid:profile}},wrench);
 near(r.solid.fine.stressMPa,10000/(Math.PI*900));
 assert.ok(r.solid.withinFivePct);
 assert.equal(r.status,'FAILED');
 profile.solidStations[0].odMm=200;profile.solidStations[1].odMm=200;
 const wide=recoverRigid({...section,meta:{...section.meta,localSolid:profile}},wrench);
 assert.ok(wide.referenceMPa>wide.solid.stressMPa);
 assert.equal(wide.status,'FAILED');
 assert.equal(localSolid(profile,100,{...pressure,axialBasis:'OPEN_END'},()=>({})).status,'UNAVAILABLE');
});

test('rigid station transport subtracts its own point weight once after COG',()=>{
 const at=rigidLoad({...wrench,forceAtRootN:[0,0,10],momentAtRootNmm:[500,0,0],
  mass:{centerMm:[0,50,0],force:[0,0,10]}},[0,1,0],1,1);
 near(at(20).bendingResultantNmm,300);near(at(80).transverseN,0);near(at(80).bendingResultantNmm,0);
});

test('S84 taper pressure benchmark tracks independent quadratic triangles, including reversed ends',()=>{
 // 32 subdivisions per span, 16 through the wall, scikit-fem P2, 1 MPa.
 const s={type:'REDUCER',diameter:508,thickness:9.525,meta:{outletOdMm:355.6,outletWallMm:12.7,millTolerance:12.5}};
 const spec=suggestedSolid(s);
 const run=()=>localSolid(spec,558,{...pressure,internalMPa:1},()=>({axialN:0,bendingResultantNmm:0,torsionNmm:0,transverseN:0}));
 const result=run();
 assert.ok(result.withinFivePct);
 assert.ok(Math.abs(result.stressMPa/24.11982730030595-1)<.05);
 spec.solidStations.reverse().forEach(t=>t.fraction=1-t.fraction);
 assert.ok(Math.abs(run().stressMPa-result.stressMPa)<1e-5);
 spec.solidStations[3].effectiveWallMm=-1;
 assert.equal(run().status,'UNAVAILABLE');
});

import {componentChecks} from '../pipetools/js/iso3d/isoEngineeringCoverage.js';
test('solid, reference and fluid diagnostics retain separate selectable rows',()=>{
 const solid={peak:{},stressMPa:15,meshChangePct:1};
 const rigidResults={R:{sectionAssessment:{solid,stressMPa:20,allowableMPa:10,ratio:2},mass:{fluidKg:1}}};
 const rows=componentChecks({status:'DONE',raw:{raw:{results:{rigidResults}}}});
 assert.equal(rows.length,3);
 assert.equal(new Set(rows.map(row=>row.id)).size,3);
 assert.ok(rows.every(row=>row.target==='R'));
 assert.ok(rows.some(row=>row.field==='meta.localSolid'));
});

import {solidForces} from '../src/iso3d/solvers/engine/frame/harmonicSolid.js';

test('combined traction reproduces axial, pure bending and twist on a straight annulus in either plane',()=>{
 const spec=suggestedSolid({...section,type:'RIGID'});
 const A=Math.PI*900,I=Math.PI*(50**4-40**4)/4;
 const check=(my,mz)=>{
  const N=10000,T=3e5;
  const end=[N,0,0,T,my,mz];
  const result=localSolid(spec,200,{...pressure,internalMPa:0},
   ()=>({axialN:N,transverseN:0,bendingResultantNmm:Math.hypot(my,mz),torsionNmm:T}),
   {ends:[end.map(x=>-x),end]});
  const p=result.fine.uniform;
  const expected=Math.hypot(N/A+Math.hypot(my,mz)*p.radiusMm/I,Math.sqrt(3)*T*p.radiusMm/(2*I));
  assert.ok(Math.abs(p.stressMPa/expected-1)<.01);
  near(p.stressMPa,result.fine.tangential.stressMPa);
  return p.stressMPa;
 };
 assert.ok(Math.abs(check(2e5,0)-check(0,-2e5))<1e-4);
 assert.equal(solidForces(null,{...wrench,mass:{force:[0,0,1],centerMm:[2,50,0]}}),null);
});

test('S41 operating load remains over 219 MPa under both shear distributions',()=>{
 const profile=suggestedSolid({type:'REDUCER',diameter:609.6,thickness:12.7,
  meta:{millTolerance:12.5,outletOdMm:711.2,outletWallMm:15.875}});
 const forces=solidForces({
  localEndForces:[20671.79374935152,-596.4325817776407,2398.6678626104695,-18969036.52792359,
   7646560.010759323,27094418.92928664,-22141.687522359658,596.4325817776407,-2398.6678626104695,
   18969036.52792359,-9114544.742676936,-27459435.669334568],
  distributedLoad:[2.401787210797891,0,0],distributedVariation:[[.8086096921421105,.0797463373199579],[0,0],[0,0]]
 });
 const r=localSolid(profile,612,{...pressure,internalMPa:7.8},
  ()=>({axialN:-forces.ends[0][0],transverseN:0,bendingResultantNmm:0,torsionNmm:0}),forces);
 for(const [p,ref] of [[r.fine.uniform,220.6160572687],[r.fine.tangential,220.8957634415]]){
  assert.ok(p.stressMPa>219&&Math.abs(p.stressMPa/ref-1)<.05);
  assert.ok(r.stressMPa>=p.stressMPa);
 }
});

test('an initial near-limit mesh triggers refinement while retaining earlier maxima',()=>{
 const spec={...suggestedSolid({...section,type:'RIGID'}),layers:4,divisions:8};
 const end=[10000,0,0,0,0,0],N=end[0],limit=N/(900*Math.PI);
 const load=()=>({axialN:N,transverseN:0,torsionNmm:0,bendingResultantNmm:0});
 const result=localSolid(spec,100,{...pressure,internalMPa:0},load,{ends:[end.map(x=>-x),end]},limit);
 assert.equal(result.nearLimit,true);
 assert.equal(result.fine.elements,128);
 assert.ok(result.stressMPa>=Math.max(result.initial.stressMPa,result.coarse.stressMPa,result.fine.stressMPa));
});
