// Independent displacement-method cross-check of EB02 force-method calculations.
// Uses original member dimensions and material properties, not force-method section properties or production code.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),scale=(a,s)=>a.map(v=>v*s),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>scale(a,1/Math.hypot(...a)),zeros=n=>Array.from({length:n},()=>Array(n).fill(0));
export function independentThermalStiffness(b){
 const nodes=b.geometry.nodes,ids=new Map(nodes.map((n,i)=>[n.id,i*6])),N=nodes.length*6,K=zeros(N),F=Array(N).fill(0),U=Array(N).fill(0),fixed=new Set(),xyz=n=>[n.x,n.y,n.z],els=[],dofs=['x','y','z','rx','ry','rz'];
 let mass=0;
 for(const n of nodes)if(n.restraint==='ANCHOR'){const i=ids.get(n.id);for(let j=0;j<6;j++){fixed.add(i+j);U[i+j]=b.baseSettings.nodeOverrides?.[n.id]?.movement?.[dofs[j]]??0;}}
 for(const s of b.geometry.segments){
  const a=ids.get(s.startNodeId),z=ids.get(s.endNodeId),d=sub(xyz(nodes[z/6]),xyz(nodes[a/6])),L=Math.hypot(...d),x=norm(d),y=norm(cross(Math.abs(x[2])<.9?[0,0,1]:[0,1,0],x)),w=cross(x,y);
  const D=s.diameter,di=D-2*s.thickness,A=Math.PI/4*(D*D-di*di),I=Math.PI/64*(D**4-di**4),J=2*I,E=s.meta.modulusMPa,G=s.meta.shearModulusMPa,epsilon=s.meta.thermalStrain;
  const k=zeros(12),T=zeros(12),loads=Array(12).fill(0),ix=[...Array.from({length:6},(_,j)=>a+j),...Array.from({length:6},(_,j)=>z+j)];
  mass+=A*L*s.meta.densityKgM3*1e-9;
  for(let j=0;j<4;j++)for(let p=0;p<3;p++)for(let q=0;q<3;q++)T[j*3+p][j*3+q]=[x,y,w][p][q];
  const axial=(a,b,v)=>{k[a][a]+=v;k[b][b]+=v;k[a][b]-=v;k[b][a]-=v;};axial(0,6,E*A/L);axial(3,9,G*J/L);
  const beam=(idx,sign)=>{const m=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]];for(let p=0;p<4;p++)for(let q=0;q<4;q++)k[idx[p]][idx[q]]+=E*I/L**3*m[p][q]*sign[p]*sign[q];};
  beam([1,5,7,11],[1,1,1,1]);beam([2,4,8,10],[1,-1,1,-1]);loads[0]=-E*A*epsilon;loads[6]=E*A*epsilon;
  for(let i=0;i<12;i++){F[ix[i]]+=T.reduce((v,row,a)=>v+row[i]*loads[a],0);for(let j=0;j<12;j++)K[ix[i]][ix[j]]+=T.reduce((v,row,a)=>v+row[i]*k[a].reduce((q,z,b)=>q+z*T[b][j],0),0);}
  els.push({id:s.id,k,T,loads,ix,D,A,I,J,epsilon});
 }
 const free=Array.from({length:N},(_,i)=>i).filter(i=>!fixed.has(i)),H=free.map(i=>free.map(j=>K[i][j]).concat(F[i]-K[i].reduce((v,k,j)=>v+(fixed.has(j)?k*U[j]:0),0)));
 for(let k=0;k<free.length;k++){let p=k;for(let i=k+1;i<free.length;i++)if(Math.abs(H[i][k])>Math.abs(H[p][k]))p=i;[H[k],H[p]]=[H[p],H[k]];if(Math.abs(H[k][k])<1e-12)throw Error('Singular independent frame');for(let i=k+1;i<free.length;i++){const q=H[i][k]/H[k][k];for(let j=k;j<=free.length;j++)H[i][j]-=q*H[k][j];}}
 for(let i=free.length-1;i>=0;i--)U[free[i]]=(H[i][free.length]-free.slice(i+1).reduce((v,j,k)=>v+H[i][i+1+k]*U[j],0))/H[i][i];
 const R=K.map((row,i)=>dot(row,U)-F[i]),nodeResults=Object.fromEntries(nodes.map(n=>[n.id,{displacement:U.slice(ids.get(n.id),ids.get(n.id)+6),reaction:R.slice(ids.get(n.id),ids.get(n.id)+6)}])),componentResults={},elementResults={};
 for(const e of els){const local=e.T.map(row=>dot(row,e.ix.map(i=>U[i]))),q=e.k.map((row,i)=>dot(row,local)-e.loads[i]);
  const stress=j=>Math.hypot(Math.abs(q[j])/e.A+Math.hypot(q[j+4],q[j+5])*e.D/(2*e.I),Math.sqrt(3)*q[j+3]*e.D/(2*e.J));
  componentResults[e.id]={nominalMaxEquivalentStressMPa:Math.max(stress(0),stress(6))};elementResults[e.id]={thermalStrain:e.epsilon};
 }
 return {results:{nodeResults,componentResults,elementResults,totalMassKg:mass}};
}
