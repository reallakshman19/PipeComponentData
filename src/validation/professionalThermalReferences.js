// EB02: independent force-method references, prismatic straight members and ideal rigid corners.
// N, mm, MPa, kg. Not a curved elbow or piping code stress qualification.
const E=200000,G=E/2.6,D=114.3,t=6.02,rho=7850,alpha=12e-6,dT=100,strain=alpha*dT;
const d=D-2*t,A=Math.PI*(D*D-d*d)/4,I=Math.PI*(D**4-d**4)/64,J=2*I;
const zero=()=>Array(6).fill(0),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(x=>x*k),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=i=>Array.from({length:6},(_,k)=>Number(k===i));
function solve(matrix,rhs){
 // Symmetric physical compliance is mixed-unit; scale by its diagonal before elimination.
 const scale=matrix.map((row,i)=>Math.sqrt(row[i]));if(scale.some(v=>!(v>0)))throw Error('Nonpositive compliance');
 const a=matrix.map((row,i)=>row.map((v,j)=>v/(scale[i]*scale[j])).concat(rhs[i]/scale[i]));
 for(let k=0;k<6;k++){let p=k;for(let i=k+1;i<6;i++)if(Math.abs(a[i][k])>Math.abs(a[p][k]))p=i;[a[k],a[p]]=[a[p],a[k]];if(Math.abs(a[k][k])<1e-12)throw Error('Singular flexibility');for(let i=k+1;i<6;i++){const q=a[i][k]/a[k][k];for(let j=k;j<=6;j++)a[i][j]-=q*a[k][j];}}
 const x=zero();for(let i=5;i>=0;i--)x[i]=(a[i][6]-a[i].slice(i+1,6).reduce((s,v,j)=>s+v*x[i+j+1],0))/a[i][i];
 return x.map((v,i)=>v/scale[i]);
}
function action(load,target,p,n){
 const f=load.slice(0,3),m=add(load.slice(3),cross(sub(target,p),f)),ax=dot(f,n),torque=dot(m,n);
 return {ax,torque,bend:sub(m,mul(n,torque))};
}
function integral(points,last,actual,epsilon){
 const tip=points.at(-1),target=points[last],out=zero();
 for(let k=0;k<last;k++){
  const a=points[k],v=sub(points[k+1],a),L=Math.hypot(...v),n=mul(v,1/L);
  for(const z of [-1/Math.sqrt(3),1/Math.sqrt(3)]){
   const p=add(a,mul(v,(1+z)/2)),r=action(actual,tip,p,n);
   for(let i=0;i<6;i++){const u=action(unit(i),target,p,n);out[i]+=L/2*(u.ax*(r.ax/(E*A)+epsilon)+u.torque*r.torque/(G*J)+dot(u.bend,r.bend)/(E*I));}
  }
 }
 return out;
}
export function thermalForceReference(points,epsilon=strain,imposed=zero(),free=false){
 const last=points.length-1,thermal=integral(points,last,zero(),epsilon);
 const columns=Array.from({length:6},(_,i)=>integral(points,last,unit(i),0)),compliance=columns.map((_,i)=>columns.map(c=>c[i]));
 const endAction=free?zero():solve(compliance,sub(imposed,thermal));
 const motion=points.map((_,i)=>integral(points,i,endAction,epsilon));
 const anchor=mul([...endAction.slice(0,3),...add(endAction.slice(3),cross(sub(points.at(-1),points[0]),endAction.slice(0,3)))],-1);
 const stresses=points.slice(0,-1).map((p,i)=>{const v=sub(points[i+1],p),n=mul(v,1/Math.hypot(...v));return Math.max(...[p,points[i+1]].map(x=>{const r=action(endAction,points.at(-1),x,n),normal=Math.abs(r.ax)/A+Math.hypot(...r.bend)*D/(2*I);return Math.hypot(normal,Math.sqrt(3)*r.torque*D/(2*J));}));});
 const energy=dot(endAction,compliance.map(row=>dot(row,endAction)))/2;
 return {thermal,compliance,endAction,anchor,motion,stresses,energy};
}
const check=(key,path,expected,unit,absTol=1e-6)=>({key,path,expected,unit,absTol,relTol:1e-6});
const dofs=['x','y','z','rx','ry','rz'];
function make(id,title,points,{free=false,imposed=zero(),epsilon=strain}={}){
 const last=points.length-1,ids=points.map((_,i)=>i===0?'A':i===last?'B':'N'+i),ref=thermalForceReference(points,epsilon,imposed,free);
 const nodes=points.map(([x,y,z],i)=>({id:ids[i],x,y,z,restraint:i===0||i===last&&!free?'ANCHOR':'FREE'}));
 const segments=points.slice(0,-1).map((_,i)=>({id:'P'+(i+1),startNodeId:ids[i],endNodeId:ids[i+1],type:'PIPE',diameter:D,thickness:t,material:'Carbon Steel',meta:{modulusMPa:E,shearModulusMPa:G,poisson:.3,thermalStrain:epsilon,explicitModulusOverride:true,explicitStrainOverride:true,densityKgM3:rho,fluidDensityKgM3:0,insulationMm:0,insulationDensityKgM3:0}}));
 const baseSettings={accelerationMmS2:[0,0,0],thermalEnabled:true,includeMovements:true,linearSolver:'sparse',componentRows:[],nodeOverrides:free?{}:{B:{movement:Object.fromEntries(dofs.map((k,i)=>[k,imposed[i]]))}}};
 const checks=[...nodes.flatMap((n,i)=>ref.motion[i].map((expected,j)=>check(n.id+' displacement '+dofs[j],'results.nodeResults.'+n.id+'.displacement.'+j,expected,j<3?'mm':'rad',j<3?1e-6:1e-8))),...segments.map(m=>check(m.id+' applied thermal strain','results.elementResults.'+m.id+'.thermalStrain',epsilon,'mm/mm',1e-10)),...segments.map((m,i)=>check(m.id+' nominal equivalent stress','results.componentResults.'+m.id+'.nominalMaxEquivalentStressMPa',ref.stresses[i],'MPa')),check('Dry mass','results.totalMassKg',points.slice(1).reduce((s,p,i)=>s+Math.hypot(...sub(p,points[i]))*A*rho*1e-9,0),'kg')];
 const reactions=[{id:'A',vec:ref.anchor},{id:'B',vec:ref.endAction}];
 return {id,title,reference:'Castigliano / unit-load flexibility: integrate axial, torsional and biaxial bending compliance, impose end compatibility. Uniform explicit thermal strain; no elbow SIF or local shell claims.',geometry:{unit:'mm',nodes,segments},baseSettings,reactions,checks,hand:{points,E,G,A,I,J,D,t,alpha,dT,epsilon,imposed,free,...ref}};
}
export const professionalThermalCases=[
 make('SB-07A','Free thermal expansion',[[0,0,0],[2000,0,0]],{free:true}),
 make('SB-07B','Fully restrained thermal expansion',[[0,0,0],[2000,0,0]]),
 make('SB-08','L-route between anchors',[[0,0,0],[3000,0,0],[3000,2000,0]]),
 make('SB-09','Z-offset between anchors',[[0,0,0],[2000,0,0],[2000,1500,0],[4500,1500,0]]),
 make('SB-10','U-loop between anchors',[[0,0,0],[1500,0,0],[1500,2000,0],[3500,2000,0],[3500,0,0],[5000,0,0]]),
 make('SB-11','Multiplane route with imposed nozzle movement',[[0,0,0],[2500,0,0],[2500,1800,0],[2500,1800,1400],[4200,1800,1400]],{imposed:[1.2,-.8,.6,.0002,-.0003,.0004]})
];
