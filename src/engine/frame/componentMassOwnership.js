import {resolveComponentMass} from '../props/componentMass.js';
import {parentMember} from '../adapters/memberPartition.js';
const xyz=n=>[n.x,n.y,n.z];
const length=(s,nodes)=>{const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);if(!a||!b)throw Error('Missing endpoint for '+s.id);return s.meta?.physicalLengthMm??Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);};
// Resolve source total once; use existing uniform developed-length allocation.
// Preserve explicit rigid parent COG, fluid and inertia ownership.
export function resolveOwnedMasses(members,nodes,settings={}){
 const groups=new Map(),out=new Map(),warnings=[];
 for(const s of members){const key=s.meta?.massOwnerId??'member:'+s.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
 for(const [key,list] of groups){
  if(list.length===1&&!list[0].meta?.massOwnerSpec){out.set(list[0].id,{mass:resolveComponentMass(list[0],settings.componentRows??[]),meta:{}});continue;}
  const rep=list.find(s=>!s.meta?.branch)??list[0],parent=parentMember(rep),spec=rep.meta?.massOwnerSpec??{},owner={...parent,meta:{...parent.meta,...spec}};
  const resolved=resolveComponentMass(owner,settings.componentRows??[]),ls=list.map(s=>length(s,nodes)),total=ls.reduce((a,b)=>a+b,0);
  if(!(total>0&&Number.isFinite(total)))throw Error('Invalid physical owner length '+key);
  if(resolved.massKg!=null&&list.length>1)warnings.push(key+': source dry total allocated once using existing uniform developed-length mass basis; detailed body COG requires explicit geometry.');
  const rigid=list.every(s=>(s.type==='RIGID'||s.meta?.rigid===true)&&s.meta?.sourceSegmentId===rep.meta?.sourceSegmentId);
  const a=nodes.get(rep.meta?.sourceStartNodeId),b=nodes.get(rep.meta?.sourceEndNodeId);let center=null;
  if(rigid&&a&&b){
   const f=owner.meta.massCenterFraction??settings.rigidMassCenterFraction??.5,off=owner.meta.massCenterOffsetMm??[0,0,0];
   if(!Number.isFinite(f)||f<0||f>1||!Array.isArray(off)||off.length!==3||!off.every(Number.isFinite))throw Error('Invalid rigid owner COG '+key);
   center=xyz(a).map((v,i)=>v+(xyz(b)[i]-v)*f+off[i]);
  }
  list.forEach((s,i)=>{
   const f=ls[i]/total,meta={};
   if(center){const a=xyz(nodes.get(s.startNodeId));meta.massCenterFraction=0;meta.massCenterOffsetMm=center.map((v,j)=>v-a[j]);
    for(const k of ['fluidVolumeMm3','fluidMassKg'])if(Number.isFinite(owner.meta[k]))meta[k]=owner.meta[k]*f;
    if(Array.isArray(owner.meta.inertiaKgMm2))meta.inertiaKgMm2=owner.meta.inertiaKgMm2.map(v=>v*f);
   }
   const override=s.meta?.massKg!=null||s.meta?.massKgPerM!=null;
   const mass=override?resolveComponentMass(s,settings.componentRows??[]):{...resolved,massKg:resolved.massKg==null?null:resolved.massKg*f};
   if(override)warnings.push(s.id+': explicit child mass overrides allocated owner share.');
   out.set(s.id,{mass,meta});
  });
 }
 return {byMember:out,warnings};
}
