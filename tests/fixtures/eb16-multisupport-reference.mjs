// Independent two-station beam flexibility and exhaustive complementarity enumeration.
// No production mechanics imports. Units N, mm, MPa. Positive N input is downward.
export const dimensions={D:114.3,t:6.02,L:2000,E:200000,kt:175000};
export const scenarios=[
 {id:'BOTH-CLOSED',loads:[[100,200,1000,800],[900,1200,1000,800],[400,500,1000,800],[-900,-1200,1000,800],[-400,-500,1000,800],[0,0,1000,800]]},
 {id:'TIP-LIFTOFF',loads:[[100,200,1000,800],[900,1200,1000,800],[900,1200,1000,-200],[400,500,1000,-200],[-900,-1200,1000,800],[0,0,1000,800]]},
 {id:'MID-LIFTOFF',loads:[[100,200,1000,800],[900,1200,1000,800],[900,1200,-200,800],[400,500,-200,800],[-900,-1200,1000,800],[0,0,1000,800]]}
];
const mv=(M,x)=>M.map(r=>r.reduce((s,v,i)=>s+v*x[i],0));
const solve2=(a,b,c,d,x,y)=>{const det=a*d-b*c;return [(d*x-b*y)/det,(a*y-c*x)/det];};
export function multisupportReference({D,t,L,E,kt,mu,loads}){
 const A=Math.PI*t*(D-t),I=Math.PI*(D**4-(D-2*t)**4)/64,k=E*A/L;
 const positions=[L,2*L],C=positions.map(x=>positions.map(y=>{const m=Math.min(x,y),M=Math.max(x,y);return m*m*(3*M-m)/(6*E*I);}));
 const K=[[2*k,-k],[-k,k]];
 let plastic=[0,0],work=0;
 return loads.map(([F1,F2,N1,N2],step)=>{
  const F=[F1,F2],P=[-N1,-N2],free=mv(C,P);let normal,z;
  for(const mask of [3,1,2,0]){
   const n=mask===3?solve2(...C[0],...C[1],-free[0],-free[1]):mask===1?[-free[0]/C[0][0],0]:mask===2?[0,-free[1]/C[1][1]]:[0,0];
   const w=mv(C,P.map((v,i)=>v+n[i]));
   if(n.every(v=>v>=-1e-8)&&w.every((v,i)=>(mask&(1<<i))?Math.abs(v)<1e-9:v>=-1e-9)){normal=n.map(v=>Math.max(0,v));z=w;break;}
  }
  if(!normal)throw Error('Normal complementarity unresolved');
  const cap=normal.map(n=>mu*n),closed=normal.map(n=>n>1e-8),options=closed.map(v=>!v||!mu?['FREE']:['STICK','POS','NEG']);
  let out;
  for(const m0 of options[0])for(const m1 of options[1]){
   const modes=[m0,m1],diag=modes.map(m=>m==='STICK'?kt:0),q=modes.map((m,i)=>m==='POS'?cap[i]:m==='NEG'?-cap[i]:0);
   const rhs=F.map((v,i)=>v-q[i]+diag[i]*plastic[i]);
   const u=solve2(K[0][0]+diag[0],K[0][1],K[1][0],K[1][1]+diag[1],...rhs);
   for(let i=0;i<2;i++)if(modes[i]==='STICK')q[i]=kt*(u[i]-plastic[i]);
   const next=u.map((v,i)=>modes[i]==='STICK'?plastic[i]:v-q[i]/kt),dp=next.map((v,i)=>v-plastic[i]);
   if(modes.every((m,i)=>m==='FREE'||(m==='STICK'?Math.abs(q[i])<=cap[i]+1e-8:m==='POS'?dp[i]>=-1e-10:dp[i]<=1e-10))){
    const inc=modes.map((m,i)=>m==='POS'||m==='NEG'?cap[i]*Math.abs(dp[i]):0);
    out={u,q,next,inc,modes};break;
   }
  }
  if(!out)throw Error('Tangential complementarity unresolved');
  const {u,q,next,inc,modes}=out;plastic=next;work+=inc.reduce((a,b)=>a+b,0);
  const netZ=P.map((v,i)=>v+normal[i]),netX=F.map((v,i)=>v-q[i]);
  return {step:'STEP'+(step+1),loads:[F1,F2,N1,N2],normal,friction:q.map(v=>-v),u,z,plastic:[...plastic],increment:inc,work,energy:q.map(v=>v*v/(2*kt)),mode:modes.map((m,i)=>!closed[i]?'OPEN':!mu?'NORMAL':m==='STICK'?'STICK':'SLIP'),anchor:[-netX.reduce((a,b)=>a+b,0),0,-netZ.reduce((a,b)=>a+b,0),0,netZ.reduce((s,v,i)=>s+positions[i]*v,0),0]};
 });
}
