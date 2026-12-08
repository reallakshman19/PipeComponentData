import { addSparse,sparseMatrix } from './sparseLdl.js';
import { cross } from './stiffness3d.js';
// Exact infinitesimal rigid-body kinematics: u_slave=u_root+theta_root x r.
// Condense slave variables before factorization; never add artificial stiffness.
export function prepareRigidLinks(nodes,links,fixed,spring,settings){
  const byId=new Map(nodes.map((n,i)=>[n.id,i])),parents=new Map(),nd=nodes.length*6;
  for(const l of links??[]){
    if(l.enabled===false)continue;
    const m=byId.get(l.masterNodeId),s=byId.get(l.slaveNodeId);
    if(m==null||s==null||m===s||parents.has(s))throw Error('Invalid or duplicate rigid slave: '+l.slaveNodeId);
    parents.set(s,m);
  }
  const mapping=Array.from({length:nd},(_,i)=>[[i,1]]),roots=new Map(),dummy=new Set();
  for(const [slave] of parents){
    let root=slave;const visited=new Set();
    while(parents.has(root)){if(visited.has(root))throw Error('Rigid link cycle.');visited.add(root);root=parents.get(root);}
    roots.set(slave,root);
    const n=nodes[slave],m=nodes[root],o=settings.nodeOverrides?.[n.id]??{},spec=o.contact??n.meta?.contact;
    if(Array.from({length:6},(_,j)=>6*slave+j).some(d=>fixed.has(d)||spring[d]!==0)||spec&&spec.enabled!==false||(o.contacts??n.meta?.contacts??[]).some(c=>c.enabled!==false))throw Error('Rigid slave '+n.id+' cannot own ground restraints; use the master or a separate flexible connection.');
    const [x,y,z]=[n.x-m.x,n.y-m.y,n.z-m.z],a=6*root,b=6*slave;
    mapping[b]=[[a,1],[a+4,z],[a+5,-y]];
    mapping[b+1]=[[a+1,1],[a+3,-z],[a+5,x]];
    mapping[b+2]=[[a+2,1],[a+3,y],[a+4,-x]];
    for(let j=3;j<6;j++)mapping[b+j]=[[a+j,1]];
    for(let j=0;j<6;j++){mapping[b+j]=mapping[b+j].filter(([,v])=>v!==0);dummy.add(b+j);fixed.set(b+j,0);}
  }
  function reduce(v){if(!parents.size)return v;const out=Array(nd).fill(0);mapping.forEach((row,i)=>row.forEach(([j,w])=>out[j]+=w*v[i]));return out;}
  function expand(v){return parents.size?mapping.map(row=>row.reduce((s,[j,w])=>s+w*v[j],0)):v;}
  function transform(K,sparse){
    if(!parents.size)return K;
    const out=sparse?sparseMatrix(nd):Array.from({length:nd},()=>Array(nd).fill(0));
    K.forEach((row,i)=>{for(const [j,v] of row.entries())if(v!==0)for(const [a,x] of mapping[i])for(const [b,y] of mapping[j]){if(sparse)addSparse(out,a,b,v*x*y);else out[a][b]+=v*x*y;}});
    return out;
  }
  function records(u,physicalResidual){
    const subtree=new Map([...parents].map(([s])=>[s,physicalResidual.slice(6*s,6*s+6)]));
    const depth=i=>{let d=0;while(parents.has(i)){d++;i=parents.get(i);}return d;};
    const ordered=[...parents.keys()].sort((a,b)=>depth(b)-depth(a)),out=[];
    for(const s of ordered){
      const m=parents.get(s),a=nodes[m],b=nodes[s],r=[b.x-a.x,b.y-a.y,b.z-a.z],w=subtree.get(s),F=w.slice(0,3),M=w.slice(3),arm=cross(r,F);
      const masterWrench=[...F.map(v=>-v),...M.map((v,i)=>-v-arm[i])];
      if(subtree.has(m)){const p=subtree.get(m);for(let j=0;j<6;j++)p[j]-=masterWrench[j];}
      const um=u.slice(6*m,6*m+6),us=u.slice(6*s,6*s+6),shift=cross(um.slice(3),r);
      const residual=Math.max(...us.map((v,j)=>Math.abs(v-um[j]-(j<3?shift[j]:0))));
      out.push({masterNodeId:a.id,slaveNodeId:b.id,slaveWrench:w,masterWrench,kinematicResidual:residual});
    }
    return out;
  }
  return {reduce,expand,transform,records,dummy,roots};
}
