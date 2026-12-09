// Physical force-method solver. N, mm, MPa. No displacement stiffness assembly or mesh.
// Explicit project contract: nodes {id,xyz,load?,supports?}; members {id,a,b,section,arc?,q?,thermalStrain?,rigid?}.
// Loads are global N/Nmm; q is global N/mm; support values mm/rad, stiffness N/mm or Nmm/rad.
// Omitted load terms mean no such load applied, not a resolved physical material or mass property.
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const scale=(a,s)=>a.map(v=>v*s);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a);
const zeros=n=>Array(n).fill(0);
const matrix=(m,n)=>Array.from({length:m},()=>zeros(n));
const finite=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(Number.isFinite);
const AXES=["x","y","z","rx","ry","rz"];
const G=[[0.09501250983763744,0.1894506104550685],[0.2816035507792589,0.1826034150449236],[0.4580167776572274,0.16915651939500254],[0.6178762444026438,0.14959598881657674],[0.755404408355003,0.12462897125553388],[0.8656312023878318,0.09515851168249279],[0.9445750230732326,0.06225352393864789],[0.9894009349916499,0.027152459411754096]];
function quadrature(L,fn){for(const [x,w] of G)for(const sign of [-1,1])fn(L*(1+sign*x)/2,L*w/2);}

function eliminate(B,d,tol){
 const m=B.length,n=B[0]?.length??0,A=B.map((row,i)=>[...row,d[i]]),T=matrix(m,m),piv=[];
 for(let i=0;i<m;i++)T[i][i]=1;
 let k=0;
 for(let j=0;j<n&&k<m;j++){
  let p=k;for(let i=k+1;i<m;i++)if(Math.abs(A[i][j])>Math.abs(A[p][j]))p=i;
  if(Math.abs(A[p][j])<=tol)continue;
  [A[k],A[p]]=[A[p],A[k]];[T[k],T[p]]=[T[p],T[k]];
  const v=A[k][j];A[k]=scale(A[k],1/v);T[k]=scale(T[k],1/v);
  for(let i=0;i<m;i++)if(i!==k){const f=A[i][j];if(f!==0){A[i]=sub(A[i],scale(A[k],f));T[i]=sub(T[i],scale(T[k],f));}}
  piv.push(j);k++;
 }
 const inconsistent=A.slice(k).some(row=>Math.abs(row[n])>tol*Math.max(1,...d.map(Math.abs)));
 const particular=zeros(n);piv.forEach((j,i)=>particular[j]=A[i][n]);
 const free=Array.from({length:n},(_,i)=>i).filter(i=>!piv.includes(i));
 const basis=free.map(j=>{const v=zeros(n);v[j]=1;piv.forEach((p,i)=>v[p]=-A[i][j]);return v;});
 return {rank:k,piv,T,particular,basis,inconsistent};
}

function solvePositive(A,b,tol){
 if(!b.length)return [];
 const D=A.map((row,i)=>Math.sqrt(row[i]));
 if(D.some(v=>!Number.isFinite(v)||v<=0))return null;
 const C=A.map((row,i)=>row.map((v,j)=>v/D[i]/D[j])),L=matrix(b.length,b.length);
 for(let i=0;i<b.length;i++)for(let j=0;j<=i;j++){
  let v=C[i][j];for(let k=0;k<j;k++)v-=L[i][k]*L[j][k];
  if(i===j){if(v<=tol)return null;L[i][j]=Math.sqrt(v);}else L[i][j]=v/L[j][j];
 }
 const y=zeros(b.length),x=zeros(b.length);
 for(let i=0;i<b.length;i++){let v=b[i]/D[i];for(let j=0;j<i;j++)v-=L[i][j]*y[j];y[i]=v/L[i][i];}
 for(let i=b.length-1;i>=0;i--){let v=y[i];for(let j=i+1;j<b.length;j++)v-=L[j][i]*x[j];x[i]=v/L[i][i];}
 return x.map((v,i)=>v/D[i]);
}

function physicalPath(member,a,b,tol){
 if(member.arc){
  const {center,normal,sweepRad}=member.arc;
  if(!finite(center,3)||!finite(normal,3)||!Number.isFinite(sweepRad)||Math.abs(sweepRad)<=tol||Math.abs(sweepRad)>2*Math.PI+tol)throw Error(member.id+": invalid arc");
  const radial=sub(a,center),R=norm(radial),nn=norm(normal);
  if(R<=0||nn<=0)throw Error(member.id+": zero radius or normal");
  const u=scale(radial,1/R),n=scale(normal,1/nn),v=cross(n,u),sign=Math.sign(sweepRad),L=R*Math.abs(sweepRad);
  if(Math.abs(dot(u,n))>tol*10)throw Error(member.id+": arc radius not perpendicular to normal");
  function point(s){const t=sign*s/R;return add(center,scale(add(scale(u,Math.cos(t)),scale(v,Math.sin(t))),R));}
  function tangent(s){const t=sign*s/R;return scale(add(scale(u,-Math.sin(t)),scale(v,Math.cos(t))),sign);}
  function integral(s){const t=sign*s/R;return add(scale(center,s),scale(add(scale(u,Math.sin(t)),scale(v,1-Math.cos(t))),sign*R*R));}
  if(norm(sub(point(L),b))>tol*Math.max(1,L)*10)throw Error(member.id+": arc endpoint mismatch");
  return {L,point,tangent,integral};
 }
 const delta=sub(b,a),L=norm(delta);
 if(!(L>0))throw Error(member.id+": zero length");
 const t=scale(delta,1/L);
 return {L,point:s=>add(a,scale(t,s)),tangent:()=>t,integral:s=>add(scale(a,s),scale(t,s*s/2))};
}

function physicalSection(member,t){
 const p=member.section;
 if(!p||!Number.isFinite(p.E)||p.E<=0||!Number.isFinite(p.G)||p.G<=0)throw Error(member.id+": explicit positive E and G required");
 let A,I,J,OD;
 if(p.end){
  if(![p.OD,p.wall,p.end.OD,p.end.wall].every(Number.isFinite))throw Error(member.id+": taper endpoint OD and wall required");
  OD=p.OD+(p.end.OD-p.OD)*t;
  const wall=p.wall+(p.end.wall-p.wall)*t,ID=OD-2*wall;
  if(!(OD>0&&wall>0&&ID>=0))throw Error(member.id+": invalid taper section");
  A=Math.PI*(OD**2-ID**2)/4;I=Math.PI*(OD**4-ID**4)/64;J=2*I;
 }else if([p.OD,p.wall].every(Number.isFinite)){
  OD=p.OD;const ID=OD-2*p.wall;
  if(!(OD>0&&p.wall>0&&ID>=0))throw Error(member.id+": invalid circular section");
  A=Math.PI*(OD**2-ID**2)/4;I=Math.PI*(OD**4-ID**4)/64;J=2*I;
 }else{({A,I,J,OD}=p);}
 if(![A,I,J].every(v=>Number.isFinite(v)&&v>0))throw Error(member.id+": explicit positive A, I, J required");
 if(OD!==undefined&&!(Number.isFinite(OD)&&OD>0))throw Error(member.id+": invalid OD");
 const k=member.bendFlexibility??1;
 if(!Number.isFinite(k)||k<=0)throw Error(member.id+": invalid bend flexibility");
 return {EA:p.E*A,EI:p.E*I/k,GJ:p.G*J,A,I,J,OD};
}

function sectionWrench(path,q,a,w,s){
 const p=path.point(s),F=sub(w.slice(0,3),scale(q,s));
 const ml=cross(sub(path.integral(s),scale(p,s)),q);
 const M=sub(sub(w.slice(3),cross(sub(p,a),w.slice(0,3))),ml);
 return [...F,...M];
}

function complianceDot(a,b,t,c){
 const n1=dot(a.slice(0,3),t),n2=dot(b.slice(0,3),t),
 t1=dot(a.slice(3),t),t2=dot(b.slice(3),t);
 return n1*n2/c.EA+(dot(a.slice(3),b.slice(3))-t1*t2)/c.EI+t1*t2/c.GJ;
}

function compileProject(project,tol){
 if(project.units!=="N-mm-MPa")throw Error("Explicit units N-mm-MPa required");
 if(!Array.isArray(project.nodes)||!project.nodes.length||!Array.isArray(project.members)||!project.members.length)throw Error("Nodes and physical members required");
 const nodes=project.nodes,byId=new Map();
 nodes.forEach((n,i)=>{if(typeof n.id!=="string"||!n.id||byId.has(n.id)||!finite(n.xyz,3))throw Error("Invalid or duplicate node");byId.set(n.id,i);if(n.load!==undefined&&!finite(n.load,6))throw Error(n.id+": invalid load");});
 const ids=new Set(),members=project.members.map((m,i)=>{
  if(typeof m.id!=="string"||!m.id||ids.has(m.id)||!byId.has(m.a)||!byId.has(m.b)||m.a===m.b)throw Error("Invalid or duplicate physical member");
  ids.add(m.id);const ai=byId.get(m.a),bi=byId.get(m.b),a=nodes[ai].xyz,b=nodes[bi].xyz,path=physicalPath(m,a,b,tol);
  const q=m.q??[0,0,0],strain=m.thermalStrain??0;
  if(!finite(q,3)||!Number.isFinite(strain))throw Error(m.id+": invalid load or thermal strain");
  if(m.rigid===true&&strain!==0)throw Error(m.id+": rigid member thermal strain unsupported");
  if(m.rigid!==true){physicalSection(m,0);physicalSection(m,1);}
  return {m,i,ai,bi,a,b,path,q,strain};
 });
 const Lref=Math.max(1,...members.map(m=>m.path.L)),supports=[];
 for(let i=0;i<nodes.length;i++)for(const [axis,s] of Object.entries(nodes[i].supports??{})){
  const d=AXES.indexOf(axis);
  if(d<0||!s||!Number.isFinite(s.value)||s.stiffness!==undefined&&!(Number.isFinite(s.stiffness)&&s.stiffness>0))throw Error(nodes[i].id+": invalid support "+axis);
  supports.push({i,d,value:s.value,stiffness:s.stiffness,id:nodes[i].id,axis});
 }
 return {nodes,members,Lref,supports};
}

function equilibrium(c){
 const {nodes,members,Lref,supports}=c,m=nodes.length*6,n=members.length*6+supports.length,B=matrix(m,n),d=zeros(m);
 const factor=i=>i<3?1:Lref;
 nodes.forEach((node,i)=>{(node.load??zeros(6)).forEach((v,j)=>d[i*6+j]=-v/factor(j));});
 for(const el of members){
  const {i,ai,bi,a,b,q,path}=el,col=6*i;
  for(let j=0;j<6;j++){B[6*ai+j][col+j]=1;B[6*bi+j][col+j]=-1;}
  for(let j=0;j<3;j++){const e=zeros(3);e[j]=1;const m=cross(sub(b,a),e);for(let k=0;k<3;k++)B[6*bi+3+k][col+j]=m[k]/Lref;}
  const Q=scale(q,path.L),M=cross(sub(path.integral(path.L),scale(b,path.L)),q);
  [...Q,...M].forEach((v,j)=>d[6*bi+j]-=v/factor(j));
 }
 supports.forEach((s,j)=>B[s.i*6+s.d][members.length*6+j]=1);
 return {B,d};
}

function wrenchFrom(x,i,Lref){return x.slice(6*i,6*i+6).map((v,j)=>j<3?v:v*Lref);}

function complementary(c,part,basis,gradientOnly=false){
 const k=basis.length,H=gradientOnly?null:matrix(k,k),g=zeros(k);
 for(const el of c.members){
  if(el.m.rigid===true)continue;
  const {i,a,path,q,strain,m}=el;
  const wp=wrenchFrom(part,i,c.Lref),wb=basis.map(v=>wrenchFrom(v,i,c.Lref));
  quadrature(path.L,(s,w)=>{
   const t=path.tangent(s),prop=physicalSection(m,s/path.L),p=sectionWrench(path,q,a,wp,s);
   const z=wb.map(v=>sectionWrench(path,[0,0,0],a,v,s));
   for(let j=0;j<k;j++){
    g[j]+=w*(complianceDot(z[j],p,t,prop)+strain*dot(z[j].slice(0,3),t));
    if(H)for(let l=0;l<=j;l++)H[j][l]+=w*complianceDot(z[j],z[l],t,prop);
   }
  });
 }
 c.supports.forEach((s,j)=>{
  const index=c.members.length*6+j,f=s.d<3?1:c.Lref,z=basis.map(v=>v[index]*f),p=part[index]*f;
  for(let a=0;a<k;a++){g[a]+=z[a]*((s.stiffness===undefined?0:p/s.stiffness)-s.value);if(H&&s.stiffness!==undefined)for(let b=0;b<=a;b++)H[a][b]+=z[a]*z[b]/s.stiffness;}
 });
 if(H)for(let a=0;a<k;a++)for(let b=0;b<a;b++)H[b][a]=H[a][b];
 return {H,g};
}

export function solveFlexibility(project,options={}){
 const methodId="PHYSICAL_FORCE_FLEXIBILITY_3D",warnings=[];
 const unavailable=(message,extra={})=>({methodId,status:"UNDEFINED",warnings:[...warnings,message],results:null,...extra});
 try{
  const tol=options.relativeTolerance??1e-10;
  if(!Number.isFinite(tol)||tol<=0||tol>=1)throw Error("Invalid relative tolerance");
  const c=compileProject(project,tol),{B,d}=equilibrium(c),e=eliminate(B,d,tol);
  if(e.inconsistent)return unavailable("Applied loads cannot be equilibrated by physical supports",{equilibriumRank:e.rank});
  if(e.rank<B.length)return unavailable("Mechanism or unconstrained rigid-body motion; no unique displacement",{equilibriumRank:e.rank});
  const {H,g}=complementary(c,e.particular,e.basis),r=solvePositive(H,scale(g,-1),tol);
  if(r===null)return unavailable("Redundant system has non-unique forces or zero flexibility",{equilibriumRank:e.rank});
  let x=e.particular.slice();r.forEach((v,i)=>{x=add(x,scale(e.basis[i],v));});
  const pivotBasis=e.piv.map(j=>{const v=zeros(x.length);v[j]=1;return v;});
  const grad=complementary(c,x,pivotBasis,true).g,u=zeros(B.length);
  for(let j=0;j<u.length;j++)for(let i=0;i<e.piv.length;i++)u[j]-=e.T[i][j]*grad[i];
  const nodeResults=Object.create(null),memberResults=Object.create(null);
  c.nodes.forEach((n,i)=>{nodeResults[n.id]={displacement:u.slice(6*i,6*i+3),rotation:scale(u.slice(6*i+3,6*i+6),1/c.Lref),reaction:zeros(6)};});
  c.supports.forEach((s,j)=>{nodeResults[s.id].reaction[s.d]=x[c.members.length*6+j]*(s.d<3?1:c.Lref);});
  for(const el of c.members){
   const {m,i,path,q,a}=el,w=wrenchFrom(x,i,c.Lref),stations=[0,path.L/2,path.L].map(s=>{
    const v=sectionWrench(path,q,a,w,s),t=path.tangent(s),axial=dot(v.slice(0,3),t),torsion=dot(v.slice(3),t),bending=norm(sub(v.slice(3),scale(t,torsion))),prop=m.rigid===true?null:physicalSection(m,s/path.L);
    return {stationMm:s,forceN:v.slice(0,3),momentNmm:v.slice(3),axialN:axial,torsionNmm:torsion,bendingNmm:bending,nominalAxialMPa:prop?axial/prop.A:null,nominalBendingMPa:prop?.OD?bending*prop.OD/(2*prop.I):null};
   });
   memberResults[m.id]={lengthMm:path.L,stations};
   if(m.arc&&!Number.isFinite(m.bendFlexibility))warnings.push(m.id+": geometric bend only; no sourced flexibility factor");
  }
  const residual=B.map((row,i)=>dot(row,x)-d[i]);
  const maxResidual=Math.max(...residual.map(Math.abs)),loadScale=Math.max(1,...d.map(Math.abs),...x.map(Math.abs));
  if(maxResidual>tol*loadScale*100)warnings.push("Equilibrium residual exceeds numerical target");
  const compatibility=complementary(c,x,e.basis,true).g;
  return {methodId,status:"CALCULATED",warnings,results:{nodeResults,memberResults,diagnostics:{rank:e.rank,redundants:r.length,physicalMembers:c.members.length,equilibriumResidualScaledN:maxResidual,relativeEquilibriumResidual:maxResidual/loadScale,compatibilityResidualScaledMm:Math.max(0,...compatibility.map(Math.abs)),relativeTolerance:tol,quadrature:"GAUSS_16",lengthScaleMm:c.Lref}}};
 }catch(error){return unavailable(error.message);}
}
