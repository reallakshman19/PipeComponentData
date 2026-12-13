import {signedPressureCases} from './eb13-signed-pressure.mjs';
import {dimensions as d,profiles,bendReference} from './eb18-bend-reference.mjs';
export function bendCases(){
 const raw=profiles.flatMap(profile=>[0,2,4].map(P=>({profile,P,basis:'CLOSED_END_EXTENSION',moment:d.M})));
 raw.push({profile:profiles[1],P:4,basis:'MEMBRANE_ONLY',moment:d.M},{profile:profiles[1],P:4,basis:'CLOSED_END_EXTENSION',moment:-d.M});
 return ['piping-load-cases','physical-flexibility-cases'].flatMap(solverId=>raw.map(c=>{
  const b=structuredClone(signedPressureCases.find(x=>x.solverId===solverId)),h=bendReference(c),s=b.geometry.segments[0],p=c.profile;
  b.id='EB18-'+(solverId==='piping-load-cases'?'NATIVE':'FORCE')+'-'+p.id+'-P'+c.P+(c.basis==='MEMBRANE_ONLY'?'-MEMBRANE':c.moment<0?'-NEG':'');
  Object.assign(b.geometry.nodes[1],{x:d.R,y:d.R});Object.assign(s,{diameter:d.D,thickness:d.t});
  delete s.meta.bendFactors;delete s.meta.codeProperties;
  Object.assign(s.meta,{arc:{centerMm:[0,d.R,0],normal:[0,0,1],sweepRad:Math.PI/2},bendRadiusMm:d.R,bendFactorMethod:'B31J2017_WELDING_90',bendPressureCorrection:p.correction,bendFlexibilityOption:'STANDARD_165'});
  if(p.ends){s.meta.bendRigidCorrection={edition:'ASME B31J-2017',ends:1,k:p.endK,i:p.endI,source:'Explicit analytical benchmark multipliers, not published flange coefficients'};b.geometry.nodes.push({id:'C',x:d.R,y:d.R+d.flangeLength,z:0,restraint:'FREE'});b.geometry.segments.push({id:'F',startNodeId:'B',endNodeId:'C',type:'FLANGE',diameter:d.D,thickness:d.t,material:'Carbon Steel',meta:{rigid:true,massKg:20,massScope:'OWNER',massBasis:'USER_OVERRIDE',massSource:'Explicit analytical mass, gravity disabled',fluidMassKg:0,massCenterFraction:.5}});}
  b.baseSettings={...b.baseSettings,pressureMPa:c.P,pressure:{internalMPa:c.P,externalMPa:0,axialBasis:c.basis},nodeOverrides:{[p.ends?'C':'B']:{loads:{x:0,y:0,z:0,rx:0,ry:0,rz:c.moment}}}};
  b.caseDefinitions=[{id:'BENCH',category:'OPERATING',settingsBasis:'RESOLVED',settings:b.baseSettings}];b.hand=h;return b;
 }));
}
export function bendComparison(b,c){
 const r=c?.frame?.results??{},physical=b.solverId==='physical-flexibility-cases',id=physical?'E':r.componentMesh?.E?.children?.[0],m=physical?r.memberResults?.E:r.elementResults?.[id],fit=physical?m?.input?.fitting:m?.fittingResolution,p=physical?m?.input?.pressure:m?.pressure,h=b.hand;
 const rows=[],add=(key,expected,actual,absTol=1e-6,relTol=1e-7)=>rows.push({key,expected,actual,passed:typeof expected==='number'?Number.isFinite(actual)&&Math.abs(expected-actual)<=Math.max(absTol,Math.abs(expected)*relTol):actual===expected});
 const motion=id=>{const n=r.nodeResults?.[id];return n?.displacement?.length===3?[...n.displacement,...(n.rotation??[])]:n?.displacement??[]};
 h.motion.forEach((v,i)=>add('B motion '+i,v,motion('B')[i],1e-8));h.reaction.forEach((v,i)=>add('A reaction '+i,v,r.nodeResults?.A?.reaction?.[i],1e-5));
 if(h.ends)h.tip.forEach((v,i)=>add('C motion '+i,v,motion('C')[i],1e-8));
 const q=fit?.factors;for(const [key,w,a,t] of [['h',h.h,q?.h,1e-10],['k in',h.k,q?.flexibilityInPlane,1e-8],['k out',h.k,q?.flexibilityOutOfPlane,1e-8],['i in',h.ii,q?.sifInPlane,1e-8],['i out',h.io,q?.sifOutOfPlane,1e-8],['ends',h.ends,q?.rigidEnds,0],['pressure correction',h.correction,q?.pressureCorrection,0],['correction pressure',h.correctionPressure,q?.pressureMPa,1e-9],['pressure basis',h.basis,p?.axialBasis,0],['pressure',h.P,p?.internalMPa,1e-9],['pressure strain',h.eps,physical?p?.extensionStrain:m?.pressureStrain,1e-12],['closed axial',h.C,p?.stress?.closedEndAxialMPa,1e-7],['nominal pressure VM',h.vm,physical?m?.extrema?.quantities?.pressureCombinedVMMPa?.max?.value:m?.pressureCombinedPeak?.result?.governing?.vonMisesMPa,1e-6],['intensified mechanical stress',h.intensified,physical?m?.intensifiedMaxEquivalentStressMPa:r.componentResults?.E?.intensifiedMaxEquivalentStressMPa,1e-6]])add(key,w,a,t);
 return rows;
}
