import {integratedCases} from './eb20-multicontact-project.mjs';
import {d,stages,reference,buildFlex,systems} from './eb20-multicontact-reference.mjs';
// Deliberate engineering challenge parameters, not production defaults.
export function difficultCases(){
 const base=integratedCases(),variants=[
  ...[-1,1].flatMap(Fy=>[.3,0].map(mu=>({id:'NEAR-'+(Fy<0?'CLOSED':'OPEN')+(mu?'-FRICTION':'-FRICTIONLESS'),mu,Fy}))),
  {id:'STRONG-SUBCRITICAL',mu:.6},{id:'STRONG-SUPERCRITICAL',mu:.85}
 ];
 return variants.map(v=>{
  const c=structuredClone(base.find(x=>x.system.id==='LONG-OPEN'&&x.mu===(v.mu? .3:0))),history=structuredClone(stages),{b,system}=c;
  if(v.Fy!=null)history[5].F[4]=v.Fy;
  b.id='EB20-'+v.id;
  const settings=(s,i)=>({...s,contacts:s.contacts.map(t=>({...t,frictionCoefficient:v.mu})),nodeOverrides:{...s.nodeOverrides,C:{...s.nodeOverrides.C,loads:{...s.nodeOverrides.C.loads,y:history[i].F[4]}}}});
  b.baseSettings=settings(b.baseSettings,0);
  b.caseDefinitions=b.caseDefinitions.map((x,i)=>({...x,settings:settings(x.settings,i)}));
  b.steps=b.caseDefinitions.map((x,i)=>({...x,id:'STEP'+(i+1)}));
  return {...c,b,mu:v.mu,history,expected:reference(system,v.mu,history,d.kt)};
 });
}
export function normalSensitivity(system,stage){
 const {C}=buildFlex(system,stage),a=C[1][1],b=C[1][4],c=C[4][1],e=C[4][4],det=a*e-b*c;
 return [0,3].map(j=>[(-e*C[1][j]+b*C[4][j])/det,(c*C[1][j]-a*C[4][j])/det]);
}
export function ambiguousReferenceWitness(){return reference(systems[1],.85);}
