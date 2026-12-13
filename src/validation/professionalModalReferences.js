// Independent continuous beam references. No production imports. SI frequency; model N/mm/kg.
export function modalHand({L,D,t,E,rho,tipKg}){
 const d=D-2*t,A=Math.PI*(D*D-d*d)/4,I=Math.PI*(D**4-d**4)/64,mu=rho*A*1e-6,mass=mu*L/1000,ratio=tipKg/mass;
 // Continuous Euler-Bernoulli beam with translational tip mass and zero rotary inertia.
 const f=b=>1+Math.cos(b)*Math.cosh(b)+ratio*b*(Math.cos(b)*Math.sinh(b)-Math.sin(b)*Math.cosh(b));
 const roots=[];let a=0,fa=f(a);
 for(let b=.025;b<20&&roots.length<3;b+=.025){const fb=f(b);if(fa*fb<0){let lo=a,hi=b,fl=fa;for(let j=0;j<65;j++){const mid=(lo+hi)/2,fm=f(mid);if(fl*fm<=0)hi=mid;else{lo=mid;fl=fm;}}roots.push((lo+hi)/2);}a=b;fa=fb;}
 if(roots.length!==3)throw Error('Three bending roots not isolated');
 return {d,A,I,J:2*I,EI:E*I,mu,mass,tipKg,totalMass:mass+tipKg,ratio,roots,frequencies:roots.map(b=>b*b/(2*Math.PI*(L/1000)**2)*Math.sqrt(E*1e6*I*1e-12/mu))};
}

export function handShape(beta,x){const s=(Math.cosh(beta)+Math.cos(beta))/(Math.sinh(beta)+Math.sin(beta));return Math.cosh(beta*x)-Math.cos(beta*x)-s*(Math.sinh(beta*x)-Math.sin(beta*x));}

export function makeModalCase(id,n,tipKg,patch={}){
 const input={L:2000,D:100,t:5,E:200000,rho:7850,tipKg,...patch},h=modalHand(input),{L,D,t,E,rho}=input,G=E/2.6;
 const nodes=Array.from({length:n+1},(_,i)=>({id:'N'+i,x:L*i/n,y:0,z:0,restraint:i===0?'ANCHOR':'FREE',...(i===n?{meta:{massKg:input.tipKg}}:{})}));
 const segments=Array.from({length:n},(_,i)=>({id:'P'+i,startNodeId:'N'+i,endNodeId:'N'+(i+1),diameter:D,thickness:t,type:'PIPE',material:'Explicit',meta:{modulusMPa:E,shearModulusMPa:G,poisson:.3,thermalStrain:0,explicitModulusOverride:true,explicitStrainOverride:true,densityKgM3:rho,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}));
 return {id,n,input,hand:h,geometry:{unit:'mm',nodes,segments},settings:{modulusMPa:E,shearModulusMPa:G,poisson:.3,thermalEnabled:false,accelerationMmS2:[0,0,0],linearSolver:'sparse',componentRows:[],modalAnalysis:{count:12,algorithm:'sparse',maxIterations:250,residualTolerance:1e-7}}};
}

export function modalPairs(b,result){
 const modes=[...(result?.results?.modal?.modes??[])],used=new Set(),rows=[];
 const dot=(a,c)=>a.reduce((s,x,i)=>s+x*c[i],0),unit=a=>{const d=Math.sqrt(dot(a,a));return d>1e-12?a.map(x=>x/d):null;};
 for(let j=0;j<3;j++){const f=b.hand.frequencies[j],beta=b.hand.roots[j],nodes=b.geometry.nodes;
  // Repeated eigenvectors may rotate arbitrarily within the physical transverse eigenspace.
  const ref=[1,2].map(axis=>unit(nodes.flatMap((_,i)=>[1,2].map(k=>k===axis?handShape(beta,i/b.n):0))));
  const candidates=modes.filter(m=>!used.has(m.mode)&&Math.abs(m.frequencyHz/f-1)<.12).map(m=>{const v=unit(nodes.flatMap(n=>[m.shape?.[n.id]?.[1]??0,m.shape?.[n.id]?.[2]??0]));return {m,v,score:v?ref.reduce((s,q)=>s+dot(v,q)**2,0):0};}).sort((a,c)=>c.score-a.score||Math.abs(a.m.frequencyHz-f)-Math.abs(c.m.frequencyHz-f)).slice(0,2);
  if(candidates.length!==2||!candidates[0].v||!candidates[1].v){rows.push({family:j+1,expectedHz:f,actualHz:candidates.map(x=>x.m.frequencyHz),subspaceMAC:null,passed:false});continue;}
  const v=candidates[0].v,w=unit(candidates[1].v.map((x,i)=>x-dot(candidates[1].v,v)*v[i]));candidates.forEach(x=>used.add(x.m.mode));
  const subspaceMAC=w?Math.min(...ref.map(q=>dot(v,q)**2+dot(w,q)**2)):0,actualHz=candidates.map(x=>x.m.frequencyHz),relativeErrors=actualHz.map(x=>Math.abs(x/f-1)),residuals=candidates.map(x=>x.m.residual),tol=b.n===4?.05:b.n===8?.015:.01;
  rows.push({family:j+1,expectedHz:f,modeIds:candidates.map(x=>x.m.mode),actualHz,relativeErrors,residuals,subspaceMAC,tolerance:tol,passed:relativeErrors.every(x=>x<=tol)&&subspaceMAC>=.98&&residuals.every(x=>Number.isFinite(x)&&x<=1e-6)});
 }
 return rows;
}
export const modalCases=[...[4,8,16,32,64].map(n=>makeModalCase('SB-26-M'+n,n,0)),...[0,5,10,20,40].map(m=>makeModalCase('SB-27-T'+m,32,m))];
