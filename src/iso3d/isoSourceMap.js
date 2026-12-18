/** Source identity for external UXML. Editor-only subdivision is not a physical component. */
import {findSourceVirtualStations,collapseSourceVirtualStations,appendSourceVirtualStations} from './isoSourceVirtualStation.js';
import {findIsoSourcePipeSplits,collapseIsoSourcePipeSplits,applyIsoSourcePipeSplits} from './isoSourcePipeSplit.js';
import {collectSourcePropertyEdits,applySourcePropertyEdits} from './isoSourceProperties.js';
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const xyz = n => [n.x, n.y, n.z];
const coords = a => Array.isArray(a.point) ? a.point : [a.point?.x, a.point?.y, a.point?.z];
const close = (a, b) => Math.hypot(...a.map((v,i) => v-b[i])) <= 0.01;
const byId = items => new Map(items.map(x => [x.id,x]));
const nodeData = n => ({ restraint:n.restraint, meta:n.meta });
const sets = items => new Set(items.map(x=>x.id));

/** Keep structured records, not the original XML bytes; baseline is outside edit history. */
export function captureIsoSourceMap(graph, doc, scale, explicitAnchors = new Map()) {
  const buckets = new Map();
  for (const n of doc.nodes) {
    const k = xyz(n).map(v => Math.round(v * 100)).join(',');
    const list = buckets.get(k) ?? [];
    list.push(n); buckets.set(k,list);
  }
  const bindings = {};
  const liveById=byId(doc.nodes);
  for (const a of graph.anchors) {
    const pt = coords(a).map(v=>v*scale);
    const declared=liveById.get(explicitAnchors.get(a.id));
    if(declared&&close(xyz(declared),pt)){bindings[a.id]=declared.id;continue;}
    const candidates = buckets.get(pt.map(v=>Math.round(v*100)).join(',')) ?? [];
    const exact = candidates.filter(n=>close(xyz(n),pt));
    if (exact.length === 1) bindings[a.id] = exact[0].id;
  }
  return { graph:structuredClone(graph), scale, anchors:bindings,
    nodes:structuredClone(doc.nodes), segments:structuredClone(doc.segments) };
}

/**
 * Source-backed export for unchanged topology, safe straight endpoint movements and appends.
 * Unsupported edits are not replayed: caller emits editable regenerated geometry with a loss receipt.
 */
export function reconcileIsoSource(doc, generate) {
  const source = doc.sourceMap;
  if (!source?.graph) return null;
  const stations=findSourceVirtualStations(source,doc);
  if(stations.length){
    const collapsed=collapseSourceVirtualStations(doc,stations);
    const r=reconcileIsoSource(collapsed,generate);
    if(r?.graph){const graph=appendSourceVirtualStations(r.graph,stations,doc,generate,source.scale);if(graph)return {graph};}
    return {lossIds:stations.map(x=>x.old.id)};
  }
  const splits=findIsoSourcePipeSplits(source,doc);
  if(splits.length){
    const collapsed=collapseIsoSourcePipeSplits(doc,splits);
    const result=reconcileIsoSource(collapsed,generate);
    if(result?.graph){const graph=applyIsoSourcePipeSplits(result.graph,splits);if(graph)return {graph};}
    return {lossIds:splits.map(x=>x.old.id)};
  }
  const baseNodes = byId(source.nodes), currentNodes = byId(doc.nodes);
  const baseSegs = byId(source.segments);
  const moved = new Set(), failures = [];
  for (const old of source.nodes) {
    const cur = currentNodes.get(old.id);
    if (!cur || !equal(nodeData(old),nodeData(cur))) failures.push(old.id);
    else if (!equal(xyz(old),xyz(cur))) moved.add(old.id);
  }
  const property=collectSourcePropertyEdits(source,doc); failures.push(...property.lossIds);
  const original = source.graph;
  const component = byId(original.components);
  const mappedNodes = new Set(Object.values(source.anchors));
  // A moved virtual station or hardware point has additional geometry/host obligations.
  for (const id of moved) {
    const linked = original.anchors.filter(a=>source.anchors[a.id]===id);
    const parents = source.segments.filter(s=>s.startNodeId===id||s.endNodeId===id);
    if (!mappedNodes.has(id) || linked.some(a=>component.get(a.componentId)?.type!=='PIPE') ||
        parents.some(s=>s.type!=='PIPE')) failures.push(id);

  }
  if (failures.length) return { lossIds:[...new Set(failures)] };
  const graph = structuredClone(original);
  applySourcePropertyEdits(graph,property.edits);
  for (const a of graph.anchors) {
    const id = source.anchors[a.id];
    if (!moved.has(id)) continue;
    const pt = xyz(currentNodes.get(id)).map(v=>v/source.scale);
    a.point = Array.isArray(a.point) ? pt : { ...a.point,x:pt[0],y:pt[1],z:pt[2] };
  }
  const anchorById = byId(graph.anchors);
  for (const s of graph.segments) {
    const a=anchorById.get(s.startAnchorId), b=anchorById.get(s.endAnchorId);
    if (a && b && (moved.has(source.anchors[a.id])||moved.has(source.anchors[b.id]))) {
      // Avoid guessing length-unit conversions or curved path lengths.
      if (String(s.lengthUnit).toUpperCase()!==String(graph.units.coordinates).toUpperCase() || s.type!=='PIPE_AXIS') return {lossIds:[s.id]};
      const delta=coords(b).map((v,i)=>v-coords(a)[i]), length=Math.hypot(...delta);
      if(!(length>0))return {lossIds:[s.id]};
      s.length=length;
      // Preserve physical support coordinates; recalculate only stations on the changed host.
      for(const sup of graph.supports)for(const h of sup.hostCandidates??[]){
        if(h.segmentId!==s.id||h.componentId!==s.componentId)continue;
        const support=anchorById.get(sup.supportAnchorId);
        if(!support||source.scale!==1||h.confidence!=='EXPLICIT_ENGINEERING')return {lossIds:[sup.id]};
        const p=coords(support), start=coords(a), station=delta.reduce((v,d,i)=>v+d*(p[i]-start[i]),0)/length;
        if(station < -0.01||station>length+0.01||!close(p,start.map((v,i)=>v+delta[i]*station/length)))return {lossIds:[sup.id]};
        h.stationMm=Math.max(0,Math.min(length,station));
      }
    }
  }
  const additions=doc.segments.filter(s=>!baseSegs.has(s.id));
  const newNodes=doc.nodes.filter(n=>!baseNodes.has(n.id));
  if (!additions.length && !newNodes.length) return { graph };
  if (!additions.length) return {lossIds:newNodes.map(n=>n.id)};
  // Appending generated records is qualified for the canonical MM/C/kPa profile only.
  if (source.scale!==1 || String(graph.units.temperature).toUpperCase()!=='C' ||
      String(graph.units.pressure).toLowerCase()!=='kpa' || additions.some(s=>s.type!=='PIPE')) return {lossIds:additions.map(s=>s.id)};
  const newIds=sets(newNodes);
  const endpoints=new Set(additions.flatMap(s=>[s.startNodeId,s.endNodeId]));
  const nodes=doc.nodes.filter(n=>endpoints.has(n.id)).map(n=>newIds.has(n.id)?n:{...n,restraint:'FREE',meta:{}});
  const extra=generate({...doc, sourceMap:null,nodes,segments:additions});
  // Prefix generated identities against collisions with original IDs.
  const remap=new Map(), used=new Set(['components','anchors','ports','segments','supports'].flatMap(k=>graph[k].map(x=>x.id)));
  let prefix='ISO-EDIT:';
  while(extra.components.some(x=>used.has(prefix+x.id))) prefix='ISO-EDIT:'+prefix;
  for (const key of ['components','anchors','ports','segments','supports']) {
    for (const x of extra[key]) remap.set(x.id,prefix+x.id);
  }
  const rename = v => Array.isArray(v)?v.map(rename):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rename(x)])):typeof v==='string'&&remap.has(v)?remap.get(v):v;
  for (const key of ['components','anchors','ports','segments','supports']) graph[key].push(...extra[key].map(rename));
  return { graph };
}
