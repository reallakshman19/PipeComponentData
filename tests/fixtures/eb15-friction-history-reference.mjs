// Independent scalar return mapping for the SB15D cantilever.
// Ideal rigid stick is the existing solver law. Finite tangential stiffness is an explicit
// separate engineering reference, NOT a claim that the production solver supports it.
export const inputs={D:114.3,t:6.02,L:2000,E:200000,N:1000,mu:.3,targets:[100,600,400,-600,-400,0]};
export function frictionReference({D,t,L,E,N,mu,targets},kt=null){
 const A=Math.PI*t*(D-t),kp=E*A/L,limit=mu*N;
 let plastic=0,work=0;
 return targets.map((F,i)=>{
  const compliance=1/kp+(kt==null?0:1/kt),trial=(F/kp-plastic)/compliance;
  const q=Math.max(-limit,Math.min(limit,trial)),u=(F-q)/kp;
  const next=u-(kt==null?0:q/kt),dp=next-plastic,inc=limit*Math.abs(dp);
  work+=inc;plastic=next;
  return {step:'STEP'+(i+1),F,N,friction:-q,u,plastic,increment:inc,work,mode:Math.abs(trial)>limit+1e-8?'SLIP':'STICK',energy:kt==null?0:q*q/(2*kt)};
 });
}
