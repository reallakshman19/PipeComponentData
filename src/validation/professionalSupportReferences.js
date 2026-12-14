// EB03: independent condensed cantilever mechanics, no production solver imports.
// Units N, mm, MPa; self-weight disabled explicitly. Contact normal is support-on-pipe.
const E=200000,G=E/2.6,D=114.3,t=6.02,rho=7850,L=2000,d=D-2*t,A=Math.PI*(D*D-d*d)/4,I=Math.PI*(D**4-d**4)/64,J=2*I;
const cb=L**3/(3*E*I),ca=L/(E*A),kb=1/cb;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>Math.hypot(...a);
const zero=()=>[0,0,0],unit=a=>mul(a,1/norm(a)),dof=['x','y','z'];
const C=(n,F)=>add(mul(F,cb),mul(n,(ca-cb)*dot(n,F)));
export function supportReference(spec){
 const n=unit(spec.direction??[1,0,0]),F=spec.force,base=C(n,F),reactions=[],mode=[];
 let R=zero();
 if(spec.spring){const {normal,k}=spec.spring,c=dot(normal,C(n,normal)),reaction=-k*dot(normal,base)/(1+k*c);R=mul(normal,reaction);}
 if(spec.bilateral){const {normal,value}=spec.bilateral;R=mul(normal,(value-dot(normal,base))/dot(normal,C(n,normal)));}
 if(spec.contacts?.length){
  // Opposed guides are independent alternative active sets, not simultaneous constraints.
  for(const c of spec.contacts){
   const a=unit(c.normal),plane=c.settlementMm-c.gapMm,compliance=dot(a,C(n,a)),free=dot(a,base)-plane;
   let N=0,friction=zero(),state='OPEN';
   if(free < -1e-10){N=-free/(compliance+(c.normalStiffnessNPerMm==null?0:1/c.normalStiffnessNPerMm));state='NORMAL';
    if(c.frictionCoefficient>0){ // EB03 friction specimen: +X beam, +Z normal, load only X/Z; no coupled tangential stiffness.
     const trial=-F[0],limit=c.frictionCoefficient*N,T=Math.sign(trial)*Math.min(Math.abs(trial),limit);friction=[T,0,0];state=Math.abs(trial)<=limit?'STICK':'SLIP';
    }
   }
   const force=add(mul(a,N),friction);R=add(R,force);reactions.push({id:c.id,normal:a,N,friction,force,state,plane});mode.push(state);
  }
 }
 const net=add(F,R),u=C(n,net),rot=mul(cross(n,net),L*L/(2*E*I)),moment=mul(cross(n,net),-L),anchor=[...mul(net,-1),...moment];
 const normalStress=Math.abs(dot(n,net))/A+norm(cross(n,net))*L*D/(2*I);
 return {n,F,R,u,rot,anchor,stress:normalStress,contacts:reactions.map(c=>({...c,clearance:dot(c.normal,u)-c.plane})),mode,A,I,J,E,G,L,D,t,kb,ca,cb};
}
const chk=(key,path,expected,unit,absTol=1e-6)=>({key,path,expected,unit,absTol,relTol:1e-6});
const contact=(id,normal,gapMm=0,settlementMm=0,frictionCoefficient=0,normalStiffnessNPerMm=null)=>({id,nodeId:'B',normal,gapMm,settlementMm,frictionCoefficient,normalStiffnessNPerMm,referenceDisplacementMm:zero()});
const spring=k=>({force:[0,0,-1000],spring:{normal:[0,0,1],k}});
const rest=F=>({force:[0,0,F],contacts:[contact('REST',[0,0,1],.5)]});
const guide=F=>({force:[0,F,0],contacts:[contact('NEGATIVE_SIDE',[0,1,0],.75),contact('POSITIVE_SIDE',[0,-1,0],1.25)]});
const friction=F=>({force:[F,0,-1000],contacts:[contact('FRICTION',[0,0,1],0,0,.3)]});
const direction=[.8,0,.6],normal=[-.6,0,.8],inclinedForce=add(mul(normal,-1000),mul(direction,200));
const configurations=[
 ['SB-12A','Elastic spring — flexible',spring(100)],['SB-12B','Elastic spring — matched stiffness',spring(kb)],['SB-12C','Elastic spring — stiff',spring(1000)],
 ['SB-13A','Rest — open',rest(500)],['SB-13B','Rest — incipient bearing',rest(-kb*.5)],['SB-13C','Rest — closed',rest(-1000)],
 ['SB-14A','Guide — negative contact',guide(-1000)],['SB-14B','Guide — free travel',guide(100)],['SB-14C','Guide — positive contact',guide(1000)],
 ['SB-15A','Friction — stick',friction(100)],['SB-15B','Friction — positive slip',friction(600)],['SB-15C','Friction — negative slip (fresh state)',friction(-600)],
 ['SB-16A','Inclined directional bilateral settlement',{direction,force:inclinedForce,bilateral:{normal,value:.4}}],
 ['SB-16B','Inclined ideal bearing settlement',{direction,force:inclinedForce,contacts:[contact('INCLINED',normal,0,.4)]}],
 ['SB-16C','Inclined compliant bearing settlement',{direction,force:inclinedForce,contacts:[contact('INCLINED',normal,0,.4,0,500)]}]
];
export const professionalSupportCases=configurations.map(([id,title,spec])=>{
 const h=supportReference(spec),nodes=[{id:'A',x:0,y:0,z:0,restraint:'ANCHOR'},{id:'B',x:h.n[0]*L,y:h.n[1]*L,z:h.n[2]*L,restraint:'FREE'}];
 const segment={id:'P',startNodeId:'A',endNodeId:'B',type:'PIPE',diameter:D,thickness:t,material:'Carbon Steel',meta:{modulusMPa:E,shearModulusMPa:G,poisson:.3,thermalStrain:0,explicitModulusOverride:true,explicitStrainOverride:true,densityKgM3:rho,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}};
 const baseSettings={accelerationMmS2:[0,0,0],thermalEnabled:false,includeMovements:true,linearSolver:'sparse',componentRows:[],contactLoadPath:'SINGLE_INCREMENT',contactToleranceN:1e-6,contactToleranceMm:1e-7,contactMaxIterations:100,nodeOverrides:{B:{loads:Object.fromEntries(dof.map((k,i)=>[k,h.F[i]])),...(spec.spring?{springs:{z:spec.spring.k}}:{})}},...(spec.contacts?{contacts:spec.contacts}:{}),...(spec.bilateral?{constraints:[{id:'DIRECTIONAL',value:spec.bilateral.value,terms:dof.map((dof,i)=>({nodeId:'B',dof,coefficient:spec.bilateral.normal[i]})).filter(x=>x.coefficient!==0)}]}:{})};
 const checks=[...[...zero(),...zero()].map((v,i)=>chk('A displacement '+i,'results.nodeResults.A.displacement.'+i,v,i<3?'mm':'rad',i<3?1e-6:1e-8)),...[...h.u,...h.rot].map((v,i)=>chk('B displacement '+i,'results.nodeResults.B.displacement.'+i,v,i<3?'mm':'rad',i<3?1e-6:1e-8)),chk('Nominal maximum stress','results.componentResults.P.nominalMaxEquivalentStressMPa',h.stress,'MPa'),chk('Dry mass','results.totalMassKg',A*L*rho*1e-9,'kg')];
 for(const [i,c] of h.contacts.entries()){const p='results.contact.records.'+i;checks.push(chk(c.id+' normal force',p+'.normalReactionN',c.N,'N',1e-4),chk(c.id+' clearance',p+'.clearanceMm',c.clearance,'mm'),chk(c.id+' friction limit',p+'.frictionLimitN',spec.contacts[i].frictionCoefficient*c.N,'N',1e-4),...c.friction.map((v,j)=>chk(c.id+' signed friction '+j,p+'.frictionGlobalN.'+j,v,'N',1e-4)));}
 const stateChecks=h.contacts.map((c,i)=>({path:'results.contact.records.'+i+'.mode',expected:id==='SB-13B'?['OPEN','NORMAL']:[c.state]}));
 return {id,title,reference:'Independent cantilever compliance C = L/(EA) nnᵀ + L³/(3EI)(I−nnᵀ); spring compatibility, unilateral gap, Coulomb limit and directional displacement compatibility. Ideal straight beam, no local contact-shell stress.',geometry:{unit:'mm',nodes,segments:[segment]},baseSettings,reactions:[{id:'A',vec:h.anchor},{id:'B',vec:[...h.R,...zero()]}],checks,stateChecks,hand:{spec,...h}};
});
export function allSupportChecks(b){return [...b.checks,...b.reactions.flatMap(({id,vec})=>vec.map((v,i)=>chk(id+' reaction '+i,'results.nodeResults.'+id+'.reaction.'+i,v,i<3?'N':'N mm',1e-4)))];}
export function supportComparison(b,frame){
 const records=frame?.results?.contact?.records??[];
 const expected=b.hand.contacts;
 const byId=new Map(records.map(r=>[r.id,r]));
 const ordered=expected.map(c=>byId.get(c.id));
 const sourceIdentity=records.length===expected.length&&byId.size===records.length&&ordered.every((r,i)=>r?.nodeId==='B'&&r.id===expected[i].id);
 const aligned={...frame,results:{...frame.results,contact:{...frame.results?.contact,records:ordered}}};
 const result= [...allSupportChecks(b).map(c=>{const actual=c.path.split('.').reduce((v,k)=>v?.[k],aligned);return {...c,actual,passed:Number.isFinite(actual)&&Math.abs(actual-c.expected)<=Math.max(c.absTol,Math.abs(c.expected)*c.relTol)};}),...b.stateChecks.map(c=>{const actual=c.path.split('.').reduce((v,k)=>v?.[k],aligned);return {...c,actual,passed:c.expected.includes(actual)};})];
 if(expected.length)result.push({key:'Contact identity and count',expected:expected.map(c=>c.id),actual:records.map(c=>c.id),passed:sourceIdentity});
 return result;
}

// Independent scalar friction history with constant compressive normal load and axial beam compliance.
// Each target is a full signed axial force, not a proportional reversal of normal load.
export function frictionHistory(targets,normalForce,mu,compliance){
 let previous=0,work=0;
 return targets.map(F=>{const limit=mu*normalForce,trial=previous/compliance-F,friction=Math.max(-limit,Math.min(limit,trial)),u=compliance*(F+friction),slip=u-previous;work+=Math.max(0,-friction*slip);previous=u;return {F,friction,u,slip,work,mode:Math.abs(trial)<=limit?'STICK':'SLIP'};});
}
