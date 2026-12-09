import {sharedOwnerPatches,ownerInputKeys} from './physicalOwnerEdits.js';
// Physical source compilation is independent of workspace presentation.
const supplied=v=>v!==null&&v!==undefined&&v!=='';
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function parseMaterialCurve(text){return String(text??'').trim().split(/\r?\n/).filter(l=>l.trim()).map(l=>l.trim().split(/[,;\s]+/).map(v=>v.trim()===''?NaN:Number(v)));}
export function applyNetworkComponents(geometry,n3={}){
 const owner=sharedOwnerPatches(geometry,n3.componentOverrides);
 return {...geometry,warnings:[...(geometry.warnings??[]),...owner.warnings],segments:(geometry.segments??[]).map(s=>{
  const original=s.meta??{},raw=n3.componentOverrides?.[s.id]??{};
  const group=owner.patches.get(s.id),overrides=Object.fromEntries(Object.entries(raw).filter(([k,v])=>(k==='arc'||supplied(v))&&(!group||!ownerInputKeys.includes(k)||(raw.massScope??original.massScope)==='CHILD'&&['massKg','massKgPerM'].includes(k))));
  if(overrides.bendFactors){const fields=Object.fromEntries(Object.entries(overrides.bendFactors).filter(([,v])=>supplied(v)));overrides.bendFactors={...original.bendFactors,...fields};}
  const meta={...original,...overrides};
  const changedId=Object.hasOwn(overrides,'catalogRowId')&&overrides.catalogRowId!==original.catalogRowId;
  const changedWeight=Object.hasOwn(overrides,'catalogWeightKey')&&overrides.catalogWeightKey!==original.catalogWeightKey;
  if(changedId&&!Object.hasOwn(overrides,'catalogWeightKey'))delete meta.catalogWeightKey;
  if((changedId||changedWeight)&&['ENRICHED_SOURCE','SOURCE_VALUE'].includes(original.massBasis)){
   for(const key of ['massKg','massKgPerM','massBasis','massSource','massSourceRow','massWeightKey'])delete meta[key];
  }
  if(Object.hasOwn(overrides,'massKg')){meta.massKg=overrides.massKg;meta.massBasis='USER_OVERRIDE';meta.massSource=null;meta.massSourceRow=null;meta.massWeightKey=null;}
  if(Object.hasOwn(overrides,'modulusMPa'))meta.explicitModulusOverride=true;
  if(Object.hasOwn(overrides,'thermalStrain'))meta.explicitStrainOverride=true;
  if(meta.materialOverride&&meta.materialOverride!==s.material&&!Object.hasOwn(overrides,'materialCurves')){delete meta.materialCurves;delete meta.materialOptions;}
  if(overrides.curveDraft){const draft=overrides.curveDraft;const curves={...meta.materialCurves,...(draft.source!==undefined?{source:draft.source}:{})};for(const key of ['modulusPsi','expansion'])if(Object.hasOwn(draft,key)){if(draft[key].trim())curves[key]=parseMaterialCurve(draft[key]);else delete curves[key];}meta.materialCurves=curves;}
  if(overrides.codeDraft){const draft=overrides.codeDraft;meta.codeProperties={...original.codeProperties,...draft};if(Object.hasOwn(draft,'allowableCurveText'))meta.codeProperties.allowableCurveMPa=parseMaterialCurve(draft.allowableCurveText);}
  if(group){
   const p=group.patch,spec={...original.massOwnerSpec};
   if(Object.hasOwn(p,'catalogRowId')&&p.catalogRowId!==spec.catalogRowId){delete spec.catalogWeightKey;delete meta.catalogWeightKey;}
   if(Object.hasOwn(p,'catalogRowId')||Object.hasOwn(p,'catalogWeightKey'))for(const k of ['massKg','massKgPerM','massBasis','massSource','massSourceRow','massWeightKey']){delete spec[k];delete meta[k];}
   if(Object.hasOwn(p,'massKg')||Object.hasOwn(p,'massKgPerM')){delete spec.massKg;delete spec.massKgPerM;Object.assign(spec,{massBasis:'USER_OVERRIDE',massSource:null,massSourceRow:null,massWeightKey:null});}
   for(const [k,v] of Object.entries(p)){if(['catalogRowId','catalogWeightKey','massKg','massKgPerM'].includes(k))spec[k]=v;else meta[k]=v;}
   if(Object.hasOwn(p,'catalogRowId'))meta.catalogRowId=p.catalogRowId;if(Object.hasOwn(p,'catalogWeightKey'))meta.catalogWeightKey=p.catalogWeightKey;
   if(Object.keys(p).some(k=>['catalogRowId','catalogWeightKey','massKg','massKgPerM'].includes(k))){if((raw.massScope??original.massScope)!=='CHILD'){delete meta.massKg;delete meta.massKgPerM;}}meta.massOwnerSpec=spec;if(group.conflict)meta.ownerEditConflict=true;
  }
  return {...s,material:meta.materialOverride??s.material,meta};
 })};
}
export function networkFrameSettings(n3={},geometry={}){
 const base={...Object.fromEntries(Object.entries(n3.frameSettings??{}).filter(([,v])=>supplied(v))),arcMaxAngleDeg:n3.arcMaxAngleDeg??5};
 if(n3.pressureSurfaces)base.pressureSurfaces=n3.pressureSurfaces.filter(s=>s.segmentId||s.kind!=='CLOSED_END');
 if(finite(n3.framePressureMPa))base.pressureMPa=n3.framePressureMPa;
 const contacts=n3.contacts?.map(c=>c.axis==='CUSTOM'?{...c,normal:c.normal??[c.nx??null,c.ny??null,c.nz??null]}:['x','y','z'].includes(c.axis)?{...c,normal:undefined}:{...c});
 if(contacts){
  base.contacts=contacts;
  base.nodeOverrides={...base.nodeOverrides};
  for(const c of contacts){if(!['x','y','z'].includes(c.axis)||!(geometry.nodes??[]).some(n=>n.id===c.nodeId))continue;const old=base.nodeOverrides[c.nodeId]??{};base.nodeOverrides[c.nodeId]={...old,restraint:{...old.restraint,[c.axis]:false}};}
 }
 return base;
}
export function applyJunctionEdits(geometry,n3={}){
 const usedPorts=new Set();
 const nodes=[...(geometry.nodes??[])],segments=(geometry.segments??[]).map(s=>({...s})),junctions=[...(geometry.junctions??[])],warnings=[...(geometry.warnings??[])];
 for(const j of n3.junctionEdits??[]){
  const s=segments.find(s=>s.id===j.segmentId),id=j.id;
  const K=j.stiffness,diagonal=Array.isArray(K)&&K.length===6&&K.every(finite);
  if(!s||!['START','END'].includes(j.end)||!diagonal){warnings.push(id+': incomplete junction input; original connection retained.');continue;}
  const port=j.segmentId+':'+j.end;
  if(usedPorts.has(port)){warnings.push(id+': duplicate junction at the same member port; first complete definition retained.');continue;}
  const end=j.end==='START'?'startNodeId':'endNodeId',other=j.end==='START'?'endNodeId':'startNodeId',a=nodes.find(n=>n.id===s[end]),b=nodes.find(n=>n.id===s[other]),nodeId=id+':member-side';
  if(!a||!b||nodes.some(n=>n.id===nodeId)||junctions.some(x=>x.id===id)){warnings.push(id+': junction endpoint or ID conflict; original connection retained.');continue;}
  const axis=[b.x-a.x,b.y-a.y,b.z-a.z];
  if(!(Math.hypot(...axis)>0)){warnings.push(id+': zero member direction; original connection retained.');continue;}
  nodes.push({id:nodeId,x:a.x,y:a.y,z:a.z,restraint:'FREE',meta:{sourceJunctionId:id}});
  s[end]=nodeId;usedPorts.add(port);
  const hotspot=j.hotspotCoefficients;
  junctions.push({id,startNodeId:a.id,endNodeId:nodeId,axis,stiffness:K,source:j.source,hotspots:Array.isArray(hotspot)&&hotspot.length===6&&hotspot.every(finite)?[{id:'H1',stressCoefficients:hotspot,source:j.source}]:[]});
  if(hotspot?.some(finite)&&!(hotspot.length===6&&hotspot.every(finite)))warnings.push(id+': incomplete hotspot coefficients; local stress unavailable.');
 }
 return {...geometry,nodes,segments,junctions,warnings};
}

export function compilePhysicalGeometry(geometry,inputs={}){return applyJunctionEdits(applyNetworkComponents(geometry,inputs),inputs);}
