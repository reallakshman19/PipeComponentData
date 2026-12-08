import {resolveComponentMass} from '../props/componentMass.js';
import {parentMember} from '../adapters/memberPartition.js';
import {massForSegment} from '../props/sectionProps.js';
import {hasExplicitCenter,centerDefinition} from './physicalMemberMesh.js';
const xyz=n=>[n.x,n.y,n.z];
const length=(s,nodes)=>{const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);if(!a||!b)throw Error('Missing endpoint for '+s.id);const arc=s.meta?.arc;const arcLength=arc&&Array.isArray(arc.centerMm)&&Number.isFinite(arc.sweepRad)?Math.hypot(...xyz(a).map((v,i)=>v-arc.centerMm[i]))*Math.abs(arc.sweepRad):null;return s.meta?.physicalLengthMm??arcLength??Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);};
// Resolve source total once; use existing uniform developed-length allocation.
// Preserve explicit rigid parent COG, fluid and inertia ownership.
export function resolveOwnedMasses(members,nodes,settings={}){
 const groups=new Map(),out=new Map(),warnings=[];let incomplete=false;
 for(const s of members){const key=s.meta?.massOwnerId??'member:'+s.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s);}
 for(const [key,list] of groups){
  if(list.length===1&&!list[0].meta?.massOwnerSpec){out.set(list[0].id,{mass:resolveComponentMass(list[0],settings.componentRows??[]),meta:{}});continue;}
  if(list.some(s=>s.meta?.ownerEditConflict)){incomplete=true;warnings.push(key+': conflicting physical owner edits, original mass basis retained.');}
  const rep=list.find(s=>!s.meta?.branch)??list[0],parent=parentMember(rep),spec=rep.meta?.massOwnerSpec??{},owner={...parent,meta:{...parent.meta,...spec}};
  const resolved=resolveComponentMass(owner,settings.componentRows??[]),ls=list.map(s=>length(s,nodes)),total=ls.reduce((a,b)=>a+b,0);
  if(!(total>0&&Number.isFinite(total)))throw Error('Invalid physical owner length '+key);
  const sameSource=list.every(s=>s.meta?.sourceSegmentId===rep.meta?.sourceSegmentId&&!s.meta?.branch),explicit=hasExplicitCenter(owner.meta),flexible=list.every(s=>s.type!=='RIGID'&&s.meta?.rigid!==true);
  if(resolved.massKg!=null&&list.length>1&&!explicit)warnings.push(key+': source dry total allocated once using existing uniform developed-length mass basis.');
  const rigid=list.every(s=>(s.type==='RIGID'||s.meta?.rigid===true)&&s.meta?.sourceSegmentId===rep.meta?.sourceSegmentId);
  const a=nodes.get(rep.meta?.sourceStartNodeId),b=nodes.get(rep.meta?.sourceEndNodeId);let center=null;
  if(rigid&&a&&b){
   const suppliedCenter=centerDefinition(owner,xyz(b).map((v,i)=>v-xyz(a)[i]),settings),f=suppliedCenter?.fraction??settings.rigidMassCenterFraction??.5,off=suppliedCenter?.offset??[0,0,0];
   if(!Number.isFinite(f)||f<0||f>1||!Array.isArray(off)||off.length!==3||!off.every(Number.isFinite))throw Error('Invalid rigid owner COG '+key);
   center=xyz(a).map((v,i)=>v+(xyz(b)[i]-v)*f+off[i]);
  }
  let ownerCenter=null,chosen=null,dry=null;
  if(flexible&&explicit&&sameSource&&a&&b&&list.every(s=>Array.isArray(s.meta?.sourceInterval))){
   ownerCenter=centerDefinition(owner,xyz(b).map((v,i)=>v-xyz(a)[i]),settings);
   chosen=list.find(s=>ownerCenter.fraction>=s.meta.sourceInterval[0]&&(ownerCenter.fraction<s.meta.sourceInterval[1]||ownerCenter.fraction===1&&s.meta.sourceInterval[1]===1));
   if(chosen)dry=resolved.massKg??(resolved.massKgPerM!=null?resolved.massKgPerM*total/1000:list.reduce((sum,s,i)=>sum+massForSegment(s,ls[i],settings).steelKg,0));
  }
  if(flexible&&explicit&&!chosen){incomplete=true;warnings.push(key+': COG across multiple physical source members is ambiguous; distributed mass retained with warning.');}
  list.forEach((s,i)=>{
   const f=ls[i]/total,meta={};
   if(center){const a=xyz(nodes.get(s.startNodeId));meta.massCenter=undefined;meta.massCenterFraction=0;meta.massCenterOffsetMm=center.map((v,j)=>v-a[j]);
    for(const k of ['fluidVolumeMm3','fluidMassKg'])if(Number.isFinite(owner.meta[k]))meta[k]=owner.meta[k]*f;
    if(Array.isArray(owner.meta.inertiaKgMm2))meta.inertiaKgMm2=owner.meta.inertiaKgMm2.map(v=>v*f);
   }
   if(flexible&&explicit){Object.assign(meta,{massCenter:undefined,massCenterFraction:undefined,massCenterOffsetMm:undefined,inertiaKgMm2:undefined});if(chosen===s){const [lo,hi]=s.meta.sourceInterval;Object.assign(meta,{massCenterFraction:(ownerCenter.fraction-lo)/(hi-lo),massCenterOffsetMm:ownerCenter.offset,inertiaKgMm2:ownerCenter.inertia});}}
   const override=s.meta?.massKg!=null||s.meta?.massKgPerM!=null;
   const mass=override?resolveComponentMass(s,settings.componentRows??[]):chosen?{...resolved,massKg:chosen===s?dry:0,massKgPerM:null}:{...resolved,massKg:resolved.massKg==null?null:resolved.massKg*f};
   if(override)warnings.push(s.id+': explicit child mass overrides allocated owner share.');
   out.set(s.id,{mass,meta});
  });
 }
 return {byMember:out,warnings,incomplete};
}
