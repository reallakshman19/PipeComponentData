// Independent analytic extension of the EB16 two-station flexibility oracle.
// Uniform eigenstrain is introduced as an equivalent axial tip force, then
// removed from the mechanical root force and member stress recovery.
import {multisupportReference} from './eb16-multisupport-reference.mjs';
import {dimensions as d,loads,thermalEnabled} from './eb17-raw-inputs.mjs';
export function coupledReference(profile,mu){
 const A=Math.PI*d.t*(d.D-d.t),b=d.D/2,a=b-d.t,EA=d.E*A;
 const steps=loads.map((F,i)=>{
  const P=profile.pressure[i],C=P*a*a/(b*b-a*a),B=P*a*a*b*b/(b*b-a*a);
  const thermal=thermalEnabled[i]?d.thermalStrain:0;
  const pressure=((profile.basis==='CLOSED_END_EXTENSION'?1:0)-2*d.nu)*C/d.E;
  const equivalent=EA*(thermal+pressure);
  return {P,C,B,thermal,pressure,equivalent,basis:profile.basis,membrane:profile.basis==='CLOSED_END_EXTENSION'?C:0,force:EA*(thermal+pressure),thermalEnabled:thermalEnabled[i],F,hoopInner:C+B/a**2,radialInner:-P,hoopOuter:C+B/b**2,radialOuter:0,closedForce:C*A};
 });
 const result=multisupportReference({...d,mu,loads:steps.map(s=>[s.F[0],s.F[1]+s.equivalent,s.F[2],s.F[3]])});
 return result.map((e,i)=>{
  const s=steps[i],axial=[EA*(e.u[0]/d.L-s.thermal-s.pressure),EA*((e.u[1]-e.u[0])/d.L-s.thermal-s.pressure)];
  return {...e,...s,loads:s.F,anchor:e.anchor.map((v,j)=>j===0?v+s.equivalent:v),axial};
 });
}
