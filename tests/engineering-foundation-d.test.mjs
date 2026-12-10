import test from 'node:test';
import assert from 'node:assert/strict';
import {graphToCanonicalGeometry} from '../src/engine/adapters/graphToCanonical.js';
import {classifyGeometryApplicability} from '../src/validation/qualificationRouter.js';
import {fromCsv,resolveConnectivity} from '../src/index.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
test('AdapterGraph reciprocal port topology and interior support station survive projection',()=>{
 const g=resolveConnectivity(fromCsv('id,type,subtype,x1,y1,z1,x2,y2,z2,x,y,z\nP1,PIPE,,0,0,0,500,0,0,,,\nP2,PIPE,,500,0,0,1000,0,0,,,\nS1,SUPPORT,GUIDE,,,,,,,250,10,0\n'),{supportToleranceMm:20});
 g.supports[0].restraint={z:true};g.anchors.find(a=>a.id==='P1:EP1').restraint='ANCHOR';
 const c=graphToCanonicalGeometry(g,{odMm:100,wallMm:5,material:'Carbon Steel'});
 assert.equal(c.errors.length,0);assert.equal(c.segments.length,3);assert.equal(c.nodes.length,4);
 assert.equal(c.adapterMapping.anchorAliases['P1:EP2'],c.adapterMapping.anchorAliases['P2:EP1']);
 const s=c.nodes.find(n=>n.id===c.adapterMapping.supportNodes[g.supports[0].id]);near(s.x,250);assert.equal(s.meta.sketcherSupport.restraint.z,true);
 const r=solveSpatialFrameKernel(c,{accelerationMmS2:[0,0,0],thermalStrain:0,nodeOverrides:{'P2:EP2':{loads:{z:-1000}}}});
 near(r.results.globalEquilibrium[2],0,1e-5);assert.ok(r.results.nodeResults[s.id].reaction[2]>0);
});
test('unconnected coincident terminals remain distinct, missing section remains unavailable',()=>{
 const g=fromCsv('id,type,x1,y1,z1,x2,y2,z2\nP1,PIPE,0,0,0,500,0,0\nP2,PIPE,500,0,0,1000,0,0\n');
 const c=graphToCanonicalGeometry(g);assert.equal(c.nodes.length,4);assert.equal(c.segments[0].diameter,undefined);assert.ok(c.warnings.length);
});
test('planarity does not depend on global Cartesian orientation',()=>{
 const g={nodes:[{id:'A',x:0,y:0,z:0},{id:'B',x:1,y:1,z:0},{id:'C',x:1,y:2,z:1}],segments:[{startNodeId:'A',endNodeId:'B'},{startNodeId:'B',endNodeId:'C'}]};
 assert.equal(classifyGeometryApplicability(g).isPlanar,true);
 assert.equal(classifyGeometryApplicability({...g,nodes:[...g.nodes,{id:'D',x:1,y:2,z:3}]}).isPlanar,false);
});

import {closestSegments,displacedMemberPoint,rackEnvelopeWidth,clearanceModel,minimumClearance} from '../src/engine/rack/clearance.js';
test('true segment clearance rejects bounding-box false collision',()=>{
 const h=closestSegments([0,0,0],[100,100,0],[0,100,10],[40,60,10]);
 near(h.distanceMm,Math.sqrt(300));near(h.s,.5);near(h.t,1);
 const c=closestSegments([0,0,0],[100,0,0],[50,-50,20],[50,50,20]);near(c.distanceMm,20);near(c.s,.5);near(c.t,.5);
});
test('operating clearance includes beam deflection and flange width respects rack centre',()=>{
 const a={id:'A',x:0,y:0,z:0},b={id:'B',x:1000,y:0,z:0};
 const p=displacedMemberPoint(a,b,[0,0,0,0,0,0],[0,0,0,0,0,0],.5,{EI:1e10,distributedLoad:[0,0,-1]});
 near(Math.abs(p[2]),1000**4/(384*1e10));
 const w=rackEnvelopeWidth([{id:'P',tier:1,x_mm:502.35,odMm:406.4,insulationThk:0,flangeOdMmResolved:650}],{gussetGap_mm:0});
 near(w.requiredCenteredWidthMm,1654.7);
});

import {resolvePressureThrusts} from '../src/engine/frame/pressureThrust.js';
test('closed ends create physically balanced axial pressure forces without duplicate ports',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'}]};
 const pressureSurfaces=[{id:'L',kind:'CLOSED_END',segmentId:'P',end:'START'},{id:'R',kind:'CLOSED_END',segmentId:'P',end:'END'}];
 const P=2,F=P*Math.PI*90**2/4,A=Math.PI*(100**2-90**2)/4;
 const s={pressureMPa:P,pressureSurfaces,thermalStrain:0,modulusMPa:200000,accelerationMmS2:[0,0,0]};
 const r=solveSpatialFrameKernel(g,s);
 near(r.results.nodeResults.B.displacement[0],F*1000/(200000*A));
 near(r.results.nodeResults.A.reaction[0],0,1e-5);
 near(r.results.elementResults.P.sectionRecovery.governing.axialN,F);
 const q=resolvePressureThrusts({...s,pressureSurfaces:[...pressureSurfaces,{...pressureSurfaces[1],id:'DUP'}]},new Map([['A',0],['B',1]]),3,g);
 near(q.loads.get('B')[0],F);assert.equal(q.records.length,2);assert.equal(q.warnings.length,1);
});
test('pressure control volume reducer resultant is area difference',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0},{id:'B',x:1000,y:0,z:0}],segments:[{id:'R',type:'REDUCER',startNodeId:'A',endNodeId:'B',diameter:200,thickness:10,meta:{outletOdMm:100,outletWallMm:5}}]};
 const q=resolvePressureThrusts({pressureMPa:2,pressureSurfaces:[{id:'CV',kind:'CONTROL_VOLUME_WALL',nodeId:'A',ports:[{segmentId:'R',end:'START'},{segmentId:'R',end:'END'}]}]},new Map([['A',0],['B',1]]),3,g);
 near(q.loads.get('A')[0],2*Math.PI*(180**2-90**2)/4);
 near(q.moments.get('A')[1],0);
});

test('arbitrary contact normal and exact dependent rigid support agree with equilibrium',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'}]};
 const n=[0,1/Math.SQRT2,1/Math.SQRT2],settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0,contacts:[{nodeId:'B',normal:n,frictionCoefficient:.2}],nodeOverrides:{B:{loads:{x:500,y:-1000*n[1],z:-1000*n[2]}}}};
 for(const linearSolver of ['dense','sparse']){
  const r=solveSpatialFrameKernel(g,{...settings,linearSolver}),c=r.results.contact.records[0];near(c.normalReactionN,1000);near(c.frictionGlobalN[0],-200);near(c.clearanceMm,0);assert.ok(r.results.contact.converged);
  for(const v of r.results.globalEquilibrium)near(v,0,1e-5);
 }
 const rigid={...g,nodes:[...g.nodes,{id:'C',x:2000,y:0,z:0}],segments:[...g.segments,{id:'R',type:'RIGID',startNodeId:'B',endNodeId:'C',meta:{massKg:0,massCenterFraction:.5}}]};
 const r=solveSpatialFrameKernel(rigid,{accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0,nodeOverrides:{C:{restraint:{z:true},loads:{z:-1000}}}});
 near(r.results.nodeResults.C.displacement[2],0);near(r.results.nodeResults.C.reaction[2],1000);near(r.results.nodeResults.A.reaction[2],0);
});
test('multi-point equality and dependent spring preserve physical reactions',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'}]};
 const r=solveSpatialFrameKernel(g,{accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0,constraints:[{id:'oblique',terms:[{nodeId:'B',dof:'y',coefficient:1},{nodeId:'B',dof:'z',coefficient:1}],value:0}],nodeOverrides:{B:{loads:{y:-500,z:-500}}}});
 near(r.results.nodeResults.B.reaction[1],500);near(r.results.nodeResults.B.reaction[2],500);near(r.results.nodeResults.B.displacement[1]+r.results.nodeResults.B.displacement[2],0);
});

import {localStiffness3d,axesTransform3d} from '../src/engine/frame/stiffness3d.js';
import {recoverMemberSections} from '../src/engine/frame/memberRecovery.js';
test('directional bend compliance and stress factor use local plane axes',()=>{
 const L=1000,EI=1e10,k=localStiffness3d(L,1e8,EI,1e10,null,{EIz:EI/2,EIy:EI/4});
 near(k[1][1],12*(EI/2)/L**3);near(k[2][2],12*(EI/4)/L**3);
 const axis=axesTransform3d([1,1,0],[0,0,1]);near(axis.R[2][2],1);
 const f=Array(12).fill(0);f[4]=-1000;f[5]=-2000;
 const q=recoverMemberSections({lengthMm:L,endForces:f,distributedLoad:[0,0,0],section:{A:100,Z:100},bendingFactors:{y:3,z:2}});
 near(q.governingIntensified.intensifiedBendingNmm,5000);near(q.governing.nominalEquivalentStressMPa,Math.sqrt(5)*10);near(q.governingIntensified.intensifiedEquivalentStressMPa,50);
});
test('directional factor orientation is invariant under spatial rotation',()=>{
 const a={unit:'mm',nodes:[{id:'A',x:1000,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:1000,z:0}],segments:[{id:'E',type:'ELBOW',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel',meta:{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2},bendFactors:{flexibilityInPlane:2,flexibilityOutOfPlane:4,sifInPlane:1.5,sifOutOfPlane:2,source:'explicit benchmark factors'}}}]};
 const settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0,arcMaxAngleDeg:5,nodeOverrides:{B:{loads:{x:1000}}}};
 const base=solveSpatialFrameKernel(a,settings);
 const rot=p=>[p[2],p[0],p[1]],b={...a,nodes:a.nodes.map(n=>{const [x,y,z]=rot([n.x,n.y,n.z]);return {...n,x,y,z};}),segments:a.segments.map(s=>({...s,meta:{...s.meta,arc:{...s.meta.arc,normal:rot(s.meta.arc.normal)}}}))};
 const rotated=solveSpatialFrameKernel(b,{...settings,nodeOverrides:{B:{loads:{y:1000}}}});
 near(base.results.componentResults.E.nominalMaxEquivalentStressMPa,rotated.results.componentResults.E.nominalMaxEquivalentStressMPa);
 near(base.results.nodeResults.B.displacement[0],rotated.results.nodeResults.B.displacement[1]);
});

import {networkCaseSpec,networkFrameSettings,renderNetworkInputs} from '../pipetools/js/network3d/analysisInputs.js';
import {updateBoundaryField} from '../pipetools/js/network3d/boundaryInputs.js';
test('native boundary editor preserves zero values, explicit free DOF and case overrides',()=>{
 const g={nodes:[{id:'A',restraint:'ANCHOR'},{id:'B'}],segments:[{id:'P'}]},n={cases:[{id:'OPE',category:'OPERATING'}],contacts:[{nodeId:'B',axis:'CUSTOM',nx:0,ny:1,nz:1}],pressureSurfaces:[{id:'END1',kind:'CLOSED_END',segmentId:'P',end:'END'}],framePressureMPa:2};
 Object.assign(n,updateBoundaryField(n,'A','BASE','restraint','z',false));
 Object.assign(n,updateBoundaryField(n,'B','OPE','loads','x',0));
 const p=networkCaseSpec(n,g);assert.equal(p.baseSettings.nodeOverrides.A.restraint.z,false);assert.equal(p.cases[0].settings.nodeOverrides.B.loads.x,0);
 assert.deepEqual(p.baseSettings.contacts[0].normal,[0,1,1]);assert.equal(p.baseSettings.pressureSurfaces[0].end,'END');
 assert.ok(renderNetworkInputs(n,g).includes('Closed-end pressure boundaries'));
});

test('IR: nominal stress independent of supplied directional factors',()=>{const f=Array(12).fill(0);f[0]=-500;f[3]=-1000;f[4]=-1000;f[5]=-2000;const input={lengthMm:1000,endForces:f,distributedLoad:[0,0,0],section:{A:100,Z:100}};const a=recoverMemberSections(input),b=recoverMemberSections({...input,bendingFactors:{y:3,z:2}});near(a.governing.nominalEquivalentStressMPa,b.governing.nominalEquivalentStressMPa);near(b.governing.nominalEquivalentStressMPa,Math.hypot(5+Math.sqrt(500),Math.sqrt(3)*5));near(b.governingIntensified.intensifiedEquivalentStressMPa,Math.hypot(55,Math.sqrt(3)*5));});

import {pressureActionOwnership} from '../src/engine/frame/pressureActionOwnership.js';
import {physicalRange} from '../src/engine/flexibility/physicalRange.js';
import {physicalPath} from '../src/engine/flexibility/physicalMember.js';
import {memberRecord} from '../src/engine/flexibility/recovery.js';
import {searchSectionPeak} from '../src/engine/flexibility/sectionPeak.js';
import {jsonChunks} from '../pipetools/js/network3d/resultSerialization.js';

test('S2 C1: complete pressure circuit rather than one anchored terminal',()=>{
 const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'}]};
 const p={internalMPa:2,axialBasis:'CLOSED_END_EXTENSION'},l={id:'L',kind:'CLOSED_END',segmentId:'P',end:'START'},r={id:'R',kind:'CLOSED_END',segmentId:'P',end:'END'};
 const ownership=surfaces=>pressureActionOwnership(g,resolvePressureThrusts({pressureMPa:2,pressureSurfaces:surfaces},new Map([['A',0],['B',1]]),3,g).records,{pressure:p}).P;
 assert.equal(ownership([l]).basis,'AMBIGUOUS_CONNECTED_PRESSURE_ACTION');
 assert.equal(ownership([r]).completeTerminalPair,false);
 assert.equal(ownership([r]).basis,'VERIFIED_STRAIGHT_TERMINAL_ACTION');assert.equal(ownership([r]).loadPath,'FREE_CAP_TO_OPPOSITE_RESTRAINT');
 const capped={...g,nodes:g.nodes.map(n=>({...n,restraint:'ANCHOR'}))};const records=resolvePressureThrusts({pressureMPa:2,pressureSurfaces:[r]},new Map([['A',0],['B',1]]),3,capped).records;assert.equal(pressureActionOwnership(capped,records,{pressure:p}).P.basis,'AMBIGUOUS_CONNECTED_PRESSURE_ACTION');
 const loaded={pressureMPa:2,pressure:p,pressureSurfaces:[r],modulusMPa:200000,shearModulusMPa:80000,poisson:.3,thermalEnabled:false,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0]};const frame=solveSpatialFrameKernel(g,loaded),F=2*Math.PI*90**2/4,A=Math.PI*(100**2-90**2)/4;near(frame.results.nodeResults.A.reaction[0],-F);near(frame.results.nodeResults.B.displacement[0],1000*.4*F/(200000*A));
 assert.equal(ownership([l,r]).basis,'VERIFIED_STRAIGHT_TERMINAL_ACTION');
 assert.deepEqual(ownership([l,r]).terminalNodeIds,['A','B']);
});
test('S2 C2: continuous signed range peak between recovered stations',()=>{
 const a=[0,0,0],b=[1000,0,0],section={E:200000,G:80000,OD:100,wall:5},start={displacement:[0,0,0],rotation:[0,0,0]};
 const record=(q,w)=>{const m={id:'P',section,q};return memberRecord({m,a,b,path:physicalPath(m,a,b,1e-8),q,points:[],strain:0},w,start,1e-8);};
 const cold=record([0,0,0],[0,0,0,0,0,0]),hot=record([0,1,0],[0,300,0,0,0,-100000]);
 const cases={C:{frame:{status:'CALCULATED',results:{nodeResults:{},memberResults:{P:cold}}}},H:{frame:{status:'CALCULATED',results:{nodeResults:{},memberResults:{P:hot}}}}};
 const calc=(from,to)=>physicalRange({id:'EXP',from,to},cases).members.P;
 const x=calc('C','H'),reverse=calc('H','C'),Z=Math.PI*(100**4-90**4)/(32*100);
 near(x.governing.stationMm,300,1e-5);near(x.stressMPa,145000/Z);
 near(x.governing.momentNmm[2],-145000);near(reverse.governing.momentNmm[2],145000);near(reverse.stressMPa,x.stressMPa);
 assert.equal(x.rangeSearch.certifiedBound,false);assert.ok(x.stations.some(p=>p.stationMm===x.governing.stationMm));
});
test('S2 C3: incremental JSON applies toJSON once and native omission rules',()=>{
 let calls=0;const x={a:[,undefined,-0,NaN,Infinity,'α😀',{toJSON(){return undefined;}}],b:undefined,c:{toJSON(){calls++;return undefined;}},d:{toJSON(key){return key;}}};
 const expected=JSON.stringify(x);calls=0;assert.equal([...jsonChunks(x,4)].join(''),expected);assert.equal(calls,1);
 assert.equal([...jsonChunks({toJSON(){return undefined;}})].length,0);
});
test('S2 G1: discontinuous range retains left and right physical cuts',()=>{
 const q=searchSectionPeak({lengthMm:1000,cuts:[400],evaluate:(s,side)=>({stationMm:s,side,stressMPa:s<400||s===400&&side==='LEFT'?s/40:2})});
 near(q.peak.stationMm,400);assert.equal(q.peak.side,'LEFT');near(q.peak.stressMPa,10);
});
test('S2 G2: repeated immutable JSON record preserves fields; true cycle rejects',()=>{
 const part=Object.freeze({v:[-0,NaN,'α']});const x={left:part,right:part};assert.equal([...jsonChunks(x,3)].join(''),JSON.stringify(x));
 const cycle={};cycle.self=cycle;assert.throws(()=>[...jsonChunks(cycle)],/Circular/);
});

import {compactCalculationChunks,readCompactCalculation} from '../pipetools/js/network3d/compactCalculation.js';
import {calculationRecord} from '../src/engine/frame/calculationRecord.js';
test('S2-C compact real solved record is lossless, shared, and truncated input cannot reopen',async()=>{
 const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'}]},frame=solveSpatialFrameKernel(geometry,{modulusMPa:200000,thermalEnabled:false,accelerationMmS2:[0,0,0],nodeOverrides:{B:{loads:{x:-1500}}}});
 const record=calculationRecord({workspace:'NETWORK_3D',sourceId:'P',selectedCaseId:'NEG',geometry,result:{frame},outputs:{frame,edge:{unicode:'α😀',values:[,undefined,-0,NaN],['__proto__']:{safe:true}}}}),chunks=[...compactCalculationChunks(record,128)],lines=chunks.join('').trimEnd().split('\n'),opened=await readCompactCalculation(lines);
 assert.equal(JSON.stringify(opened),JSON.stringify(record));assert.equal(opened.result.frame,opened.outputs.frame);near(opened.result.frame.results.nodeResults.A.reaction[0],1500);assert.equal(Object.getPrototypeOf(opened.outputs.edge),Object.prototype);assert.equal(opened.outputs.edge.__proto__.safe,true);
 await assert.rejects(readCompactCalculation(lines.slice(0,-1)),/Incomplete/);await assert.rejects(readCompactCalculation([lines[0],JSON.stringify(['A',0,[[9]]]),lines.at(-1)]),/reference/);
});

import {compatibleThermalLift} from '../src/engine/frame/compatibleThermalLift.js';
test('S2-A C4 exact free thermal eigenstrain lift preserves signed mechanical forces and full thermal displacement on fine-mesh branched tree',()=>{
 const nodes=[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0},{id:'C',x:1200,y:200,z:0},{id:'D',x:1200,y:1200,z:0},{id:'E',x:1400,y:1200,z:0}],base={diameter:114.3,thickness:6.02,material:'Carbon Steel',meta:{modulusMPa:200000,shearModulusMPa:80000,poisson:.3,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,explicitStrainOverride:true,thermalStrain:.001}};
 const geometry={unit:'mm',nodes,segments:[{...base,id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B'},{...base,id:'EL',type:'ELBOW',startNodeId:'B',endNodeId:'C',meta:{...base.meta,arc:{centerMm:[1000,200,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1}},{...base,id:'Q',type:'PIPE',startNodeId:'C',endNodeId:'D'},{...base,id:'V',type:'VALVE',startNodeId:'D',endNodeId:'E',meta:{...base.meta,rigid:true,massKg:12,fluidMassKg:0,massCenterFraction:.5}}]};
 const settings={thermalEnabled:true,accelerationMmS2:[0,0,0],arcMaxAngleDeg:1,linearSolver:'sparse',nodeOverrides:{E:{loads:{x:500,y:-100,z:-50}}}},cold=solveSpatialFrameKernel(geometry,{...settings,thermalEnabled:false}),hot=solveSpatialFrameKernel(geometry,settings),free=solveSpatialFrameKernel(geometry,{...settings,nodeOverrides:{}});
 assert.equal(hot.results.thermalRecoveryBasis,'COMPATIBLE_FOREST_EIGENSTRAIN_LIFT');assert.deepEqual(hot.results.nodeResults.A.reaction,cold.results.nodeResults.A.reaction);
 for(const id of Object.keys(cold.results.elementResults))assert.deepEqual(hot.results.elementResults[id].localEndForces,cold.results.elementResults[id].localEndForces);
 const h=hot.results.nodeResults.E.displacement,c=cold.results.nodeResults.E.displacement;near(h[0]-c[0],1.2);near(h[1]-c[1],1.2);near(h[2]-c[2],0);near(free.results.nodeResults.E.displacement[0],1.2);near(free.results.nodeResults.E.displacement[1],1.2);assert.ok(free.results.nodeResults.A.reaction.every(x=>Math.abs(x)<1e-9));near(free.results.strainEnergyNmm,0);
 const restrained={...geometry,nodes:nodes.map(n=>n.id==='E'?{...n,restraint:'ANCHOR'}:n)},q=solveSpatialFrameKernel(restrained,{...settings,nodeOverrides:{}});assert.equal(q.results.thermalRecoveryBasis,undefined);assert.ok(Math.hypot(...q.results.nodeResults.A.reaction.slice(0,3))>1);
});
test('S2-A G3 compatible lift admits only proven one-root trees, including reversed orientation and independent components',()=>{
 const nodes=[{id:'A',x:0,y:0,z:0},{id:'B',x:1000,y:0,z:0},{id:'C',x:1000,y:1000,z:0},{id:'D',x:0,y:100,z:0},{id:'E',x:0,y:600,z:0}],edge=(a,b,thermalStrain)=>({ix:[6*a,0,0,0,0,0,6*b],thermalStrain}),els=[edge(1,0,.001),edge(3,4,-.002)],rigids=[{startNodeId:'B',endNodeId:'C'}],fixed=new Map([0,1,2,3,4,5,18,19,20,21,22,23].map(k=>[k,0])),spring=Array(30).fill(0),settings={},input={nodes,els,rigids,fixed,spring,settings};
 const u=compatibleThermalLift(input);assert.deepEqual(u.slice(6,9),[1,0,0]);assert.deepEqual(u.slice(12,15),[1,0,0]);assert.deepEqual(u.slice(24,27),[0,-1,0]);assert.equal(compatibleThermalLift({...input,fixed:new Map([...fixed,[6,0]])}),null);assert.equal(compatibleThermalLift({...input,spring:spring.map((v,i)=>i===7?1:v)}),null);assert.equal(compatibleThermalLift({...input,els:[...els,edge(0,2,.001)]}),null);assert.equal(compatibleThermalLift({...input,settings:{contacts:[{id:'stop',nodeId:'B',axis:'x',sign:1}]}}),null);
});

import {solveCommonCases as solveStage40Cases} from '../src/engine/flexibility/staticDispatch.js';
import {benchmarks as stage40Benchmarks} from '../src/validation/staticBenchmarkReferences.js';
import {compactFileLines} from '../pipetools/js/network3d/compactCalculation.js';
test('Stage40 C1 physical immutable sharing preserves full engineering data, source aliases and signed ranges',()=>{
 const geometry=structuredClone(stage40Benchmarks.find(x=>x.id==='B6').geometry),cases=[{id:'A',settings:{nodeOverrides:{T:{loads:{z:1000}}}}},{id:'B',settings:{nodeOverrides:{T:{loads:{z:-2000}}}}},{id:'C',settings:{nodeOverrides:{T:{loads:{z:1000}}}}}],ranges=[{id:'R',from:'A',to:'B'}],base={staticAnalysisMethod:'physical-flexibility-cases',accelerationMmS2:[0,0,0],thermalEnabled:false,pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME'};
 const shared=solveStage40Cases({geometry,cases,ranges,baseSettings:{...base,caseResultSharing:true}}),separate=solveStage40Cases({geometry,cases,ranges,baseSettings:{...base,caseResultSharing:false}}),a=shared.results.cases.A,b=shared.results.cases.B;
 for(const id of ['A','B','C']){const q=shared.results.cases[id],v=separate.results.cases[id];assert.deepEqual(q.frame,v.frame);assert.deepEqual(q.members,v.members);assert.deepEqual(q.stateScreens,v.stateScreens);assert.equal(q.frame.results.inputRecords.P,q.frame.results.memberResults.P.input);assert.equal(q.frame.results.codeAssessments,q.members);}
 assert.deepEqual(shared.results.ranges,separate.results.ranges);assert.equal(a.frame.results.inputRecords.P,b.frame.results.inputRecords.P);assert.equal(a.frame.results.memberResults.P.recovery.member,b.frame.results.memberResults.P.recovery.member);assert.ok(Object.isFrozen(a.frame.results.inputRecords.P));assert.notEqual(a.frame.results.nodeResults.A.reaction[2],b.frame.results.nodeResults.A.reaction[2]);assert.notEqual(separate.results.cases.A.frame.results.inputRecords.P,separate.results.cases.B.frame.results.inputRecords.P);
});
test('Stage40 C2 nonzero hydrostatic pressure and gravity: hand-calculated reactions, pressure strain and mass',()=>{
 const L=2000,OD=114.3,t=6.02,ID=OD-2*t,area=Math.PI*(OD**2-ID**2)/4,bore=Math.PI*ID**2/4,E=200000,nu=.3,gravity=9806.65,density=7850;
 const geometry=structuredClone(stage40Benchmarks.find(x=>x.id==='B1').geometry);geometry.segments[0].meta.modulusMPa=E;geometry.segments[0].meta.poisson=nu;
 const cases=[['DRY','SUSTAINED',0,0,gravity],['WATER','SUSTAINED',0,1000,gravity],['HYD','HYDROTEST',3,1000,gravity],['REV','OCCASIONAL',3,1000,-gravity],['CAP','OPERATING',3,0,0],['ZERO','OPERATING',0,0,0]],report=[];
 for(const method of ['physical-flexibility-cases','piping-load-cases'])for(const [id,category,p,rho,g] of cases){const geom=structuredClone(geometry);geom.segments[0].meta.fluidDensityKgM3=rho;
  const settings={staticAnalysisMethod:method,thermalEnabled:false,accelerationMmS2:[0,0,-g],poisson:nu,pressureMPa:p,pressure:{internalMPa:p,externalMPa:0,axialBasis:'AXIAL_INCLUDED_IN_FRAME'},pressureSurfaces:p?[{id:'cap',kind:'CLOSED_END',segmentId:'P',end:'END'}]:[]};
  const q=solveStage40Cases({geometry:geom,baseSettings:settings,cases:[{id,category,settingsBasis:'RESOLVED',settings}]}).results.cases[id].frame.results;
  const mass=L*(area*density+bore*rho)/1e9,W=mass*g/1000,F=p*bore,expected=[-F,0,W,0,-W*L/2,0],actual=q.nodeResults.A.reaction;
  expected.forEach((v,i)=>near(actual[i],v,1e-6));near(q.totalMassKg,mass,1e-6);near(q.nodeResults.B.displacement[0],F*(1-2*nu)*L/(area*E),1e-6);report.push({method,state:id,mass,expected,actual,ux:q.nodeResults.B.displacement[0]});
 }
 console.log('STAGE40_PRESSURE_GRAVITY '+JSON.stringify(report));assert.equal(report.length,12);
});
test('Stage40 G1 actual Blob stream preserves UTF8 and supports cancellation',async()=>{
 const record={schema:'piping-calculation-record/v1',payload:Array.from({length:2000},(_,i)=>({id:i,value:'α😀'+i}))},content=[...compactCalculationChunks(record,71)].join(''),file=new Blob([content],{type:'application/octet-stream'}),progress=[];
 assert.deepEqual(await readCompactCalculation(compactFileLines(file,{onProgress:x=>progress.push(x.bytes)})),record);assert.equal(progress.at(-1),file.size);
 const controller=new AbortController();await assert.rejects(readCompactCalculation(compactFileLines(file,{signal:controller.signal,onProgress:()=>controller.abort()})),{name:'AbortError'});
});
