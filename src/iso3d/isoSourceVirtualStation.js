/** Virtual support station: two editor elements, one source physical pipe. */
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields=s=>{const {id,startNodeId,endNodeId,...rest}=s;return rest;};
const point=a=>Array.isArray(a.point)?a.point:[a.point.x,a.point.y,a.point.z];
export function findSourceVirtualStations(source,doc){
 const originalNodes=new Set(source.nodes.map(n=>n.id)),oldSegs=new Map(source.segments.map(s=>[s.id,s]));
 const found=[];
 for(const node of doc.nodes){
  const key=node.meta?.isoVirtualStation?.segmentId;
  if(!key||originalNodes.has(node.id))continue;
  const old=oldSegs.get(key),first=doc.segments.find(s=>s.id===key),second=old&&doc.segments.find(s=>s.id!==key&&s.startNodeId===node.id&&s.endNodeId===old.endNodeId);
  if(!old||!first||!second||old.type!=='PIPE'||!old.meta?.sourceComponentId||first.endNodeId!==node.id||first.startNodeId!==old.startNodeId||!same(fields(old),fields(first))||!same(fields(old),fields(second)))continue;
  if(doc.segments.filter(s=>s.startNodeId===node.id||s.endNodeId===node.id).length!==2)continue;
  found.push({node,old,first,second});
 }
 return found;
}
export function collapseSourceVirtualStations(doc,stations){
 const mid=new Set(stations.map(x=>x.node.id)),first=new Map(stations.map(x=>[x.first.id,x.old])),tail=new Set(stations.map(x=>x.second.id));
 return {...doc,nodes:doc.nodes.filter(n=>!mid.has(n.id)),segments:doc.segments.filter(s=>!tail.has(s.id)).map(s=>first.get(s.id)??s)};
}
export function appendSourceVirtualStations(input,stations,doc,generate,scale){
 if(scale!==1)return null;
 const graph=structuredClone(input);
 for(const {node,old,first,second} of stations){
  const host=graph.segments.find(s=>s.id===old.meta.sourceSegmentId&&s.componentId===old.meta.sourceComponentId);
  const parent=graph.components.find(c=>c.id===host?.componentId);
  if(!host||host.type!=='PIPE_AXIS'||!parent)return null;
  const a=graph.anchors.find(a=>a.id===host.startAnchorId),b=graph.anchors.find(a=>a.id===host.endAnchorId);
  if(!a||!b)return null;
  const p=point(a),v=point(b).map((x,i)=>x-p[i]),len=Math.hypot(...v);
  const target=[node.x,node.y,node.z],station=v.reduce((sum,x,i)=>sum+x*(target[i]-p[i]),0)/len;
  if(!(station>0&&station<len)||Math.hypot(...target.map((x,i)=>x-p[i]-v[i]*station/len))>.01)return null;
  // Generate from the actual committed support node; retain only physical support records.
  const ids=new Set([first.startNodeId,first.endNodeId,second.endNodeId]);
  const generated=generate({...doc,sourceMap:null,segments:[first,second],nodes:doc.nodes.filter(n=>ids.has(n.id)).map(n=>n.id===node.id?n:{...n,restraint:'FREE',meta:{}})});
  const sup=generated.supports.find(s=>s.componentId==='SUP_'+node.id);
  if(!sup)continue; // a station without a physical support does not add a source component
  const comp=generated.components.find(c=>c.id===sup.componentId);
  const records={components:[comp],anchors:generated.anchors.filter(x=>x.componentId===comp.id),ports:generated.ports.filter(x=>x.componentId===comp.id),segments:generated.segments.filter(x=>x.componentId===comp.id),supports:[sup]};
  const prefix='ISO-SUPPORT:'+host.componentId+':'+Math.round(station*1000)+':';
  const map=new Map(Object.values(records).flat().map(x=>[x.id,prefix+x.id]));
  if(Object.keys(records).some(k=>graph[k].some(x=>[...map.values()].includes(x.id))))return null;
  const remap=x=>Array.isArray(x)?x.map(remap):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,remap(v)])):map.get(x)??x;
  sup.hostCandidates=[{componentId:host.componentId,segmentId:host.id,stationMm:station,distanceMm:0,confidence:'EXPLICIT_ENGINEERING'}];
  comp.pipelineRef=parent.pipelineRef;comp.rawAttributes['PIPELINE-REFERENCE']=parent.pipelineRef;
  const bore=host.bore??parent.bore??null;
  for(const x of [...records.components,...records.ports,...records.segments])x.bore=bore;
  comp.sizeRaw=bore==null?'':String(bore);comp.derived.bore=bore;
  for(const k of Object.keys(records))graph[k].push(...records[k].map(remap));
 }
 return graph;
}
