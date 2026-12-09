// Editable synthetic engineering benchmarks. All physical values are explicit
// analytical inputs, not ASME material or fitting catalogue records.
import {createEngineeringProject} from '../../../src/engine/project/engineeringProject.js';
const mat='Analytical benchmark (not ASME grade)';
const node=(id,x,y,z,restraint='FREE',meta={})=>({id,x,y,z,restraint,meta});
const pipe=(id,a,b,d=168.3,t=7.11,type='PIPE',meta={})=>({id,startNodeId:a,endNodeId:b,type,diameter:d,thickness:t,material:mat,meta:{od_mm:d,wall_mm:t,...meta}});
const fixtureSettings={staticAnalysisMethod:'physical-flexibility-cases',catalogAuthority:'FROZEN',modulusMPa:200000,shearModulusMPa:80000,poisson:.25,densityKgM3:7850,fluidDensityKgM3:0,insulationMm:0,thermalStrain:0,thermalEnabled:false,tInstall:70,tOperate:70,accelerationMmS2:[0,0,-9806.65],pressureMPa:0,pressureAxialBasis:'ALREADY_IN_FRAME',arcMaxAngleDeg:5,codeEdition:'SCREENING'};
function processRoute(){
 const nodes=[node('P0',0,0,4600,'ANCHOR'),node('P1',3000,0,4600,'VERTICAL',{rackGroup:'G1'}),node('P2',6000,0,4600),node('P3',6400,0,4600),node('P4',9000,0,4600),node('P5',12000,0,4600),node('P6',12400,0,4600),node('P7',15000,0,4600,'ANCHOR'),node('B1',9000,2500,4600,'GUIDE_Y',{rackGroup:'G2'}),node('B2',9000,3000,4600),node('B3',9000,3500,5100),node('B4',9000,3500,6500,'ANCHOR')];
 const segments=[pipe('UP1','P0','P1',219.1,8.18),pipe('UP2','P1','P2',219.1,8.18),pipe('RED','P2','P3',219.1,8.18,'REDUCER',{outletOdMm:168.3,outletWallMm:7.11}),pipe('DOWN1','P3','P4'),pipe('DOWN2','P4','P5'),pipe('VALVE','P5','P6',168.3,7.11,'VALVE',{rigid:true,massKg:120,massBasis:'USER_OVERRIDE',massCenterFraction:.5,massCenterOffsetMm:[0,150,0],fluidVolumeMm3:Math.PI*(168.3-2*7.11)**2/4*400}),pipe('DOWN3','P6','P7'),pipe('BR1','P4','B1',114.3,6.02,'TEE'),pipe('BR2','B1','B2',114.3,6.02),pipe('ARC','B2','B3',114.3,6.02,'ELBOW',{arc:{centerMm:[9000,3000,5100],normal:[1,0,0],sweepRad:Math.PI/2}}),pipe('BR3','B3','B4',114.3,6.02)];
 return {geometry:{unit:'mm',nodes,segments,warnings:['Analytical branched route: centerline tee only; local tee and elbow coefficients not established. Closed terminal pressure actions are explicit, not a full pressure-shell analysis.']},movementNode:'P7',loadNode:'P4',terminals:[['UP1','START'],['DOWN3','END'],['BR3','END']],nozzles:['P0','P7','B4'],title:'Industrial pump/header/vessel — offset valve and reducer'};
}
function rackRoute(){
 const nodes=[],segments=[],terminals=[],nozzles=[];
 for(const [i,y] of [[1,0],[2,900]]){
  const ids=[0,1,2,3,4].map(k=>'L'+i+'N'+k);
  ids.forEach((id,k)=>nodes.push(node(id,k*3000,y,4600,k===0||k===4?'ANCHOR':'VERTICAL',{rackGroup:'BENT-'+k,lineId:'L'+i})));
  for(let k=0;k<4;k++)segments.push(pipe('L'+i+'M'+k,ids[k],ids[k+1],i===1?219.1:168.3,i===1?8.18:7.11));
  terminals.push(['L'+i+'M0','START'],['L'+i+'M3','END']);nozzles.push(ids[0],ids[4]);
 }
 return {geometry:{unit:'mm',nodes,segments,warnings:['Analytical two-line two-bay rack route; mapped pipe loads only, no structural-steel coupling.']},movementNode:'L2N4',loadNode:'L1N2',terminals,nozzles,title:'Two-line, two-bay rack — five shared bent IDs'};
}
function loopRoute(){
 const nodes=[node('A',0,0,0,'ANCHOR'),node('B',3000,0,0),node('C',3000,2000,0),node('D',3000,2000,1500,'ANCHOR'),node('E',0,2000,1500),node('F',0,0,1500),node('J',3000,0,0)];
 const segments=[pipe('M1','A','B'),pipe('M2','J','C'),pipe('M3','C','D'),pipe('M4','D','E'),pipe('M5','E','F'),pipe('M6','F','A')];
 const junctions=[{id:'J1',startNodeId:'B',endNodeId:'J',axis:[0,1,0],planeNormal:[0,0,1],stiffness:[100000,100000,100000,0,100000000,100000000],source:'Analytical linear spring benchmark; released local torsion'}];
 return {geometry:{unit:'mm',nodes,segments,junctions,warnings:['Analytical closed non-planar loop with one released direction; not a certified fitting or multi-loop scalability benchmark. Pressure case is membrane screening without terminal thrust.']},movementNode:'D',loadNode:'E',terminals:[],nozzles:[],title:'Closed spatial loop — explicit linear release'};
}
export const industrialSampleIds=['process','rack','loop'];
const builders={process:processRoute,rack:rackRoute,loop:loopRoute};
export function industrialSample(id,projectId){
 if(!Object.hasOwn(builders,id))throw Error('Unknown analytical sample '+id);
 const f=builders[id](),base={...fixtureSettings,nozzleDefinitions:f.nozzles.map(n=>({id:'NOZZLE-'+n,nodeId:n,equipmentIdentity:'ANALYTICAL-'+n,connectionIdentity:n,orientation:{radial:[1,0,0],longitudinal:[0,0,1]}}))};
 const surfaces=f.terminals.map(([segmentId,end],i)=>({id:'CAP-'+i,actionId:'CAP-'+i,kind:'CLOSED_END',segmentId,end}));
 const caseRecord=(id,category,settings)=>({id,category,settingsBasis:'RESOLVED',settings:{...base,...settings}});
 const cases=[
  caseRecord('DRY','SUSTAINED',{}),
  caseRecord('FILLED','SUSTAINED',{fluidDensityKgM3:1000}),
  caseRecord('HOT','OPERATING',{fluidDensityKgM3:1000,thermalEnabled:true,thermalStrain:.00096,tOperate:150}),
  caseRecord('PRESSURE','OPERATING',{fluidDensityKgM3:1000,pressureMPa:2,pressureAxialBasis:surfaces.length?'ALREADY_IN_FRAME':'MEMBRANE',pressureSurfaces:surfaces}),
  caseRecord('OCC','OCCASIONAL',{fluidDensityKgM3:1000,nodeOverrides:{[f.loadNode]:{loads:{y:1000}}},occasionalIncludesSustained:true}),
  caseRecord('MOVEMENT','OPERATING',{fluidDensityKgM3:1000,nodeOverrides:{[f.movementNode]:{movement:{x:1}}}})
 ];
 return createEngineeringProject({id:projectId,name:f.title,geometry:f.geometry,source:{workspace:'ANALYTICAL_BENCHMARK',sourceId:id,contract:'candidate-network/v1',notes:'Editable analytical values only; no ASME grade, code allowable, fitting catalogue or nozzle acceptance claim.'},settings:{candidateNetwork:{solverId:'physical-flexibility-cases',frameSettings:base,projectCatalogRows:[],projectCaseSpec:{cases,ranges:[]},displayCaseId:'DRY'}}});
}
