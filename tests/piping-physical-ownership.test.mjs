import test from 'node:test';
import assert from 'node:assert/strict';
import {graphToCanonicalGeometry} from '../src/engine/adapters/graphToCanonical.js';
import {prepareComponentMesh} from '../src/engine/frame/componentMesh.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {resolvePressureThrusts} from '../src/engine/frame/pressureThrust.js';
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const settings={thermalEnabled:false,modulusMPa:200000,shearModulusMPa:80000,accelerationMmS2:[0,0,-10000],densityKgM3:7850};
const fixture=(type='REDUCER',meta={})=>({unit:'mm',components:[{id:'C',type,normalized:{material:'Carbon Steel'},derived:{dimensions:{odMm:100,wallMm:5,smallEndOdMm:50,smallEndWallMm:10}},meta}],anchors:[{id:'A',point:[0,0,0],restraint:'ANCHOR'},{id:'B',point:[1000,0,0]}],ports:[],segments:[{id:'S',componentId:'C',startAnchorId:'A',endAnchorId:'B'}],supports:[]});
const support=(id,stationMm,extra={})=>({id,hostCandidates:[{segmentId:'S',stationMm}],...extra});
const reducerMass=11.919726126495274,firstMoment=5805.728673680887;
test('PS-A reducer volume and first moment across 1, 2, 4 subdivisions and dense/sparse',()=>{
 for(const n of [1,2,4]){
  const f=fixture();f.supports=Array.from({length:n-1},(_,i)=>support('Q'+i,1000*(i+1)/n));
  const before=JSON.stringify(f),g=graphToCanonicalGeometry(f);assert.equal(JSON.stringify(f),before);assert.equal(g.segments.length,n);
  for(let i=0;i<n;i++){near(g.segments[i].diameter,100-50*i/n);near(g.segments[i].meta.outletOdMm,100-50*(i+1)/n);near(g.segments[i].thickness,5+5*i/n);}
  for(const linearSolver of ['dense','sparse']){
   const r=solveSpatialFrameKernel(g,{...settings,linearSolver});
   near(r.results.totalMassKg,reducerMass);near(r.results.nodeResults.A.reaction[2],10*reducerMass);near(r.results.nodeResults.A.reaction[4],-10*firstMoment);assert.ok(r.results.globalEquilibrium.every(x=>Math.abs(x)<1e-5));
  }
 }
});
test('PS-A parallel supports: analytic displacement and signed owner reactions independent of input order',()=>{
 const f=fixture('PIPE',{massKg:0});f.supports=[support('K1',1000,{springs:{z:100}}),support('K2',1000,{springs:{z:200}})];f.anchors[1].meta={loads:{z:-1000}};
 const answer=[];for(const supports of [f.supports,[...f.supports].reverse()]){
  const g=graphToCanonicalGeometry({...f,supports});assert.equal(g.nodes.find(n=>n.id==='B').meta.springs.z,300);
  const r=solveSpatialFrameKernel(g,{...settings,accelerationMmS2:[0,0,0]});
  const d=r.results.nodeResults.B.displacement[2],k=3*200000*Math.PI/64*(100**4-90**4)/1000**3;
  near(d,-1000/(k+300));const w=r.results.boundaryOwnerReactions.B;near(w.owners.find(o=>o.id==='K1').reaction[2],-100*d);near(w.owners.find(o=>o.id==='K2').reaction[2],-200*d);near(w.unallocatedReaction[2],0);answer.push(d);
 }near(answer[0],answer[1]);
});
test('PS-A exact catalog mass is not duplicated by computational split; zero retained',()=>{
 const f=fixture('VALVE',{catalogRowId:'VALVE|GATE|SYNTHETIC'}),rows=[{id:'VALVE|GATE|SYNTHETIC',componentType:'VALVE',weights:{weightKg:{value:20,basis:'SOURCE_VALUE'}},source:'synthetic exact catalog input'}];
 for(const n of [1,2,4]){
  f.supports=Array.from({length:n-1},(_,i)=>support('Q'+i,1000*(i+1)/n));
  const g=graphToCanonicalGeometry(f),p=prepareComponentMesh(g,{componentRows:rows});
  near(p.geometry.segments.reduce((a,s)=>a+s.meta.massKg,0),20);assert.ok(p.geometry.segments.every(s=>s.meta.massBasis==='SOURCE_VALUE'&&s.meta.massSource===rows[0].source));
  const r=solveSpatialFrameKernel(g,{...settings,componentRows:rows});near(r.results.totalMassKg,20);near(r.results.nodeResults.A.reaction[2],200);near(r.results.nodeResults.A.reaction[4],-100000);
 }
 f.components[0].meta.massKg=0;const p=prepareComponentMesh(graphToCanonicalGeometry(f),{componentRows:rows});assert.ok(p.geometry.segments.every(s=>s.meta.massKg===0));
});
test('PS-A connected mismatch preserves native coordinates; explicit tolerance and immutability',()=>{
 const f=fixture('PIPE');f.components.push({...f.components[0],id:'D'});f.anchors.push({id:'X',point:[1400,0,0]},{id:'Y',point:[2000,0,0]});f.segments.push({id:'S2',componentId:'D',startAnchorId:'X',endAnchorId:'Y'});f.ports=[{id:'p',anchorId:'B',connectsTo:'q'},{id:'q',anchorId:'X',connectsTo:'p'}];
 const before=JSON.stringify(f),g=graphToCanonicalGeometry(f);assert.equal(g.nodes.length,4);assert.equal(g.nodes.find(n=>n.id==='X').x,1400);assert.equal(g.adapterMapping.unresolvedConnections[0].gapMm,400);assert.equal(JSON.stringify(f),before);
 f.anchors.find(n=>n.id==='X').point[0]=1000.5;assert.equal(graphToCanonicalGeometry(f,{connectionToleranceMm:1}).nodes.length,3);assert.equal(graphToCanonicalGeometry(f,{connectionToleranceMm:0}).nodes.length,4);
});
test('PS-A original pressure port and computational alias have one owner',()=>{
 const f=fixture();f.supports=[support('Q',500)];const g=graphToCanonicalGeometry(f),p=prepareComponentMesh(g,settings),index=new Map(g.nodes.map((n,i)=>[n.id,i]));
 const v=resolvePressureThrusts({pressureMPa:2,pressureSurfaces:[{id:'p',kind:'CLOSED_END',segmentId:'S',end:'END'},{id:'duplicate',kind:'CLOSED_END',segmentId:'S:part:2',end:'END'}]},index,3,p.pressureGeometry);
 near(v.loads.get('B')[0],2*Math.PI*30**2/4);assert.equal(v.records.length,1);assert.ok(v.warnings.some(x=>x.includes('duplicate omitted')));
});

test('PS-A tapered load interpolation: displacement and stress agree with independent virtual work on 3 meshes',()=>{
 const L=1000,E=200000,scale=-10*7850e-9*Math.PI/4,coef=[1900,800,-1100].map(v=>v*scale);
 const od=t=>100-50*t,id=t=>90-60*t,I=t=>Math.PI/64*(od(t)**4-id(t)**4);
 const M=t=>L*L*coef.reduce((s,v,j)=>s+v*((1-t**(j+2))/(j+2)-t*(1-t**(j+1))/(j+1)),0);
 const simpson=(f,N=20000)=>{let s=f(0)+f(1);for(let j=1;j<N;j++)s+=(j%2?4:2)*f(j/N);return s/(3*N);};
 const d=L*L*simpson(t=>(1-t)*M(t)/(E*I(t))),rot=-L*simpson(t=>M(t)/(E*I(t))),stress=Math.max(...Array.from({length:20001},(_,j)=>Math.abs(M(j/20000))*od(j/20000)/(2*I(j/20000))));
 for(const n of [1,2,4]){
  const f=fixture();f.supports=Array.from({length:n-1},(_,i)=>support('Q'+i,L*(i+1)/n));
  const g=graphToCanonicalGeometry(f);
  for(const linearSolver of ['dense','sparse']){
   const r=solveSpatialFrameKernel(g,{...settings,linearSolver,taperRecoverySamples:256}),u=r.results.nodeResults.B.displacement;
   near(u[2],d,1e-7);near(u[4],rot,1e-7);near(Math.max(...Object.values(r.results.elementResults).map(m=>m.nominalMaxEquivalentStressMPa)),stress,1e-5);
  }
 }
});

import {solveGeneralContact} from '../src/engine/frame/generalContact.js';
import {createReusableFrameSolver} from '../src/engine/frame/reusableFactor.js';
import {sparseMatrix,addSparse} from '../src/engine/frame/sparseLdl.js';
import {canonicalImportedArc} from '../src/engine/adapters/importedArcGeometry.js';
const contactFixture=(rhs,useSparse,contacts,extra={})=>{
 const dense=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>i===j?100*(i+1):0)),sparse=sparseMatrix(6);
 dense.forEach((row,i)=>addSparse(sparse,i,i,row[i]));
 return {K:useSparse?sparse:dense,rhs,mechanical:rhs,fixed:new Map(),spring:Array(6).fill(0),nodes:[{id:'N',x:0,y:0,z:0}],settings:{contacts,...extra},useSparse};
};
test('PS-A Main reconciliation: opposite ideal stops preserve gaps and reaction owner',()=>{
 const contacts=[{id:'L',nodeId:'N',axis:'z',sign:1,gapMm:1},{id:'U',nodeId:'N',axis:'z',sign:-1,gapMm:2}];
 for(const useSparse of [false,true])for(const [F,u,R] of [[-900,-1,600],[1200,2,-600],[150,.5,0]]){
  const p=contactFixture([0,0,F,0,0,0],useSparse,contacts),r=solveGeneralContact(p);near(r.u[2],u);near(r.reactions[2],R);assert.ok(r.contact.converged);assert.ok(r.contact.records.every(c=>c.clearanceMm>=-1e-7&&c.normalReactionN>=-1e-6));
  const reversed=solveGeneralContact({...p,settings:{contacts:[...contacts].reverse()}});near(reversed.u[2],u);near(reversed.reactions[2],R);
 }
});
test('PS-A Main reconciliation: compliant contacts use physical stiffness and signed reactions',()=>{
 const contacts=[{id:'A',nodeId:'N',normalAxis:'z',normalStiffnessNPerMm:100},{id:'B',nodeId:'N',normalAxis:'z',normalStiffnessNPerMm:200}];
 for(const useSparse of [false,true]){
  const r=solveGeneralContact(contactFixture([0,0,-600,0,0,0],useSparse,contacts));near(r.u[2],-1);near(r.reactions[2],300);near(r.contact.records[0].normalReactionN,100);near(r.contact.records[1].normalReactionN,200);assert.ok(r.contact.converged);
 }
});
test('PS-A Main reconciliation: explicit contact load path reaches signed full-load state',()=>{
 const contacts=[{id:'F',nodeId:'N',axis:'z',frictionCoefficient:.2}];
 for(const useSparse of [false,true]){
  const r=solveGeneralContact(contactFixture([500,0,-1000,0,0,0],useSparse,contacts,{contactLoadPath:'MECHANICAL_THEN_THERMAL',contactLoadSteps:4}));
  near(r.u[0],3);near(r.reactions[0],-200);near(r.reactions[2],1000);assert.ok(r.contact.converged);assert.equal(r.contact.history.acceptedSteps,8);
 }
});
test('PS-A Main reconciliation: factor reused for changed loads, invalidated for changed spring',()=>{
 for(const useSparse of [false,true]){
  const p=contactFixture([1,2,3,4,5,6],useSparse,[]),engine=createReusableFrameSolver(p.K,{sparse:useSparse,cacheSize:2}),first=engine.solve(p.rhs,new Map([[0,0]]),p.spring),second=engine.solve(p.rhs.map(v=>v*2),new Map([[0,1]]),p.spring);
  near(second.u[1],2*first.u[1]);assert.equal(second.statistics.factorizations,1);assert.equal(second.statistics.reusedFactorizations,1);
  const changed=[...p.spring];changed[1]=200;const third=engine.solve(p.rhs,new Map([[0,0]]),changed);near(third.u[1],2/400);assert.equal(third.statistics.factorizations,2);
 }
});
test('PS-A Main reconciliation: tangent-intersection elbow exact directed arc; inconsistent radius rejected',()=>{
 const a=canonicalImportedArc([150,0,0],[0,150,0],{intersection:[150,150,0],radius:150});near(a.sweepRad,Math.PI/2);near(a.centerMm[0],0);near(a.centerMm[1],0);
 assert.equal(canonicalImportedArc([150,0,0],[0,150,0],{intersection:[150,150,0],radius:200}),null);
});

test('PS-A-R2: exact end arms and eccentric dry COG preserve signed wrench in six families',()=>{
 const S={...settings,fluidDensityKgM3:0,insulationMm:0};
 for(const type of ['PIPE','FLANGE','VALVE','TEE','OLET','REDUCER'])for(const linearSolver of ['dense','sparse']){
  const f=fixture(type,{massKg:20,massCenterFraction:.25,massCenterOffsetMm:[0,50,0],rigidEndOffsetsMm:[100,200]}),g=graphToCanonicalGeometry(f),before=JSON.stringify(g),r=solveSpatialFrameKernel(g,{...S,linearSolver});
  near(r.results.totalMassKg,20);const R=r.results.nodeResults.A.reaction;near(R[2],200);near(R[3],10000);near(R[4],-50000);near(r.results.componentResults.S.massKg,20);near(r.results.componentMesh.S.flexibleLengthMm,700);assert.ok(r.results.globalEquilibrium.every(x=>Math.abs(x)<1e-5));assert.equal(JSON.stringify(g),before);
 }
});
test('PS-A-R2: exact rigid end arms change elastic length, not physical port or thermal ownership',()=>{
 const g=graphToCanonicalGeometry(fixture('PIPE',{massKg:0,rigidEndOffsetsMm:[100,200]})),E=200000,I=Math.PI/64*(100**4-90**4),F=1000,a=100,b=200,Lc=700;
 for(const linearSolver of ['dense','sparse']){
  const r=solveSpatialFrameKernel(g,{...settings,linearSolver,accelerationMmS2:[0,0,0],nodeOverrides:{B:{loads:{z:-F}}}});
  near(r.results.nodeResults.B.displacement[2],-F*(Lc**3/3+b*Lc**2+b*b*Lc)/(E*I));near(r.results.nodeResults.A.reaction[4],-F*(a+Lc+b));
  const hot=solveSpatialFrameKernel(g,{...settings,linearSolver,thermalEnabled:true,thermalStrain:.001,accelerationMmS2:[0,0,0]});near(hot.results.nodeResults.B.displacement[0],.7);
 }
});
test('PS-A-R2: explicit component COG does not duplicate at support subdivisions',()=>{
 for(const count of [1,2,4]){
  const f=fixture('VALVE',{massKg:20,massCenterFraction:.25,massCenterOffsetMm:[0,50,0]});f.supports=Array.from({length:count-1},(_,i)=>support('Q'+i,1000*(i+1)/count));
  const g=graphToCanonicalGeometry(f),r=solveSpatialFrameKernel(g,settings);near(r.results.totalMassKg,20);near(r.results.nodeResults.A.reaction[3],10000);near(r.results.nodeResults.A.reaction[4],-50000);
 }
});
test('PS-A-R2: arc COG is physical station, invariant to mesh angle',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:150,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:150,z:0}],segments:[{id:'S',type:'ELBOW',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel',meta:{massKg:20,massCenterFraction:.3,arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2}}}]};
 for(const arcMaxAngleDeg of [30,15,5]){
  const r=solveSpatialFrameKernel(g,{...settings,arcMaxAngleDeg}),x=150*Math.cos(.3*Math.PI/2),y=150*Math.sin(.3*Math.PI/2),R=r.results.nodeResults.A.reaction;near(r.results.totalMassKg,20);near(R[2],200);near(R[3],200*y);near(R[4],-200*(x-150));near(r.results.componentResults.S.massKg,20);
 }
});

test('PS-A-R2 optional COG/arm inputs do not discard an otherwise solvable model',()=>{
 const g=graphToCanonicalGeometry(fixture('PIPE',{massKg:20,massCenterFraction:2,rigidEndOffsetsMm:[600,500]})),before=JSON.stringify(g),r=solveSpatialFrameKernel(g,settings);
 assert.equal(r.status,'PARTIAL');near(r.results.totalMassKg,20);near(r.results.nodeResults.A.reaction[2],200);near(r.results.nodeResults.A.reaction[4],-100000);
 assert.ok(r.warnings.some(w=>w.includes('explicit COG omitted')));assert.ok(r.warnings.some(w=>w.includes('original elastic length retained')));assert.equal(JSON.stringify(g),before);
});

import {editRoute,routeEditPatch} from '../pipetools/js/network3d/geometryEditor.js';
import {applyNetworkComponents} from '../pipetools/js/network3d/analysisInputs.js';
import {resolveOwnedMasses} from '../src/engine/frame/componentMassOwnership.js';
import {resolveComponentMass} from '../src/engine/props/componentMass.js';
import {capturePortableProject,openPortableProject,reconcilePortablePatch,portableExport} from '../pipetools/js/network3d/portableProject.js';
test('PS-C1 physical owner edit changes one source dry total and detaches stale ownership after geometry edit',()=>{
 const f=fixture('VALVE',{massKg:20});f.supports=[support('Q',500)];const g=graphToCanonicalGeometry(f),before=JSON.stringify(g),nodes=new Map(g.nodes.map(n=>[n.id,n])),[a,b]=g.segments;
 const mass=x=>[...resolveOwnedMasses(x.segments,nodes).byMember.values()].reduce((v,r)=>v+(r.mass.massKg??0),0);
 near(mass(g),20);near(mass(applyNetworkComponents(g,{componentOverrides:{[b.id]:{massKg:30}}})),30);near(mass(applyNetworkComponents(g,{componentOverrides:{[b.id]:{massKg:0}}})),0);
 const conflict=applyNetworkComponents(g,{componentOverrides:{[a.id]:{massKg:25},[b.id]:{massKg:30}}});assert.ok(resolveOwnedMasses(conflict.segments,nodes).incomplete);near(mass(conflict),20);
 const removed=editRoute(g,{kind:'removeMember',id:a.id});assert.equal(removed.segments.length,1);assert.equal(removed.segments[0].meta.massOwnerSpec,undefined);assert.equal(resolveComponentMass(removed.segments[0]).basis,'UNAVAILABLE');
 const patch=routeEditPatch({editableGeometry:g,componentOverrides:{[a.id]:{massKg:30}}},{kind:'removeMember',id:b.id});assert.equal(patch.componentOverrides[a.id].massKg,undefined);assert.equal(JSON.stringify(g),before);
});
test('PS-C1 portable project preserves actual geometry, explicit zero and case definitions through revision',()=>{
 const g=graphToCanonicalGeometry(fixture('PIPE')),spec={cases:[{id:'SUS',settings:{pressureMPa:0}}],ranges:[]},p=capturePortableProject({id:'P1',geometry:g,n3:{solverId:'piping-load-cases'},settings:{thermalEnabled:false,pressureMPa:0},caseSpec:spec,rows:[],linked:true});
 const n=openPortableProject(JSON.stringify(p));assert.deepEqual(n.editableGeometry,JSON.parse(JSON.stringify(g)));assert.deepEqual(n.projectCaseSpec,spec);assert.equal(n.frameSettings.pressureMPa,0);assert.equal(n.frameSettings.thermalEnabled,false);
 const revised=reconcilePortablePatch(n,{editableGeometry:editRoute(n.editableGeometry,{kind:'moveNode',id:n.editableGeometry.nodes[0].id,value:{x:10}})});assert.equal(revised.portableProject.revision,1);assert.equal(portableExport(revised).geometry.nodes[0].x,10);assert.equal(reconcilePortablePatch(revised,{selectedComponentId:'S'}).portableProject.revision,1);
});

import {resolveMaterialProperties} from '../src/engine/props/materialProps.js';
import {resolveCatalogPipe,parseNps} from '../src/engine/props/catalogBridge.js';
test('PS-C1-R repository table rows and exact catalog identity preserve missing cells and overrides',()=>{
 const p=resolveMaterialProperties('36% Ni steel (Invar)',200,70,{rangePolicy:'unavailable'});near(p.E_psi,21.5e6);assert.equal(p.modulusBasis,'REPOSITORY_TABLE_SCREENING');assert.equal(resolveMaterialProperties('36% Ni steel (Invar)',1500,70,{rangePolicy:'endpoint'}).E_psi,null);assert.equal(resolveMaterialProperties('Alloy 400 N04400',-400,70,{}).E_psi,null);near(resolveMaterialProperties('36% Ni steel (Invar)',200,70,{modulusPsi:22e6,expansionInPer100ft:0}).thermalStrain,0);
 assert.equal(parseNps('1½'),1.5);assert.equal(resolveCatalogPipe(1.5,'40',{pipeRows:[{nps:1.5,schedule:'40',odMm:48.3,wallMm:3.68},{nps:1.5,schedule:'40',odMm:48.3,wallMm:null}]}).missing,true);
});
test('PS-C1-R explicit branch host and exact branch catalog connected without duplicate',()=>{
 const graph={unit:'mm',components:[{id:'T',type:'TEE',normalized:{material:'Carbon Steel',branchNps:'1½',branchSchedule:'40'},derived:{dimensions:{odMm:100,wallMm:5}},anchorIds:['A','B','CP']}],anchors:[{id:'A',point:[0,0,0],restraint:'ANCHOR'},{id:'B',point:[1000,0,0]},{id:'CP',role:'CP',point:[400,0,0]},{id:'P',point:[500,200,0]}],segments:[{id:'RUN',componentId:'T',type:'TEE_MAIN_RUN',startAnchorId:'A',endAnchorId:'B'},{id:'BR-EXPLICIT',componentId:'T',startAnchorId:'CP',endAnchorId:'P'}],ports:[{id:'BR',componentId:'T',anchorId:'P',role:'BRANCH_OUT'}]};
 const result=graphToCanonicalGeometry(graph,{assets:{pipeRows:[{id:'PIPE|B',nps:1.5,schedule:'40',odMm:48.3,wallMm:3.68}]},componentOverrides:{T:{odMm:120,wallMm:6,material:'TEST'}}});const branch=result.segments.find(s=>s.id==='BR-EXPLICIT');near(branch.diameter,48.3);near(branch.thickness,3.68);assert.equal(result.segments.filter(s=>s.endNodeId==='P').length,1);assert.equal(result.segments.filter(s=>!s.meta.branch&&[s.startNodeId,s.endNodeId].includes(branch.startNodeId)).length,2);
});

import {appendExplicitRigidLinks} from '../src/engine/frame/rigidLinks.js';
import {fromFrameMemberEnd} from '../src/engine/equipment/memberEndWrench.js';
test('PS-C1-R explicit zero-mass rigid connector transfers eccentric load with exact constraints',()=>{
 const g=graphToCanonicalGeometry(fixture('PIPE',{massKg:0}));g.nodes.push({id:'C',x:1200,y:0,z:0});g.rigidLinks=[{id:'L',masterNodeId:'B',slaveNodeId:'C'}];
 for(const linearSolver of ['dense','sparse']){const r=solveSpatialFrameKernel(g,{...settings,accelerationMmS2:[0,0,0],linearSolver,nodeOverrides:{C:{loads:{z:-1000}}}});near(r.results.nodeResults.A.reaction[2],1000);near(r.results.nodeResults.A.reaction[4],-1200000);near(r.results.totalMassKg,0);assert.equal(r.results.rigidResults.L.kinematicOnly,true);near(r.results.rigidResults.L.momentAtRootNmm[1],200000);const w=fromFrameMemberEnd(r,g,'S','START');near(w.forceN[2],-1000);near(w.momentNmm[1],1200000);}
});

// Owner totals are physical inputs, not independent loads on computational children.
function irOwnerFixture(n,metaFor){
 const nodes=Array.from({length:n+1},(_,i)=>({id:'IR'+i,x:1000*i/n,y:0,z:0,restraint:i===0?'ANCHOR':'FREE'}));
 const segments=Array.from({length:n},(_,i)=>({id:'IR-S'+i,startNodeId:nodes[i].id,endNodeId:nodes[i+1].id,type:'VALVE',diameter:100,thickness:5,material:'Carbon Steel',meta:{massOwnerId:'IR-V',...metaFor(i)}}));
 return {unit:'mm',nodes,segments};
}
test('IR D1 C1 copied legacy physical total stays 40 kg across 1/2/4/8/16 subdivisions',()=>{
 for(const n of [1,2,4,8,16]){
  const g=irOwnerFixture(n,()=>({massKg:40})),before=JSON.stringify(g),r=solveSpatialFrameKernel(g,settings);
  near(r.results.totalMassKg,40);near(r.results.nodeResults.IR0.reaction[2],400);near(r.results.nodeResults.IR0.reaction[4],-200000);
  if(n>1){assert.equal(r.status,'PARTIAL');assert.ok(r.warnings.some(w=>w.includes('unscoped mass')));}
  assert.equal(JSON.stringify(g),before);
 }
});
test('IR D1 C2 equal explicitly child-scoped masses are distinct loads, not deduplicated',()=>{
 const g=irOwnerFixture(2,()=>({massScope:'CHILD',massKg:40})),r=solveSpatialFrameKernel(g,settings);
 near(r.results.totalMassKg,80);near(r.results.nodeResults.IR0.reaction[2],800);
});
test('IR D1 C3 conflicting unscoped values do not replace authoritative owner specification',()=>{
 const g=irOwnerFixture(2,i=>({massOwnerSpec:{massKg:40},massKg:i?50:30})),r=solveSpatialFrameKernel(g,settings);
 near(r.results.totalMassKg,40);assert.equal(r.status,'PARTIAL');
 assert.ok(r.warnings.some(w=>w.includes('conflicting mass totals')));
});
test('IR D1 G1 order and JSON roundtrip preserve owner weight and signed moment',()=>{
 const g=irOwnerFixture(4,()=>({massKg:40,massScope:'OWNER'}));
 for(const linearSolver of ['dense','sparse']){
  const x=JSON.parse(JSON.stringify(g));x.segments.reverse();const r=solveSpatialFrameKernel(x,{...settings,linearSolver});
  near(r.results.totalMassKg,40);near(r.results.nodeResults.IR0.reaction[4],-200000);
 }
});
test('IR D1 G2 explicit zero owner total remains zero rather than geometric weight',()=>{
 const g=irOwnerFixture(4,()=>({massKg:0,massScope:'OWNER'})),r=solveSpatialFrameKernel(g,settings);
 near(r.results.totalMassKg,0);near(r.results.nodeResults.IR0.reaction[2],0);
});

// Independent pressure and junction statics. Explicit benchmark inputs, no source catalog claims.
test('IR D2 C1 closed-end pressure thrust and transverse Poisson strain do not duplicate axial load',()=>{
 const g=irOwnerFixture(1,()=>({massKg:0}));g.segments[0].type='PIPE';
 const P=2,E=200000,nu=.3,A=Math.PI/4*(100**2-90**2),Ab=Math.PI/4*90**2,F=P*Ab,sigma=F/A;
 const r=solveSpatialFrameKernel(g,{...settings,accelerationMmS2:[0,0,0],poisson:nu,pressure:{internalMPa:P,axialBasis:'AXIAL_INCLUDED_IN_FRAME'},pressureMPa:P,pressureSurfaces:[{id:'cap',kind:'CLOSED_END',segmentId:'IR-S0',end:'END'}]});
 near(r.results.nodeResults.IR0.reaction[0],-F);near(r.results.nodeResults.IR1.displacement[0],1000*sigma*(1-2*nu)/E);near(r.results.elementResults['IR-S0'].pressure.stress.closedEndAxialMPa,sigma);
});
test('IR D2 C2 duplicate pressure ports counted once with warning',()=>{
 const g=irOwnerFixture(1,()=>({massKg:0}));g.segments[0].type='PIPE';
 const surfaces=['first','second'].map(id=>({id,kind:'CLOSED_END',segmentId:'IR-S0',end:'END'})),r=solveSpatialFrameKernel(g,{...settings,accelerationMmS2:[0,0,0],pressureMPa:2,pressureSurfaces:surfaces});
 near(r.results.nodeResults.IR0.reaction[0],-2*Math.PI/4*90**2);assert.equal(r.status,'PARTIAL');assert.ok(r.warnings.some(w=>w.includes('duplicate omitted')));
});
test('IR D2 C3 flexible junction axial extension, signed wrench and energy',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'J1',x:500,y:0,z:0},{id:'J2',x:500,y:0,z:0},{id:'B',x:1000,y:0,z:0,meta:{loads:{x:1000}}}],segments:[['s1','A','J1'],['s2','J2','B']].map(([id,startNodeId,endNodeId])=>({id,startNodeId,endNodeId,type:'PIPE',diameter:100,thickness:5,material:'Carbon Steel',meta:{massKg:0}})),junctions:[{id:'J',startNodeId:'J1',endNodeId:'J2',axis:[1,0,0],stiffness:[5000,5000,5000,1e8,1e8,1e8],source:'Explicit analytical benchmark input'}]};
 const A=Math.PI/4*(100**2-90**2),expected=1000*1000/(200000*A)+.2;
 for(const linearSolver of ['dense','sparse']){const r=solveSpatialFrameKernel(g,{...settings,linearSolver,accelerationMmS2:[0,0,0]});near(r.results.nodeResults.B.displacement[0],expected);near(r.results.nodeResults.A.reaction[0],-1000);near(r.results.junctionResults.J.relativeLocalDof[0],.2);near(r.results.junctionResults.J.localWrench[0],1000);near(r.results.junctionResults.J.energyNmm,100);}
});
test('IR D2 G1 pressure load-factor zero and doubled pressure scale signed load without changing geometry',()=>{
 const g=irOwnerFixture(1,()=>({massKg:0}));g.segments[0].type='PIPE';const before=JSON.stringify(g);
 for(const P of [0,2,4]){const r=solveSpatialFrameKernel(g,{...settings,accelerationMmS2:[0,0,0],pressureMPa:P,pressureSurfaces:[{id:'cap',kind:'CLOSED_END',segmentId:'IR-S0',end:'END'}]});near(r.results.nodeResults.IR0.reaction[0],-P*Math.PI/4*90**2);}
 assert.equal(JSON.stringify(g),before);
});
test('IR D2 G2 pressure on tapered section retains mechanical result with explicit partial warning',()=>{
 const g=irOwnerFixture(1,()=>({massKg:0,outletOdMm:50,outletWallMm:4}));g.segments[0].type='REDUCER';
 const r=solveSpatialFrameKernel(g,{...settings,pressure:{internalMPa:2,axialBasis:'CLOSED_END_EXTENSION'}});assert.equal(r.status,'PARTIAL');assert.ok(r.warnings.some(w=>w.includes('tapered reducer unavailable')));
});

test('IR D1 actual Network owner edit and child edit remain separate',()=>{
 const f=fixture('VALVE',{massKg:40});f.supports=[support('Q',500)];const g=graphToCanonicalGeometry(f),[a,b]=g.segments,before=JSON.stringify(g);
 const x=applyNetworkComponents(g,{componentOverrides:{[a.id]:{massScope:'OWNER',massKg:60},[b.id]:{massScope:'CHILD',massKg:5}}}),r=solveSpatialFrameKernel(x,settings);
 near(r.results.totalMassKg,35);near(r.results.nodeResults.A.reaction[2],350);near(r.results.nodeResults.A.reaction[4],-112500);assert.equal(JSON.stringify(g),before);
});
test('IR D1 dry child override does not duplicate rigid parent fluid',()=>{
 const f=fixture('VALVE',{massKg:40,rigid:true,fluidMassKg:10,massCenterFraction:.5});f.supports=[support('Q',500)];const g=graphToCanonicalGeometry(f),[a,b]=g.segments;
 const x=applyNetworkComponents(g,{componentOverrides:{[b.id]:{massScope:'CHILD',massKg:20}}}),r=solveSpatialFrameKernel(x,settings);
 near(r.results.totalMassKg,50);near(r.results.nodeResults.A.reaction[2],500);
});
