import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveMemberConstitutive} from '../src/engine/project/resolvedMemberProperties.js';
import {massForSegment} from '../src/engine/props/sectionProps.js';
import {resolveSegmentMechanics} from '../src/engine/frame/stiffness3d.js';
import {compileCanonicalFlexibility,solveCanonicalFlexibility} from '../src/engine/flexibility/canonicalProject.js';
import {solveSpatialFrameKernel} from '../src/engine/frame/solveSpatialFrame.js';
const D=114.3,t=6.02,L=1000,A=Math.PI*t*(D-t),E=200000,G=80000;
const pipe={id:'P',startNodeId:'A',endNodeId:'B',type:'PIPE',diameter:D,thickness:t,material:'Explicit test material',meta:{}};
const settings={modulusMPa:E,shearModulusMPa:G,poisson:.25,thermalEnabled:false,accelerationMmS2:[0,0,-10000],fluidDensityKgM3:0,insulationMm:0};
const geom=s=>({unit:'mm',nodes:[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:L,y:0,z:0,restraint:'FREE'}],segments:[s]});
const near=(a,b)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-7*Math.max(1,Math.abs(b)),a+' != '+b);
const compare=(s,o)=>{const f=resolveSegmentMechanics(s,L,o),p=compileCanonicalFlexibility(geom(s),o),m=p.project.members[0],rec=p.records.P;near(f.E,m.section.E);near(f.G,m.section.G);near(f.strain,m.thermalStrain);assert.deepEqual(f.trace,rec.material);assert.deepEqual(f.pressure,rec.pressure);near(f.mass.totalKg,rec.mass.totalKg);return {f,p,rec};};
test('R02-B1 common case override precedence incl zero',()=>{const s={...pipe,meta:{modulusMPa:180000,thermalStrain:.001,poisson:.22,tOperate:200,tInstall:70}};const {f}=compare(s,{...settings,thermalEnabled:true,comparisonModulusMPa:190000,caseThermalStrain:0,caseOperateF:300});near(f.E,190000);near(f.strain,0);assert.equal(f.trace.operatingF,300);assert.equal(f.trace.E,'COMMON_REFERENCE_MODULUS');assert.equal(f.trace.strain,'USER_OVERRIDE');});
test('R02-B1 member and derived thermal precedence',()=>{const s={...pipe,meta:{modulusMPa:180000,thermalStrain:.002,thermalDerived:true}};const o={...settings,thermalEnabled:true,thermalStrain:.001};const f=compare(s,o).f;near(f.E,E);near(f.strain,.001);const g=compare({...s,meta:{...s.meta,explicitModulusOverride:true,explicitStrainOverride:true}},o).f;near(g.E,180000);near(g.strain,.002);});
test('R02-B1 sourced material curve uses operating case and installation temperature',()=>{const s={...pipe,meta:{materialCurves:{source:'Independent analytical benchmark inputs',modulusPsi:[[70,30e6],[300,20e6]],expansion:[[70,0],[300,1.2]]},tOperate:300,tInstall:70}};const f=compare(s,{...settings,modulusMPa:undefined,thermalEnabled:true}).f;near(f.E,20e6*.006894757293168);near(f.strain,.001);assert.equal(f.trace.materialSource,'Independent analytical benchmark inputs');});
test('R02-B1 invalid unknown grade remains unavailable',()=>{const s={...pipe,meta:{tOperate:300,tInstall:70}};assert.throws(()=>resolveMemberConstitutive(s,{...settings,modulusMPa:undefined,allowFamilyScreening:false}));assert.throws(()=>compileCanonicalFlexibility(geom(s),{...settings,modulusMPa:undefined,allowFamilyScreening:false}));});
test('R02-B1 shared scalar pressure ownership and elastic extension',()=>{const f=compare(pipe,{...settings,pressureMPa:2,pressureAxialBasis:'CLOSED_END_EXTENSION'}).f;const sigma=2*(D-2*t)**2/(D**2-(D-2*t)**2);near(f.strain,.5*sigma/E);});
for(const density of [undefined,7850,8000])test('R02-B1 actual FEA and non-FEA gravity '+density,()=>{const o={...settings,densityKgM3:density},g=geom(pipe),a=solveSpatialFrameKernel(g,o),b=solveCanonicalFlexibility(g,o);assert.ok(a.results?.nodeResults,a.warnings?.join('; '));assert.ok(b.results?.nodeResults,b.warnings?.join('; '));const kg=A*1e-6*(density??0);near(a.results.totalMassKg,kg);near(b.results.totalMassKg,kg);near(a.results.nodeResults.A.reaction[2],kg*10);near(b.results.nodeResults.A.reaction[2],kg*10);near(a.results.nodeResults.A.reaction[4],-kg*10*L/2);near(b.results.nodeResults.A.reaction[4],-kg*10*L/2);const m=massForSegment(pipe,L,o);assert.equal(m.dryMassKnown,density!=null);if(density==null){assert.equal(b.results.inputRecords.P.mass.steelKg,null);assert.equal(a.results.massProperties.rows[0].dryKg,null);assert.equal(a.status,'PARTIAL');assert.equal(b.status,'PARTIAL');}});
test('R02-B1 explicit zero or rate supersedes missing density',()=>{for(const meta of [{massKg:0},{massKgPerM:5}]){const x=compare({...pipe,meta},settings).rec.mass;assert.equal(x.dryMassKnown,true);near(x.steelKg,meta.massKg??meta.massKgPerM);}});
test('R02-B1 mixed unknown thermal case preserves same mechanical-only basis',()=>{const g=geom({...pipe,id:'P1',endNodeId:'M',meta:{thermalStrain:.001}});g.nodes.splice(1,0,{id:'M',x:500,y:0,z:0,restraint:'FREE'});g.segments.push({...pipe,id:'P2',startNodeId:'M'});const o={...settings,thermalEnabled:true,allowFamilyScreening:false,densityKgM3:7850,accelerationMmS2:[0,0,0]},a=solveSpatialFrameKernel(g,o),b=solveCanonicalFlexibility(g,o);assert.ok(a.results?.nodeResults&&b.results?.nodeResults);assert.equal(a.results.thermalLoadBasis,'MECHANICAL_ONLY_MISSING_THERMAL');assert.equal(b.results.thermalLoadBasis,a.results.thermalLoadBasis);assert.deepEqual(b.results.missingThermalMembers,['P2']);near(a.results.nodeResults.B.displacement[0],0);near(b.results.nodeResults.B.displacement[0],0);});


// Stage 1 sealed analytical geometry: explicit benchmark properties, not catalogue defaults.
// Compare each native kernel to mechanics, not merely to the other kernel.
import {nodalMotion} from '../src/engine/frame/stationResults.js';
import {solveCommonStatic,solveCommonCases} from '../src/engine/flexibility/staticDispatch.js';
const SD=100,ST=10,SL=2000,SE=200000,SNU=.3,SG=SE/(2*(1+SNU)),SA=Math.PI*ST*(SD-ST),SI=Math.PI*(SD**4-(SD-2*ST)**4)/64,SJ=2*SI,SZ=SI/(SD/2);
const stageSettings={modulusMPa:SE,shearModulusMPa:SG,poisson:SNU,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,thermalEnabled:false,accelerationMmS2:[0,0,0]};
function witnessGeometry(points=[[0,0,0],[SL,0,0]],end='FREE',memberMeta={}){
 return {unit:'mm',nodes:points.map(([x,y,z],i)=>({id:'N'+i,x,y,z,restraint:i===0?'ANCHOR':i===points.length-1?end:'FREE'})),segments:points.slice(1).map((_,i)=>({id:'P'+i,startNodeId:'N'+i,endNodeId:'N'+(i+1),type:'PIPE',material:'Explicit Stage 1 benchmark',diameter:SD,thickness:ST,meta:{...memberMeta}}))};
}
function witnessSolve(method,g,settings={}){
 const f=solveCommonStatic(g,{...stageSettings,staticAnalysisMethod:method,...settings});
 assert.ok(f.results?.nodeResults,f.warnings?.join('; '));return f;
}
const wn=(f,id,k)=>f.results.nodeResults[id][k],load=(id,loads)=>({nodeOverrides:{[id]:{loads}}}),peakVM=f=>Math.max(...Object.values(f.results.memberResults??f.results.elementResults??{}).map(m=>m.nominalMaxEquivalentStressMPa??m.sampledNominalVMMPa).filter(Number.isFinite));
const close=(a,b,t=1e-5)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),a+' != '+b);
for(const method of ['physical-flexibility-cases','piping-load-cases']){
 const run=(g,s)=>witnessSolve(method,g,s),straight=(end='FREE')=>witnessGeometry(undefined,end),thermal={thermalEnabled:true,caseThermalStrain:.001};
 test('Stage1 B01 '+method+' free thermal expansion',()=>{const f=run(straight(),thermal);close(wn(f,'N1','displacement')[0],2);close(wn(f,'N0','reaction')[0],0);});
 test('Stage1 B02 '+method+' fixed thermal force',()=>{const f=run(straight('ANCHOR'),thermal);close(wn(f,'N0','reaction')[0],SE*SA*.001);close(wn(f,'N1','reaction')[0],-SE*SA*.001);close(peakVM(f),200);});
 test('Stage1 B03 '+method+' imposed movement',()=>{const f=run(straight('ANCHOR'),{nodeOverrides:{N1:{movement:{x:.5}}}});close(wn(f,'N1','displacement')[0],.5);close(wn(f,'N0','reaction')[0],-SE*SA*.5/SL);});
 test('Stage1 B04 '+method+' thermal spring equilibrium',()=>{const k=SE*SA/SL,u=2*k/(k+1000),f=run(straight(),{...thermal,nodeOverrides:{N1:{springs:{x:1000}}}});close(wn(f,'N1','displacement')[0],u);close(wn(f,'N1','reaction')[0],-1000*u);});
 test('Stage1 B05 '+method+' uniform simply supported beam',()=>{const g=witnessGeometry([[0,0,0],[1000,0,0],[SL,0,0]],'GUIDE_X',{massKgPerM:500});g.nodes[0].restraint='PIN';const f=run(g,{accelerationMmS2:[0,0,-10000],nodeOverrides:{N0:{restraint:{rx:true}}}});close(wn(f,'N0','reaction')[2],5000);close(wn(f,'N2','reaction')[2],5000);close(wn(f,'N1','displacement')[2],-5*5*SL**4/(384*SE*SI));close(peakVM(f),5*SL**2/(8*SZ));});
 test('Stage1 B06 '+method+' cantilever transverse point force',()=>{const f=run(straight(),load('N1',{z:-10000}));close(wn(f,'N1','displacement')[2],-10000*SL**3/(3*SE*SI));close(wn(f,'N0','reaction')[4],-10000*SL);});
 test('Stage1 B07 '+method+' axial force',()=>{const f=run(straight(),load('N1',{x:10000}));close(wn(f,'N1','displacement')[0],10000*SL/(SE*SA));close(peakVM(f),10000/SA);});
 test('Stage1 B08 '+method+' pure bending',()=>{const f=run(straight(),load('N1',{ry:1e6}));close(peakVM(f),1e6/SZ);close(wn(f,'N0','reaction')[4],-1e6);});
 test('Stage1 B09 '+method+' pure torsion',()=>{const f=run(straight(),load('N1',{rx:1e6}));close(nodalMotion(f,straight()).find(r=>r.nodeId==='N1').rotationRad[0],1e6*SL/(SG*SJ));close(peakVM(f),Math.sqrt(3)*1e6/(2*SZ));});
 test('Stage1 B10 '+method+' combined bending and torsion',()=>{const f=run(straight(),load('N1',{ry:1e6,rx:1e6}));close(peakVM(f),Math.hypot(1e6/SZ,Math.sqrt(3)*1e6/(2*SZ)));});
 const sigma=2*(SD-2*ST)**2/(SD**2-(SD-2*ST)**2);
 test('Stage1 B11 '+method+' closed-end pressure extension',()=>{const f=run(straight(),{pressure:{internalMPa:2,externalMPa:0,axialBasis:'CLOSED_END_EXTENSION'}});close(wn(f,'N1','displacement')[0],(1-2*SNU)*sigma*SL/SE);close(wn(f,'N0','reaction')[0],0);});
 test('Stage1 B12 '+method+' open-end Poisson contraction',()=>{const f=run(straight(),{pressure:{internalMPa:2,externalMPa:0,axialBasis:'OPEN_END'}});close(wn(f,'N1','displacement')[0],-2*SNU*sigma*SL/SE);close(wn(f,'N0','reaction')[0],0);});
 test('Stage1 B13 '+method+' signed moment case ranges',()=>{const cases=[['A',4e6],['B',-6e6],['C',1e6]].map(([id,ry])=>({id,category:'OPERATING',settings:load('N1',{ry})})),ranges=[['AB','A','B',-10e6],['BC','B','C',7e6],['CA','A','C',-3e6]],r=solveCommonCases({geometry:straight(),baseSettings:{...stageSettings,staticAnalysisMethod:method},cases,ranges:ranges.map(([id,from,to])=>({id,from,to}))}).results;
  for(const [id,from,to,value] of ranges){const m=wn(r.cases[to].frame,'N0','reaction')[4]-wn(r.cases[from].frame,'N0','reaction')[4];close(m,-value);close(r.ranges[id].members.P0.stressMPa,Math.abs(value)/SZ);}
 });
 for(const [id,pts,delta,m] of [
  ['B14',[[0,0,0],[1000,0,0],[1000,1000,0]],3.393005,[-1e6,1e6,0]],
  ['B15',[[0,0,0],[1000,0,0],[1000,1000,0],[2000,1000,0]],9.661438,[-1e6,2e6,0]],
  ['B16',[[0,0,0],[0,1000,0],[1000,1000,0],[1000,0,0]],6.210925,[0,1e6,0]],
  ['B17',[[0,0,0],[1000,0,0],[1000,1000,0],[1000,1000,1000]],3.394773,[-1e6,1e6,0]]
 ])test('Stage1 '+id+' '+method+' spatial virtual-work witness',()=>{const tip='N'+(pts.length-1),f=run(witnessGeometry(pts),load(tip,{z:1000}));close(wn(f,tip,'displacement')[2],delta,1e-3);m.forEach((v,i)=>close(wn(f,'N0','reaction')[i+3],v));});
}

import {resolveComponentMass} from '../src/engine/props/componentMass.js';
import {resolveRackLineSection,resolveCatalogFlange,resolveFlangePressureBasis} from '../src/engine/props/catalogBridge.js';
test('K1 thirty source authority states across pipe, elbow, reducer, flange and valve',()=>{
 let count=0;
 for(const [type,family,subtype] of [['PIPE','PIPE',''],['ELBOW','FITTING','ELBOW_90'],['REDUCER','REDUCER',''],['FLANGE','FLANGE','WN'],['VALVE','VALVE','GATE']]){
  const id=family+'|'+(subtype||'P')+'|EXPLICIT',key=family==='PIPE'?'weightKgPerM':'weightKg',row={id,componentType:family,subtype,odMm:100,wallMm:10,[key]:10,valueBasis:{[key]:'SOURCE_VALUE'}},seg={id:'P',type,diameter:100,thickness:10,meta:{catalogRowId:id}};
  const variants=[[seg,[row],'SOURCE_VALUE'],[seg,[],'UNAVAILABLE'],[seg,[row,row],'UNAVAILABLE'],[seg,[{...row,componentType:family==='VALVE'?'PIPE':'VALVE'}],'UNAVAILABLE'],[seg,[{...row,valueBasis:{}}],'UNAVAILABLE'],[{...seg,meta:{...seg.meta,massKg:0}},[],'USER_OVERRIDE']];
  for(const [s,rows,basis] of variants){const m=resolveComponentMass(s,rows);assert.equal(m.basis,basis,type+' '+basis);if(basis==='SOURCE_VALUE')near(m.massKgPerM??m.massKg,10);if(basis==='UNAVAILABLE')assert.equal(m.massKg,null);if(basis==='USER_OVERRIDE')near(m.massKg,0);count++;}
 }
 assert.equal(count,30);
});
test('K1 section weight authority does not transfer catalog weight to explicit different dimensions',()=>{
 const r={id:'PIPE|4|40',nps:4,schedule:'40',odMm:100,wallMm:10,weightKgPerM:10};
 const exact=resolveRackLineSection({sizeNps:4,schedule:'40'},{pipeRows:[r]});near(exact.weightKgPerM,10);assert.equal(exact.sourceId,r.id);
 const overridden=resolveRackLineSection({sizeNps:4,schedule:'40',wallMm:8},{pipeRows:[r]});assert.equal(overridden.weightKgPerM,null);assert.equal(overridden.sourceId,null);
 const flangeRows=[{id:'FLANGE|WN|4|150',nps:4,classRating:'150#',subtype:'WN',flangeOdMm:230}];
 assert.equal(resolveCatalogFlange({sizeNps:4},{flangeRows}).missing,true);
 assert.equal(resolveCatalogFlange({sizeNps:4,flange:'150#'},{flangeRows}).sourceId,flangeRows[0].id);
 assert.equal(resolveFlangePressureBasis({temperatureF:100,allowScreeningTable:true}).ratingPsi,null);
});

import {projectRackLineToCanonical} from '../src/engine/adapters/rackToCanonical.js';
test('K1 flange identity remains unknown when equal dimensions have multiple catalog owners; conflicting OD never selects WN silently',()=>{
 const a={id:'FLANGE|WN|4|150',nps:4,classRating:'150',subtype:'WN',flangeOdMm:230},b={...a,id:'FLANGE|SO|4|150',subtype:'SO',flangeOdMm:240},line={sizeNps:4,flange:'150'};
 const conflict=resolveCatalogFlange(line,{flangeRows:[a,b]});assert.equal(conflict.missing,true);assert.equal(conflict.dataSource,'AMBIGUOUS_FLANGE_DIMENSIONS');
 const equal=resolveCatalogFlange(line,{flangeRows:[a,{...b,flangeOdMm:230}]});near(equal.flangeOdMm,230);assert.equal(equal.sourceId,null);
 const selected=resolveCatalogFlange({...line,flangeSubtype:'SO'},{flangeRows:[a,b]});near(selected.flangeOdMm,240);assert.equal(selected.sourceId,b.id);
 assert.equal(resolveCatalogFlange({...line,flangeSubtype:'BLIND'},{flangeRows:[a,b]}).missing,true);
 assert.equal(resolveCatalogFlange({...line,flangeSubtype:'BLIND',allowFlangeRatioEstimate:true},{flangeRows:[]}).dataSource,'MISSING_FLANGE_SUBTYPE');
 near(resolveCatalogFlange({...line,flangeOdMm:235},{flangeRows:[a,b]}).flangeOdMm,235);
});
test('K1 declared versus legacy screening temperature remains traceable through actual canonical property recovery',()=>{
 const line={id:'P',sizeNps:4,odMm:100,wallMm:10,modulusPsi:200000/.006894757293168,expansionInPer100ft:0};
 const opts={bay:{id:'B',spanFt:10,startMm:0,centerFraction:.5,supportStationsFt:[]},widthMm:0,heightMm:0,x_mm:0,y_mm:0,globalSettings:{startPreset:'ANCHOR',endPreset:'ANCHOR'}};
 const g=projectRackLineToCanonical(line,opts);assert.ok(g.advisories.some(w=>w.includes('temperature input unspecified')));
 const m=g.segments[0];assert.equal(m.meta.sourceInputBasis.operateF,null);assert.equal(m.meta.sourceInputBasis.operatingBasis,'LEGACY_SCREENING');
 const p=resolveMemberConstitutive(m,{thermalEnabled:false,modulusMPa:200000,poisson:.3});assert.equal(p.trace.sourceInputBasis.operateF,null);assert.equal(p.trace.sourceInputBasis.material,null);assert.equal(p.trace.sourceInputBasis.materialBasis,'LEGACY_SCREENING');
 const changed=resolveMemberConstitutive(m,{thermalEnabled:false,modulusMPa:200000,poisson:.3,caseOperateF:200});assert.equal(changed.trace.sourceInputBasis.operateF,200);assert.equal(changed.trace.sourceInputBasis.operatingBasis,'CASE');
});

import {casePressureInput} from '../src/engine/frame/resultMeaning.js';
test('K1 pressure input provenance preserves explicit zero, resolved override and unknown',()=>{
 assert.deepEqual(casePressureInput({}),{internalMPa:null,externalMPa:null,axialBasis:null,basis:'UNSPECIFIED',memberOverrideCount:0});
 assert.equal(casePressureInput({pressure:{internalMPa:0,axialBasis:'OPEN_END'}}).internalMPa,0);
 const p=casePressureInput({pressure:{internalMPa:2,axialBasis:'MEMBRANE_ONLY'},casePressure:{internalMPa:3,axialBasis:'CLOSED_END_EXTENSION'},pressureOverrides:{P:{internalMPa:4}}});
 assert.equal(p.internalMPa,3);assert.equal(p.axialBasis,'CLOSED_END_EXTENSION');assert.equal(p.memberOverrideCount,1);
 assert.equal(casePressureInput({pressureMPa:-1}).basis,'INVALID_CASE_INPUT');
});
