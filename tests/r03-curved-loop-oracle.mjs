// Independent unit-load virtual work on developed tangent arcs, N-mm-MPa.
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/Math.hypot(...a));
const axes=['x','y','z'],basis=i=>[0,1,2].map(j=>+(i===j));
const vertices={L:[[0,0,0],[2000,0,0],[2000,1800,0]],Z:[[0,0,0],[2000,0,0],[2000,1800,0],[4000,1800,0]],U:[[0,0,0],[1800,0,0],[1800,1600,0],[3400,1600,0],[3400,0,0],[5200,0,0]]};
export function curvedRoute(kind,pattern,radius=200){
 const p=vertices[kind],nodes=[],segments=[],append=(xyz,restraint='FREE',arc)=>{const id='N'+nodes.length,n={id,x:xyz[0],y:xyz[1],z:xyz[2],restraint};if(nodes.length)segments.push({id:'M'+segments.length,type:arc?'ELBOW':'PIPE',startNodeId:nodes.at(-1).id,endNodeId:id,diameter:100,thickness:5,material:'Explicit',meta:{...(arc?{arc,arcMaxAngleDeg:2}:{})}});nodes.push(n);return n;};
 append(p[0],'ANCHOR');const guides=[];
 for(let i=1;i<p.length-1;i++){
  const a=unit(sub(p[i],p[i-1])),b=unit(sub(p[i+1],p[i])),s=add(p[i],mul(a,-radius)),e=add(p[i],mul(b,radius)),center=add(s,mul(b,radius)),sweep=Math.sign(cross(a,b)[2])*Math.PI/2;
  if(i===1&&pattern>0)guides.push(append(mul(add(p[0],s),.5),'GUIDE_X').id);
  append(s);append(e,'FREE',{centerMm:center,normal:[0,0,1],sweepRad:sweep});
 }
 if(pattern===2){const last=nodes.at(-1),a=[last.x,last.y,last.z],end=p.at(-1),t=unit(sub(end,a)),axis=axes[t.findIndex(v=>Math.abs(v)>.9)];guides.push(append(mul(add(a,end),.5),'GUIDE_'+axis.toUpperCase()).id);}
 append(p.at(-1),'PIN');return {unit:'mm',nodes,segments,guides};
}
function solve(A,b){const a=A.map((r,i)=>[...r,b[i]]),n=b.length;for(let i=0;i<n;i++){let p=i;for(let j=i+1;j<n;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j;[a[i],a[p]]=[a[p],a[i]];if(Math.abs(a[i][i])<1e-18)throw Error('Singular oracle');const v=a[i][i];for(let k=i;k<=n;k++)a[i][k]/=v;for(let j=0;j<n;j++)if(j!==i){const v=a[j][i];for(let k=i;k<=n;k++)a[j][k]-=v*a[i][k];}}return a.map(r=>r[n]);}
export function curvedOracle(route,strain,{subdivisions=256,chord=false,omitTorsion=false}={}){
 const A=Math.PI*5*95,I=Math.PI*(100**4-90**4)/64,J=2*I,E=200000,G=80000,positions=route.nodes.map(n=>[n.x,n.y,n.z]),ports=[];
 for(const [i,n] of route.nodes.entries()){if(i===0||n.restraint==='FREE')continue;for(let d=0;d<3;d++)if(n.restraint==='PIN'||n.restraint.startsWith('GUIDE_')&&n.restraint!=='GUIDE_'+axes[d].toUpperCase())ports.push({node:i,d});}
 const N=ports.length,F=Array.from({length:N},()=>Array(N).fill(0));let developedMm=0;
 for(const [k,s] of route.segments.entries()){
  const a=positions[k],b=positions[k+1],arc=s.meta.arc,delta=sub(b,a),L=arc&&!chord?Math.hypot(...sub(a,arc.centerMm))*Math.abs(arc.sweepRad):Math.hypot(...delta);developedMm+=L;
  for(let j=0;j<=subdivisions;j++){
   const x=j/subdivisions,w=L/subdivisions/3*(j===0||j===subdivisions?1:j%2?4:2);let pos,t;
   if(arc&&!chord){const r=sub(a,arc.centerMm),q=cross([0,0,1],r),theta=arc.sweepRad*x;pos=add(arc.centerMm,add(mul(r,Math.cos(theta)),mul(q,Math.sin(theta))));t=unit(mul(add(mul(r,-Math.sin(theta)),mul(q,Math.cos(theta))),Math.sign(arc.sweepRad)));}
   else{pos=add(a,mul(delta,x));t=unit(delta);}
   const loads=ports.map(p=>p.node<=k?{a:0,m:[0,0,0],tor:0}:(()=>{const f=basis(p.d),m=cross(sub(positions[p.node],pos),f);return {a:dot(f,t),m,tor:dot(m,t)};})());
   for(let i=0;i<N;i++)for(let j=0;j<N;j++){const a=loads[i],b=loads[j];F[i][j]+=w*(a.a*b.a/(E*A)+(dot(a.m,b.m)-a.tor*b.tor)/(E*I)+(omitTorsion?0:a.tor*b.tor/(G*J)));}
  }
 }
 const rhs=ports.map(p=>-strain*(positions[p.node][p.d]-positions[0][p.d])),force=solve(F,rhs),reactions=Object.fromEntries(route.nodes.map(n=>[n.id,[0,0,0,0,0,0]])),root=reactions[route.nodes[0].id];
 for(const [i,p] of ports.entries()){const n=route.nodes[p.node],r=reactions[n.id],f=mul(basis(p.d),force[i]);r[p.d]+=force[i];const m=cross(sub(positions[p.node],positions[0]),f);for(let k=0;k<3;k++){root[k]-=f[k];root[k+3]-=m[k];}}
 return {developedMm,reactions,ports,force};
}
