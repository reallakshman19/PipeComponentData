import {node,member} from './staticBenchmarkReferences.js';
// Independent elementary mechanics/statics. All quantities declared, not taken from solver outputs.
const D=114.3,t=6.02,E=200000,rho=7850,inner=D-2*t;
const A=Math.PI/4*(D*D-inner*inner),I=Math.PI/64*(D**4-inner**4);
const massPerMm=A*rho*1e-9,q=massPerMm*10,L=2000;
const pipe=(id,a,b,type='PIPE',more={})=>member(id,a,b,D,t,type,{fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0,...more});
const zero=[0,0,0,0,0,0],gravity=[0,0,-10000];
const geometry=(nodes,segments)=>({unit:'mm',nodes,segments});
const settings=extra=>({accelerationMmS2:gravity,thermalEnabled:false,arcMaxAngleDeg:1,linearSolver:'sparse',componentRows:[],...extra});
const check=(key,path,expected,unit,absTol=1e-6,relTol=1e-6)=>({key,path,expected,unit,absTol,relTol});
const reaction=(id,vec)=>({id,vec});
const simple=geometry([node('A',0,0,0,{restraint:'FREE'}),node('M',L/2),node('B',L)],[pipe('P1','A','M'),pipe('P2','M','B')]);
const fixed=geometry([node('A',0),node('M',L/2),node('B',L,0,0,{restraint:'ANCHOR'})],[pipe('P1','A','M'),pipe('P2','M','B')]);
const free=geometry([node('A',0),node('B',L)],[pipe('P','A','B')]);
const P=2,thrust=P*Math.PI*inner**2/4,R=500,F=1000,arcLength=Math.PI*R/2;
const arc=geometry([node('A',0),node('B',R,R)],[pipe('EL','A','B','ELBOW',{arc:{centerMm:[0,R,0],normal:[0,0,1],sweepRad:Math.PI/2},bendingFlexibility:1,bendingStressFactor:1})]);
const multi=geometry([node('A',0,0,0,{meta:{rackGroup:'G1'}}),node('B',L,0,0,{restraint:'ANCHOR',meta:{rackGroup:'G2'}}),node('C',2*L,0,0,{restraint:'ANCHOR',meta:{rackGroup:'G3'}})],[pipe('P1','A','B'),pipe('P2','B','C')]);
const rz=q*L/2,my=q*L*L/12;
export const extendedBenchmarks=[
 {id:'B7',title:'Simply supported pipe — uniform gravity',reference:'R_A = R_B = qL/2; v_mid = −5qL⁴/(384EI); pin/roller plus one torsion datum.',geometry:simple,baseSettings:settings({nodeOverrides:{A:{restraint:{x:true,y:true,z:true,rx:true}},B:{restraint:{y:true,z:true}}}}),reactions:[reaction('A',[0,0,rz,0,0,0]),reaction('B',[0,0,rz,0,0,0])],checks:[check('Midspan vertical displacement','results.nodeResults.M.displacement.2',-5*q*L**4/(384*E*I),'mm'),check('Dry mass','results.totalMassKg',massPerMm*L,'kg')]},
 {id:'B8',title:'Fixed–fixed pipe — uniform gravity',reference:'R_A = R_B = qL/2; M_A = −qL²/12, M_B = +qL²/12; v_mid = −qL⁴/(384EI).',geometry:fixed,baseSettings:settings(),reactions:[reaction('A',[0,0,rz,0,-my,0]),reaction('B',[0,0,rz,0,my,0])],checks:[check('Midspan vertical displacement','results.nodeResults.M.displacement.2',-q*L**4/(384*E*I),'mm')]},
 {id:'B9',title:'Free thermal expansion',reference:'δ = εL; free outlet produces zero restraint reaction. ε = 0.0012; gravity off.',geometry:free,baseSettings:settings({accelerationMmS2:[0,0,0],thermalEnabled:true,caseThermalStrain:.0012}),reactions:[reaction('A',zero)],checks:[check('Free axial displacement','results.nodeResults.B.displacement.0',.0012*L,'mm'),check('Nominal stress','results.componentResults.P.nominalMaxEquivalentStressMPa',0,'MPa')]},
 {id:'B10',title:'Closed-end pressure thrust',reference:'F = Pπd_i²/4; anchor reaction −F_x. Explicit terminal thrust owns axial force; Lamé axial stress and transverse Poisson strain recovered once.',geometry:free,baseSettings:settings({accelerationMmS2:[0,0,0],pressureMPa:P,pressure:{internalMPa:P,externalMPa:0,axialBasis:'MEMBRANE_ONLY'},pressureSurfaces:[{id:'CAP',actionId:'CAP',kind:'CLOSED_END',segmentId:'P',end:'END'}]}),reactions:[reaction('A',[-thrust,0,0,0,0,0])],checks:[check('Applied pressure action count','results.pressureThrusts.length',1,'count',0,0),check('Applied pressure force','results.pressureThrusts.0.forceN.0',thrust,'N'),check('Axial stress at governing pressure fiber','results.elementResults.P.pressureCombinedPeak.result.governing.axialMPa',thrust/A,'MPa'),check('Lamé maximum von Mises','results.elementResults.P.pressureCombinedPeak.result.governing.vonMisesMPa',Math.sqrt(3)*P*D**2/(D**2-inner**2),'MPa'),check('Axial displacement','results.nodeResults.B.displacement.0',L*(1-2*.3)*thrust/(A*E),'mm')]},
 {id:'B11',title:'Quarter-circle elbow — end-load statics',reference:'M_A = −r × F; mass = ρAπR/2. End force −1000 N in Z; no gravity. Equilibrium only, not elbow stress certification.',geometry:arc,baseSettings:settings({accelerationMmS2:[0,0,0],nodeOverrides:{B:{loads:{z:-F}}}}),reactions:[reaction('A',[0,0,F,F*R,-F*R,0])],checks:[check('Developed arc mass','results.totalMassKg',massPerMm*arcLength,'kg')]},
 {id:'B12',title:'Two-bay actual route — three anchors',reference:'Two equal fixed spans, R = qL/2, qL, qL/2; interior moments cancel. Actual route not replicated per bay.',geometry:multi,baseSettings:settings(),bays:[{id:'B1',spanFt:L/304.8},{id:'B2',spanFt:L/304.8}],reactions:[reaction('A',[0,0,rz,0,-my,0]),reaction('B',[0,0,2*rz,0,0,0]),reaction('C',[0,0,rz,0,my,0])],checks:[check('Total dry mass','results.totalMassKg',2*massPerMm*L,'kg')],rackChecks:[check('Rack middle support pipe-on-rack Z','rackProject.results.supportGroups.G2.pipeOnRackForceN.2',-2*rz,'N')]},
];
