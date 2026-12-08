import { resolveCatalogPipe } from '../props/catalogBridge.js';
import { arcFromTangentIntersection } from './fittingGeometry.js';

const pointOk=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const dist=(a,b)=>Math.hypot(...sub(a,b));
const lerp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const idSort=(a,b)=>String(a.id).localeCompare(String(b.id));
function pointOf(a){const p=a?.point;const v=Array.isArray(p)?p:p&&typeof p==='object'?[p.x,p.y,p.z]:null;return pointOk(v)?v:null;}
function dimensions(c,defaults,branch=false){
  const d=c.derived?.dimensions??{},n=c.normalized??{},o=defaults.componentOverrides?.[c.id]??{};
  const schedule=branch?n.branchSchedule:n.schedule;
  const p=schedule!=null?resolveCatalogPipe(branch?n.branchNps:n.nps,schedule,defaults.assets??defaults):{};
  const od=branch?(o.branchOdMm??d.branchOdMm??p.odMm):(o.odMm??d.odMm??p.odMm??defaults.odMm);
  const wall=branch?(o.branchWallMm??d.branchWallMm??p.wallMm):(o.wallMm??d.wallMm??p.wallMm??defaults.wallMm);
  const meta={od_mm:od,wall_mm:wall,sourceComponentId:c.id,sourcePipeId:p.sourceId??null,dimensionProvenance:c.derived?.dimensionProvenance??{},...(finite(d.weightKg)?{massKg:d.weightKg,catalogMassKg:d.weightKg}:{}),...(o.meta??{})};
  const outOd=o.outletOdMm??d.outletOdMm??d.smallEndOdMm;
  const outWall=o.outletWallMm??d.outletWallMm??d.smallEndWallMm;
  if(outOd!=null)meta.outletOdMm=outOd;
  if(outWall!=null)meta.outletWallMm=outWall;
  return {diameter:od,thickness:wall,material:o.material??n.material??defaults.material,meta};
}
export function compileAdapterGraph(source,defaults={}){
  const diagnostics=[];
  const warn=(code,message,entityId)=>diagnostics.push({code,message,entityId,severity:'WARNING'});
  const unit=String(source.units?.coordinates??'MM').toUpperCase();
  if(unit!=='MM')return {unit:'mm',nodes:[],segments:[],diagnostics:[{code:'UNSUPPORTED_GRAPH_COORDINATE_UNIT',severity:'WARNING',message:'AdapterGraph coordinates must be explicitly normalized to mm.'}]};
  const anchors=new Map((source.anchors??[]).map(a=>[a.id,a]));
  const ports=new Map((source.ports??[]).map(p=>[p.id,p]));
  const comps=new Map((source.components??[]).map(c=>[c.id,c]));
  const parent=new Map([...anchors.keys()].map(id=>[id,id]));
  function root(id){let p=id;while(parent.get(p)!==p)p=parent.get(p);while(id!==p){const n=parent.get(id);parent.set(id,p);id=n;}return p;}
  const tolerance=defaults.connectionToleranceMm??source.adapter?.connectivity?.toleranceMm??1;
  for(const p of [...ports.values()].sort(idSort)){
    const other=ports.get(p.connectsTo);
    if(!other){if(p.connectsTo&&!['ENDPOINT','TERMINAL'].includes(p.connectsTo))warn('MISSING_CONNECTED_PORT','Connected port not found.',p.id);continue;}
    if(other.connectsTo!==p.id){warn('NON_RECIPROCAL_CONNECTION','Connection is not reciprocal; endpoints kept distinct.',p.id);continue;}
    const a=pointOf(anchors.get(p.anchorId)),b=pointOf(anchors.get(other.anchorId));
    if(!a||!b||dist(a,b)>tolerance){warn('CONNECTION_GEOMETRY_MISMATCH','Connected ports do not meet within tolerance.',p.id);continue;}
    const x=root(p.anchorId),y=root(other.anchorId);if(x!==y)parent.set([x,y].sort()[1],[x,y].sort()[0]);
  }
  const nodes=new Map(),segments=[],sourceSegments=new Map();
  function nodeFor(id){const a=anchors.get(id),p=pointOf(a);if(!p)return null;const k=root(id);
    if(!nodes.has(k)){const q=pointOf(anchors.get(k));nodes.set(k,{id:k,x:q[0],y:q[1],z:q[2],restraint:'FREE',meta:{sourceAnchorIds:[]}});}
    const n=nodes.get(k);if(n.meta.sourceAnchorIds.includes(id))return k;n.meta.sourceAnchorIds.push(id);
    const restraint=a.restraint??a.meta?.sketcherSupport?.restraint;
    if(a.type==='ANCHOR'||a.restraint==='ANCHOR')n.restraint='ANCHOR';
    if(restraint&&typeof restraint==='object')n.meta.sketcherSupport={restraint:{...n.meta.sketcherSupport?.restraint,...restraint}};
    for(const field of ['loads','springs','movement'])if(a.meta?.[field])n.meta[field]={...n.meta[field],...a.meta[field]};
    if(a.meta?.contact){if(n.meta.contact)warn('MULTIPLE_CONTACTS_AT_NODE','Merged port anchors contain multiple contact definitions.',id);else n.meta.contact=a.meta.contact;}
    if(finite(a.meta?.massKg))n.meta.massKg=(n.meta.massKg??0)+a.meta.massKg;
    return k;
  }
  function add(id,a,b,c,props,extra={}){
    if(!a||!b||a===b){warn('INVALID_MEMBER_ENDPOINT','Member has missing or coincident structural endpoints.',id);return null;}
    const pa=nodes.get(a),pb=nodes.get(b);
    if(dist([pa.x,pa.y,pa.z],[pb.x,pb.y,pb.z])<=0){warn('ZERO_LENGTH_MEMBER','Member has zero geometric length.',id);return null;}
    const s={id,startNodeId:a,endNodeId:b,type:c.type,...props,meta:{...props.meta,...extra}};
    if(!(finite(s.diameter)&&finite(s.thickness)&&s.diameter>2*s.thickness&&s.thickness>0))warn('MISSING_COMPONENT_SECTION','Physical OD/wall not available; edit the member or provide an exact catalog record.',id);
    segments.push(s);return s;
  }
  for(const seg of [...(source.segments??[])].sort(idSort)){
    if(seg.type==='SUPPORT_ASSOCIATION')continue;
    const c=comps.get(seg.componentId);if(!c){warn('MISSING_COMPONENT','Segment component not found.',seg.id);continue;}
    const a=nodeFor(seg.startAnchorId),b=nodeFor(seg.endAnchorId),props=dimensions(c,defaults);
    const extra={sourceSegmentId:seg.id};
    if(['ELBOW','BEND','ARC'].includes(c.type)&&a&&b){
      const d=c.derived?.dimensions??{},o=defaults.componentOverrides?.[c.id]??{};
      const cp=(c.anchorIds??[]).map(id=>anchors.get(id)).find(a=>a?.role==='CP');
      const p=pointOf(anchors.get(seg.startAnchorId)),q=pointOf(anchors.get(seg.endAnchorId));
      const center=o.arcCenterMm??d.arcCenterMm;
      if(pointOk(center))extra.arc={centerMm:center};
      else if(pointOf(cp)&&finite(d.centerlineRadiusMm)){
        const arc=arcFromTangentIntersection(p,q,pointOf(cp),d.centerlineRadiusMm,defaults.arcGeometryToleranceMm??1);
        if(arc)extra.arc=arc;
        else if(Math.abs(dist(pointOf(cp),p)-d.centerlineRadiusMm)<=tolerance&&Math.abs(dist(pointOf(cp),q)-d.centerlineRadiusMm)<=tolerance)extra.arc={centerMm:pointOf(cp)};
      }
      if(!extra.arc)warn('BEND_GEOMETRY_UNAVAILABLE','Bend centre/plane not established; chord representation only.',seg.id);
    }
    const s=add(seg.id,a,b,c,props,extra);if(s)sourceSegments.set(seg.id,s);
  }
  // Split the explicit tee run at its known centre or orthogonal branch projection.
  for(const c of [...comps.values()].sort(idSort)){
    if(!['TEE','OLET','WELDOLET','SOCKOLET'].includes(c.type))continue;
    const run=segments.find(s=>s.meta.sourceComponentId===c.id&&(source.segments??[]).find(t=>t.id===s.id)?.type==='TEE_MAIN_RUN');
    const bp=[...ports.values()].find(p=>p.componentId===c.id&&/BRANCH_OUT/.test(p.role??''));
    if(!run||!bp)continue;
    const branchNode=nodeFor(bp.anchorId);if(!branchNode)continue;
    if(segments.some(s=>s!==run&&s.meta.sourceComponentId===c.id&&[s.startNodeId,s.endNodeId].includes(branchNode)))continue;
    const a=nodes.get(run.startNodeId),b=nodes.get(run.endNodeId),bn=nodes.get(branchNode),p=[a.x,a.y,a.z],q=[b.x,b.y,b.z],v=[bn.x,bn.y,bn.z];
    const dir=sub(q,p),t=dot(sub(v,p),dir)/dot(dir,dir);
    if(!(t>0&&t<1)){warn('TEE_BRANCH_POSITION_UNRESOLVED','Branch projection is outside the tee run.',c.id);continue;}
    const projected=lerp(p,q,t);
    const cp=(c.anchorIds??[]).map(id=>anchors.get(id)).find(a=>a?.role==='CP');
    if(pointOf(cp)&&dist(pointOf(cp),projected)>tolerance){warn('TEE_CENTRE_MISMATCH','Explicit tee centre does not match perpendicular branch projection.',c.id);continue;}
    const junction=dist(v,projected)<=1e-8?branchNode:`${c.id}:JUNCTION`;
    if(!nodes.has(junction))nodes.set(junction,{id:junction,x:projected[0],y:projected[1],z:projected[2],restraint:'FREE',meta:{sourceComponentId:c.id}});
    const splitProps={diameter:run.diameter,thickness:run.thickness,material:run.material,meta:{...run.meta}};
    // A component mass must be allocated once, not repeated across branches.
    delete splitProps.meta.massKg;
    segments.splice(segments.indexOf(run),1);
    add(run.id+':A',run.startNodeId,junction,c,splitProps);add(run.id+':B',junction,run.endNodeId,c,splitProps);
    if(junction!==branchNode){const p=dimensions(c,defaults,true);delete p.meta.massKg;add(c.id+':BRANCH',junction,branchNode,c,p);}
    if(finite(run.meta.massKg)){
      const children=segments.filter(s=>s.meta.sourceComponentId===c.id);
      const length=s=>{const a=nodes.get(s.startNodeId),b=nodes.get(s.endNodeId);return dist([a.x,a.y,a.z],[b.x,b.y,b.z]);};
      const total=children.reduce((sum,s)=>sum+length(s),0);
      for(const child of children)child.meta.massKg=run.meta.massKg*length(child)/total;
    }
  }
  // Apply explicitly defined support restraints at their resolved host stations.
  const attachments=new Map();
  for(const s of source.supports??[]){
    const host=s.hostCandidates?.length===1?s.hostCandidates[0]:null,member=host&&sourceSegments.get(host.segmentId);
    if(!member||!segments.includes(member)){warn('SUPPORT_HOST_UNRESOLVED','Support has no unique supported straight member.',s.id);continue;}
    const a=nodes.get(member.startNodeId),b=nodes.get(member.endNodeId),p=[a.x,a.y,a.z],q=[b.x,b.y,b.z],L=dist(p,q),station=host.stationMm;
    if(!finite(station)||station<0||station>L+tolerance){warn('SUPPORT_STATION_INVALID','Support host station is invalid.',s.id);continue;}
    const restraint=defaults.supportOverrides?.[s.id]?.restraint??s.restraint??{};
    if(!Object.values(restraint).some(x=>x===true)&&!defaults.supportOverrides?.[s.id]?.springs&&!defaults.supportOverrides?.[s.id]?.contact&&!s.contact){warn('SUPPORT_RESTRAINT_UNSPECIFIED','Support location retained; no unprovided restraint inferred.',s.id);}
    const list=attachments.get(member.id)??[];list.push({support:s,station:Math.min(L,station),restraint,override:defaults.supportOverrides?.[s.id]??{}});attachments.set(member.id,list);
  }
  for(const [id,list] of attachments){
    const member=sourceSegments.get(id),a=nodes.get(member.startNodeId),b=nodes.get(member.endNodeId),p=[a.x,a.y,a.z],q=[b.x,b.y,b.z],L=dist(p,q);
    const cuts=[{station:0,id:a.id},{station:L,id:b.id}];
    for(const item of list.sort((a,b)=>a.station-b.station)){
      let cut=cuts.find(c=>Math.abs(c.station-item.station)<1e-6);
      if(!cut){const pt=lerp(p,q,item.station/L);cut={station:item.station,id:item.support.id+':HOST'};cuts.push(cut);nodes.set(cut.id,{id:cut.id,x:pt[0],y:pt[1],z:pt[2],restraint:'FREE',meta:{}});}
      const n=nodes.get(cut.id),meta=n.meta;
      meta.sketcherSupport={restraint:{...meta.sketcherSupport?.restraint,...item.restraint}};
      meta.sourceSupportIds=[...(meta.sourceSupportIds??[]),item.support.id];
      if(item.override.springs)meta.springs={...meta.springs,...item.override.springs};
      if(item.override.contact??item.support.contact){if(meta.contact)warn('MULTIPLE_CONTACTS_AT_NODE','Multiple contact definitions at the same node; retain explicit first contact.',item.support.id);else meta.contact=item.override.contact??item.support.contact;}
    }
    if(cuts.length<=2)continue;
    cuts.sort((a,b)=>a.station-b.station);segments.splice(segments.indexOf(member),1);
    for(let i=1;i<cuts.length;i++){const f=(cuts[i].station-cuts[i-1].station)/L;segments.push({...member,id:`${id}:S${i}`,startNodeId:cuts[i-1].id,endNodeId:cuts[i].id,meta:{...member.meta,...(finite(member.meta.massKg)?{massKg:member.meta.massKg*f}:{})}});}
  }
  return {unit:'mm',nodes:[...nodes.values()].sort(idSort),segments:segments.sort(idSort),diagnostics,sourceNodeMap:Object.fromEntries([...anchors.keys()].map(id=>[id,root(id)]))};
}
