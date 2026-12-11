import test from 'node:test';import assert from 'node:assert/strict';
import {solveFlexibilityCases} from '../src/engine/flexibility/canonicalProject.js';
import {solvePipingLoadCasesKernel} from '../src/engine/frame/loadCases.js';
import {memberPressure} from '../src/engine/frame/pressureStress.js';
import {resolveCodeAllowable} from '../src/engine/frame/codeStress.js';
const edition='ASME B31.3-2022',A=Math.PI*5*95,Z=Math.PI*(100**4-90**4)/3200,near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b)),a+' != '+b);
const settings={codeEdition:edition,modulusMPa:200000,shearModulusMPa:80000,poisson:.25,thermalEnabled:false,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,accelerationMmS2:[0,0,0],pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',tOperate:70};
const spec={edition,material:'Explicit',allowableSource:'Analytical allowable input, not ASME table values',factorSource:'Analytical benchmark',internalAllowanceMm:0,externalAllowanceMm:0,referenceModulusMPa:200000,sustainedAllowableMPa:100,occasionalAllowableMPa:120,rangeAllowableMPa:150};
const geometry=(loads={x:1000,rz:100000},extra={})=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:1000,y:0,z:0,restraint:'FREE',meta:{loads}}],segments:[{id:'P',type:'PIPE',startNodeId:'A',endNodeId:'B',diameter:100,thickness:5,material:'Explicit',meta:{codeProperties:{...spec,...extra}}}]});
const run=(g,cases,ranges=[])=>[solveFlexibilityCases({geometry:g,baseSettings:settings,cases,ranges}),solvePipingLoadCasesKernel({geometry:g,baseSettings:settings,cases,ranges})];
for(const category of ['SUSTAINED','OCCASIONAL'])for(const [label,loads] of [['axial',{x:1000}],['bending',{rz:100000}],['torsion',{rx:100000}],['combined',{x:1000,rz:100000,rx:100000}]])test('E4 '+category+' '+label,()=>{const c={id:'C',category,occasionalIncludesSustained:true},expected=Math.hypot((loads.x??0)/A+(loads.rz??0)/Z,(loads.rx??0)/Z);for(const o of run(geometry(loads),[c])){const m=o.results.cases.C.members.P.codeStress;near(m.stressMPa,expected);near(m.allowableMPa,category==='SUSTAINED'?100:120);assert.ok(Number.isFinite(m.ratio),JSON.stringify({status:o.results.cases.C.frame.status,warnings:o.results.cases.C.frame.warnings,code:m}));near(m.ratio,expected/m.allowableMPa);}});
test('E4 occasional event basis required for utilization',()=>{for(const o of run(geometry(),[{id:'C',category:'OCCASIONAL'}])){const m=o.results.cases.C.members.P.codeStress;assert.ok(m.stressMPa>0);assert.equal(m.ratio,null);}});
test('E4 occasional allowable cannot silently inherit sustained',()=>{const m=resolveCodeAllowable({spec:{...spec,occasionalAllowableMPa:undefined},material:'Explicit',edition,temperatureF:70,category:'OCCASIONAL'});assert.equal(m.valueMPa,null);});
test('E4 exact grade mismatch no utilization, stress retained',()=>{for(const o of run(geometry({x:1000},{material:'Other'}),[{id:'C',category:'SUSTAINED'}])){const m=o.results.cases.C.members.P.codeStress;near(m.stressMPa,1000/A);assert.equal(m.ratio,null);}});
test('E4 pressure design same helper and actual section',()=>{const c={id:'C',category:'SUSTAINED',pressureMPa:2,pressureAxialBasis:'MEMBRANE',pressureDesign:{allowableMPa:100,qualityFactor:1,weldStrengthFactor:1,coefficientY:.4,corrosionMm:1,millTolerancePct:12.5,source:'Analytical input'}},expected=(2*100/(2*(100+2*.4))+1)/.875;for(const o of run(geometry({}),[c]))near(o.results.cases.C.members.P.pressureDesign.requiredNominalMm,expected);});
test('E4 displacement signed range and separate allowable',()=>{const cases=[{id:'A',category:'OPERATING',settings:{nodeOverrides:{B:{loads:{x:-1000,rz:0}}}}},{id:'B',category:'OPERATING',settings:{nodeOverrides:{B:{loads:{x:1000,rz:0}}}}}],ranges=[{id:'R',from:'A',to:'B',displacementOnly:true}];for(const o of run(geometry({}),cases,ranges)){const m=o.results.ranges.R.members.P.codeStress;near(m.stressMPa,2000/A);near(m.allowableMPa,150);}});
test('E4 changed pressure basis prevents displacement-only ratio',()=>{const cases=[{id:'A',category:'OPERATING',pressureMPa:0},{id:'B',category:'OPERATING',pressureMPa:2,pressureAxialBasis:'MEMBRANE'}],ranges=[{id:'R',from:'A',to:'B',displacementOnly:true}];for(const o of run(geometry(),cases,ranges)){const m=o.results.ranges.R.members.P.codeStress;assert.equal(m.ratio,null);}});
test('E4 no selected edition leaves nominal result available',()=>{const o=solveFlexibilityCases({geometry:geometry(),baseSettings:{...settings,codeEdition:'SCREENING'},cases:[{id:'C',category:'SUSTAINED'}]});assert.ok(o.results.cases.C.frame.results.nodeResults);assert.equal(o.results.cases.C.members.P,undefined);});
test('E4 unsupported component does not claim code utilization',()=>{const g=geometry();g.segments[0].type='TEE';for(const o of run(g,[{id:'C',category:'SUSTAINED'}]))assert.equal(o.results.cases.C.members.P.codeStress.ratio,null);});

test('E4 exact zero pressure needs no thrust ownership warning or incomplete load basis',()=>{const sec={nominalOD:100,effectiveWall:5},s={id:'P',type:'PIPE',meta:{}};for(const mode of ['MEMBRANE','ALREADY_IN_FRAME',undefined]){const r=memberPressure(s,sec,200000,.25,{pressureMPa:0,pressureAxialBasis:mode});assert.equal(r.incomplete,false);assert.deepEqual(r.warnings,[]);assert.equal(r.state.axialMembraneMPa,0);}const r=memberPressure(s,sec,200000,.25,{pressureMPa:2,pressureAxialBasis:'MEMBRANE'});assert.equal(r.incomplete,true);assert.ok(r.warnings.length);});

test('E4 effective case material identity must match allowable source',()=>{for(const o of run(geometry({x:1000}),[{id:'C',category:'SUSTAINED',settings:{memberCaseOverrides:{P:{material:'Other exact grade'}}}}])){const m=o.results.cases.C.members.P.codeStress;near(m.stressMPa,1000/A);assert.equal(m.ratio,null);assert.match(m.warnings.join(';'),/exact material/i);}});

test('R03 C3B operating and hydro physical state pressure and fluid ownership across methods',()=>{
 const g=geometry({}),cases=[{id:'OPE',category:'OPERATING',pressureMPa:0,settings:{fluidDensityOverrideKgM3:0}},{id:'HYD',category:'HYDROTEST',pressureMPa:2,pressureAxialBasis:'MEMBRANE',settings:{fluidDensityOverrideKgM3:1000}}];
 const expectedVM=Math.sqrt(3)*2*50**2/(50**2-45**2),wet=Math.PI*45**2*1000*1e-9*1000;
 for(const o of run(g,cases)){const a=o.results.cases.OPE.stateScreens.rows.P,b=o.results.cases.HYD.stateScreens.rows.P;near(a.fluidKg,0);near(b.fluidKg,wet);near(a.nominalPressureCombinedVMMPa,0);near(b.nominalPressureCombinedVMMPa,expectedVM);assert.equal(b.codeCompliance,'NOT_ASSESSED');}
});
test('R03 C3B rigid fluid density override recomputes volume and never claims local stress',()=>{
 const g=geometry({});g.segments[0]={...g.segments[0],type:'RIGID',meta:{massKg:10,fluidMassKg:2,fluidVolumeMm3:4000000,massCenterFraction:.5,insulationMm:0}};
 const cases=[{id:'DRY',category:'OPERATING',settings:{fluidDensityOverrideKgM3:0}},{id:'HYD',category:'HYDROTEST',settings:{fluidDensityOverrideKgM3:1000}}];
 for(const o of run(g,cases)){const dry=o.results.cases.DRY.stateScreens.rows.P,wet=o.results.cases.HYD.stateScreens.rows.P;near(dry.fluidKg,0);near(wet.fluidKg,4);assert.equal(wet.nominalMechanicalVMMPa,null);assert.equal(wet.nominalPressureCombinedVMMPa,null);near(o.results.cases.HYD.frame.results.totalMassKg,14);}
 delete g.segments[0].meta.fluidVolumeMm3;
 for(const o of run(g,cases)){const row=o.results.cases.HYD.stateScreens.rows.P;assert.equal(row.fluidKg,null);assert.equal(row.status,'PARTIAL');}
});

test('R03 C3B pressure plus bending uses physical section bending resultant and signed fibers',()=>{
 const g=geometry({rz:100000}),c={id:'HYD',category:'HYDROTEST',pressureMPa:2,pressureAxialBasis:'MEMBRANE',settings:{fluidDensityOverrideKgM3:1000}};
 const a=45,b=50,P=2,hoop=P*(a*a+b*b)/(b*b-a*a),radial=-P,axial=P*a*a/(b*b-a*a),bend=100000/Z*a/b;
 const expected=Math.max(...[-1,1].map(sign=>{const z=axial+sign*bend;return Math.sqrt(((z-hoop)**2+(hoop-radial)**2+(radial-z)**2)/2);}));
 for(const o of run(g,[c])){const row=o.results.cases.HYD.stateScreens.rows.P;near(row.nominalPressureCombinedVMMPa,expected);assert.ok(row.nominalMechanicalVMMPa>0);}
});

test('R03 C3B explicit case pressure zero and axial ownership override archived member pressure',()=>{
 const g=geometry({});g.segments[0].meta.pressure={internalMPa:1,axialBasis:'MEMBRANE_ONLY'};
 const cases=[{id:'EMPTY',category:'OPERATING',pressureMPa:0,pressureAxialBasis:'MEMBRANE'},{id:'HYD',category:'HYDROTEST',pressureMPa:2,pressureAxialBasis:'ALREADY_IN_FRAME',settings:{fluidDensityOverrideKgM3:1000}}];
 for(const o of run(g,cases)){const a=o.results.cases.EMPTY.stateScreens.rows.P,b=o.results.cases.HYD.stateScreens.rows.P;near(a.nominalPressureCombinedVMMPa,0);assert.equal(a.pressureStates[0].internalMPa,0);assert.equal(b.pressureStates[0].internalMPa,2);assert.equal(b.pressureStates[0].axialBasis,'AXIAL_INCLUDED_IN_FRAME');assert.equal(b.pressureStates[0].axialMembraneMPa,0);}
});

test('R03 C3B case ownership-only edit preserves inherited scalar pressure',()=>{
 const c={id:'OPE',category:'OPERATING',pressureAxialBasis:'MEMBRANE'};
 for(const solve of [solveFlexibilityCases,solvePipingLoadCasesKernel]){const o=solve({geometry:geometry({}),baseSettings:{...settings,pressureMPa:2},cases:[c]});const row=o.results.cases.OPE.stateScreens.rows.P;assert.equal(row.pressureStates[0].internalMPa,2);assert.equal(row.pressureStates[0].axialBasis,'MEMBRANE_ONLY');near(row.nominalPressureCombinedVMMPa,Math.sqrt(3)*2*50**2/(50**2-45**2));}
});

test('D30 C3 sixty achieved physical family/state/method records',()=>{
 const definitions=[['OPE','OPERATING',0,0,0],['HYD','HYDROTEST',2,1000,0],['HOT_LOAD','OPERATING',1,800,1000],['REVERSED','OPERATING',1,800,-1000],['EMPTY_LOAD','OPERATING',0,0,500],['HYD_LOAD','HYDROTEST',2,1000,-500]];
 const cases=definitions.map(([id,category,pressureMPa,fluidDensityOverrideKgM3,x])=>({id,category,pressureMPa,pressureAxialBasis:'MEMBRANE',settings:{fluidDensityOverrideKgM3,nodeOverrides:{B:{loads:{x}}}}}));
 let count=0;
 for(const family of ['PIPE','ELBOW','REDUCER','RIGID','TEE']){
  const g=geometry({}),m=g.segments[0];m.type=family;let volume=Math.PI*45**2*1000;
  if(family==='ELBOW'){g.nodes[1].y=1000;m.meta.arc={centerMm:[0,1000,0],normal:[0,0,1],sweepRad:Math.PI/2};volume=Math.PI*45**2*1000*Math.PI/2;}
  if(family==='REDUCER'){m.meta.outletOdMm=60;m.meta.outletWallMm=3;volume=Math.PI*1000*(45**2+45*27+27**2)/3;}
  if(family==='RIGID'){m.meta={massKg:10,fluidVolumeMm3:4000000,massCenterFraction:.5,insulationMm:0};volume=4000000;}
  if(family==='TEE'){g.nodes.push({id:'C',x:1000,y:500,z:0,restraint:'FREE'});g.segments.push({id:'BR',type:'PIPE',startNodeId:'B',endNodeId:'C',diameter:60,thickness:3,material:'Explicit',meta:{}});}
  for(const o of run(g,cases))for(const c of cases){const row=o.results.cases[c.id].stateScreens.rows.P;assert.equal(row.family,family);near(row.fluidKg,volume*c.settings.fluidDensityOverrideKgM3*1e-9);near(o.results.cases[c.id].frame.results.nodeResults.A.reaction[0],-c.settings.nodeOverrides.B.loads.x);assert.equal(row.codeCompliance,'NOT_ASSESSED');if(family==='RIGID')assert.equal(row.nominalMechanicalVMMPa,null);else{assert.ok(Number.isFinite(row.nominalMechanicalVMMPa));assert.ok(Number.isFinite(row.mechanicalPeak.stationMm)&&row.mechanicalPeak.stationMm>=0);assert.ok(row.mechanicalPeak.stationMm<= (family==='ELBOW'?Math.PI*500:1000)+1e-7);}if(family!=='PIPE')assert.equal(row.status,'PARTIAL');if(c.id==='HYD'&&family==='REDUCER')assert.equal(row.nominalPressureCombinedVMMPa,null);count++;}
 }
 assert.equal(count,60);console.log('D30_PHYSICAL_FAMILY_STATES PASS '+count);
});

import {frameDecision} from '../pipetools/js/common/designDecision.js';
test('D30 G2 two-method results separate unavailable code ratios and expose signed range identity',()=>{
 for(const o of run(geometry({x:1000},{material:'Other'}),[{id:'C',category:'SUSTAINED',allowableMPa:100}])){
  const d=frameDecision({},o);assert.equal(d.assessment,null);assert.equal(d.codeCoverage.requested,1);assert.equal(d.codeCoverage.available,0);
 }
 const cases=[{id:'A',category:'OPERATING',settings:{nodeOverrides:{B:{loads:{x:-1000,rz:0}}}}},{id:'B',category:'OPERATING',settings:{nodeOverrides:{B:{loads:{x:1000,rz:0}}}}}],ranges=[{id:'R',from:'A',to:'B',displacementOnly:true}];
 for(const o of run(geometry({}),cases,ranges)){const d=frameDecision({},o);assert.equal(d.codeCoverage.requested,1);assert.equal(d.codeCoverage.available,1);assert.equal(d.assessment.caseKind,'RANGE');assert.equal(d.assessment.caseId,'R');assert.equal(d.assessment.from,'A');assert.equal(d.assessment.to,'B');near(d.assessment.ratio,2000/A/150);}
});

test('D33-V pressure owner and range endpoint material retained across actual methods',()=>{
 const cases=[{id:'A',category:'OPERATING',pressureMPa:0,settings:{nodeOverrides:{B:{loads:{x:-1000,rz:0}}}}},{id:'B',category:'OPERATING',pressureMPa:0,settings:{nodeOverrides:{B:{loads:{x:1000,rz:0}}}}}],ranges=[{id:'R',from:'A',to:'B',displacementOnly:true}];
 for(const o of run(geometry({}),cases,ranges)){const m=o.results.ranges.R.members.P.codeStress;near(m.stressMPa,2000/A);assert.equal(m.pressureBasis.pressureMPa,0);assert.equal(m.loadCategory,'DISPLACEMENT_RANGE');}
 const changed=cases.map(c=>c.id==='A'?{...c,settings:{...c.settings,memberCaseOverrides:{P:{material:'Other explicit grade'}}}}:c);
 for(const o of run(geometry({}),changed,ranges)){const m=o.results.ranges.R.members.P.codeStress;near(m.stressMPa,2000/A);assert.equal(m.ratio,null);assert.equal(m.loadBasisComplete,false);}
});

import {sameDisplacementPressure} from '../src/engine/frame/codeStress.js';
test('D36 C3 known endpoint pressure authority rejects unknown, changed and unsupported conditions',()=>{
 const p=(pressureMPa,pressureAxialBasis,externalMPa)=>({pressureMPa,pressureAxialBasis,externalMPa});
 assert.equal(sameDisplacementPressure(p(undefined),p(undefined)),false);
 assert.equal(sameDisplacementPressure(p(0,'OPEN_END'),p(0)),true);
 assert.equal(sameDisplacementPressure(p(2,'OPEN_END'),p(2,'OPEN_END')),false);
 assert.equal(sameDisplacementPressure(p(2,'MEMBRANE'),p(2,'ALREADY_IN_FRAME')),false);
 assert.equal(sameDisplacementPressure(p(2,'MEMBRANE',1),p(2,'MEMBRANE',1)),false);
 assert.equal(sameDisplacementPressure(p(2,'MEMBRANE'),p(2,'MEMBRANE')),true);
});
test('D36 G2 three actual signed ranges in both methods preserve endpoint direction and known pressure',()=>{
 const cases=[{id:'COLD',category:'OPERATING',pressureMPa:0,settings:{nodeOverrides:{B:{loads:{x:-1000,rz:0}}}}},{id:'ZERO',category:'OPERATING',pressureMPa:0,settings:{nodeOverrides:{B:{loads:{x:0,rz:0}}}}},{id:'HOT',category:'OPERATING',pressureMPa:0,settings:{nodeOverrides:{B:{loads:{x:1000,rz:0}}}}}],ranges=[{id:'CH',from:'COLD',to:'HOT',displacementOnly:true},{id:'HC',from:'HOT',to:'COLD',displacementOnly:true},{id:'ZH',from:'ZERO',to:'HOT',displacementOnly:true}];
 for(const o of run(geometry({}),cases,ranges))for(const [id,expected] of [['CH',2000],['HC',-2000],['ZH',1000]]){
  const q=o.results.ranges[id],m=q.members.P.codeStress;near(m.Sa,expected/A);near(m.stressMPa,Math.abs(expected)/A);near(m.ratio,Math.abs(expected)/A/150);assert.equal(m.pressureBasis.pressureMPa,0);assert.equal(q.from,ranges.find(r=>r.id===id).from);
 }
});

import {nominalRangePressure} from '../src/engine/frame/nominalRangePressure.js';
test('R04-N13 C1 actual dual-method sourced indices sustained and occasional equations',()=>{const extra={sustainedAxial:1.5,sustainedInPlane:2,sustainedOutOfPlane:2,sustainedTorsion:1.25},loads={x:1000,rz:100000,rx:100000},expected=Math.hypot(1.5*1000/A+2*100000/Z,1.25*100000/Z);for(const category of ['SUSTAINED','OCCASIONAL'])for(const o of run(geometry(loads,extra),[{id:'C',category,occasionalIncludesSustained:true}])){const m=o.results.cases.C.members.P.codeStress;near(m.stressMPa,expected);near(m.ratio,expected/(category==='SUSTAINED'?100:120));assert.equal(m.factors.source,'Analytical benchmark');}});
test('R04-N13 C2 actual pressure ownership change invalidates displacement equation ratio',()=>{const g=geometry({x:1000}),cases=[{id:'A',pressureMPa:2,pressureAxialBasis:'MEMBRANE'},{id:'B',pressureMPa:2,pressureAxialBasis:'CLOSED_END_EXTENSION'}];for(const o of run(g,cases,[{id:'R',from:'A',to:'B',displacementOnly:true,allowableMPa:100}])){const m=o.results.ranges.R.members.P;assert.equal(m.nominalPressureBasis.state,'CHANGED');assert.equal(m.codeStress.ratio,null);assert.ok(Number.isFinite(m.codeStress.stressMPa));}});
test('R04-N13 C3 one-sided unknown pressure has explicit warning',()=>{const r=nominalRangePressure(null,{internalMPa:0});assert.equal(r.state,'UNSPECIFIED');assert.match(r.warnings.join(' '),/One endpoint/);});
test('R04-N13 G1 invalid negative pressure never becomes complete',()=>assert.equal(nominalRangePressure({internalMPa:-1},{internalMPa:-1}).state,'UNSUPPORTED'));
test('R04-N13 G2 same explicit closed end state unchanged',()=>assert.equal(nominalRangePressure({P:2,ownership:'CLOSED_END_EXTENSION'},{internalMPa:2,axialBasis:'CLOSED_END_EXTENSION'}).state,'UNCHANGED'));

test('R04-N14 C1 actual sourced curved elbow under pure in-plane moment',()=>{const g=geometry({rz:100000},{sustainedAxial:1,sustainedInPlane:2,sustainedOutOfPlane:2,sustainedTorsion:1});g.nodes[1].y=1000;g.segments[0].type='ELBOW';Object.assign(g.segments[0].meta,{arc:{centerMm:[0,1000,0],normal:[0,0,1],sweepRad:Math.PI/2},bendFactors:{source:'Analytical sourced elbow factors',flexibilityInPlane:2,flexibilityOutOfPlane:2,sifInPlane:2,sifOutOfPlane:2}});for(const o of run(g,[{id:'C',category:'SUSTAINED'}])){const c=o.results.cases.C,rows=Object.values(c.members).map(m=>m.codeStress).filter(Boolean);assert.ok(rows.length);for(const m of rows){near(m.stressMPa,2*100000/Z);near(m.ratio,2*100000/Z/100);assert.equal(m.assessmentSource.componentType,'ELBOW');assert.equal(m.assessmentSource.flexibilitySource,'Analytical sourced elbow factors');}near(c.frame.results.nodeResults.A.reaction[5],-100000);}});
test('R04-N14 C2 actual reducer nominal result retained with unsupported code component',()=>{const g=geometry({x:1000});g.segments[0].type='REDUCER';Object.assign(g.segments[0].meta,{outletOdMm:60,outletWallMm:3});for(const o of run(g,[{id:'C',category:'SUSTAINED',allowableMPa:100}])){const c=o.results.cases.C,rows=Object.values(c.members).map(m=>m.codeStress).filter(Boolean);assert.ok(c.frame.results.nodeResults);assert.ok(rows.some(m=>m.assessmentSource.componentType==='REDUCER'&&m.ratio===null));near(c.frame.results.nodeResults.A.reaction[0],-1000);}});
test('R04-N14 C3 actual unsupported tee retains numerical frame and source type',()=>{const g=geometry({x:1000});g.segments[0].type='TEE';for(const o of run(g,[{id:'C',category:'SUSTAINED'}])){const c=o.results.cases.C,m=c.members.P.codeStress;assert.equal(m.assessmentSource.componentType,'TEE');assert.equal(m.ratio,null);assert.ok(c.frame.results.nodeResults);}});
test('R04-N14 G1 actual straight assessment identifies exact material and corrosion basis',()=>{for(const o of run(geometry(),[{id:'C',category:'SUSTAINED'}])){const m=o.results.cases.C.members.P.codeStress;assert.equal(m.assessmentSource.material,'Explicit');assert.equal(m.assessmentSource.internalAllowanceMm,0);assert.equal(m.assessmentSource.externalAllowanceMm,0);}});
test('R04-N14 G2 actual displacement range retains supplied reference modulus',()=>{for(const o of run(geometry(),[{id:'A'},{id:'B'}],[{id:'R',from:'A',to:'B',displacementOnly:true}]))assert.equal(o.results.ranges.R.members.P.codeStress.assessmentSource.referenceModulusMPa,200000);});

import {sameRangeFittingBasis,evaluateB313Member} from '../src/engine/frame/codeStress.js';
const r04N15Factors={source:'Analytical sourced elbow factors',flexibilityInPlane:2,flexibilityOutOfPlane:2,sifInPlane:2,sifOutOfPlane:2};
test('R04-N15 C1 actual ARC source type uses same sourced curved equation',()=>{const g=geometry({rz:100000},{sustainedAxial:1,sustainedInPlane:2,sustainedOutOfPlane:2,sustainedTorsion:1});g.nodes[1].y=1000;g.segments[0].type='ARC';Object.assign(g.segments[0].meta,{arc:{centerMm:[0,1000,0],normal:[0,0,1],sweepRad:Math.PI/2},bendFactors:r04N15Factors});for(const o of run(g,[{id:'C',category:'SUSTAINED'}])){const c=o.results.cases.C,rows=Object.values(c.members).map(m=>m.codeStress).filter(Boolean);assert.ok(rows.length);assert.ok(rows.every(m=>m.assessmentSource.componentType==='ARC'));near(Math.max(...rows.map(m=>m.stressMPa)),2*100000/Z);near(c.frame.results.nodeResults.A.reaction[5],-100000);}});
test('R04-N15 C2 changed explicit elbow flexibility invalidates range utilization with stress retained',()=>{const g=geometry({}, {rangeAxial:1,rangeInPlane:2,rangeOutOfPlane:2,rangeTorsion:1}),source={...g.segments[0],type:'ELBOW',meta:{...g.segments[0].meta,arc:{sweepRad:Math.PI/2},bendFactors:r04N15Factors}},member={type:'ELBOW',propertyTrace:{material:'Explicit'},E_MPa:200000,lengthMm:1000,recoverySection:{odMm:100,nominalWallMm:5},bendFactors:r04N15Factors,localEndForces:[0,0,0,0,0,-100000,0,0,0,0,0,100000],distributedLoad:[0,0,0]},coldMember={...member,bendFactors:{...r04N15Factors,flexibilityInPlane:3}},r=evaluateB313Member({member,coldMember,source,settings,category:'DISPLACEMENT_RANGE',displacementOnly:true,pressureMPa:0});near(r.stressMPa,2*100000/Z);assert.equal(r.ratio,null);assert.match(r.warnings.join(' '),/Endpoint bend factors differ/);});
test('R04-N15 C3 section dimension change retains signed stress without utilization',()=>{const source=geometry().segments[0],member={type:'PIPE',propertyTrace:{material:'Explicit'},E_MPa:200000,lengthMm:1000,recoverySection:{odMm:100,nominalWallMm:5},localEndForces:[-1000,0,0,0,0,0,1000,0,0,0,0,0],distributedLoad:[0,0,0]},r=evaluateB313Member({member,coldMember:{...member,recoverySection:{odMm:100,nominalWallMm:4}},source,settings,category:'DISPLACEMENT_RANGE',displacementOnly:true,pressureMPa:0});near(r.stressMPa,1000/A);assert.equal(r.ratio,null);assert.match(r.warnings.join(' '),/Endpoint section dimensions differ/);});
test('R04-N15 G1 reordered equal source factors retain same basis',()=>assert.equal(sameRangeFittingBasis({bendFactors:r04N15Factors},{bendFactors:Object.fromEntries(Object.entries(r04N15Factors).reverse())}),true));
test('R04-N15 G2 absent cold factor source never establishes common basis',()=>assert.equal(sameRangeFittingBasis({bendFactors:r04N15Factors},{}),false));
