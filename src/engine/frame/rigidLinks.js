import { addSparse,sparseMatrix,sparseMultiply } from './sparseLdl.js';
import { cross,dot,matrix,mv } from './stiffness3d.js';
import { solveSpatialContact } from './spatialContact.js';
const xyz=n=>[n.x,n.y,n.z],sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]);
const finite=Number.isFinite;
export const isRigid=s=>String(s.type??'').toUpperCase()==='RIGID'||s.meta?.rigid===true;
export function rigidWeight(s,a,b,g,settings){
 const meta=s.meta??{},warnings=[];
 const mass=meta.massKg??null,fluidDensity=settings.fluidDensityOverrideKgM3??meta.fluidDensityKgM3??settings.fluidDensityKgM3??0;
 const fluid=meta.fluidVolumeMm3!=null?meta.fluidVolumeMm3*1e-9*fluidDensity:meta.fluidMassKg??0;
 if(mass==null)warnings.push(s.id+': rigid body mass unavailable; weight omitted.');
 if(fluidDensity>0&&meta.fluidVolumeMm3==null&&meta.fluidMassKg==null)warnings.push(s.id+': rigid body fluid volume unavailable; fluid weight omitted.');
 const fraction=meta.massCenterFraction??settings.rigidMassCenterFraction??.5,offset=meta.massCenterOffsetMm??[0,0,0];
 if(meta.massCenterFraction==null&&meta.massCenterOffsetMm==null)warnings.push(s.id+': COG assumed on centreline at configurable fraction '+fraction+'.');
 if(!finite(fraction)||fraction<0||fraction>1||!Array.isArray(offset)||offset.length!==3||!offset.every(finite)||![fluid,mass??0].every(v=>finite(v)&&v>=0))throw Error('Invalid rigid mass/COG on '+s.id);
 const total=(mass??0)+fluid,center=xyz(a).map((v,i)=>v+(xyz(b)[i]-v)*fraction+offset[i]),force=g.map(v=>v*total/1000),moment=cross(sub(center,xyz(b)),force);
 return {totalKg:total,steelKg:mass,fluidKg:fluid,centerMm:center,force,moment,basis:meta.massBasis??'UNAVAILABLE',source:meta.massSource??null,warnings};
}
export function solveRigidReduced({K,rhs,fixed,spring,nodes,settings,useSparse,rigids}){
 if(!rigids.length)return solveSpatialContact({K,rhs,fixed,spring,nodes,settings,useSparse});
 const idx=new Map(nodes.map((n,i)=>[n.id,i])),parents=new Map(),children=new Map();
 for(const s of rigids){const a=idx.get(s.startNodeId),b=idx.get(s.endNodeId);if(a===b||parents.has(b))throw Error('Rigid links must form a directed acyclic tree with one parent per dependent node.');parents.set(b,a);if(!children.has(a))children.set(a,[]);children.get(a).push(b);}
 const rootOf=i=>{const visited=new Set();while(parents.has(i)){if(visited.has(i))throw Error('Cyclic rigid link ownership.');visited.add(i);i=parents.get(i);}return i;};
 const roots=nodes.map((_,i)=>i).filter(i=>!parents.has(i)),rootIndex=new Map(roots.map((i,k)=>[i,k]));
 const rowMap=nodes.flatMap((node,i)=>{
   const root=rootOf(i),k=rootIndex.get(root)*6,r=sub(xyz(node),xyz(nodes[root]));
   return [[[k,1],[k+4,r[2]],[k+5,-r[1]]],[[k+1,1],[k+3,-r[2]],[k+5,r[0]]],[[k+2,1],[k+3,r[1]],[k+4,-r[0]]],[[k+3,1]],[[k+4,1]],[[k+5,1]]].map(row=>row.filter(([,v])=>v!==0));
 });
 const nr=roots.length*6,red=useSparse?sparseMatrix(nr):matrix(nr),load=Array(nr).fill(0),spr=Array(nr).fill(0),fx=new Map();
 const projectDof=i=>{const row=rowMap[i];return row.length===1&&row[0][1]===1?row[0][0]:null;};
 for(let i=0;i<rhs.length;i++){
  for(const [a,v] of rowMap[i])load[a]+=v*rhs[i];
  if(fixed.has(i)||spring[i]){
    // A dependent support that mixes root translation and rotation needs general MPC constraint handling.
    if(parents.has(Math.floor(i/6)))throw Error('Rigid dependent node support/spring requires general constraint elimination; move support to the rigid root.');
    const k=projectDof(i);if(k==null)throw Error('Unsupported dependent restraint.');
    if(fixed.has(i))fx.set(k,fixed.get(i));spr[k]+=spring[i];
  }
  const entries=useSparse?K[i]:K[i].entries();
  for(const [j,k] of entries)if(k!==0)for(const [a,v] of rowMap[i])for(const [b,w] of rowMap[j]){
    if(useSparse)addSparse(red,a,b,k*v*w);else red[a][b]+=k*v*w;
  }
 }
 const contacts=settings.contacts??nodes.flatMap(n=>(n.meta?.contacts??[]).map(c=>({...c,nodeId:n.id})));
 if(contacts.some(c=>parents.has(idx.get(c.nodeId))))throw Error('Rigid dependent node contact requires general constraint elimination; move contact to the rigid root.');
 const sol=solveSpatialContact({K:red,rhs:load,fixed:fx,spring:spr,nodes:roots.map(i=>nodes[i]),settings:{...settings,contacts},useSparse});
 const u=rowMap.map(row=>row.reduce((s,[i,v])=>s+v*sol.u[i],0)),reactions=Array(rhs.length).fill(0),fullFixed=new Map();
 roots.forEach((i,j)=>{for(let k=0;k<6;k++){reactions[6*i+k]=sol.reactions[6*j+k];if(sol.fixed.has(6*j+k))fullFixed.set(6*i+k,sol.fixed.get(6*j+k));}});
 const physical=useSparse?sparseMultiply(K,u):mv(K,u),unbalanced=rhs.map((v,i)=>v-physical[i]),rigidResults={};
 for(const s of rigids){
  const a=idx.get(s.startNodeId),b=idx.get(s.endNodeId),queue=[b];let force=[0,0,0],moment=[0,0,0];
  while(queue.length){const i=queue.pop(),f=unbalanced.slice(6*i,6*i+3),m=unbalanced.slice(6*i+3,6*i+6);force=add(force,f);moment=add(moment,add(m,cross(sub(xyz(nodes[i]),xyz(nodes[a])),f)));queue.push(...(children.get(i)??[]));}
  rigidResults[s.id]={startNodeId:s.startNodeId,endNodeId:s.endNodeId,forceAtRootN:force,momentAtRootNmm:moment,nominalMaxEquivalentStressMPa:null,basis:'RIGID_SUBTREE_RESULTANT_AT_START'};
 }
 return {...sol,u,reactions,fixed:fullFixed,free:sol.free.map(i=>6*roots[Math.floor(i/6)]+i%6),rigidResults,statistics:{...sol.statistics,physicalDof:rhs.length,reducedDof:nr}};
}
