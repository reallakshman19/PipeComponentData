// Independent 3D linear Euler-Bernoulli assembly in N/mm/kg. No production imports.
export function independentSystem(b){
 const {nodes,segments}=b.geometry,N=nodes.length*6,idx=new Map(nodes.map((n,i)=>[n.id,i])),zero=()=>new Float64Array(N),K=Array.from({length:N},zero),keys=b.keys;
 const dot=(a,c)=>a.reduce((v,x,i)=>v+x*c[i],0),cross=(a,c)=>[a[1]*c[2]-a[2]*c[1],a[2]*c[0]-a[0]*c[2],a[0]*c[1]-a[1]*c[0]],norm=a=>Math.hypot(...a),unit=a=>a.map(v=>v/norm(a)),xyz=n=>[n.x,n.y,n.z];
 const elements=segments.map(s=>{
  const ia=idx.get(s.startNodeId),ib=idx.get(s.endNodeId),a=nodes[ia],c=nodes[ib],d=xyz(c).map((v,i)=>v-xyz(a)[i]),L=norm(d),x=unit(d),y=unit(cross(Math.abs(x[2])<.9?[0,0,1]:[0,1,0],x)),z=cross(x,y),R=[x,y,z],E=s.meta.modulusMPa,G=s.meta.shearModulusMPa,D=s.diameter,t=s.thickness,di=D-2*t,A=Math.PI*(D*D-di*di)/4,I=Math.PI*(D**4-di**4)/64,J=2*I,mass=A*L*s.meta.densityKgM3*1e-9;
  const k=Array.from({length:12},()=>Array(12).fill(0)),add=(ids,v)=>ids.forEach((p,i)=>ids.forEach((q,j)=>k[p][q]+=v[i][j]));
  const aK=E*A/L,tK=G*J/L,cK=E*I/L**3,beam=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]];
  add([0,6],[[aK,-aK],[-aK,aK]]);add([3,9],[[tK,-tK],[-tK,tK]]);add([1,5,7,11],beam.map(row=>row.map(v=>v*cK)));const sign=[1,-1,1,-1];add([2,4,8,10],beam.map((row,i)=>row.map((v,j)=>v*cK*sign[i]*sign[j])));
  const T=Array.from({length:12},(_,i)=>Array.from({length:12},(_,j)=>Math.floor(i/3)===Math.floor(j/3)?R[i%3][j%3]:0));
  const ix=[...Array.from({length:6},(_,i)=>ia*6+i),...Array.from({length:6},(_,i)=>ib*6+i)];
  const kg=Array.from({length:12},(_,i)=>Array.from({length:12},(_,j)=>{let v=0;for(let p=0;p<12;p++)if(T[p][i])for(let q=0;q<12;q++)v+=T[p][i]*k[p][q]*T[q][j];return v;}));
  ix.forEach((i,p)=>ix.forEach((j,q)=>K[i][j]+=kg[p][q]));
  return {id:s.id,a,c,ix,T,R,k,L,A,I,J,E,G,mass,eps:s.meta.thermalStrain};
 });
 const fixed=[];for(const [i,n] of nodes.entries()){if(n.restraint==='ANCHOR')for(let j=0;j<6;j++)fixed.push(6*i+j);else if(n.restraint==='VERTICAL')fixed.push(6*i+2);}
 const fset=new Set(fixed),free=Array.from({length:N},(_,i)=>i).filter(i=>!fset.has(i)),dim=free.length;
 // Symmetric diagonal equilibration, independent Cholesky factorization; reuse for all RHS.
 const scale=free.map(i=>Math.sqrt(K[i][i])),C=Array.from({length:dim},(_,i)=>Float64Array.from(free.slice(0,i+1), (j,k)=>K[free[i]][j]/scale[i]/scale[k]));
 for(let i=0;i<dim;i++)for(let j=0;j<=i;j++){let a=C[i][j];for(let k=0;k<j;k++)a-=C[i][k]*C[j][k];if(i===j){if(!(a>1e-13))throw Error('Independent matrix not positive definite at '+i+': '+a);C[i][i]=Math.sqrt(a);}else C[i][j]=a/C[j][j];}
 const mul=(a,x)=>a.map(row=>dot(row,x)),back=(T,v)=>Array.from({length:12},(_,j)=>T.reduce((sum,row,i)=>sum+row[j]*v[i],0));
 const caseResults=b.caseDefinitions.map(c=>{
  const F=zero(),u=zero(),s=c.settings,locals=[];
  for(const e of elements){
   const q=e.R.map(row=>dot(row,s.accelerationMmS2)*e.mass/e.L/1000),[qx,qy,qz]=q,L=e.L,p=[qx*L/2,qy*L/2,qz*L/2,0,-qz*L*L/12,qy*L*L/12,qx*L/2,qy*L/2,qz*L/2,0,qz*L*L/12,-qy*L*L/12],thermal=s.thermalEnabled?e.E*e.A*e.eps:0;
   p[0]-=thermal;p[6]+=thermal;const global=back(e.T,p);e.ix.forEach((ix,i)=>F[ix]+=global[i]);locals.push({p,q,thermal});
  }
  for(const [id,o] of Object.entries(s.nodeOverrides??{})){const i=idx.get(id);for(const [k,v] of Object.entries(o.loads??{}))F[6*i+keys.indexOf(k)]+=v;for(const [k,v] of Object.entries(o.movement??{})){const d=6*i+keys.indexOf(k);if(!fset.has(d))throw Error('Independent reference expects movement on fixed DOF');u[d]=v;}}
  const y=Float64Array.from(free,(d,i)=>(F[d]-fixed.reduce((v,k)=>v+K[d][k]*u[k],0))/scale[i]);
  for(let i=0;i<dim;i++){for(let j=0;j<i;j++)y[i]-=C[i][j]*y[j];y[i]/=C[i][i];}
  for(let i=dim-1;i>=0;i--){for(let j=i+1;j<dim;j++)y[i]-=C[j][i]*y[j];y[i]/=C[i][i];}
  free.forEach((d,i)=>u[d]=y[i]/scale[i]);const reaction=Float64Array.from(K,(row,i)=>dot(row,u)-F[i]);
  const nodeResults=Object.fromEntries(nodes.map((n,i)=>[n.id,{displacement:Array.from(u.slice(6*i,6*i+6)),reaction:Array.from(reaction.slice(6*i,6*i+6))}]));
  const memberResults=Object.fromEntries(elements.map((e,i)=>{const localU=mul(e.T,e.ix.map(j=>u[j])),end=mul(e.k,localU).map((v,j)=>v-locals[i].p[j]);return [e.id,{lengthMm:e.L,areaMm2:e.A,inertiaMm4:e.I,E:e.E,G:e.G,J:e.J,massKg:e.mass,localAxes:e.R,localEndForces:end,globalEndForces:back(e.T,end),distributed:locals[i].q,thermalForceN:locals[i].thermal}];}));
  const groupLoads={};for(const n of nodes){const group=n.meta?.rackGroup;if(!group)continue;const r=nodeResults[n.id].reaction;if(!groupLoads[group])groupLoads[group]=Array(6).fill(0);r.forEach((v,i)=>groupLoads[group][i]-=v);}
  const totalMassKg=elements.reduce((v,e)=>v+e.mass,0),maxFreeResidual=free.reduce((v,i)=>Math.max(v,Math.abs(reaction[i])),0);
  // External global equilibrium: gravity resultants at element centroids, independent applied nodal loads and support reactions.
  const eq=Array(6).fill(0),acc=(force,moment,point)=>{const m=cross(point,force);for(let i=0;i<3;i++){eq[i]+=force[i];eq[i+3]+=moment[i]+m[i];}};
  for(const e of elements)acc(s.accelerationMmS2.map(v=>v*e.mass/1000),[0,0,0],xyz(e.a).map((v,i)=>(v+xyz(e.c)[i])/2));
  for(const n of nodes){const l=s.nodeOverrides?.[n.id]?.loads??{},r=nodeResults[n.id].reaction;acc(keys.slice(0,3).map(k=>l[k]??0),keys.slice(3).map(k=>l[k]??0),xyz(n));acc(r.slice(0,3),r.slice(3),xyz(n));}
  return {id:c.id,nodeResults,memberResults,groupLoads,totalMassKg,maxFreeResidual,globalEquilibrium:eq,freeDof:dim,totalDof:N,energyNmm:dot(u,mul(K,u))/2};
 });
 return {id:b.id,cases:caseResults};
}
export function compareIntegrated(b,reference,actual){
 const rows=[],add=(caseId,key,expected,actual,unit,abs,rel=2e-6)=>{const error=Math.abs(actual-expected);rows.push({caseId,key,expected,actual,unit,error,passed:Number.isFinite(expected)&&Number.isFinite(actual)&&error<=Math.max(abs,Math.abs(expected)*rel)});};
 const toGlobal=(axes,v)=>Array.from({length:12},(_,i)=>axes.reduce((s,row,j)=>s+row[i%3]*v[Math.floor(i/3)*3+j],0));
 for(const h of reference.cases){const f=actual?.results?.cases?.[h.id]?.frame?.results;add(h.id,'total mass',h.totalMassKg,f?.totalMassKg,'kg',1e-6);
  for(const [id,n] of Object.entries(h.nodeResults)){const a=f?.nodeResults?.[id];for(let i=0;i<6;i++){add(h.id,id+' U '+b.keys[i],n.displacement[i],a?.displacement?.[i],i<3?'mm':'rad',i<3?2e-5:2e-8);add(h.id,id+' R '+b.keys[i],n.reaction[i],a?.reaction?.[i],i<3?'N':'Nmm',i<3?.02:2);}}
  for(const [id,m] of Object.entries(h.memberResults)){const a=f?.elementResults?.[id];add(h.id,id+' A',m.areaMm2,a?.areaMm2,'mm²',1e-6);add(h.id,id+' I',m.inertiaMm4,a?.inertiaMm4,'mm⁴',1e-5);add(h.id,id+' EI',m.E*m.inertiaMm4,a?.EIy,'Nmm²',.01);const g=a?.localAxes?.length===3&&a?.localEndForces?.length===12?toGlobal(a.localAxes,a.localEndForces):[];for(let i=0;i<12;i++)add(h.id,id+' global end '+i,m.globalEndForces[i],g[i],i%6<3?'N':'Nmm',i%6<3?.02:2);}
  for(const [group,values] of Object.entries(h.groupLoads)){const ns=b.geometry.nodes.filter(n=>n.meta?.rackGroup===group);for(let i=0;i<6;i++){const v=ns.every(n=>Number.isFinite(f?.nodeResults?.[n.id]?.reaction?.[i]))?-ns.reduce((v,n)=>v+f.nodeResults[n.id].reaction[i],0):NaN;add(h.id,group+' pipe-on-rack '+b.keys[i],values[i],v,i<3?'N':'Nmm',i<3?.05:3);}}
 }
 return rows;
}
