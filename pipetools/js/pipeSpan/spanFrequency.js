import {sparseMatrix,addSparse,sparseMultiply} from '../../../src/engine/frame/sparseLdl.js';
import {loadDensityProfile,hasVariableEI,hasVariableDensity,integratedModalElement,evaluatePoly,massMomentFromProfile} from '../../../src/engine/screening/beamIntervals.js';
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const positive=x=>Number.isFinite(x)&&x>0;
const norm=x=>Math.sqrt(dot(x,x));
const invalid=warning=>({status:'UNDEFINED',modes:[],warnings:[warning]});
// A scaled, reusable band Cholesky factor. The straight beam's reduced
// matrix has bandwidth <=3 even after removing restrained DOFs.
function factor(K,free){
 const n=free.length,scale=free.map(i=>Math.sqrt(K[i].get(i)??0));
 if(scale.some(x=>!positive(x)))throw Error('Zero or invalid modal stiffness.');
 const band=3,L=Array.from({length:n},()=>Array(band+1).fill(0));
 for(let i=0;i<n;i++)for(let j=Math.max(0,i-band);j<=i;j++){
   let a=(K[free[i]].get(free[j])??0)/scale[i]/scale[j];
   for(let k=Math.max(0,i-band,j-band);k<j;k++)a-=L[i][i-k]*L[j][j-k];
   if(i===j){if(!(a>1e-13))throw Error('Unrestrained or ill-conditioned vibration model.');L[i][0]=Math.sqrt(a);}
   else L[i][i-j]=a/L[j][0];
 }
 return rhs=>{const y=free.map((d,i)=>rhs[d]/scale[i]),z=Array(n).fill(0),out=Array(K.length).fill(0);
   for(let i=0;i<n;i++){for(let j=Math.max(0,i-band);j<i;j++)y[i]-=L[i][i-j]*y[j];y[i]/=L[i][0];}
   for(let i=n-1;i>=0;i--){let x=y[i];for(let j=i+1;j<Math.min(n,i+band+1);j++)x-=L[j][j-i]*z[j];z[i]=x/L[i][0];out[free[i]]=z[i]/scale[i];}
   return out;};
}
export function solveSpanFrequency(model,staticResult,elementsPerSpan){
 if(staticResult?.status!=='CALCULATED'||!model?.solverInput)return invalid('Natural frequency requires a resolved physical beam and contact state.');
 if(!Number.isInteger(elementsPerSpan)||elementsPerSpan<2||elementsPerSpan>80)return invalid('Enter 2–80 mesh elements per longest bay.');
 const {sections,supports,loads}=model.solverInput,end=model.endMm/1000;
 const distributed=loads.filter(x=>x.chainageMm==null),components=model.components??[];
 const supportXs=supports.map(s=>s.chainageMm/1000),bays=supportXs.slice(1).map((x,i)=>x-supportXs[i]);
 const length=Math.max(...bays,supportXs[0]??0,end-(supportXs.at(-1)??0));
 if(!positive(length)||!positive(end))return invalid('No positive beam length.');
 const step=length/elementsPerSpan;
 const cuts=[...new Set([0,end,...supportXs,...sections.flatMap(s=>[s.startMm/1000,s.endMm/1000]),...distributed.flatMap(s=>[s.startMm/1000,s.endMm/1000]),...components.map(s=>s.chainageMm/1000)])].sort((a,b)=>a-b);
 const xs=[cuts[0]];for(let i=1;i<cuts.length;i++){const a=cuts[i-1],b=cuts[i],n=Math.max(1,Math.ceil((b-a)/step));for(let j=1;j<=n;j++)xs.push(j===n?b:a+(b-a)*j/n);}
 const ids=new Map(xs.map((x,i)=>[x,i*2])),nd=xs.length*2,K=sparseMatrix(nd),M=sparseMatrix(nd),fixed=new Set();
 let totalMassKg=0,totalMassFirstMomentKgMm=0;
 for(let i=0;i<xs.length-1;i++){
   const a=xs[i],b=xs[i+1],L=b-a,mid=(a+b)*500;
   const s=sections.find(s=>mid>=s.startMm&&mid<s.endMm);
   const EI=s?.EI_Nmm2*1e-6;
   const profile=loadDensityProfile(distributed,a*1000,b*1000,'mass'),mu=profile[0]*1000;
   totalMassFirstMomentKgMm+=massMomentFromProfile(profile,a*1000,b*1000);
   if(hasVariableEI(s)||hasVariableDensity(profile)){
     const points=[0,1];if(profile.length===3&&profile[2]!==0){const t=-profile[1]/(2*profile[2]);if(t>0&&t<1)points.push(t);}
     if(!positive(EI)||points.some(t=>!Number.isFinite(evaluatePoly(profile,t))||evaluatePoly(profile,t)<-1e-12))return invalid('Missing stiffness or negative distributed mass in modal interval.');
     let e;try{e=integratedModalElement(s,a*1000,b*1000,profile);}catch(err){return invalid(err.message);}
     totalMassKg+=e.massKg;for(let j=0;j<4;j++)for(let h=0;h<4;h++){addSparse(K,2*i+j,2*i+h,e.k[j][h]);addSparse(M,2*i+j,2*i+h,e.m[j][h]);}continue;
   }
   if(!positive(EI)||!Number.isFinite(mu)||mu<-1e-9)return invalid('Missing stiffness or negative distributed mass in modal interval.');
   const mass=Math.max(0,mu)*L;totalMassKg+=mass;
   const k=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]];
   const m=[[156,22*L,54,-13*L],[22*L,4*L*L,13*L,-3*L*L],[54,13*L,156,-22*L],[-13*L,-3*L*L,-22*L,4*L*L]];
   for(let j=0;j<4;j++)for(let h=0;h<4;h++){addSparse(K,2*i+j,2*i+h,k[j][h]*EI/L**3);addSparse(M,2*i+j,2*i+h,m[j][h]*mass/420);}
 }
 for(const c of components){if(!positive(c.massKg)||!ids.has(c.chainageMm/1000))return invalid('Component mass or chainage unavailable.');addSparse(M,ids.get(c.chainageMm/1000),ids.get(c.chainageMm/1000),c.massKg);totalMassKg+=c.massKg;totalMassFirstMomentKgMm+=c.massKg*c.chainageMm;}
 if(!positive(totalMassKg))return invalid('No positive physical mass.');
 for(const s of supports){const d=ids.get(s.chainageMm/1000);if(s.fixedRotation)fixed.add(d+1);
   if(staticResult.releasedSiteIds?.includes(s.siteId))continue;
   if(s.stiffnessNPerMm!=null)addSparse(K,d,d,s.stiffnessNPerMm*1000);else fixed.add(d);}
 const free=Array.from({length:nd},(_,i)=>i).filter(i=>!fixed.has(i)),modes=[],vectors=[],warnings=[];
 if(distributed.some(l=>l.massOwnership==='EXTERNAL_FORCE'))warnings.push('External distributed forces affect static response but not inertial mass.');
 if(loads.some(l=>l.pointIndex!=null))warnings.push('Applied point forces and couples are not inertial masses; enter physical components for attached mass.');
 if(staticResult.releasedSiteIds?.length)warnings.push('Modal stiffness linearized about the solved lift-off contact state.');
 warnings.push('Gravity-plane linear bending frequencies; no axial prestress, fluid–structure coupling, damping or component rotary inertia.');
 try{
   const solve=factor(K,free);
   const orth=x=>{for(let pass=0;pass<2;pass++)for(const v of vectors){const a=dot(v,sparseMultiply(M,x));for(let i=0;i<nd;i++)x[i]-=a*v[i];}const n=Math.sqrt(dot(x,sparseMultiply(M,x)));if(!positive(n))throw Error('Insufficient independent modal mass.');return x.map(t=>t/n);};
   for(let mode=0;mode<Math.min(3,free.length);mode++){
     let v=orth(Array.from({length:nd},(_,i)=>fixed.has(i)?0:Math.sin((i+1)*1.2345*(mode+1))+.37*Math.cos((i+1)*.731))),lambda,residual=Infinity,iterations=0;
     for(;iterations<220;iterations++){
       v=orth(solve(sparseMultiply(M,v)));
       const kv=sparseMultiply(K,v),mv=sparseMultiply(M,v);
       lambda=dot(v,kv)/dot(v,mv);
       const rr=free.map(i=>(kv[i]-lambda*mv[i])/Math.sqrt(K[i].get(i))),kk=free.map(i=>kv[i]/Math.sqrt(K[i].get(i)));
       residual=norm(rr)/Math.max(norm(kk),Number.MIN_VALUE);
       if(residual<1e-8)break;
     }
     if(!positive(lambda)||residual>1e-5){warnings.push('Mode '+(mode+1)+' did not converge; refine the mesh or review supports.');break;}
     vectors.push(v);const max=Math.max(...xs.map((_,i)=>Math.abs(v[2*i])));
     modes.push({mode:mode+1,frequencyHz:Math.sqrt(lambda)/(2*Math.PI),residual,iterations:iterations+1,shape:xs.map((x,i)=>({chainageM:x,relativeDisplacement:max>0?v[2*i]/max:0}))});
   }
 }catch(e){warnings.push(e.message);}
 return {status:modes.length===3?'CALCULATED':modes.length?'PARTIAL':'UNDEFINED',method:'CONSISTENT_MASS_EULER_BERNOULLI',elements:xs.length-1,totalMassKg,totalMassFirstMomentKgMm,massCentroidMm:totalMassFirstMomentKgMm/totalMassKg,elementsPerSpan,modes,warnings};
}
