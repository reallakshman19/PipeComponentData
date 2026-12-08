import { cross,dot } from './stiffness3d.js';
import { addSparse,sparseMatrix } from './sparseLdl.js';
const unit=v=>{const n=Math.hypot(...v);if(!(n>0))throw Error('Contact direction is zero.');return v.map(x=>x/n);};
export function prepareContactBasis(nodes,settings,fixed,spring){
  const bases=new Map(),overrides={...settings.nodeOverrides};
  for(const [i,n] of nodes.entries()){
    const spec=overrides[n.id]?.contact??n.meta?.contact;
    if((overrides[n.id]?.contacts??n.meta?.contacts??[]).some(c=>c.enabled!==false&&c.normalVector))throw Error('Use single contact for an inclined normal at '+n.id);
    if(!spec||spec.enabled===false||spec.normalVector==null)continue;
    const v=spec.normalVector;
    if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw Error('Invalid inclined contact normal at '+n.id);
    const normal=unit(v),ref=Math.abs(normal[2])<.95?[0,0,1]:[0,1,0],t1=unit(cross(ref,normal)),t2=cross(normal,t1);
    const dofs=[6*i,6*i+1,6*i+2];
    if(dofs.some(d=>fixed.has(d)))throw Error('Inclined contact requires free global translation axes at '+n.id+'; use its local normal instead of global prescribed translations.');
    if(dofs.some(d=>spring[d]!==spring[dofs[0]]))throw Error('Inclined contact with unequal global translational springs requires general coupled restraints at '+n.id);
    bases.set(i,[normal,t1,t2]);
    overrides[n.id]={...overrides[n.id],contact:{...spec,normalAxis:'x',normalSign:1}};
  }
  const toLocal=v=>{const out=[...v];for(const [i,R] of bases){const a=v.slice(6*i,6*i+3);R.forEach((r,j)=>out[6*i+j]=dot(r,a));}return out;};
  const toGlobal=v=>{const out=[...v];for(const [i,R] of bases){const a=v.slice(6*i,6*i+3);for(let j=0;j<3;j++)out[6*i+j]=R.reduce((s,r,k)=>s+r[j]*a[k],0);}return out;};
  const weights=d=>{const i=Math.floor(d/6),j=d%6,R=bases.get(i);return R&&j<3?R.map((row,k)=>[6*i+k,row[j]]).filter(([,v])=>v!==0):[[d,1]];};
  function transform(K,sparse){
    if(!bases.size)return K;
    const n=K.length,out=sparse?sparseMatrix(n):Array.from({length:n},()=>Array(n).fill(0));
    const mapping=Array.from({length:n},(_,i)=>weights(i));
    K.forEach((row,i)=>{
      const entries=sparse?row.entries():row.entries();
      for(const [j,v] of entries){if(v===0)continue;
        for(const [a,x] of mapping[i])for(const [b,y] of mapping[j]){if(sparse)addSparse(out,a,b,v*x*y);else out[a][b]+=v*x*y;}
      }
    });return out;
  }
  function globalRecord(record){
    const i=nodes.findIndex(n=>n.id===record.nodeId),R=bases.get(i);if(!R)return record;
    const forceN=[0,1,2].map(j=>R.reduce((s,row,k)=>s+row[j]*record.forceN[k],0));
    return {...record,forceN,normalAxis:'INCLINED',normalVector:R[0],contactAxes:R};
  }
  return {settings:{...settings,nodeOverrides:overrides},bases,toLocal,toGlobal,transform,globalRecord};
}
