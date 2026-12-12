// Independent straight-x Euler–Bernoulli reference; imports no production solver or property code.
// N, mm, kg, MPa; arbitrary node order; only straight members parallel to +x.
export function independentStraightFrame(b){
 const {nodes,segments}=b.geometry,settings=b.baseSettings,n=nodes.length*6,ids=new Map(nodes.map((v,i)=>[v.id,i*6])),K=Array.from({length:n},()=>Array(n).fill(0)),F=Array(n).fill(0),fixed=new Set(),els=[];let mass=0;
 for(const v of nodes){const i=ids.get(v.id),o=settings.nodeOverrides[v.id]??{},rest=v.restraint==="ANCHOR"?Object.fromEntries(["x","y","z","rx","ry","rz"].map(k=>[k,true])):{};Object.assign(rest,o.restraint??{});["x","y","z","rx","ry","rz"].forEach((k,j)=>{if(rest[k])fixed.add(i+j);F[i+j]+=o.loads?.[k]??0;});const m=v.meta?.massKg??0;mass+=m;F[i+2]+=m*settings.accelerationMmS2[2]/1000;}
 for(const s of segments){
  const i=ids.get(s.startNodeId),j=ids.get(s.endNodeId),L=nodes[j/6].x-nodes[i/6].x,D=s.diameter,d=D-2*s.thickness,A=Math.PI*(D*D-d*d)/4,I=Math.PI*(D**4-d**4)/64,J=2*I,E=s.meta.modulusMPa,G=s.meta.shearModulusMPa,m=A*L*s.meta.densityKgM3*1e-9,q=m*settings.accelerationMmS2[2]/(1000*L);mass+=m;
  if(!(L>0)||nodes[i/6].y!==nodes[j/6].y||nodes[i/6].z!==nodes[j/6].z)throw Error("Reference limited to straight +x members.");
  const e=Array.from({length:12},()=>Array(12).fill(0)),p=Array(12).fill(0),ix=[...Array.from({length:6},(_,k)=>i+k),...Array.from({length:6},(_,k)=>j+k)];
  const axial=(a,b,k)=>{e[a][a]+=k;e[b][b]+=k;e[a][b]-=k;e[b][a]-=k;};axial(0,6,E*A/L);axial(3,9,G*J/L);
  const plane=(idx,sign)=>{const m=[[12,6*L,-12,6*L],[6*L,4*L*L,-6*L,2*L*L],[-12,-6*L,12,-6*L],[6*L,2*L*L,-6*L,4*L*L]];for(let a=0;a<4;a++)for(let b=0;b<4;b++)e[idx[a]][idx[b]]+=m[a][b]*E*I/L**3*sign[a]*sign[b];};
  plane([1,5,7,11],[1,1,1,1]);plane([2,4,8,10],[1,-1,1,-1]);
  p[2]=p[8]=q*L/2;p[4]=-q*L*L/12;p[10]=q*L*L/12;
  for(let a=0;a<12;a++){F[ix[a]]+=p[a];for(let b=0;b<12;b++)K[ix[a]][ix[b]]+=e[a][b];}
  els.push({id:s.id,e,p,ix,L,D,A,I,J,q});
 }
 const free=Array.from({length:n},(_,i)=>i).filter(i=>!fixed.has(i)),H=free.map(i=>free.map(j=>K[i][j]).concat(F[i])),U=Array(n).fill(0);
 for(let k=0;k<free.length;k++){let pivot=k;for(let i=k+1;i<free.length;i++)if(Math.abs(H[i][k])>Math.abs(H[pivot][k]))pivot=i;[H[k],H[pivot]]=[H[pivot],H[k]];if(Math.abs(H[k][k])<1e-12)throw Error("singular independent frame");for(let i=k+1;i<free.length;i++){const f=H[i][k]/H[k][k];for(let j=k;j<=free.length;j++)H[i][j]-=f*H[k][j];}}
 for(let k=free.length-1;k>=0;k--)U[free[k]]=(H[k][free.length]-free.slice(k+1).reduce((s,j,l)=>s+H[k][k+1+l]*U[j],0))/H[k][k];
 const R=K.map((row,i)=>row.reduce((s,v,j)=>s+v*U[j],0)-F[i]),nodeResults=Object.fromEntries(nodes.map(v=>[v.id,{reaction:R.slice(ids.get(v.id),ids.get(v.id)+6),displacement:U.slice(ids.get(v.id),ids.get(v.id)+6)}])),componentResults={};
 for(const {id,e,p,ix,L,D,A,I,J,q} of els){const w=e.map((row,i)=>row.reduce((s,v,j)=>s+v*U[ix[j]],0)-p[i]);const ss=x=>{const my=-w[4]-w[2]*x-q*x*x/2,mz=-w[5]+w[1]*x,normal=Math.abs(w[0])/A+Math.hypot(my,mz)*D/(2*I),tau=Math.abs(w[3])*D/(2*J);return Math.hypot(normal,Math.sqrt(3)*tau)};const stations=[0,L,...(q&&-w[2]/q>0&&-w[2]/q<L?[-w[2]/q]:[])];componentResults[id]={nominalMaxEquivalentStressMPa:Math.max(...stations.map(ss))};}
 return {results:{nodeResults,componentResults,totalMassKg:mass}};
}
const clone=x=>JSON.parse(JSON.stringify(x));
const checksFor=b=>[...b.checks,...b.reactions.flatMap(({id,vec})=>vec.map((expected,i)=>({key:id+" reaction "+i,path:"results.nodeResults."+id+".reaction."+i,expected,absTol:1e-4,relTol:1e-6})))];
const at=(o,p)=>p.split(".").reduce((v,k)=>v?.[k],o);
export function compareReference(b,out){return checksFor(b).map(c=>{const actual=at(out,c.path);return {key:c.key,expected:c.expected,actual,match:Number.isFinite(actual)&&Math.abs(actual-c.expected)<=Math.max(c.absTol??1e-6,Math.abs(c.expected)*(c.relTol??1e-6))};});}
export function runReferenceAudit(cases){
 return cases.map(b=>{
  const out=independentStraightFrame(b),rows=compareReference(b,out),mutations=[];
  const test=(id,modify,expectMatch=false,output=false)=>{const v=clone(output?out:b);modify(v);const result=compareReference(b,output?v:independentStraightFrame(v));const changed=result.filter(x=>!x.match).length;mutations.push({id,changed,passed:expectMatch?changed===0:changed>0});};
  test("CF1 load magnitude",v=>{v.baseSettings.accelerationMmS2[2]*=1.2;for(const n of Object.values(v.baseSettings.nodeOverrides))if(n.loads)for(const k of Object.keys(n.loads))n.loads[k]*=1.2;});
  const d=b.checks.find(c=>c.path.includes(".displacement.2")&&Math.abs(c.expected)>1e-6),id=d.path.split(".")[2];
  test("CF2 restraint",v=>{const o=v.baseSettings.nodeOverrides[id]??={};o.restraint={...o.restraint,z:true};});
  test("CF3 section thickness",v=>{v.geometry.segments[0].thickness*=1.1;});
  const reaction=b.reactions.flatMap(x=>x.vec.map((value,i)=>({id:x.id,i,value}))).sort((a,b)=>Math.abs(b.value)-Math.abs(a.value))[0];
  test("CF4 reaction sign",v=>{v.results.nodeResults[reaction.id].reaction[reaction.i]*=-1;},false,true);
  test("CF5 displacement extraction",v=>{v.results.nodeResults[id].displacement[2]+=1;},false,true);
  test("GF1 node order",v=>v.geometry.nodes.reverse(),true);
  test("GF2 origin translation",v=>v.geometry.nodes.forEach(n=>{n.x+=12345;n.y+=2345;n.z-=4567;}),true);
  return {id:b.id,total:rows.length,matched:rows.filter(x=>x.match).length,rows,mutations};
 });
}
