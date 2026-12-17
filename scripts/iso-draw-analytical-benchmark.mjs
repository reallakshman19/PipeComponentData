/** Actual isolated frame kernel vs independent closed-form straight-annulus solutions. */
import { solveSpatialFrameKernel } from '../src/iso3d/solvers/engine/frame/solveSpatialFrame.js';
const D=114.3,t=6,L=2000,E=200000,nu=.3,G=E/(2*(1+nu)),alpha=.000012,dt=100,F=1000,T=100000,w=1;
const A=Math.PI*(D**2-(D-2*t)**2)/4,I=Math.PI*(D**4-(D-2*t)**4)/64,J=2*I;
const rows=[];
for(const axis of ['x','y']) for(const n of [1,4,16]) for(const id of ['H1','H2','H3','H4','H5','H6']){
 const ax=axis==='x'?0:1, moment=ax===0?4:3, sign=ax===0?1:-1;
 const nodes=Array.from({length:n+1},(_,i)=>({id:'N'+i,x:ax===0?L*i/n:0,y:ax===1?L*i/n:0,z:0,restraint:i===0?(id==='H3'?'PIN':'ANCHOR'):'FREE',meta:{}}));
 const segments=Array.from({length:n},(_,i)=>({id:'S'+i,startNodeId:'N'+i,endNodeId:'N'+(i+1),type:'PIPE',diameter:D,thickness:t,material:'Carbon Steel',meta:{massKgPerM:1000,fluidDensityKgM3:0,insulationMm:0}}));
 const end='N'+n, over={};
 if(id==='H1') over[end]={loads:{[axis]:F}};
 if(id==='H2') over[end]={loads:{z:F}};
 if(id==='H3'){over.N0={restraint:{['r'+axis]:true}};over[end]={restraint:{[ax===0?'y':'x']:true,z:true}};}
 if(id==='H5') over[end]={restraint:{[axis]:true}};
 if(id==='H6') over[end]={loads:{['r'+axis]:T}};
 const heating=id==='H4'||id==='H5';
 const settings={modulusMPa:E,shearModulusMPa:G,thermalEnabled:heating,thermalStrain:heating?alpha*dt:0,
   accelerationMmS2:id==='H3'?[0,0,-1000]:[0,0,0],nodeOverrides:over};
 const checks=[];
 const add=(quantity,expected,actual,unit,absTol=1e-6)=>{
  const error=actual-expected, relativePct=expected===0?null:100*Math.abs(error/expected);
  checks.push({quantity,expected,actual,unit,relativePct,absError:Math.abs(error),pass:Number.isFinite(actual)&&(expected===0?Math.abs(error)<=absTol:relativePct<=1)});
 };
 try{
  const result=solveSpatialFrameKernel({nodes,segments},settings), r=result.results;
  const a=r.nodeResults.N0,b=r.nodeResults[end],els=Object.values(r.elementResults);
  const stress=Math.max(...els.map(e=>e.nominalMaxEquivalentStressMPa));
  if(id==='H1'){add('tip axial',F*L/(E*A),b.displacement[ax],'mm');add('root force',-F,a.reaction[ax],'N');}
  if(id==='H2'){add('tip transverse',F*L**3/(3*E*I),b.displacement[2],'mm');add('root transverse',-F,a.reaction[2],'N');add('root moment',sign*F*L,a.reaction[moment],'Nmm');add('nominal outer stress',F*L*D/(2*I),stress,'MPa');}
  if(id==='H3'){add('left reaction',w*L/2,a.reaction[2],'N');add('right reaction',w*L/2,b.reaction[2],'N');add('max nominal stress from moment',w*L**2*D/(16*I),stress,'MPa');if(n>1)add('midspan displacement',-5*w*L**4/(384*E*I),r.nodeResults['N'+n/2].displacement[2],'mm');}
  if(id==='H4'){add('free expansion',alpha*dt*L,b.displacement[ax],'mm');add('root axial reaction',0,a.reaction[ax],'N',.001);}
  if(id==='H5'){add('root compression reaction',E*A*alpha*dt,a.reaction[ax],'N');add('end reaction',-E*A*alpha*dt,b.reaction[ax],'N');add('nominal stress',E*alpha*dt,stress,'MPa');add('end translation',0,b.displacement[ax],'mm');}
  if(id==='H6'){add('tip rotation',T*L/(G*J),b.displacement[ax+3],'rad');add('root torque',-T,a.reaction[ax+3],'Nmm');}
  const balance=r.globalEquilibrium;
  const eq=r.equilibriumWrench;
  const equilibriumPass=eq.forceResidualN.every((v,i)=>Math.abs(v)<=Math.max(1e-6,.001*eq.forceScaleN[i]))&&eq.momentResidualNmm.every((v,i)=>Math.abs(v)<=Math.max(1e-5,.001*eq.momentScaleNmm[i]));
  rows.push({id,axis,elements:n,status:result.status,checks,equilibrium:balance,equilibriumWrench:r.equilibriumWrench,equilibriumPass,pass:equilibriumPass&&checks.every(x=>x.pass)});
 }catch(error){rows.push({id,axis,elements:n,error:error.message,pass:false,checks});}
}
const all=rows.flatMap(r=>r.checks);
console.log(JSON.stringify({basis:{D,t,L,E,G,A,I,J,alpha,dt,F,T,w},summary:{runs:rows.length,passedRuns:rows.filter(r=>r.pass).length,comparisons:all.length,passedComparisons:all.filter(x=>x.pass).length},rows},null,2));
if(rows.some(r=>!r.pass))process.exitCode=1;
