import test from 'node:test';
import assert from 'node:assert/strict';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
import {validateJunctionStiffness} from '../src/engine/frame/junctionMechanics.js';
const near=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const pipe={id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel'};
const g={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0}],segments:[pipe]};
const settings={accelerationMmS2:[0,0,0],modulusMPa:200000,thermalStrain:0};
test('six DOF junction adds exact series compliance and recovers signed hotspot stress',()=>{
 const k=10000,P=1000,A=Math.PI*(100**2-90**2)/4;
 const model={...g,nodes:[...g.nodes,{id:'C',x:1000,y:0,z:0}],junctions:[{id:'J',startNodeId:'B',endNodeId:'C',axis:[1,0,0],stiffness:[k,k,k,1e8,1e8,1e8],source:'analytic benchmark',hotspots:[{id:'H',stressCoefficients:[.02,0,0,0,0,0]}]}]};
 for(const linearSolver of ['dense','sparse']){
 const r=solveSpatialFrameKernel(model,{...settings,linearSolver,nodeOverrides:{C:{loads:{x:P}}}}),j=r.results.junctionResults.J;
 near(r.results.nodeResults.C.displacement[0],P*1000/(200000*A)+P/k);near(j.relativeLocalDof[0],P/k);near(j.localWrench[0],P);near(j.peakAbsoluteHotspotMPa,20);near(j.energyNmm,P*P/(2*k));near(r.results.nodeResults.A.reaction[0],-P);
 }
});
test('coupled stiffness rejects nonsymmetric and indefinite inputs',()=>{
 const a=Array.from({length:6},(_,i)=>Array.from({length:6},(_,j)=>i===j?1:0));a[0][1]=2;assert.throws(()=>validateJunctionStiffness(a),/symmetric/);a[1][0]=2;assert.throws(()=>validateJunctionStiffness(a),/semidefinite/);
});

import {solveContactHistoryKernel} from '../src/engine/frame/contactHistory.js';
test('load reversal retains sliding reference and accumulates friction dissipation',()=>{
 const A=Math.PI*(100**2-90**2)/4,k=200000*A/1000;
 const steps=[500,0,100,-500].map((x,i)=>({id:'S'+i,settings:{nodeOverrides:{B:{loads:{x,z:-1000}}}}}));
 const r=solveContactHistoryKernel({geometry:g,baseSettings:{...settings,contacts:[{id:'C',nodeId:'B',axis:'z',frictionCoefficient:.2}]},steps});
 assert.equal(r.status,'CALCULATED');const rows=r.results.steps;
 for(const [i,force,u,mode] of [[0,-200,300/k,'SLIP'],[1,200,200/k,'SLIP'],[2,100,200/k,'STICK'],[3,200,-300/k,'SLIP']]){
  near(rows[i].transitions[0].frictionGlobalN[0],force);near(rows[i].transitions[0].displacementMm[0],u);assert.equal(rows[i].transitions[0].to,mode);
 }
 near(r.results.totalDissipationNmm,200*(300+100+500)/k);
});

import {beamConsistentMass} from '../src/engine/frame/modalAnalysis.js';
test('consistent beam mass conserves total translational mass',()=>{
 const M=beamConsistentMass(1000,10,100);
 for(let axis=0;axis<3;axis++)near(M[axis][axis]+M[axis][axis+6]+M[axis+6][axis]+M[axis+6][axis+6],.01);
});
test('modal axial vibration converges to fixed-free rod analytical frequency',()=>{
 const A=Math.PI*(100**2-90**2)/4,rho=7850,E=200000,L=1000,expected=Math.sqrt(E*1e12/rho)/(4*L); // E N/mm², L mm
 const nodes=Array.from({length:9},(_,i)=>({id:'N'+i,x:L*i/8,y:0,z:0,restraint:i?'FREE':'ANCHOR',meta:i?{sketcherSupport:{restraint:{y:true,z:true,rx:true,ry:true,rz:true}}}:{}}));
 const segments=nodes.slice(1).map((n,i)=>({...pipe,id:'P'+i,startNodeId:nodes[i].id,endNodeId:n.id}));
 const r=solveSpatialFrameKernel({unit:'mm',nodes,segments},{...settings,densityKgM3:7850,modalAnalysis:{count:3}}).results.modal;
 assert.equal(r.status,'CALCULATED');assert.equal(r.modes.length,3);near(r.modes[0].frequencyHz,expected,.002);assert.ok(r.modes[0].residual<1e-5);
});
test('cantilever bending frequency converges to Euler Bernoulli closed form',()=>{
 const L=1000,A=Math.PI*(100**2-90**2)/4,I=Math.PI*(100**4-90**4)/64,rho=7850,E=200000;
 const expected=1.875104068711961**2/(2*Math.PI*L**2)*Math.sqrt(E*I/(rho*A*1e-12));
 const nodes=Array.from({length:9},(_,i)=>({id:'N'+i,x:L*i/8,y:0,z:0,restraint:i?'FREE':'ANCHOR',meta:i?{sketcherSupport:{restraint:{x:true,y:true,rx:true,rz:true}}}:{}}));
 const segments=nodes.slice(1).map((n,i)=>({...pipe,id:'P'+i,startNodeId:nodes[i].id,endNodeId:n.id}));
 const r=solveSpatialFrameKernel({unit:'mm',nodes,segments},{...settings,densityKgM3:7850,modalAnalysis:{count:3}}).results.modal;
 assert.equal(r.status,'CALCULATED');near(r.modes[0].frequencyHz,expected,.002);assert.ok(r.modes[0].residual<1e-5);
});

import {applyJunctionEdits,advancedSolverInput,renderAdvancedResults} from '../pipetools/js/network3d/advancedInputs.js';
test('native junction editor preserves source endpoint and split member ownership',()=>{
 const n={junctionEdits:[{id:'J',segmentId:'P',end:'END',stiffness:[10000,10000,10000,1e8,1e8,1e8],source:'test'}]};
 const m=applyJunctionEdits(g,n);assert.equal(m.nodes.length,3);assert.equal(m.segments[0].endNodeId,'J:member-side');assert.equal(m.junctions[0].startNodeId,'B');assert.equal(g.segments[0].endNodeId,'B');
 const incomplete=applyJunctionEdits(g,{junctionEdits:[{id:'J',segmentId:'P',end:'END',stiffness:[null]}]});assert.equal(incomplete.nodes.length,2);assert.equal(incomplete.warnings.length,1);
 const cases=[{id:'A',settings:{thermalEnabled:false}},{id:'B',settings:{thermalEnabled:true}}],input=advancedSolverInput({historySteps:[{id:'S1',caseId:'B'},{id:'S2',caseId:'A'},{id:'S3',caseId:'B'}]},{cases},settings,g,'contact-history');assert.deepEqual(input.steps.map(s=>[s.id,s.settings.thermalEnabled]),[['S1',true],['S2',false],['S3',true]]);
});

import {solveRackCaseSet,transferRackReactions} from '../src/engine/rack/rackCases.js';
test('rack case set preserves independent signed loads and hydrotest fluid mass',()=>{
 const model={...g,nodes:g.nodes.map(n=>n.id==='A'?{...n,meta:{rackGroup:'A-T1'}}:n)};
 const c=solveRackCaseSet({L1:model},settings,[{id:'OPE',settings:{nodeOverrides:{B:{loads:{x:1000}}}}},{id:'REV',settings:{nodeOverrides:{B:{loads:{x:-2000}}}}},{id:'HYD',category:'HYDROTEST',settings:{fluidDensityOverrideKgM3:1000}}]);
 near(c.cases.OPE.supportGroups['A-T1'].pipeOnRackForceN[0],1000);near(c.cases.REV.supportGroups['A-T1'].pipeOnRackForceN[0],-2000);
 near(c.supportEnvelope['A-T1'].force[0].value,-2000);assert.equal(c.supportEnvelope['A-T1'].force[0].caseId,'REV');
 near(c.cases.HYD.totalMassKg-c.cases.OPE.totalMassKg,Math.PI*90**2/4*1000*1e-6);
});
test('support wrench shifts in all three dimensions to shared group datum',()=>{
 const model={nodes:[{id:'N',x:10,y:20,z:30,meta:{rackGroup:'G'}}]},frame={results:{nodeResults:{N:{reaction:[100,200,300,0,0,0]}}}};
 const groups={G:{id:'G',stationMm:0,elevationMm:0,forceN:[0,0,0],momentNmm:[0,0,0],pipeOnRackForceN:[0,0,0],pipeOnRackMomentNmm:[0,0,0],contributors:[]}};
 transferRackReactions(model,frame,'L',groups);assert.deepEqual(groups.G.momentNmm,[0,0,0]);
 frame.results.nodeResults.N.reaction=[0,0,100,0,0,0];transferRackReactions(model,frame,'L',groups);assert.deepEqual(groups.G.momentNmm,[2000,-1000,0]);
});

import {updateRackCase} from '../pipetools/js/sectionDesigner/rackCaseInputs.js';
test('rack case UI keeps zero acceleration and fluid density explicit',()=>{
 let c={id:'H',category:'HYDROTEST',settings:{}};
 c=updateRackCase(c,'az',0,[0,0,-9806.65]);c=updateRackCase(c,'fluidDensityOverrideKgM3',0);
 assert.deepEqual(c.settings.accelerationMmS2,[0,0,0]);assert.equal(c.settings.fluidDensityOverrideKgM3,0);
 c=updateRackCase(c,'az',null);assert.equal(c.settings.accelerationMmS2[2],null);
});
test('missing ordered history case retains preceding solution and does not jump over step',()=>{
 const spec=advancedSolverInput({historySteps:[{id:'S1',caseId:'C'},{id:'S2',caseId:'missing'},{id:'S3',caseId:'C'}]},{cases:[{id:'C',settings:{thermalEnabled:false}}]},settings,g,'contact-history');
 const r=solveContactHistoryKernel(spec);assert.equal(r.status,'PARTIAL');assert.equal(r.results.steps.length,2);assert.equal(r.results.lastConvergedStep,'S1');
});

test('sparse modal subspace matches dense frequencies and scales beyond dense crossover',()=>{
 const make=n=>{const nodes=Array.from({length:n+1},(_,i)=>({id:'N'+i,x:1000*i/n,y:0,z:0,restraint:i?'FREE':'ANCHOR',meta:i?{sketcherSupport:{restraint:{x:true,y:true,rx:true,rz:true}}}:{}}));return {unit:'mm',nodes,segments:nodes.slice(1).map((v,i)=>({...pipe,id:'P'+i,startNodeId:nodes[i].id,endNodeId:v.id}))};};
 const small=make(8),dense=solveSpatialFrameKernel(small,{...settings,densityKgM3:7850,modalAnalysis:{algorithm:'dense',count:3}}).results.modal;
 const sparse=solveSpatialFrameKernel(small,{...settings,densityKgM3:7850,modalAnalysis:{algorithm:'sparse',count:3}}).results.modal;
 assert.equal(sparse.status,'CALCULATED');for(let i=0;i<3;i++)near(sparse.modes[i].frequencyHz,dense.modes[i].frequencyHz,1e-5);
 const large=solveSpatialFrameKernel(make(100),{...settings,densityKgM3:7850,linearSolver:'sparse',modalAnalysis:{count:2,maxDof:180}}).results.modal;
 assert.equal(large.algorithm,'SPARSE_SHIFT_INVERT_SUBSPACE');assert.equal(large.status,'CALCULATED');assert.equal(large.freeDof,200);near(large.modes[0].frequencyHz,dense.modes[0].frequencyHz,.002);
});

import {spectrumAcceleration,modalCorrelation,combineModalComponents} from '../src/engine/frame/responseSpectrum.js';
test('response spectrum uses explicit interpolation, modal participation and no extrapolation',()=>{
 const nodes=[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,meta:{sketcherSupport:{restraint:{y:true,z:true,rx:true,ry:true,rz:true}}}}],model={...g,nodes};
 const points=[{periodSec:0,accelerationMmS2:1000},{periodSec:1,accelerationMmS2:1000}];
 const r=solveSpatialFrameKernel(model,{...settings,densityKgM3:7850,modalAnalysis:{count:1},responseSpectrum:{axis:'X',method:'SRSS',points,source:'analytic constant acceleration'}});
 const m=r.results.modal.modes[0],s=r.results.spectrum;
 assert.equal(s.status,'CALCULATED');near(s.nodeDisplacement.B[0],Math.abs(m.participation[0].factor*m.shapeScale*m.shape.B[0]*1000/m.eigenvalue));
 near(s.memberEndForce.P.absoluteLocalEndForce[6],200000*Math.PI*(100**2-90**2)/4/1000*s.nodeDisplacement.B[0]);
 assert.equal(spectrumAcceleration(points,2),null);near(modalCorrelation(5,5,.05),1);near(combineModalComponents([[3],[4]],[[1,0],[0,1]])[0],5);
});
test('explicit wind crossflow produces analytical distributed cantilever wrench',()=>{
 const r=solveSpatialFrameKernel(g,{...settings,wind:{pressurePa:1000,dragCoefficient:1,direction:[0,1,0],source:'analytic benchmark'}});
 near(r.results.nodeResults.A.reaction[1],-100);near(r.results.nodeResults.A.reaction[5],-50000);
 const axial=solveSpatialFrameKernel(g,{...settings,wind:{pressurePa:1000,dragCoefficient:1,direction:[1,0,0],source:'analytic benchmark'}});
 near(axial.results.nodeResults.A.reaction[0],0);near(axial.results.nodeResults.A.reaction[1],0);
});

import {renderDynamicInputs,renderDynamicResults} from '../pipetools/js/network3d/dynamicInputs.js';
test('wind and spectrum UI projects explicit inputs without JSON or invented curve',()=>{
 const n={wind:{enabled:true,pressurePa:1000,dragCoefficient:.9,direction:[0,1,0]},responseSpectrum:{axis:'Z',method:'CQC',dampingRatio:.05,points:[{periodSec:0,accelerationMmS2:1000},{periodSec:1,accelerationMmS2:500}]}};
 const spec=advancedSolverInput(n,{cases:[]},settings,g,'response-spectrum-3d');
 assert.equal(spec.settings.wind.pressurePa,1000);assert.equal(spec.settings.responseSpectrum.axis,'Z');assert.equal(spec.settings.responseSpectrum.points[0].periodSec,0);
 assert.ok(renderDynamicInputs(n).includes('Pseudo-acceleration'));assert.ok(renderDynamicResults({spectrum:{status:'PARTIAL'}}).includes('Missing-mass correction'));
 const blank=advancedSolverInput({},{cases:[]},settings,g,'response-spectrum-3d');assert.equal(blank.settings.responseSpectrum.points,undefined);
});

import {supportPreset,modelRestraint} from '../src/engine/frame/supportPresets.js';
import {updateBoundaryPreset} from '../pipetools/js/network3d/boundaryInputs.js';
test('IR basic supports: guide along X allows axial movement and restrains lateral translation',()=>{const r=supportPreset('GUIDE_X');assert.deepEqual(r,{x:false,y:true,z:true,rx:false,ry:false,rz:false});const p=updateBoundaryPreset({frameSettings:{nodeOverrides:{B:{loads:{x:1000}}}}},'B','BASE','GUIDE_X');const v=solveSpatialFrameKernel(g,{...settings,...p.frameSettings});near(v.results.nodeResults.B.reaction[0],0);assert.ok(v.results.nodeResults.B.displacement[0]>0);assert.equal(v.results.nodeResults.B.displacement[1],0);assert.equal(v.results.nodeResults.B.displacement[2],0);assert.deepEqual(modelRestraint({restraint:'STOP_X'}),supportPreset('STOP_X'));});
test('IR basic supports: clearing a preset retains signed load and zero spring values',()=>{const n={frameSettings:{nodeOverrides:{B:{loads:{x:-500},springs:{y:0},restraint:{x:true}}}}};const p=updateBoundaryPreset(n,'B','BASE','INHERIT');assert.deepEqual(p.frameSettings.nodeOverrides.B,{loads:{x:-500},springs:{y:0},restraint:{}});});

import {evaluateReactionCombination,rackScheduleRows,rackScheduleCsv} from '../src/engine/frame/staticResults.js';
test('IR static loads: signed solved reactions combine at an offset, not absolute peaks',()=>{const a=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{y:1000}}}}),b=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{y:400}}}});const r=evaluateReactionCombination({geometry:g,frames:{A:a,B:b},nodeId:'A',pointMm:[0,0,100],terms:[{caseId:'A',factor:1},{caseId:'B',factor:-1}],orientation:{radial:[1,0,0],longitudinal:[0,1,0]}});near(r.wrench.forceN[1],600);near(r.wrench.momentNmm[0],60000);near(r.wrench.momentNmm[2],600000);near(r.local.F_l,600);const p=evaluateReactionCombination({geometry:g,frames:{A:a},nodeId:'A',terms:[{caseId:'A',factor:1},{caseId:'MISSING',factor:1}]});assert.equal(p.status,'PARTIAL');near(p.wrench.forceN[1],1000);});
test('IR static loads: rack CSV retains signed simultaneous case loads and converts Nmm to Nm',()=>{const group={id:'G',stationMm:0,elevationMm:4000,pipeOnRackForceN:[10,-20,30],pipeOnRackMomentNmm:[1000,-2000,3000],contributors:[{}]};const rows=rackScheduleRows({supportGroups:{G:group},caseSet:{cases:{OPE:{id:'OPE',status:'CALCULATED',supportGroups:{G:group}}}}});assert.equal(rows.length,2);assert.ok(rackScheduleCsv(rows).includes('10,-20,30,1,-2,3,1'));});

import {projectRackLineToCanonical} from '../src/engine/adapters/rackToCanonical.js';
import {solvePipeRackKernel} from '../src/engine/rack/loopOrder.js';
import {solveRackLayoutKernel} from '../src/engine/rack/rackLayout.js';
const staticRackLine={id:'R',sizeNps:4,schedule:'40',odMm:114.3,wallMm:6.02,material:'Custom grade',modulusPsi:29e6,allowFamilyScreening:false,loopOverrides:{W_ft:4,H_ft:0}};
test('IR static rack: zero explicit loop height and missing thermal data preserve geometry',()=>{const r=solvePipeRackKernel([staticRackLine],{anchorDistanceFt:20});assert.equal(r.lines[0].dimensions.H_ft,0);assert.equal(r.lines[0].dimensions.L_req_ft,null);assert.ok(!r.diagnostics.some(d=>d.code==='RACK_LOOP_OVERRIDE_INVALID'));const layout=solveRackLayoutKernel([staticRackLine],{anchorDistanceFt:20},{numTiers:1});assert.ok(layout.layout.some(l=>l.id==='R'));assert.ok(layout.diagnostics.some(d=>d.code==='RACK_THERMAL_SPACING_UNAVAILABLE'));});
test('IR static rack: actual support stations replace generated support offsets',()=>{const g=projectRackLineToCanonical(staticRackLine,{bay:{id:'B',spanFt:20,startMm:1000,supportStationsFt:[4,11]},heightMm:0,widthMm:1219.2});const supports=g.nodes.filter(n=>n.restraint==='SUPPORT');assert.equal(supports.length,2);near(supports[0].x,2219.2);near(supports[1].x,4352.8);const f=solveSpatialFrameKernel(g,{thermalEnabled:false});near(f.results.globalEquilibrium[2],0,1e-5);assert.equal(projectRackLineToCanonical(staticRackLine,{bay:{id:'B',spanFt:20,supportStationsFt:[]},heightMm:0}).nodes.length,2);});
test('IR static rack: station inside expansion loop is not invented as a pipe support',()=>{const g=projectRackLineToCanonical(staticRackLine,{bay:{id:'B',spanFt:20,supportStationsFt:[10,4]},heightMm:1000,widthMm:1219.2});assert.equal(g.nodes.filter(n=>n.restraint==='SUPPORT').length,1);assert.ok(g.warnings.some(w=>w.includes('does not intersect')));});

import {buildRackProjectGeometry,solveRackProjectKernel} from '../src/engine/rack/rackProject.js';
import {resolveNetwork3dGeometry} from '../pipetools/js/network3d/ui.js';
test('IR static integration: Network uses exact multi-bay rack model and physical support IDs',()=>{const sd={lines:[staticRackLine],selectedLineId:'R',globalSettings:{anchorDistanceFt:20,bays:[{id:'B1',spanFt:20,supportStationsFt:[4,11]},{id:'B2',spanFt:20,supportStationsFt:[6]}],frameSettings:{thermalEnabled:false}},structuralSettings:{numTiers:1}};const a=buildRackProjectGeometry(sd),b=resolveNetwork3dGeometry({sectionDesigner:sd,network3d:{sourceMode:'sectionLine'}});assert.equal(b.error,null);assert.deepEqual(b.geom.nodes,a.geometries.R.nodes);assert.deepEqual(b.geom.segments,a.geometries.R.segments);assert.equal(b.sourceSettings.thermalEnabled,false);const r=solveRackProjectKernel(sd),n=solveSpatialFrameKernel(b.geom,b.sourceSettings);near(n.results.totalMassKg,r.results.frameResults.R.results.totalMassKg);for(const id of Object.keys(n.results.nodeResults))n.results.nodeResults[id].reaction.forEach((v,i)=>near(v,r.results.frameResults.R.results.nodeResults[id].reaction[i]));});

import {buildLoopPlanScene,renderLoopPlanSvg} from '../pipetools/js/sectionDesigner/loopPlanSvg.js';
import {renderLoopPlanBar} from '../pipetools/js/sectionDesigner/loopPlanView.js';
test('IR static rack: unknown loop height is labelled and explicit zero is editable',()=>{const sd={lines:[staticRackLine],selectedLineId:'R',globalSettings:{anchorDistanceFt:20},structuralSettings:{}};const r=solvePipeRackKernel([{...staticRackLine,loopOverrides:{W_ft:4}}],sd.globalSettings);const scene=buildLoopPlanScene(r,null,sd);assert.equal(scene.tracks[0].geometryUnresolved,true);assert.equal(scene.tracks[0].L_req_ft,null);assert.match(renderLoopPlanSvg(r,null,sd),/Loop leg \(Y\) unavailable/);assert.match(renderLoopPlanBar(sd,r,null),/id="sd-loop-input-H" type="number" step="0.1" min="0"/);});

import {rackEndPreset,applyRackEnd,mergeRackBoundary} from '../src/engine/rack/supportOwnership.js';
test('IR rack ownership: explicit free junction replaces legacy anchor and keeps stable ID',()=>{const a=applyRackEnd({id:'A',x:3000,meta:{}},rackEndPreset({}, {}, {}, 'end'),1),b=applyRackEnd({id:'B',x:3000,meta:{}},rackEndPreset({}, {startPreset:'FREE'}, {}, 'start'),1);const v=mergeRackBoundary(a,b);assert.equal(v.node.id,'A');assert.equal(v.node.restraint,'FREE');assert.equal(v.node.meta.rackGroup,undefined);assert.ok(v.warnings.length);});
test('IR rack ownership: shared bay support directions are combined once, not duplicated',()=>{const a=applyRackEnd({id:'A',x:3000,meta:{}},{preset:'GUIDE_X',explicit:true},1),b=applyRackEnd({id:'B',x:3000,meta:{}},{preset:'STOP_X',explicit:true},1);const v=mergeRackBoundary(a,b);assert.deepEqual(v.node.meta.sketcherSupport.restraint,supportPreset('PIN'));assert.equal(v.node.id,'A');assert.ok(v.warnings[0].includes('differing explicit'));});

import {rackBaseSettings,rackLineCaseSettings,selectRackLineCase} from '../src/engine/rack/caseSelection.js';
import {solveLinkedRackStatic} from '../pipetools/js/bundle/linkedRackStatic.js';
test('IR static case ownership: missing acceleration axes inherit case values, zero remains explicit',()=>{const base=rackBaseSettings({accelerationMmS2:[100,200,-9806.65],frameSettings:{nodeOverrides:{A:{restraint:{x:true},loads:{x:5}}}}});const c={id:'C',settings:{accelerationMmS2:[0,300,null],nodeOverrides:{A:{loads:{y:7}}}},lineOverrides:{R:{settings:{accelerationMmS2:[null,0,null],nodeOverrides:{A:{loads:{x:0}}}}}}};const s=rackLineCaseSettings(base,c,'R');assert.deepEqual(s.accelerationMmS2,[0,0,-9806.65]);assert.deepEqual(s.nodeOverrides.A.loads,{x:0,y:7});assert.equal(s.nodeOverrides.A.restraint.x,true);assert.equal(selectRackLineCase({globalSettings:{rackCases:[c]}},'R','missing').caseId,'BASE');});
test('IR three applications: selected rack case preserves geometry and actual signed reactions',()=>{const sd={lines:[staticRackLine],selectedLineId:'R',globalSettings:{anchorDistanceFt:20,bays:[{id:'B1',spanFt:20,supportStationsFt:[4,11]}],rackCases:[{id:'COLD',settings:{thermalEnabled:false,accelerationMmS2:[0,0,-5000],fluidDensityOverrideKgM3:1000}}]},structuralSettings:{numTiers:1}};const a=solveRackProjectKernel(sd).results.caseSet.cases.COLD.frames.R,b=solveLinkedRackStatic(sd,'COLD'),net=resolveNetwork3dGeometry({sectionDesigner:sd,network3d:{sourceMode:'sectionLine',sourceRackCaseId:'COLD'}});assert.deepEqual(b.geometry.nodes,net.geom.nodes);const c=solveSpatialFrameKernel(net.geom,net.sourceSettings);near(a.results.totalMassKg,b.frame.results.totalMassKg);near(a.results.totalMassKg,c.results.totalMassKg);for(const id of Object.keys(a.results.nodeResults))for(let i=0;i<6;i++){near(a.results.nodeResults[id].reaction[i],b.frame.results.nodeResults[id].reaction[i]);near(a.results.nodeResults[id].reaction[i],c.results.nodeResults[id].reaction[i]);}});

import {settingsFor as resolveMomentCaseSettings} from '../src/engine/frame/loadCases.js';
test('static case moment aliases preserve signed overrides, zero and input ownership',()=>{
 const base={...settings,nodeOverrides:{B:{loads:{rx:1000, my:500,rz:300},restraint:{x:true}}}};
 const c={settings:{nodeOverrides:{B:{loads:{mx:0,ry:-200}}}}};const snapshot=JSON.stringify([base,c]);
 const effective=resolveMomentCaseSettings(base,c);assert.deepEqual(effective.nodeOverrides.B.loads,{rx:0,ry:-200,rz:300});assert.equal(effective.nodeOverrides.B.restraint.x,true);assert.equal(JSON.stringify([base,c]),snapshot);
 const f=solveSpatialFrameKernel(g,effective);near(f.results.nodeResults.A.reaction[3],0);near(f.results.nodeResults.A.reaction[4],200);near(f.results.nodeResults.A.reaction[5],-300);f.results.globalEquilibrium.forEach(v=>near(v,0,1e-6));
});

test('static mesh preserves explicit dry mass rate and zero in both solvers',()=>{
 for(const linearSolver of ['dense','sparse'])for(const rate of [0,12]){
 const model={...g,segments:[{...pipe,meta:{massKgPerM:rate}}]};const f=solveSpatialFrameKernel(model,{...settings,linearSolver,accelerationMmS2:[0,0,-10000]});near(f.results.totalMassKg,rate);near(f.results.nodeResults.A.reaction[2],rate*10);near(f.results.nodeResults.A.reaction[4],-rate*5000);}
});
test('static mesh canonicalizes reducer type and rejects infinite stiffness',()=>{
 const model={...g,segments:[{...pipe,type:'reducer',meta:{outletOdMm:80,outletWallMm:4}}]};const f=solveSpatialFrameKernel(model,settings);assert.ok(f.results.elementResults.P.recoverySection.taper);assert.throws(()=>solveSpatialFrameKernel(g,{...settings,modulusMPa:Infinity}),/mechanical properties/);
});

import {rackLineCaseSpec} from '../src/engine/rack/caseSelection.js';
import {resolveRackLineInput} from '../src/engine/rack/rackProject.js';
import {createDefaultEngine} from '../src/engine/index.js';
test('PS-B1 actual rack, Network registry and linked simplified routes share five cases and signed ranges',()=>{
 const line={...staticRackLine,id:'R',material:'Carbon Steel'},assets={pipeRows:[],flangeRows:[]};
 const project={selectedLineId:'R',lines:[line],structuralSettings:{numTiers:1},globalSettings:{anchorDistanceFt:20,bays:[{id:'B',spanFt:20,supportStationsFt:[]}],frameSettings:{modulusMPa:200000,shearModulusMPa:80000,thermalEnabled:false,accelerationMmS2:[0,0,-10000]},rackCases:[{id:'OPE',category:'OPERATING',settings:{thermalEnabled:true,thermalStrain:.001}},{id:'SUS',category:'SUSTAINED',pressureMPa:0,settings:{thermalEnabled:false}},{id:'OCC',category:'OCCASIONAL',settings:{accelerationMmS2:[1000,null,0]}},{id:'HYD',category:'HYDROTEST',settings:{fluidDensityOverrideKgM3:1000}}],rackRanges:[{id:'EXP',from:'SUS',to:'OPE',displacementOnly:true}]}};
 const before=JSON.stringify(project),rack=solveRackProjectKernel(project,assets),engine=createDefaultEngine();
 for(const c of ['BASE','OPE','SUS','OCC','HYD']){
  const linked=solveLinkedRackStatic(project,c,assets),network=resolveNetwork3dGeometry({sectionDesigner:project,pipeCatalogRows:[],flangeCatalogRows:[],network3d:{sourceMode:'sectionLine',sourceRackCaseId:c}});
  const n=engine.runSolver('spatial-frame-3d',{geometry:network.geom,settings:network.sourceSettings}),r=c==='BASE'?rack.results.frameResults.R:rack.results.caseSet.cases[c].frames.R;
  assert.ok(r?.results&&linked.frame?.results&&n.results.nodeResults,c);assert.deepEqual(n.results.nodeResults,r.results.nodeResults);assert.deepEqual(linked.frame.results.nodeResults,r.results.nodeResults);assert.deepEqual(n.results.elementResults,r.results.elementResults);near(n.results.totalMassKg,r.results.totalMassKg);
 }
 const source=resolveRackLineInput(project,assets,'OPE'),multi=engine.runSolver('piping-load-cases',source.spec);
 assert.deepEqual(multi.results.ranges.EXP,rack.results.caseSet.lineCalculations.R.results.ranges.EXP);
 assert.equal(JSON.stringify(project),before);
});

import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
test('PS-B1 optional stress assessment cannot erase a valid case equilibrium',()=>{
 const input={...g,segments:[{...pipe,meta:{massKg:0,codeProperties:{}}}]},baseSettings={...settings,thermalEnabled:false,nodeOverrides:{B:{loads:{z:-1000}}}};
 const result=solvePipingLoadCasesKernel({geometry:input,baseSettings,cases:[{id:'SUS',category:'SUSTAINED',pressureMPa:0,allowableMPa:null}]});
 const c=result.results.cases.SUS;assert.ok(c.frame);near(c.frame.results.nodeResults.A.reaction[2],1000);assert.equal(c.members.P.ratio,null);
});

import {reactionSchedule,equipmentSchedule,signedReactionCsv} from '../src/engine/frame/staticResults.js';
import {calculationRecord} from '../src/engine/frame/calculationRecord.js';
import {staticFrameMap} from '../pipetools/js/network3d/staticLoads.js';
test('PS-B2 actual frame signed reversal, eccentric nozzle and archive preserve six components',()=>{
 const geometry={...g,segments:[{...pipe,meta:{massKg:0}}]},base={...settings,thermalEnabled:false},loads={x:100,y:200,z:-300,rx:4000,ry:5000,rz:6000};
 for(const linearSolver of ['dense','sparse']){
 const frames=Object.fromEntries([1,-1].map(k=>[k===1?'HOT':'COLD',solveSpatialFrameKernel(geometry,{...base,linearSolver,nodeOverrides:{B:{loads:Object.fromEntries(Object.entries(loads).map(([id,v])=>[id,k*v]))}}})]));
 const def={id:'E',nodeId:'A',pointMm:[200,0,0],orientation:{radial:[0,1,0],longitudinal:[0,0,1]},allowables:{F_r:1000,F_l:1000,F_c:1000,M_r:1e6,M_l:1e6,M_c:1e6},allowableSource:'benchmark',interactionMethod:'max',combinations:[{id:'R',terms:[{caseId:'HOT',factor:1},{caseId:'COLD',factor:-1}]}]};
 const row=equipmentSchedule(geometry,frames,[def]).rows[0],force=[200,400,-600],moment=[8000,490000,332000];force.forEach((v,i)=>near(row.wrench.forceN[i],v));moment.forEach((v,i)=>near(row.wrench.momentNmm[i],v));near(row.local.F_r,400);near(row.local.M_l,332000);
 const reactions=reactionSchedule(geometry,frames),rec=calculationRecord({workspace:'TEST',geometry,inputs:def,result:frames,outputs:{reactions,row}});near(rec.outputs.row.wrench.forceN[2],-600);assert.match(signedReactionCsv(reactions),/HOT/);assert.deepEqual(Object.keys(staticFrameMap('spatial-frame-3d',frames.HOT,'HOT')),['HOT']);
 }
});

import {evaluateB313Member,B313_2022} from '../src/engine/frame/codeStress.js';
test('PS-B2 independent straight pipe equation falsifiers: axial, bending, torsion, pressure and signed reversal',()=>{
 const A=Math.PI*(100**2-90**2)/4,Z=Math.PI/32*(100**4-90**4)/100,E=200000,section={A,Z,odMm:100,wallMm:5,nominalWallMm:5};
 const source={type:'PIPE',material:'TEST STEEL',meta:{tOperate:70,codeProperties:{material:'TEST STEEL',edition:B313_2022,internalAllowanceMm:0,externalAllowanceMm:0,sustainedAllowableMPa:100,rangeAllowableMPa:150,allowableSource:'analytical fixture, not code table',referenceModulusMPa:E}}};
 const settings={codeEdition:B313_2022},member=(N,My,T)=>({type:'PIPE',lengthMm:1000,E_MPa:E,recoverySection:section,localEndForces:[-N,0,0,-T,-My,0,N,0,0,T,My,0],distributedLoad:[0,0,0]});
 const sustained=(m,P=0)=>evaluateB313Member({member:m,source,settings,category:'SUSTAINED',pressureMPa:P,pressureAxialBasis:'MEMBRANE'});
 near(sustained(member(10000,0,0)).stressMPa,10000/A);near(sustained(member(0,1000000,0)).stressMPa,1000000/Z);near(sustained(member(0,0,1000000)).stressMPa,1000000/Z);
 const hot=member(10000,1000000,400000),cold=member(-10000,-1000000,-400000),diff=hot.localEndForces.map((v,i)=>v-cold.localEndForces[i]),snapshot=JSON.stringify([source,hot,cold]);
 const combined=sustained(hot,2);near(combined.stressMPa,Math.hypot((10000+2*Math.PI*90**2/4)/A+1000000/Z,400000/Z));near(combined.ratio,combined.stressMPa/100);
 const range=evaluateB313Member({member:hot,coldMember:cold,source,settings,category:'DISPLACEMENT_RANGE',endForces:diff,displacementOnly:true});near(range.stressMPa,Math.hypot(20000/A+2000000/Z,800000/Z));near(range.ratio,range.stressMPa/150);
 const invalid=evaluateB313Member({member:hot,source:{...source,meta:{...source.meta,codeProperties:{...source.meta.codeProperties,allowableSource:''}}},settings,category:'SUSTAINED',pressureMPa:0});assert.equal(invalid.ratio,null);assert.equal(invalid.status,'PARTIAL');assert.ok(Number.isFinite(invalid.stressMPa));
 const pressure=evaluateB313Member({member:hot,source,settings:{...settings,pressureSurfaces:[{id:'P'}]},category:'SUSTAINED',pressureMPa:2,pressureAxialBasis:'MEMBRANE'});assert.equal(pressure.ratio,null);assert.equal(pressure.status,'PARTIAL');assert.equal(JSON.stringify([source,hot,cold]),snapshot);
});
test('PS-B2 missing case equipment rows and open support zero loads are retained explicitly',()=>{
 const geometry={nodes:[{id:'N',x:0,y:0,z:0}]},frame={status:'CALCULATED',results:{nodeResults:{N:{reaction:[0,0,0,0,0,0],contacts:[{id:'C',mode:'OPEN',active:false}],fixed:[]}}}};
 const frames={OPEN:frame},rows=reactionSchedule(geometry,frames);assert.equal(rows.length,1);assert.deepEqual(rows[0].forceN,[0,0,0]);
 const eq=equipmentSchedule(geometry,frames,[{id:'E',nodeId:'N'}],['OPEN','UNSOLVED']);assert.equal(eq.rows.length,2);assert.equal(eq.rows[1].wrench,null);assert.ok(eq.rows[1].warnings.length);
});

// Actual application entrypoints and independent signed statics, not a three-call kernel comparison.
import {prepareNetworkStaticInput,runNetworkForeground} from '../pipetools/js/network3d/ui.js';
import {solveGc3dKernel} from '../src/engine/screening/gc3d.js';
import {solveSimplified as solveStandaloneSimplified} from '../pipetools/js/bundle/bundleMath.js';
const ciNear=(a,b,t=1e-7)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
const ciL=6096,ciD=114.3,ciWall=6.02,ciID=ciD-2*ciWall,ciA=Math.PI*(ciD**2-ciID**2)/4,ciI=Math.PI*(ciD**4-ciID**4)/64,ciBore=Math.PI*ciID**2/4,ciE=200000,ciG=80000,ciDry=ciA*ciL*7850e-9,ciWater=ciBore*ciL*1000e-9;
const ciAnchor='R-B-N0',ciTip='R-B-N1',ciMember='R-B-S1';
const ciLoads={x:1200,y:-700,z:-900,rx:44000,ry:-55000,rz:66000};
const ciCaseIds=['BASE','OPE','SUS','OCC','HYD'];
const ciProject=(fixed=false)=>({
 selectedLineId:'R',lines:[{...staticRackLine,id:'R',material:'Custom grade',modulusPsi:ciE/.006894757293168,expansionInPer100ft:1.2,allowFamilyScreening:false,densityKgM3:7850,fluidDensityKgM3:0,insulationThk:0}],
 structuralSettings:{numTiers:1},globalSettings:{anchorDistanceFt:20,bays:[{id:'B',spanFt:20,supportStationsFt:[],startPreset:'ANCHOR',endPreset:fixed?'ANCHOR':'FREE'}],frameSettings:{modulusMPa:ciE,shearModulusMPa:ciG,thermalEnabled:false,accelerationMmS2:[0,0,0],nodeOverrides:{[ciTip]:{loads:ciLoads}}},rackCases:[
 {id:'OPE',category:'OPERATING',settings:{thermalEnabled:true,thermalStrain:.001,accelerationMmS2:[0,0,-10000]}},
 {id:'SUS',category:'SUSTAINED',settings:{thermalEnabled:false,accelerationMmS2:[0,0,-10000],nodeOverrides:{[ciTip]:{loads:{x:0,y:0,z:0,rx:0,ry:0,rz:0}}}}},
 {id:'OCC',category:'OCCASIONAL',settings:{thermalEnabled:false,accelerationMmS2:[1000,2000,-3000],nodeOverrides:{[ciTip]:{loads:Object.fromEntries(Object.entries(ciLoads).map(([k,v])=>[k,-v]))}}}},
 {id:'HYD',category:'HYDROTEST',settings:{thermalEnabled:false,fluidDensityOverrideKgM3:1000,accelerationMmS2:[0,0,-10000],pressureSurfaces:[{id:'cap',kind:'CLOSED_END',segmentId:ciMember,end:'END',pressureMPa:2}],nodeOverrides:{[ciTip]:{loads:{x:0,y:0,z:0,rx:0,ry:0,rz:0}}}}}
 ]}});
function ciExpected(id){
 const load=id==='SUS'||id==='HYD'?[0,0,0,0,0,0]:Object.values(ciLoads).map(v=>id==='OCC'?-v:v),mass=ciDry+(id==='HYD'?ciWater:0);
 const g=id==='BASE'?[0,0,0]:id==='OCC'?[1,2,-3]:[0,0,-10],weight=g.map(v=>mass*v),pressure=id==='HYD'?2*ciBore:0;
 const reaction=[-load[0]-weight[0]-pressure,-load[1]-weight[1],-load[2]-weight[2],-load[3],-load[4]+ciL*load[2]+ciL/2*weight[2],-load[5]-ciL*load[1]-ciL/2*weight[1]];
 const dx=(load[0]+pressure+weight[0]/2)*ciL/(ciE*ciA)+(id==='OPE'?.001*ciL:0),dy=load[1]*ciL**3/(3*ciE*ciI)+weight[1]*ciL**3/(8*ciE*ciI)+load[5]*ciL**2/(2*ciE*ciI),dz=load[2]*ciL**3/(3*ciE*ciI)+weight[2]*ciL**3/(8*ciE*ciI)-load[4]*ciL**2/(2*ciE*ciI);
 return {reaction,mass,displacement:[dx,dy,dz,load[3]*ciL/(2*ciG*ciI),-load[2]*ciL**2/(2*ciE*ciI)-weight[2]*ciL**2/(6*ciE*ciI)+load[4]*ciL/(ciE*ciI),load[1]*ciL**2/(2*ciE*ciI)+weight[1]*ciL**2/(6*ciE*ciI)+load[5]*ciL/(ciE*ciI)]};
}
test('IR C1: 90 signed independent reaction comparisons via Rack, actual Network UI dispatch and linked Simplified',()=>{
 const project=ciProject(),assets={pipeRows:[],flangeRows:[]},before=JSON.stringify(project),rack=solveRackProjectKernel(project,assets);
 const report=[];let compared=0;
 for(const id of ciCaseIds){
 const state={sectionDesigner:project,pipeCatalogRows:[],flangeCatalogRows:[],network3d:{sourceMode:'sectionLine',sourceRackCaseId:id,rackInputMode:'linked',solverId:'piping-load-cases',executionMode:'foreground'}};
 const input=prepareNetworkStaticInput(state),network=runNetworkForeground(state,input).result,linked=solveLinkedRackStatic(project,id,assets),expected=ciExpected(id);
 assert.equal(input.error,null);assert.equal(input.linked,true);assert.equal(linked.caseId,id);
 const frames={RACK:id==='BASE'?rack.results.frameResults.R:rack.results.caseSet.cases[id].frames.R,NETWORK:staticFrameMap(input.solverId,network)[id],SIMPLIFIED:linked.frame};
 for(const [route,frame] of Object.entries(frames)){
  assert.ok(frame?.results,route+'/'+id);assert.equal(frame.status,'CALCULATED',route+'/'+id+': '+JSON.stringify(frame.warnings));assert.equal(frame.results.nodeResults[ciAnchor].fixed.length,6);
  const reaction=frame.results.nodeResults[ciAnchor].reaction,tip=frame.results.nodeResults[ciTip].displacement;
  reaction.forEach((v,i)=>{ciNear(v,expected.reaction[i],1e-6);compared++;});tip.forEach((v,i)=>ciNear(v,expected.displacement[i],1e-6));
  ciNear(frame.results.totalMassKg,expected.mass);ciNear(frame.results.elementResults[ciMember].section.nominalOD,ciD);ciNear(frame.results.elementResults[ciMember].section.nominalWall,ciWall);
  assert.ok(frame.results.globalEquilibrium.every(v=>Math.abs(v)<1e-4));
  report.push({route,case:id,reaction,tip,mass:frame.results.totalMassKg});
 }
 // Alternate actual single-case Network route must agree, not counted again in 90.
 const singleState={...state,network3d:{...state.network3d,solverId:'spatial-frame-3d'}},singleInput=prepareNetworkStaticInput(singleState),single=runNetworkForeground(singleState,singleInput).result;
 single.results.nodeResults[ciAnchor].reaction.forEach((v,i)=>ciNear(v,expected.reaction[i],1e-6));
 }
 assert.equal(compared,90);assert.equal(JSON.stringify(project),before);console.log('C1 SIGNED REACTION RECORD '+JSON.stringify({compared,rows:report}));
});
test('IR C1 B6: independently derived fixed-end thermal restraint forces through all three routes',()=>{
 const project=ciProject(true),global=project.globalSettings;global.frameSettings={...global.frameSettings,nodeOverrides:{},thermalEnabled:true,thermalStrain:.001};global.rackCases=[];const r=solveRackProjectKernel(project),l=solveLinkedRackStatic(project,'BASE'),state={sectionDesigner:project,network3d:{sourceMode:'sectionLine',rackInputMode:'linked',solverId:'piping-load-cases'}},input=prepareNetworkStaticInput(state),n=staticFrameMap(input.solverId,runNetworkForeground(state,input).result).BASE;
 for(const f of [r.results.frameResults.R,l.frame,n]){assert.equal(f.status,'CALCULATED');ciNear(f.results.nodeResults[ciAnchor].reaction[0],ciE*ciA*.001);ciNear(f.results.nodeResults[ciTip].reaction[0],-ciE*ciA*.001);ciNear(f.results.elementResults[ciMember].nominalMaxEquivalentStressMPa,200);ciNear(f.results.nodeResults[ciTip].displacement[0],0);assert.ok(f.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));}
});
test('IR C1 G1: standalone screening preserves rigid connection, signed loads and thermal source override',()=>{
 const geometry={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE'},{id:'C',x:1200,y:0,z:0,restraint:'FREE',meta:{loads:{y:1000}}}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Carbon Steel',meta:{tOperate:70,tInstall:70}}],rigidLinks:[{id:'arm',masterNodeId:'B',slaveNodeId:'C'}]};
 const res=solveGc3dKernel({geometry,params:{Sa_psi:1e9},settings:{caseOperateF:300,accelerationMmS2:[0,0,0]}}),f=res.results.frame;
 assert.ok(f?.results,JSON.stringify(res.warnings));ciNear(f.results.nodeResults.A.reaction[1],-1000);ciNear(f.results.nodeResults.A.reaction[5],-1200000);ciNear(f.results.elementResults.P.thermalStrain,1.82/1200);assert.equal(f.results.rigidLinkResults.length,1);
 const simple=solveStandaloneSimplified({units:'SI',globals:{ambientTemp:(70-32)*5/9},simpHeader:{temp:(300-32)*5/9,nps:'8',sch:'40',mat:'Carbon steels, C ≤ 0.3%',sa:300,startRestraint:'ANCHOR',endRestraint:'ANCHOR'},simpSegments:[{id:1,axis:'X',len:10}],pipeCatalogRows:[{id:'D',nps:'8',schedule:'40',odMm:219.1,wallMm:8.5}]});
 assert.equal(simple.valid,true);assert.ok(simple.frame.results);const A=Math.PI*(219.1**2-(219.1-17)**2)/4,F=28300000*.006894757293168*A*1.82/1200;ciNear(simple.signedReactions[0].reaction[0],F);ciNear(simple.signedReactions.at(-1).reaction[0],-F);
});

test('IR C1 G2: flexible junction connectivity and explicit thermal case factor survive standalone adapter',()=>{
 const geom={unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE'},{id:'C',x:1000,y:0,z:0,restraint:'FREE'},{id:'D',x:2000,y:0,z:0,restraint:'FREE',meta:{loads:{x:1000}}}],segments:[{id:'P1',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,meta:{modulusMPa:200000,thermalStrain:.001}},{id:'P2',type:'PIPE',startNodeId:'C',endNodeId:'D',diameter:100,thickness:5,meta:{modulusMPa:200000,thermalStrain:.001}}],junctions:[{id:'J',startNodeId:'B',endNodeId:'C',axis:[1,0,0],stiffness:[5000,5000,5000,1e6,1e6,1e6],source:'Independent fixture'}]};
 const before=JSON.stringify(geom),a=Math.PI*5*95;
 for(const caseThermalFactor of [0,.5,1]){const r=solveGc3dKernel({geometry:geom,params:{Sa_psi:1e9},settings:{caseThermalFactor,accelerationMmS2:[0,0,0]}}),f=r.results.frame;assert.ok(f?.results,JSON.stringify(r.warnings));ciNear(f.results.nodeResults.A.reaction[0],-1000);ciNear(f.results.nodeResults.D.displacement[0],1000*2000/(200000*a)+.2+2*caseThermalFactor);ciNear(f.results.junctionResults.J.localWrench[0],1000);ciNear(r.results.legResults[0].deltaIn,caseThermalFactor/25.4);assert.ok(f.results.globalEquilibrium.every(v=>Math.abs(v)<1e-5));}
 assert.equal(JSON.stringify(geom),before);
});

import {capturePortableProject,openPortableProject} from '../pipetools/js/network3d/portableProject.js';
import {networkFrameSettings} from '../pipetools/js/network3d/analysisInputs.js';
test('IR C2 C1 portable selected case does not contaminate source base',()=>{
 const base={thermalEnabled:false,accelerationMmS2:[0,0,0]},selected={...base,thermalEnabled:true,pressureSurfaces:[{id:'CAP',kind:'EFFECTIVE_AREA',nodeId:'B',normal:[1,0,0],effectiveAreaMm2:100,pressureMPa:2}]};
 const project=capturePortableProject({id:'C2',name:'C2',n3:{solverId:'piping-load-cases'},geometry:g,settings:selected,caseSpec:{baseSettings:base,cases:[{id:'BASE',settings:base},{id:'OPE',settings:selected}],ranges:[]},linked:true,selectedCaseId:'OPE'});
 const opened=openPortableProject(JSON.stringify(project));assert.equal(opened.displayCaseId,'OPE');assert.equal(opened.frameSettings.thermalEnabled,false);assert.equal(opened.frameSettings.pressureSurfaces,undefined);assert.equal(opened.projectCaseSpec.cases[1].settings.pressureSurfaces[0].id,'CAP');
});
test('IR C2 C2 canonical inclined normal survives portable/local input reconstruction and signed equilibrium',()=>{
 const contact={id:'inclined',nodeId:'B',normal:[0,1,1],frictionCoefficient:0},geometry={...g,nodes:g.nodes.map(n=>n.id==='B'?{...n,meta:{loads:{y:-1000,z:-1000}}}:n)},s=networkFrameSettings({contacts:[contact]},geometry);
 assert.deepEqual(s.contacts[0].normal,[0,1,1]);assert.equal(s.nodeOverrides?.B,undefined);
 const r=solveSpatialFrameKernel(geometry,{...settings,...s,accelerationMmS2:[0,0,0],thermalEnabled:false});ciNear(r.results.contactResults.B.normalReactionN,Math.sqrt(2)*1000);
});
test('IR C2 G1 calculation record preserves explicit revision and selected case without changing signed data',()=>{
 const a=calculationRecord({workspace:'NETWORK_3D',sourceId:'P',projectRevision:0,selectedCaseId:'OPE',geometry:g,outputs:{reactions:[{forceN:[-100,0,100]}]}});
 assert.equal(a.projectRevision,0);assert.equal(a.selectedCaseId,'OPE');assert.deepEqual(JSON.parse(JSON.stringify(a)).outputs.reactions[0].forceN,[-100,0,100]);
});

test('IR C2 C3 actual portable capture/reopen retains selected single case and complete case set without pressure leakage',()=>{
 const geometry={...g,nodes:g.nodes.map(n=>({...n,meta:{...n.meta}}))},base={...settings,thermalEnabled:false},selected={...base,pressureSurfaces:[{id:'CAP',kind:'EFFECTIVE_AREA',nodeId:'B',normal:[1,0,0],effectiveAreaMm2:100,pressureMPa:2}]};
 const project=capturePortableProject({id:'portableC3',name:'C3',n3:{solverId:'spatial-frame-3d'},geometry,settings:selected,caseSpec:{baseSettings:base,cases:[{id:'BASE',settings:base},{id:'OPE',settings:selected}],ranges:[]},linked:true,selectedCaseId:'OPE'});
 const opened=openPortableProject(JSON.stringify(project)),state={network3d:opened},input=prepareNetworkStaticInput(state),frame=runNetworkForeground(state,input).result;assert.equal(input.staticCaseId,'OPE');ciNear(frame.results.nodeResults.A.reaction[0],-200);
 const both={network3d:{...opened,solverId:'piping-load-cases'}},bi=prepareNetworkStaticInput(both),frames=staticFrameMap(bi.solverId,runNetworkForeground(both,bi).result);ciNear(frames.BASE.results.nodeResults.A.reaction[0],0);ciNear(frames.OPE.results.nodeResults.A.reaction[0],-200);
 const tampered={network3d:{...opened,projectCaseSpec:{...opened.projectCaseSpec,cases:opened.projectCaseSpec.cases.map(c=>c.id==='OPE'?{...c,settings:{...c.settings,pressureSurfaces:[{...c.settings.pressureSurfaces[0],pressureMPa:3}]}}:c)}}};const ti=prepareNetworkStaticInput(tampered);ciNear(runNetworkForeground(tampered,ti).result.results.nodeResults.A.reaction[0],-300);
});
test('IR C2 G2 selected rack source archive result does not silently change sign or case identity after JSON roundtrip',()=>{
 const project=ciProject(),r=solveLinkedRackStatic(project,'OCC'),record=calculationRecord({workspace:'LINKED_SIMPLIFIED',sourceId:r.id,selectedCaseId:r.caseId,geometry:r.geometry,inputs:r.spec,result:r.result,outputs:r.output});
 const received=JSON.parse(JSON.stringify(record)),row=received.outputs.reactions.find(x=>x.caseId==='OCC'&&x.nodeId===ciAnchor);assert.equal(received.selectedCaseId,'OCC');assert.equal(received.sourceId,'R');const expected=ciExpected('OCC').reaction.map(v=>-v);[...row.forceN,...row.momentNmm].forEach((v,i)=>ciNear(v,expected[i],1e-6));assert.ok(row.forceN[0]<0&&row.forceN[2]>0);
});

import {readFileSync} from 'node:fs';
import {createStaticSolveCache,solverInputKey} from '../pipetools/js/network3d/solveCache.js';
import {runNetworkSolverJob} from '../pipetools/js/network3d/networkSolveJob.js';
test('IR D critical negative: actual catalog row edits invalidate nested and external cache ownership',()=>{
 const row=JSON.parse(readFileSync(new URL('../data/normalized/pipes.json',import.meta.url),'utf8')).rows.find(r=>r.id==='PIPE|NPS0+1/2|SCH10');assert.equal(row.weightKgPerM,1);assert.equal(row.sourceRow,5);
 const source=JSON.stringify(row),altered={...row,weightKgPerM:2},geometry={...g,segments:[{...pipe,diameter:row.odMm,thickness:row.wallMm,meta:{catalogRowId:row.id,catalogWeightKey:'weightKgPerM',densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0}}]};
 const method='piping-load-cases',external=[row],baseSettings={...settings,thermalEnabled:false,accelerationMmS2:[0,0,-10000]},payload=(r)=>({geometry,baseSettings,cases:[{id:'BASE'},{id:'OPE',settings:{componentRows:[r]}}],ranges:[]});
 const keyA=solverInputKey(method,payload(row),external),keyB=solverInputKey(method,payload(altered),external);assert.notEqual(keyA,keyB);
 const engine=createDefaultEngine(),cache=createStaticSolveCache(engine.runSolver),owner={},first=cache(owner,method,payload(row),external),changed=cache(owner,method,payload(altered),external),reused=cache(owner,method,payload(altered),external);
 const f=(run,id)=>run.result.results.cases[id].frame.results;
 assert.equal(first.reused,false);assert.equal(changed.reused,false);assert.equal(reused.reused,true);ciNear(f(first,'OPE').totalMassKg,1);ciNear(f(changed,'OPE').totalMassKg,2);ciNear(f(changed,'BASE').totalMassKg,1);ciNear(f(changed,'OPE').nodeResults.A.reaction[2],20);ciNear(f(changed,'BASE').nodeResults.A.reaction[2],10);
 const native=runNetworkSolverJob({method,payload:payload(altered),rows:external});ciNear(native.results.cases.OPE.frame.results.nodeResults.A.reaction[2],20);
 const mutable=[{...row}],single={geometry,settings:baseSettings},before=cache(owner,'spatial-frame-3d',single,mutable);mutable[0].weightKgPerM=3;const after=cache(owner,'spatial-frame-3d',single,mutable);
 assert.equal(after.reused,false);ciNear(before.result.results.nodeResults.A.reaction[2],10);ciNear(after.result.results.nodeResults.A.reaction[2],30);assert.equal(JSON.stringify(row),source);
});

import {settingsFor} from '../src/engine/frame/loadCases.js';
import {solveProjectCases} from '../src/engine/frame/projectCases.js';
import {supportExtrema,supportExtremaCsv} from '../src/engine/frame/supportExtrema.js';
import {stationMembers,stationSeries,nodalMotion} from '../src/engine/frame/stationResults.js';
import {physicalPath,displacedPath} from '../pipetools/js/network3d/physicalPath.js';
test('E01 C1 identical independent and project cases preserve signed forces and explicit zero',()=>{
 const base={...settings,thermalEnabled:false,nodeOverrides:{B:{loads:{x:900,y:1000}}}},patch={nodeOverrides:{B:{loads:{x:0,z:-200}}}};
 const one=solvePipingLoadCasesKernel({geometry:g,baseSettings:base,cases:[{id:'P',category:'OPERATING',settings:patch}]}).results.cases.P.frame;
 const two=solveProjectCases(g,{frameSettings:base,cases:[{id:'P',kind:'OPERATING',settings:patch}]}).frames.P;
 assert.deepEqual(one.results.nodeResults,two.results.nodeResults);near(one.results.nodeResults.A.reaction[0],0);near(one.results.nodeResults.A.reaction[1],-1000);near(one.results.nodeResults.A.reaction[2],200);
});
test('E01 G1 partial pressure settings and member overrides preserve base properties and explicit zero',()=>{
 const base={pressure:{internalMPa:2,externalMPa:1,axialBasis:'AXIAL_INCLUDED_IN_FRAME'},pressureOverrides:{P:{internalMPa:3,externalMPa:1}},memberCaseOverrides:{P:{modulusMPa:200000}},nodeLoadTerms:[{id:'A'}]};
 const patch={pressure:{internalMPa:0},pressureOverrides:{P:{externalMPa:0}},memberCaseOverrides:{P:{thermalStrain:0}},nodeLoadTerms:[{id:'B'}]};
 const before=JSON.stringify([base,patch]),s=settingsFor(base,{settings:patch});
 assert.equal(s.pressure.internalMPa,0);assert.equal(s.pressure.externalMPa,1);assert.equal(s.pressureOverrides.P.internalMPa,3);assert.equal(s.pressureOverrides.P.externalMPa,0);assert.equal(s.memberCaseOverrides.P.modulusMPa,200000);assert.equal(s.memberCaseOverrides.P.thermalStrain,0);assert.equal(s.nodeLoadTerms.length,2);assert.equal(JSON.stringify([base,patch]),before);
});
test('E02 C2 cantilever recovered station values and global six-DOF motion retain sign',()=>{
 const f=solveSpatialFrameKernel(g,{...settings,nodeOverrides:{B:{loads:{z:-1000}}}}),m=stationMembers(f).find(x=>x.id==='P'),series=stationSeries(m,'bendingYNmm').flatMap(x=>x.points);
 near(Math.abs(series[0].value),1e6);near(series.at(-1).value,0);near(nodalMotion(f,g).find(x=>x.nodeId==='B').translationMm[2],-1000*1000**3/(3*200000*Math.PI/64*(100**4-90**4)));assert.ok(series.length>=2);
});
test('E02 C3 circular route and actual displaced mesh preserve arc not chord',()=>{
 const nodes=[{id:'A',x:1000,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:0,y:1000,z:0}],s={...pipe,type:'ELBOW',meta:{arc:{centerMm:[0,0,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1}},geometry={unit:'mm',nodes,segments:[s]},path=physicalPath(s,...nodes);
 near(path[Math.floor(path.length/2)][0],1000/Math.sqrt(2));near(path[Math.floor(path.length/2)][1],1000/Math.sqrt(2));
 const f=solveSpatialFrameKernel(geometry,{...settings,arcMaxAngleDeg:5,nodeOverrides:{B:{loads:{z:-1000}}}}),deformed=displacedPath(s,f,1);
 assert.equal(deformed.length,19);near(deformed[0][0],1000);near(deformed.at(-1)[2],f.results.nodeResults.B.displacement[2]);
});
test('E03 C4 signed extrema carry actual simultaneous case vectors, not mixed vector',()=>{
 const rows=[{nodeId:'A',caseId:'X',status:'CALCULATED',pointMm:[0,0,0],forceN:[100,-20,3],momentNmm:[4,5,6]},{nodeId:'A',caseId:'Y',status:'CALCULATED',pointMm:[0,0,0],forceN:[-90,200,-4],momentNmm:[-5,6,7]}],a=supportExtrema(rows)[0];
 assert.equal(a.axes.Fx.min.value,-90);assert.equal(a.axes.Fx.max.case.caseId,'X');assert.deepEqual(a.axes.Fy.max.case.forceN,[-90,200,-4]);assert.deepEqual(a.axes.Mx.min.case.momentNmm,[-5,6,7]);assert.match(supportExtremaCsv([a]),/"Y"/);
});
test('E03 G2 incomplete or mismatched reference-point wrenches remain explicit unavailable',()=>{
 const base={nodeId:'A',caseId:'OK',pointMm:[0,0,0],forceN:[0,0,0],momentNmm:[0,0,0]},a=supportExtrema([base,{...base,caseId:'BAD',pointMm:[0,1,0],momentNmm:[1000,0,0]},{...base,caseId:'MISSING',forceN:null}])[0];
 assert.equal(a.cases.length,1);assert.equal(a.unavailable.length,2);assert.equal(a.axes.Mx.max.value,0);
});
