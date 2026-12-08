import {solveLinearConstraints} from './constraintElimination.js';
import {cross,dot} from './stiffness3d.js';
const finite=Number.isFinite,keys=['x','y','z','rx','ry','rz'],norm=a=>Math.hypot(...a),mul=(a,s)=>a.map(v=>v*s),unit=a=>mul(a,1/norm(a));
const vec=a=>Array.isArray(a)&&a.length===3&&a.every(finite);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
export function requiresGeneralContact(nodes,settings){
 const c=settings.contacts??nodes.flatMap(n=>n.meta?.contacts??[]);
 return Boolean(settings.incrementalContact||settings.modalAnalysis||settings.constraints?.length||c.some(x=>x.normal!=null));
}
export function solveGeneralContact({K,rhs,fixed,spring,nodes,settings,useSparse,transform,dimension}){
 const nd=rhs.length,T=transform??Array.from({length:nd},(_,i)=>[[i,1]]),dim=dimension??nd,idx=new Map(nodes.map((n,i)=>[n.id,i]));
 const base=[...fixed].map(([i,value])=>({id:'fixed:'+i,row:[[i,1]],value}));
 for(const c of settings.constraints??[]){
  const row=(c.terms??[]).map(t=>{const i=idx.get(t.nodeId),j=keys.indexOf(t.dof);if(i==null||j<0||!finite(t.coefficient))throw Error('Invalid constraint term '+c.id);return [6*i+j,t.coefficient];});
  base.push({id:'user:'+c.id,row,value:c.value??0});
 }
 const seen=new Set(),specs=settings.contacts??nodes.flatMap(n=>(n.meta?.contacts??[]).map(c=>({...c,nodeId:n.id})));
 const contacts=specs.map((c,i)=>{
  const j=idx.get(c.nodeId),axis=keys.indexOf(c.axis),normal=c.normal??(axis>=0&&axis<3?[0,1,2].map(k=>k===axis?(c.sign??1):0):null),gap=c.gapMm??0,mu=c.frictionCoefficient??0,ref=c.referenceDisplacementMm??[0,0,0];
  if(j==null||seen.has(j)||!vec(normal)||norm(normal)<=0||!finite(gap)||gap<0||!finite(mu)||mu<0||!vec(ref))throw Error('Invalid general contact '+c.nodeId);
  seen.add(j);const n=unit(normal),refAxis=Math.abs(n[2])<.9?[0,0,1]:[0,1,0],t1=unit(cross(refAxis,n)),t2=cross(n,t1),id='contact:'+i;
  const row=v=>v.map((a,k)=>[6*j+k,a]).filter(([,a])=>a!==0);
  return {id,sourceId:c.id??id,nodeId:c.nodeId,j,n,t:[t1,t2],normalRow:row(n),tangentRows:[row(t1),row(t2)],ref:[dot(ref,t1),dot(ref,t2)],gap,mu,active:true,mode:mu>0?'STICK':'NORMAL',slip:[0,0]};
 });
 const tolN=settings.contactToleranceN??1e-6,tolU=settings.contactToleranceMm??1e-7,max=settings.contactMaxIterations??80;
 if(!(tolN>0&&tolU>0&&Number.isInteger(max)&&max>0))throw Error('Invalid contact iteration controls.');
 let last=null,converged=false,iterations=0,warnings=[];
 for(let iter=0;iter<(contacts.length?max:1);iter++){
  iterations=iter+1;const load=[...rhs],constraints=[...base];
  for(const c of contacts)if(c.active){
   constraints.push({id:c.id+':n',row:c.normalRow,value:-c.gap});
   if(c.mode==='STICK')for(let k=0;k<2;k++)constraints.push({id:c.id+':t'+k,row:c.tangentRows[k],value:c.ref[k]});
   if(c.mode==='SLIP')for(let k=0;k<2;k++)for(const [d,v] of c.tangentRows[k])load[d]+=v*c.slip[k];
  }
  const s=solveLinearConstraints({K,rhs:load,spring,useSparse,transform:T,dimension:dim,constraints,pivotTolerance:settings.pivotTolerance??1e-13,returnBasis:Boolean(settings.modalAnalysis)});
  const reactions=s.reactions.map((v,i)=>v+load[i]-rhs[i]),records=contacts.map(c=>{
   const u=s.u.slice(6*c.j,6*c.j+3),normal=c.active?s.multipliers.get(c.id+':n')??0:0;
   const friction=c.active?(c.mode==='STICK'?[0,1].map(k=>s.multipliers.get(c.id+':t'+k)??0):c.mode==='SLIP'?c.slip:[0,0]):[0,0];
   return {id:c.sourceId,nodeId:c.nodeId,normal:c.n,referenceDisplacementMm:c.t[0].map((v,i)=>v*c.ref[0]+c.t[1][i]*c.ref[1]),mode:c.active?c.mode:'OPEN',active:c.active,normalReactionN:normal,clearanceMm:dot(u,c.n)+c.gap,frictionN:friction,frictionGlobalN:c.t[0].map((x,i)=>x*friction[0]+c.t[1][i]*friction[1]),frictionLimitN:c.mu*Math.max(0,normal),slipMm:c.t.map((t,k)=>dot(u,t)-c.ref[k])};
  });
  const fullFixed=new Map(fixed);
  last={...s,reactions,fixed:fullFixed,records};
  let changed=false;
  for(let i=0;i<contacts.length;i++){
   const c=contacts[i],q=records[i];
   if(c.active&&q.normalReactionN < -tolN){c.active=false;c.slip=[0,0];changed=true;continue;}
   if(!c.active&&q.clearanceMm < -tolU){c.active=true;c.mode=c.mu?'STICK':'NORMAL';changed=true;continue;}
   if(!c.active||!c.mu)continue;
   if(c.mode==='STICK'&&norm(q.frictionN)>q.frictionLimitN+tolN){c.mode='SLIP';c.slip=mul(q.frictionN,q.frictionLimitN/norm(q.frictionN));changed=true;}
   else if(c.mode==='SLIP'){const mag=norm(q.slipMm);if(mag<=tolU){c.mode='STICK';changed=true;continue;}const next=mul(q.slipMm,-q.frictionLimitN/mag);if(norm(sub(next,c.slip))>tolN){c.slip=next;changed=true;}}
  }
  if(!changed){converged=true;break;}
 }
 if(!last)throw Error('No general constraint solution.');
 if(last.redundant.length)warnings.push('Redundant equality rows have indeterminate individual reaction sharing: '+last.redundant.join(', '));
 if(!converged)warnings.push('General contact iteration did not converge; retained last equilibrium iterate.');
 // A redundant normal cannot be assigned a physical bearing load without support compliance.
 const ambiguousNormal=last.redundant.some(id=>id.startsWith('contact:')&&id.endsWith(':n'));
 return {...last,contact:{converged:converged&&!ambiguousNormal,iterations,records:last.records,model:'GENERAL_CONSTRAINT_SINGLE_INCREMENT_COULOMB',warnings},constraintReactions:Object.fromEntries(last.multipliers)};
}
