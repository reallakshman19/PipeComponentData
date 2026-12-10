// Diagnostic recovery from the actual force-method input and result, not a spatial mesh.
import {physicalPath} from '../engine/flexibility/physicalMember.js';
import {memberEndLoad} from '../engine/flexibility/rootedForest.js';
import {auditGlobalWrench,verifyDimensionedWrench} from '../engine/frame/wrenchAudit.js';
const finite=Number.isFinite,vec=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite),zero=()=>Array(6).fill(0);
const row=(id,title,status,details=[],values={})=>({id,title,status,details,values});
const axes=['x','y','z','rx','ry','rz'];
const massTitle='Applied mass and ownership',eqTitle='Signed equilibrium and force-method residual',solutionTitle='Static solution and compatibility';
export function inspectForceMethod(frame,error){
 const r=frame.results??{},p=r.physicalProject,records=r.inputRecords,native=r.diagnostics;
 const missing=(id,title,why)=>row(id,title,'NOT_RUN',[why]);
 if(!p?.nodes?.length||!p?.members?.length||!r.nodeResults)return {
  mass:missing('MASS',massTitle,'Compiled and solved physical project unavailable.'),
  equilibrium:missing('EQUILIBRIUM',eqTitle,'Compiled and solved physical project unavailable.'),
  solution:missing('SOLUTION',solutionTitle,error??'No solved physical project available.')};
 let mass;
 if(!records||!r.massCoverage)mass=missing('MASS',massTitle,'Actual mass inputs or coverage unavailable.');
 else{
  const members=Object.entries(records),amounts=[...members.map(([,v])=>v.mass?.totalKg),...p.nodes.map(n=>n.totalMassKg)];
  const valid=amounts.every(v=>finite(v)&&v>=0),known=valid?amounts.reduce((a,b)=>a+b,0):null;
  const delta=valid&&finite(r.totalMassKg)?known-r.totalMassKg:null;
  const limit=finite(known)?1e-9*Math.max(1,known):null;
  const closure=finite(delta)&&Math.abs(delta)<=limit&&finite(r.massCoverage.knownMassKg)&&Math.abs(known-r.massCoverage.knownMassKg)<=limit;
  const issues=members.flatMap(([id,v])=>(v.mass?.inputIssues??[]).map(x=>id+': '+x));
  for(const id of r.massCoverage.missingMemberIds??[])issues.push(id+': incomplete mass ownership.');
  if(!closure)issues.push('Compiled member and nodal mass does not close against the solver total and coverage.');
  const complete=closure&&r.massCoverage.state==='COMPLETE'&&!issues.length;
  if(!complete&&closure&&!issues.length)issues.push('Mass coverage is incomplete.');
  mass=row('MASS',massTitle,!closure?'FAIL':complete?'PASS':'WARNING',issues,{
   basis:'ACTUAL_COMPILED_FORCE_METHOD_MASS',appliedKg:known,solverKg:r.totalMassKg??null,deltaKg:delta,complete,
   gravityForceN:valid&&vec(r.appliedAccelerationMmS2,3)?r.appliedAccelerationMmS2.map(v=>v*known/1000):null,
   memberCount:members.length,nodalMassKg:valid?p.nodes.reduce((a,n)=>a+n.totalMassKg,0):null,coverage:r.massCoverage});
 }
 const byId=new Map(p.nodes.map(n=>[n.id,n])),nodes=[],loads=[],reactions=[];
 const add=(xyz,load,reaction)=>{if(!vec(xyz,3)||!vec(load,6)||!vec(reaction,6))throw Error('Nonfinite compiled load or reaction.');nodes.push({x:xyz[0],y:xyz[1],z:xyz[2]});loads.push(...load);reactions.push(...reaction);};
 let audit=null,auditError=null;
 try{
  for(const n of p.nodes)add(n.xyz,n.load??zero(),r.nodeResults[n.id]?.reaction);
  for(const m of p.members){
   const a=byId.get(m.a)?.xyz,b=byId.get(m.b)?.xyz;
   if(!a||!b)throw Error(m.id+': missing compiled endpoint.');
   const path=physicalPath(m,a,b,native?.relativeTolerance??1e-8);
   const wrench=memberEndLoad({path,q:m.q??[0,0,0],variation:m.qVariation,points:m.pointLoads??[]});
   // The resultant is expressed about the member end, including curved paths and point couples.
   add(b,wrench,zero());
  }
  audit=auditGlobalWrench(nodes,loads,reactions);
 }catch(e){auditError=e.message;}
 const tol=native?.relativeTolerance,L=native?.lengthScaleMm,rel=native?.relativeEquilibriumResidual;
 const nativeAvailable=finite(tol)&&tol>0&&finite(L)&&L>0&&finite(rel)&&rel>=0&&finite(native?.compatibilityResidualScaledMm)&&native.compatibilityResidualScaledMm>=0;
 const dim=audit?verifyDimensionedWrench(audit):null;
 const equilibrium=!audit||!nativeAvailable?missing('EQUILIBRIUM',eqTitle,auditError??'Native equilibrium or assembled load evidence unavailable.'):
  row('EQUILIBRIUM',eqTitle,dim.passed&&rel<=100*tol?'PASS':'FAIL',
   [...dim.checks.filter(c=>!c.passed).map(c=>c.key+': '+c.residual+' '+c.unit+' exceeds '+c.limit),...(rel>100*tol?['Native force-method relative residual exceeds numerical tolerance.']:[])],
   {wrench:audit,dimensionedChecks:dim.checks,tolerances:dim.tolerances,nativeRelativeResidual:rel,nativeResidualLimit:100*tol,algorithm:native.algorithm});
 const issues=[];let residual=0,motionScale=1;
 const compare=(actual,expected,scale)=>{if(!finite(actual)||!finite(expected)){issues.push('Nonfinite recovered or prescribed motion.');return;}residual=Math.max(residual,Math.abs(actual-expected)*scale);motionScale=Math.max(motionScale,Math.abs(actual)*scale,Math.abs(expected)*scale);};
 for(const n of p.nodes){
  const v=r.nodeResults[n.id];
  if(!vec(v?.displacement,3)||!vec(v?.rotation,3)||!vec(v?.reaction,6)){issues.push(n.id+': missing or nonfinite native nodal result.');continue;}
  const motion=[...v.displacement,...v.rotation];
  for(let i=0;i<6;i++){
   const scale=i<3?1:(L??1);motionScale=Math.max(motionScale,Math.abs(motion[i])*scale);
   const s=n.supports?.[axes[i]];if(s)compare(motion[i],s.value-(s.stiffness==null?0:v.reaction[i]/s.stiffness),scale);
  }
 }
 for(const m of p.members){
  if(m.junction)continue; // junction compatibility is covered by the native residual
  const end=r.memberResults?.[m.id]?.stations?.at(-1),v=r.nodeResults[m.b];
  if(!vec(end?.displacement,3)||!vec(end?.rotation,3)||!vec(v?.displacement,3)||!vec(v?.rotation,3)){issues.push(m.id+': recovered end motion unavailable.');continue;}
  for(let j=0;j<3;j++){compare(v.displacement[j],end.displacement[j],1);compare(v.rotation[j],end.rotation[j],L??1);}
 }
 const compatibilityLimit=nativeAvailable?100*tol*motionScale:null;
 if(nativeAvailable&&(residual>compatibilityLimit||native.compatibilityResidualScaledMm>compatibilityLimit))issues.push('Physical motion compatibility exceeds numerical tolerance.');
 const solution=row('SOLUTION',solutionTitle,issues.length?'FAIL':!nativeAvailable?'NOT_RUN':error||frame.status!=='CALCULATED'?'WARNING':'PASS',
  [...issues,...(!nativeAvailable?['Native compatibility evidence unavailable.']:[]),...(error?[error]:[]),...(frame.status!=='CALCULATED'?['Solver status: '+frame.status]:[])],
  {status:frame.status,compatibilityResidualScaledMm:native?.compatibilityResidualScaledMm??null,recoveredMotionResidualScaledMm:residual,compatibilityLimitMm:compatibilityLimit,algorithm:native?.algorithm??null,energyBasis:'NOT_ASSESSED_BY_FORCE_METHOD'});
 return {mass,equilibrium,solution};
}
