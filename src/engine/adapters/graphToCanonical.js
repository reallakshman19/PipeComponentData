import { resolveCatalogPipe } from '../props/catalogBridge.js';
const finite=Number.isFinite;
const xyz=p=>Array.isArray(p)?p:[p?.x,p?.y,p?.z];
const vec=p=>Array.isArray(p)&&p.length===3&&p.every(finite);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dist=(a,b)=>Math.hypot(...sub(a,b));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const clamp=t=>Math.max(0,Math.min(1,t));
const leaf=x=>x&&typeof x==='object'&&'value'in x?x.value:x;
const numeric=x=>{const v=leaf(x);return v!==null&&v!==undefined&&v!==''&&typeof v!=='boolean'&&finite(Number(v))?Number(v):undefined;};
const scaleFor=u=>({mm:1,cm:10,m:1000,in:25.4,inch:25.4,ft:304.8})[String(u??'mm').toLowerCase()];
const restraintKeys=['x','y','z','rx','ry','rz'];
const isAnchor=n=>String(n?.restraint??n?.type??'').toUpperCase()==='ANCHOR';
const explicitRestraint=n=>({...isAnchor(n)?Object.fromEntries(restraintKeys.map(k=>[k,true])):{},...n?.meta?.sketcherSupport?.restraint,...(typeof n?.restraint==='object'?n.restraint:{})});
function adaptGraph(source,defaults){
 const scale=scaleFor(source.units?.coordinates??source.unit);
 const warnings=[],errors=[],nodes=new Map(),segments=[],junctions=[],anchorAliases={},componentMembers={},supportNodes={};
 const result=()=>({unit:'mm',nodes:[...nodes.values()],segments,junctions,adapterMapping:{anchorAliases,componentMembers,supportNodes},warnings,errors});
 if(!scale){errors.push('Unsupported coordinate unit '+source.units?.coordinates);return result();}
 const comp=new Map(source.components.map(c=>[c.id,c])),anchor=new Map(),ports=new Map((source.ports??[]).map(p=>[p.id,p]));
 for(const a of source.anchors??[]){const p=xyz(a.point);if(vec(p))anchor.set(a.id,{...a,p:p.map(v=>v*scale)});else errors.push('Invalid anchor coordinates: '+a.id);}
 const parent=new Map([...anchor.keys()].map(k=>[k,k]));
 function root(k){if(!parent.has(k))return null;let r=k;while(parent.get(r)!==r)r=parent.get(r);while(parent.get(k)!==k){const n=parent.get(k);parent.set(k,r);k=n;}return r;}
 const connect=(a,b)=>{let x=root(a),y=root(b);if(x===null||y===null){errors.push('Missing connected anchor: '+a+' / '+b);return;}if(x!==y){if(x.localeCompare(y)>0)[x,y]=[y,x];parent.set(y,x);}};
 // Only declared reciprocal connections are joined; coincident unconnected terminals stay separate.
 for(const p of ports.values()){const q=ports.get(p.connectsTo);if(!q)continue;
  if(q.connectsTo!==p.id){warnings.push('Nonreciprocal port connection ignored: '+p.id);continue;}
  connect(p.anchorId,q.anchorId);
 }
 const groups=new Map();
 for(const a of anchor.values()){const id=root(a.id);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(a);anchorAliases[a.id]=id;}
 function addNode(id,p,meta={}){if(!nodes.has(id))nodes.set(id,{id,x:p[0],y:p[1],z:p[2],restraint:'FREE',meta});return nodes.get(id);}
 function useAnchor(id){const key=anchorAliases[id],group=groups.get(key);if(!group?.length)return null;
  const p=anchor.get(key).p,maxGap=Math.max(...group.map(a=>dist(p,a.p)));
  if(maxGap>0)warnings.push('Connected anchor coordinates reconciled to '+key+'; maximum shift '+maxGap+' mm.');
  const n=addNode(key,p,{sourceAnchorIds:group.map(a=>a.id).sort()});
  const restraint=Object.assign({},...group.map(explicitRestraint));if(Object.keys(restraint).length)n.meta.sketcherSupport={restraint};
  return n;
 }
 function properties(c,seg){
  const d=c.derived?.dimensions??{},n=c.normalized??{},m={...c.meta,...seg.meta},pipe=n.nps!=null&&String(n.schedule??'').trim()?resolveCatalogPipe(n.nps,n.schedule,defaults.assets??defaults):{missing:true};
  const od=numeric(m.od_mm??d.odMm??d.largeEndOdMm??seg.diameter)??(!pipe.missing?pipe.odMm:defaults.odMm);
  const wall=numeric(m.wall_mm??d.wallMm??seg.thickness)??(!pipe.missing?pipe.wallMm:defaults.wallMm);
  const source=c.derived?.pipeData??{};
  const meta={...m,sourceComponentId:c.id,sourceSegmentId:seg.id,sourceAnchorIds:[seg.startAnchorId,seg.endAnchorId],catalogBasis:source,od_mm:od,wall_mm:wall};
  const weight=numeric(d.weightKg);
  if(weight!==undefined&&meta.massKg==null&&source.source){meta.massKg=weight;meta.massSource=source.source;meta.massBasis='ENRICHED_SOURCE';}
  if(meta.densityKgM3==null&&numeric(d.materialDensityKgM3)!==undefined)meta.densityKgM3=numeric(d.materialDensityKgM3);
  const type=String(c.type??'PIPE').toUpperCase();
  if(type==='REDUCER'){meta.outletOdMm=numeric(meta.outletOdMm??d.smallEndOdMm);meta.outletWallMm=numeric(meta.outletWallMm??d.smallEndWallMm);}
  const material=c.normalized?.material??c.rawAttributes?.material??defaults.material;
  if(!material)warnings.push(c.id+': material not supplied; existing frame family screening basis applies unless overridden.');
  if(!(od>0&&wall>0&&2*wall<od)&&meta.rigid!==true&&type!=='RIGID')warnings.push(c.id+': pipe section unavailable; supply exact catalog or section dimensions.');
  return {type,material,diameter:od,thickness:wall,meta};
 }
 const supportBySegment=new Map();
 for(const s of source.supports??[]){const candidates=s.hostCandidates??[];if(candidates.length!==1){warnings.push(s.id+': no unique support host; retained as unattached.');continue;}
  const h=candidates[0];if(!supportBySegment.has(h.segmentId))supportBySegment.set(h.segmentId,[]);supportBySegment.get(h.segmentId).push({s,h});}
 function addMember(id,a,b,props){if(!a||!b||a.id===b.id||dist([a.x,a.y,a.z],[b.x,b.y,b.z])<1e-9){errors.push('Invalid member endpoints: '+id);return;}
  if(segments.some(s=>s.id===id)){errors.push('Duplicate member: '+id);return;}
  segments.push({id,startNodeId:a.id,endNodeId:b.id,...props});(componentMembers[props.meta.sourceComponentId]??=[]).push(id);}
 const sorted=[...source.segments].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
 for(const seg of sorted){
  if(seg.type==='SUPPORT_ASSOCIATION')continue;
  const c=comp.get(seg.componentId);if(!c){errors.push('Missing component '+seg.componentId);continue;}
  const a=useAnchor(seg.startAnchorId),b=useAnchor(seg.endAnchorId);if(!a||!b){errors.push('Missing endpoint anchor on '+seg.id);continue;}
  const pa=[a.x,a.y,a.z],pb=[b.x,b.y,b.z],L=dist(pa,pb),d=sub(pb,pa);
  if(!(L>0)){errors.push('Zero-length member '+seg.id);continue;}
  const props=properties(c,seg),cuts=[{t:0,node:a},{t:1,node:b}];
  const findCut=t=>{const old=cuts.find(x=>Math.abs(x.t-t)*L<1e-6);if(old)return old.node;const n=addNode(seg.id+':station:'+t.toPrecision(12),lerp(pa,pb,t),{sourceSegmentId:seg.id,stationMm:t*L});cuts.push({t,node:n});return n;};
  if(props.type==='TEE'&&seg.type==='TEE_MAIN_RUN'){
   const branches=(source.ports??[]).filter(p=>p.componentId===c.id&&String(p.role).includes('BRANCH'));
   for(const p of branches){const bn=useAnchor(p.anchorId);if(!bn)continue;
    const bp=[bn.x,bn.y,bn.z],t=dot(sub(bp,pa),d)/(L*L);
    if(!(t>0&&t<1)){errors.push(c.id+': branch projection outside tee run; explicit junction required.');continue;}
    const junction=findCut(t),branchOd=numeric(props.meta.branchOdMm??c.derived?.dimensions?.branchOdMm),branchWall=numeric(props.meta.branchWallMm??c.derived?.dimensions?.branchWallMm);
    if(!(branchOd>0&&branchWall>0))warnings.push(c.id+': branch section not supplied; no run-size substitution.');
    let branchStart=junction;
    const compliance=props.meta.branchJunction;
    if(compliance){const id=seg.id+':junction:'+p.id;branchStart=addNode(id+':branch-side',[junction.x,junction.y,junction.z],{sourceComponentId:c.id});junctions.push({...compliance,id,startNodeId:junction.id,endNodeId:branchStart.id,axis:compliance.axis??sub(bp,[junction.x,junction.y,junction.z]),planeNormal:compliance.planeNormal});}
    addMember(seg.id+':branch:'+p.id,branchStart,bn,{...props,diameter:branchOd,thickness:branchWall,meta:{...props.meta,od_mm:branchOd,wall_mm:branchWall,massKg:undefined,branch:true,arc:undefined}});
    warnings.push(c.id+': tee junction projected to run centreline; '+(compliance?'supplied joint stiffness used; local stress requires sourced influence coefficients.':'local junction compliance and stress not represented.'));
   }
  }
  for(const {s,h} of supportBySegment.get(seg.id)??[]){
   const station=numeric(h.stationMm);
   if(station===undefined||station< -1e-6||station>L+1e-6){warnings.push(s.id+': invalid host station; support not applied.');continue;}
   const n=findCut(clamp(station/L));supportNodes[s.id]=n.id;
   const r=s.restraint??{},meta=n.meta;
   meta.supportIds=[...(meta.supportIds??[]),s.id];
   meta.sketcherSupport={...meta.sketcherSupport,restraint:{...meta.sketcherSupport?.restraint,...r}};
   if(s.springs)meta.springs={...meta.springs,...s.springs};
   if(s.contacts)meta.contacts=[...(meta.contacts??[]),...s.contacts];
   if(!Object.values(r).some(Boolean)&&!s.springs&&!s.contacts)warnings.push(s.id+': geometric attachment retained; restraint directions not provided.');
  }
  cuts.sort((a,b)=>a.t-b.t);
  for(let i=1;i<cuts.length;i++){const x=cuts[i-1],y=cuts[i],fraction=y.t-x.t,meta={...props.meta};
   if(cuts.length>2&&meta.massKg!=null)meta.massKg*=fraction;
   addMember(cuts.length===2?seg.id:seg.id+':part:'+i,x.node,y.node,{...props,meta});
  }
 }
 return result();
}
export function graphToCanonicalGeometry(source={},defaults={}){
 if(source?.unit==='mm'&&Array.isArray(source.nodes)&&Array.isArray(source.segments))return source;
 if(Array.isArray(source?.components)&&Array.isArray(source?.segments))return adaptGraph(source,defaults);
 if(source?.nodes&&Array.isArray(source.segments)){
  const scale=scaleFor(source.unit),warnings=[],errors=[];
  if(!scale)return {unit:'mm',nodes:[],segments:[],errors:['Unsupported coordinate unit: '+source.unit],warnings};
  const entries=Array.isArray(source.nodes)?source.nodes.map(n=>[n.id,n]):Object.entries(source.nodes);
  const nodes=entries.map(([id,n])=>{const p=xyz(n.pos??n);if(!vec(p))errors.push('Invalid node coordinates: '+id);
   return {id,x:p[0]*scale,y:p[1]*scale,z:p[2]*scale,restraint:isAnchor(n)?'ANCHOR':String(n.restraint??n.type??'FREE').toUpperCase(),meta:{...n.meta,...(typeof n.restraint==='object'?{sketcherSupport:{...n.meta?.sketcherSupport,restraint:n.restraint}}:{})}};});
  const segments=source.segments.map(s=>({...s,startNodeId:s.startNodeId??s.startNode,endNodeId:s.endNodeId??s.endNode,type:s.type??s.compType??'PIPE',material:s.material??defaults.material,diameter:s.diameter??(s.od_in!=null?s.od_in*25.4:defaults.odMm),thickness:s.thickness??(s.wt_in!=null?s.wt_in*25.4:defaults.wallMm),meta:{...s.meta,od_mm:s.meta?.od_mm??(s.od_in!=null?s.od_in*25.4:defaults.odMm),wall_mm:s.meta?.wall_mm??(s.wt_in!=null?s.wt_in*25.4:defaults.wallMm)}}));
  return {unit:'mm',nodes,segments,warnings,errors};
 }
 return {unit:'mm',nodes:[],segments:[],errors:['Unsupported geometry source.'],warnings:[]};
}
