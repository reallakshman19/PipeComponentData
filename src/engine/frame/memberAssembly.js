import { axesTransform3d,cross,localConsistentLoads,localStiffness3d,matMul,matrix,mv,resolveSegmentMechanics,transpose,zeros,dot } from './stiffness3d.js';
import { recoverMemberSections } from './memberRecovery.js';

const add=(a,b)=>a.map((v,i)=>v+b[i]);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function localPointLoads(L,x,F,M){
  if(!(L>0&&x>=0&&x<=L))throw Error('Point load station outside flexible member.');
  const t=x/L,t2=t*t,t3=t2*t;
  const N=[1-3*t2+2*t3,L*(t-2*t2+t3),3*t2-2*t3,L*(-t2+t3)];
  const dN=[(-6*t+6*t2)/L,1-4*t+3*t2,(6*t-6*t2)/L,-2*t+3*t2];
  const p=zeros(12);p[0]=F[0]*(1-t);p[6]=F[0]*t;p[3]=M[0]*(1-t);p[9]=M[0]*t;
  [1,5,7,11].forEach((d,i)=>p[d]=F[1]*N[i]+M[2]*dN[i]);
  [2,4,8,10].forEach((d,i)=>p[d]=[1,-1,1,-1][i]*(F[2]*N[i]-M[1]*dN[i]));
  return p;
}
function rigidOffsetMap(a,b){
  const B=matrix(12);for(let i=0;i<12;i++)B[i][i]=1;
  B[1][5]=a;B[2][4]=-a;B[7][11]=-b;B[8][10]=b;return B;
}
export function createMemberModel(seg,delta,settings={}){
  const L=Math.hypot(...delta),mech=resolveSegmentMechanics(seg,L,settings);
  const {R,T}=axesTransform3d(delta,seg.meta?.localZDirection);
  const offsets=seg.meta?.rigidEndOffsetsMm??[0,0];
  if(!Array.isArray(offsets)||offsets.length!==2||!offsets.every(v=>finite(v)&&v>=0)||offsets[0]+offsets[1]>=L)throw Error('Rigid end offsets must leave a positive flexible length on '+seg.id);
  const [a,b]=offsets,Lc=L-a-b,B=rigidOffsetMap(a,b),BT=transpose(B);
  const coreK=localStiffness3d(Lc,mech.EA,mech.EIy,mech.GJ,mech.EIz);
  const kl=matMul(matMul(BT,coreK),B);
  const center=seg.meta?.massCenter;
  if(center&&(!finite(center.positionFraction)||center.positionFraction<0||center.positionFraction>1||!Array.isArray(center.offsetLocalMm)||center.offsetLocalMm.length!==3||!center.offsetLocalMm.every(finite)))throw Error('Invalid component centre of gravity on '+seg.id);
  const warnings=[...mech.fitting.warnings];
  if(a||b)warnings.push(seg.id+': exact rigid end-arm kinematics with a finite elastic core; rigid arms do not thermally elongate.');
  return {...mech,seg,L,Lc,a,b,B,BT,coreK,kl,R,T,TT:transpose(T),center,warnings};
}
export function memberLoads(m,g,strain){
  const pointMass=m.center?m.mass.steelKg:0,distributedMass=m.mass.totalKg-pointMass;
  const gravity=mv(m.R,g.map(v=>v/1000)),q=gravity.map(v=>v*distributedMass/m.L);
  let core=localConsistentLoads(m.Lc,q,m.EA,strain),arms=zeros(12);
  const points=[];
  function wrench(at,F,M,ref){
    const i=ref===0?0:6,r=[at-ref,0,0],moment=add(M,cross(r,F));
    F.forEach((v,j)=>arms[i+j]+=v);moment.forEach((v,j)=>arms[i+3+j]+=v);
  }
  if(m.a>0)wrench(m.a/2,q.map(v=>v*m.a),[0,0,0],0);
  if(m.b>0)wrench(m.L-m.b/2,q.map(v=>v*m.b),[0,0,0],m.L);
  if(m.center){
    const x=m.center.positionFraction*m.L,F=gravity.map(v=>v*pointMass),M=cross(m.center.offsetLocalMm,F);
    if(x<m.a)wrench(x,F,M,0);
    else if(x>m.L-m.b)wrench(x,F,M,m.L);
    else{const station=x-m.a;core=add(core,localPointLoads(m.Lc,station,F,M));points.push({positionMm:station,forceN:F,momentNmm:M});}
  }
  return {local: add(mv(m.BT,core),arms),core,arms,points,q,strain};
}
export function recoverElement(m,localU,loads){
  const coreU=mv(m.B,localU),coreForces=mv(m.coreK,coreU).map((v,i)=>v-loads.core[i]);
  const endForces=mv(m.kl,localU).map((v,i)=>v-loads.local[i]);
  const bendingU=[...coreU];bendingU[0]=bendingU[6]=0;
  const axialEnergy=.5*m.EA*m.Lc*((coreU[6]-coreU[0])/m.Lc-loads.strain)**2;
  const energy=axialEnergy+.5*dot(bendingU,mv(m.coreK,bendingU));
  const recovery=recoverMemberSections({lengthMm:m.Lc,endForces:coreForces,distributedLoad:loads.q,pointLoads:loads.points,section:m.sec,
    inPlaneSif:m.fitting.inPlaneSif,outOfPlaneSif:m.fitting.outOfPlaneSif});
  const shift=s=>({...s,positionMm:s.positionMm+m.a});
  return {sectionRecovery:{...recovery,sections:recovery.sections.map(shift),governing:shift(recovery.governing),
    maxBending:shift(recovery.maxBending),intensifiedGoverning:shift(recovery.intensifiedGoverning)},endForces,coreForces,energy};
}
