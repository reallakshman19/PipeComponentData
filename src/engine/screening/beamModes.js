// SI Euler–Bernoulli consistent mass, transverse displacement and rotation.
import {beamLocalStiffness} from './beamElement.js';
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),norm=a=>Math.sqrt(dot(a,a));
const multiply=(A,x)=>A.map(row=>[...row].reduce((s,[j,v])=>s+v*x[j],0));
const add=(A,i,j,x)=>A[i].set(j,(A[i].get(j)??0)+x);
const matrix=n=>Array.from({length:n},()=>new Map());
const mass=(L,m)=>[[156,22*L,54,-13*L],[22*L,4*L*L,13*L,-3*L*L],[54,13*L,156,-22*L],[-13*L,-3*L*L,-22*L,4*L*L]].map(row=>row.map(v=>v*m*L/420));
// Chain topology has half-bandwidth 3, including after deleting fixed DOFs.
function factor(K){
 const n=K.length,d=K.map((r,i)=>Math.sqrt(r.get(i)??0)),A=Array.from({length:n},()=>Array(4).fill(0));
 for(let i=0;i<n;i++){
  if(!(d[i]>0))throw Error('Zero stiffness degree of freedom.');
  for(let j=Math.max(0,i-3);j<=i;j++){
   let x=(K[i].get(j)??0)/(d[i]*d[j]);
   for(let k=Math.max(0,i-3,j-3);k<j;k++)x-=A[i][i-k]*A[j][j-k];
   if(i===j){if(!(x>1e-14))throw Error('Mechanism or ill-conditioned modal stiffness.');A[i][0]=Math.sqrt(x);}
   else A[i][i-j]=x/A[j][0];
  }
 }
 return b=>{const y=b.map((v,i)=>v/d[i]);for(let i=0;i<n;i++){for(let j=Math.max(0,i-3);j<i;j++)y[i]-=A[i][i-j]*y[j];y[i]/=A[i][0];}for(let i=n-1;i>=0;i--){for(let j=i+1;j<Math.min(n,i+4);j++)y[i]-=A[j][j-i]*y[j];y[i]/=A[i][0];}return y.map((v,i)=>v/d[i]);};
}
export function solveBeamModes({sections,supports,pointMasses=[],maxCellM,modeCount=3}){
 const fail=reason=>({status:'UNDEFINED',reason,modes:[]});
 if(!(Number.isFinite(maxCellM)&&maxCellM>0)||!sections.length)return fail('Enter positive modal mesh length and resolved section mass/stiffness.');
 const cuts=[...new Set([...sections.flatMap(s=>[s.startM,s.endM]),...supports.map(s=>s.xM),...pointMasses.map(s=>s.xM)])].sort((a,b)=>a-b);
 if(cuts.length<2||cuts.some(x=>!Number.isFinite(x))||sections.some(s=>!(s.endM>s.startM&&s.EI_Nm2>0&&s.massKgM>=0))||pointMasses.some(p=>!(p.massKg>=0)))return fail('Invalid modal geometry or mass.');
 const xs=[cuts[0]];
 for(let i=1;i<cuts.length;i++){const a=cuts[i-1],b=cuts[i],n=Math.ceil((b-a)/maxCellM);if(n+xs.length>5001)return fail('Modal mesh exceeds 5000 elements; increase the mesh length.');for(let j=1;j<=n;j++)xs.push(j===n?b:a+(b-a)*j/n);}
 const N=2*xs.length,K=matrix(N),M=matrix(N),ids=new Map(xs.map((x,i)=>[x,2*i])),fixed=new Set();let massKg=0;
 for(let i=0;i<xs.length-1;i++){
  const a=xs[i],b=xs[i+1],L=b-a,mid=(a+b)/2,match=sections.filter(s=>mid>=s.startM&&mid<s.endM);
  if(match.length!==1)return fail('Modal section coverage must be continuous and unambiguous.');
  const s=match[0],k=beamLocalStiffness(L,s.EI_Nm2),m=mass(L,s.massKgM);massKg+=L*s.massKgM;
  for(let j=0;j<4;j++)for(let l=0;l<4;l++){add(K,2*i+j,2*i+l,k[j][l]);add(M,2*i+j,2*i+l,m[j][l]);}
 }
 for(const p of pointMasses){const i=ids.get(p.xM);add(M,i,i,p.massKg);massKg+=p.massKg;}
 for(const s of supports){const i=ids.get(s.xM);if(s.fixedRotation)fixed.add(i+1);if(s.released)continue;if(s.springNm!=null){if(!(s.springNm>0))return fail('Invalid support spring.');add(K,i,i,s.springNm);}else fixed.add(i);}
 const free=Array.from({length:N},(_,i)=>i).filter(i=>!fixed.has(i)),index=new Map(free.map((i,j)=>[i,j]));
 const reduced=A=>free.map(i=>new Map([...A[i]].filter(([j])=>index.has(j)).map(([j,v])=>[index.get(j),v])));
 if(!free.length||!(massKg>0))return fail('No dynamic degrees of freedom or mass.');
 const kr=reduced(K),mr=reduced(M),modes=[],vectors=[];let solve;
 try{solve=factor(kr);}catch(e){return fail(e.message);}
 const orthogonal=v=>{for(let pass=0;pass<2;pass++)for(const p of vectors){const c=dot(p,multiply(mr,v));v=v.map((x,i)=>x-c*p[i]);}const q=dot(v,multiply(mr,v));return q>0?v.map(x=>x/Math.sqrt(q)):null;};
 for(let mode=0;mode<Math.min(modeCount,free.length);mode++){
  let v=orthogonal(free.map((d,i)=>Math.sin((i+1)*1.618+(mode+1)*.71)+Math.cos((d+1)*.37*(mode+1)))),lambda=0,residual=Infinity;
  if(!v)break;
  for(let iter=0;iter<250;iter++){
   v=orthogonal(solve(multiply(mr,v)));if(!v)break;
   const kv=multiply(kr,v),mv=multiply(mr,v);lambda=dot(v,kv);
   residual=norm(kv.map((x,i)=>x-lambda*mv[i]))/(norm(kv)+Math.abs(lambda)*norm(mv));
   if(residual<1e-7)break;
  }
  if(!v||!(lambda>0)||!(residual<1e-6))break;
  vectors.push(v);
  const u=Array(N).fill(0);free.forEach((d,i)=>u[d]=v[i]);const points=[];
  for(let i=0;i<xs.length-1;i++){const L=xs[i+1]-xs[i];for(let j=0;j<4;j++){const t=j/4,z=(1-3*t*t+2*t**3)*u[2*i]+L*(t-2*t*t+t**3)*u[2*i+1]+(3*t*t-2*t**3)*u[2*i+2]+L*(-t*t+t**3)*u[2*i+3];points.push({xM:xs[i]+L*t,value:z});}}
  points.push({xM:xs.at(-1),value:u.at(-2)});const peak=Math.max(...points.map(p=>Math.abs(p.value)));
  modes.push({mode:mode+1,frequencyHz:Math.sqrt(lambda)/(2*Math.PI),eigenvalue:lambda,residual,points:points.map(p=>({...p,value:p.value/peak}))});
 }
 return {status:modes.length===modeCount?'CALCULATED':modes.length?'PARTIAL':'UNDEFINED',reason:modes.length===modeCount?null:'Not all requested eigenpairs converged; refine mesh or review restraints.',modes,massKg,elements:xs.length-1,maxCellM,basis:'VERTICAL_LINEAR_ELASTIC_ACTIVE_CONTACT'};
}
