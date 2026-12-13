// Independent beam compliances and scalar multiplier for a two-dimensional Coulomb disk.
export function vectorReference({D,t,L,E,mu,kt,loads}){
 const A=Math.PI*t*(D-t),I=Math.PI*(D**4-(D-2*t)**4)/64;
 const C=[L/(E*A),L**3/(3*E*I)],H=C.map(c=>c+1/kt);
 let p=[0,0],work=0;
 return loads.map(([Fx,Fy,N],i)=>{
  const F=[Fx,Fy],d=F.map((v,j)=>C[j]*v-p[j]),cap=mu*Math.max(0,N);
  let q=[0,0],mode=N<0?'OPEN':mu===0?'NORMAL':'STICK';
  if(N>=0&&mu>0){
   q=d.map((v,j)=>v/H[j]);
   if(Math.hypot(...q)>cap+1e-10){
    mode='SLIP';
    if(cap===0)q=[0,0];else{let lo=0,hi=Math.hypot(...d)/cap;for(let k=0;k<100;k++){const m=(lo+hi)/2;if(Math.hypot(...d.map((v,j)=>v/(H[j]+m)))>cap)lo=m;else hi=m;}q=d.map((v,j)=>v/(H[j]+hi));}
   }
  }
  const u=F.map((v,j)=>C[j]*(v-q[j])),next=mode==='STICK'?p:u.map((v,j)=>v-q[j]/kt),dp=next.map((v,j)=>v-p[j]);
  const increment=mode==='SLIP'?cap*Math.hypot(...dp):0;work+=increment;p=[...next];
  return {step:'STEP'+(i+1),F,N:Math.max(0,N),friction:q.map(v=>-v),u,plastic:p,increment,work,mode,energy:q.reduce((s,v)=>s+v*v,0)/(2*kt),z:N<0?-N*C[1]:0};
 });
}
export const vectorScenarios=[
 {id:'OBLIQUE',loads:[[100,50,1000],[900,400,1000],[400,-150,1000],[-900,-400,1000],[-400,150,1000],[0,0,1000]]},
 {id:'NORMAL-DROP',loads:[[100,0,1000],[900,0,1000],[900,0,500],[400,0,250],[-900,0,1500],[0,0,1000]]},
 {id:'NORMAL-RISE',loads:[[100,0,250],[600,0,250],[600,0,1000],[-900,0,1500],[-400,0,500],[0,0,1000]]},
 {id:'OPEN-RECLOSE',loads:[[0,0,1000],[900,0,1000],[900,0,-200],[900,0,-200],[900,0,1000],[0,0,1000]]}
];
