import { applyMemberCatalogSection } from '../props/catalogSection.js';
import {resolveOwnedMasses} from './componentMassOwnership.js';
import {parentMember,sliceSection,sectionBasis} from '../adapters/memberPartition.js';
import { weldingElbowFactors,B31J_ELBOW_METHOD } from '../props/bendFactors.js';
import { cross,dot,resolveSegmentMechanics } from './stiffness3d.js';
const vec=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const mul=(a,s)=>a.map(v=>v*s);
const norm=v=>Math.hypot(...v);
const xyz=n=>[n.x,n.y,n.z];
const point=(id,p,meta={})=>({id,x:p[0],y:p[1],z:p[2],restraint:'FREE',meta});
export function prepareComponentMesh(geometry,settings={}){
 const nodes=[...(geometry.nodes??[])],segments=[],sourceSegments=[],map={},warnings=[];
 let incompleteMass=false;
 const byId=new Map(nodes.map(n=>[n.id,n])),ids=new Set((geometry.segments??[]).map(s=>s.id));
 const reserve=(id,set)=>{if(set.has(id))throw Error('Generated mesh ID conflicts with source ID: '+id);set.add(id);return id;};
 const nodeIds=new Set(byId.keys());
 const originals=(geometry.segments??[]).map(source=>{
  const member={...source,type:String(source.type??'PIPE').toUpperCase()},interval=member.meta?.sourceInterval;
  const resolved=applyMemberCatalogSection(interval&&member.meta?.useCatalogSection===true?parentMember(member):member,settings.componentRows??[]);
  const parent=interval&&member.meta?.useCatalogSection===true?{...resolved.member,meta:{...resolved.member.meta,sourceSection:sectionBasis(resolved.member)}}:resolved.member;
  const original=interval&&member.meta?.useCatalogSection===true?sliceSection(parent,...interval):parent;
  sourceSegments.push(original);warnings.push(...resolved.warnings);
  incompleteMass ||= original.meta?.useCatalogSection===true&&original.meta.sectionSource?.basis!=='CATALOG_PIPE_SECTION';return original;
 });
 const owned=resolveOwnedMasses(originals,byId,settings);warnings.push(...owned.warnings);
 for(const original of originals){
  const {mass,meta:ownedMeta}=owned.byMember.get(original.id);
  warnings.push(...mass.warnings);
  incompleteMass ||= mass.basis==='UNAVAILABLE';
  const s={...original,type:String(original.type??'PIPE').toUpperCase(),meta:{...original.meta,...ownedMeta,massBasis:mass.basis,massSource:mass.source,massSourceRow:mass.sourceRow??null,massWeightKey:mass.weightKey??null,catalogRowId:mass.catalogRowId,massKg:mass.massKg??undefined,massKgPerM:mass.massKgPerM??undefined}};
  const meta=s.meta??{},type=String(s.type??'PIPE').toUpperCase(),a=byId.get(s.startNodeId),b=byId.get(s.endNodeId);
  if(!a||!b)throw Error('Missing endpoint for '+s.id);
  const arc=meta.arc;
  if(arc){
   if(!['BEND','ELBOW','PIPE'].includes(type))throw Error('Arc geometry is not a bend on '+s.id);
   if(!vec(arc.centerMm)||!vec(arc.normal)||!Number.isFinite(arc.sweepRad)||Math.abs(arc.sweepRad)<1e-8||Math.abs(arc.sweepRad)>=2*Math.PI)throw Error('Invalid circular arc on '+s.id);
   const c=arc.centerMm,n=mul(arc.normal,1/norm(arc.normal)),u=sub(xyz(a),c),R=norm(u),v=cross(n,u);
   if(!Number.isFinite(R)||!(R>0)||!vec(n)||Math.abs(dot(n,u))>1e-7*R)throw Error('Invalid arc plane on '+s.id);
   const at=t=>add(c,add(mul(u,Math.cos(t*arc.sweepRad)),mul(v,Math.sin(t*arc.sweepRad))));
   if(norm(sub(at(1),xyz(b)))>Math.max(1e-5,R*1e-7))throw Error('Arc end does not agree with centre, axis and sweep on '+s.id);
   const maxAngle=meta.arcMaxAngleDeg??settings.arcMaxAngleDeg??5;
   if(!Number.isFinite(maxAngle)||maxAngle<=0||maxAngle>45)throw Error('Arc mesh angle must be in (0,45] degrees.');
   const count=Math.max(2,Math.ceil(Math.abs(arc.sweepRad)*180/Math.PI/maxAngle));
   if(count>4096)throw Error('Arc mesh exceeds 4096 members; increase mesh angle.');
   const factor=meta.bendingFlexibility??settings.bendingFlexibility??1;
   let df=meta.bendFactors;
   if(meta.bendFactorMethod===B31J_ELBOW_METHOD){
    const attached=(geometry.segments??[]).some(other=>other.id!==s.id&&[other.startNodeId,other.endNodeId].some(id=>id===s.startNodeId||id===s.endNodeId)&&(['FLANGE','RIGID'].includes(String(other.type).toUpperCase())||other.meta?.rigid===true));
    let result;
    if(attached)result={factors:null,warnings:['Unflanged bend method is not applicable to a directly attached flange or rigid link.']};
    else {const pressure=settings.pressureMPa??meta.pressureMPa;let E=null;try{if(meta.bendPressureCorrection==='YES')E=resolveSegmentMechanics({...s,meta:{...meta,bendFactors:null}},R*Math.abs(arc.sweepRad),settings).E;}catch(error){warnings.push(s.id+': '+error.message);}
     result=weldingElbowFactors({odMm:meta.pipe?.od_mm??meta.od_mm??s.diameter,wallMm:meta.pipe?.wall_mm??meta.wall_mm??s.thickness,bendRadiusMm:R,sweepRad:arc.sweepRad,pressureCorrection:meta.bendPressureCorrection,pressureMPa:pressure,modulusMPa:E});}
    warnings.push(...result.warnings.map(w=>s.id+': '+w));if(result.factors)df=result.factors;else warnings.push(s.id+': automatic bend factors unavailable; supplied or nominal frame factors retained.');
   }
   if(df){if(![df.flexibilityInPlane??factor,df.flexibilityOutOfPlane??factor,df.sifInPlane??1,df.sifOutOfPlane??1].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid directional bend factors on '+s.id);
    if(!df.source?.trim())warnings.push(s.id+': directional bend factors are user inputs without recorded source/edition.');}
   const sif=meta.bendingStressFactor??settings.bendingStressFactors?.[type]??1;
   if(!df&&(meta.bendingFlexibility==null||meta.bendingStressFactor==null))warnings.push(s.id+': curved beam uses explicit/global stiffness and stress factors where provided; unity is nominal straight-section mechanics, not a code elbow factor.');
   let prev=s.startNodeId;const children=[];
   for(let i=1;i<=count;i++){
    const next=i===count?s.endNodeId:reserve(s.id+'::arc-node:'+i,nodeIds);
    if(i<count)nodes.push(point(next,at(i/count)));
    const id=reserve(s.id+'::arc:'+i,ids);
    const m={...meta,arc:undefined,localPlaneNormal:n,bendFactors:df,bendingFlexibility:factor,bendingStressFactor:sif,physicalLengthMm:R*Math.abs(arc.sweepRad)/count};
    if(meta.massKg!=null)m.massKg=meta.massKg/count;
    segments.push({...s,id,startNodeId:prev,endNodeId:next,type:'PIPE',meta:m});
    children.push(id);prev=next;
   }
   map[s.id]={children,kind:'CIRCULAR_ARC_MESH',radiusMm:R,sweepRad:arc.sweepRad,lengthMm:R*Math.abs(arc.sweepRad),meshAngleDeg:Math.abs(arc.sweepRad)*180/Math.PI/count,directionalFactors:df??null};
  }else{
   if(['ELBOW','BEND','TEE','OLET','VALVE','FLANGE'].includes(type)&&meta.rigid!==true&&!meta.bendingFlexibility&&!meta.stiffnessFactor)warnings.push(s.id+': '+type+' represented by straight-member section stiffness; supply component geometry or sourced stiffness data.');
   segments.push(s);map[s.id]={children:[s.id],kind:type==='REDUCER'?'TAPERED_MEMBER':'STRAIGHT_MEMBER'};
  }
 }
 return {geometry:{...geometry,nodes,segments},pressureGeometry:{...geometry,segments:sourceSegments},map,warnings,incompleteMass};
}
export function collectComponentResults(result,map){
 const records={};
 for(const [id,m] of Object.entries(map)){
  const children=m.children.map(k=>result.elementResults[k]).filter(Boolean);
  if(!children.length)continue;
  const governing=children.reduce((a,b)=>b.nominalMaxEquivalentStressMPa>a.nominalMaxEquivalentStressMPa?b:a);
  const intensified=children.reduce((a,b)=>b.intensifiedMaxEquivalentStressMPa>a.intensifiedMaxEquivalentStressMPa?b:a);
  records[id]={...m,sectionSource:children[0].sectionSource??null,intensifiedMaxEquivalentStressMPa:intensified.intensifiedMaxEquivalentStressMPa,intensifiedGoverningMemberId:intensified.id,nominalMaxEquivalentStressMPa:governing.nominalMaxEquivalentStressMPa,governingMemberId:governing.id??m.children[children.indexOf(governing)],
    lengthMm:m.lengthMm??children.reduce((s,e)=>s+e.lengthMm,0),massKg:children.reduce((s,e)=>s+e.mass.totalKg,0),massBasis:children[0].mass.basis,massSource:children[0].mass.source,massSourceStatus:children[0].mass.sourceStatus??null,massSourceRow:children[0].mass.sourceRow??null,massWeightKey:children[0].mass.weightKey??null,catalogRowId:children[0].mass.catalogRowId??null};
 }
 return records;
}
