// Independent virtual-work integration for a prismatic spatial cantilever.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=i=>[0,1,2].map(j=>+(i===j));
export function solve3(K,b){const a=K.map((r,i)=>[...r,b[i]]);for(let i=0;i<3;i++){let p=i;for(let j=i+1;j<3;j++)if(Math.abs(a[j][i])>Math.abs(a[p][i]))p=j;[a[i],a[p]]=[a[p],a[i]];if(Math.abs(a[i][i])<1e-15)throw Error('Oracle singular');const d=a[i][i];a[i]=a[i].map(x=>x/d);for(let j=0;j<3;j++)if(j!==i){const m=a[j][i];a[j]=a[j].map((x,k)=>x-m*a[i][k]);}}return a.map(r=>r[3]);}
export function routeOracle(points,D,t,E,G,strain){
 const A=Math.PI*t*(D-t),I=Math.PI*(D**4-(D-2*t)**4)/64,J=2*I,F=Array.from({length:3},()=>[0,0,0]),end=points.at(-1);
 for(let k=1;k<points.length;k++){
  const a=points[k-1],d=sub(points[k],a),L=Math.hypot(...d),e=d.map(v=>v/L);
  // Simpson integrates the quadratic unit-load bending/torsion products exactly.
  for(const [x,w] of [[0,1/6],[.5,4/6],[1,1/6]]){
   const r=sub(end,a.map((v,i)=>v+d[i]*x)),moments=[0,1,2].map(i=>cross(r,unit(i)));
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){const ti=dot(moments[i],e),tj=dot(moments[j],e);F[i][j]+=L*w*(e[i]*e[j]/(E*A)+(dot(moments[i],moments[j])-ti*tj)/(E*I)+ti*tj/(G*J));}
  }
 }
 const inverse=[0,1,2].map(i=>solve3(F,unit(i))),K=inverse.map((_,i)=>inverse.map(r=>r[i])),delta=sub(end,points[0]).map(x=>strain*x);
 return {K,delta};
}
