/** Resolve explicit straight support host and station before attaching editor constraints. */
export function resolveSourceSupportHost(sup,graph,point,readPt,scale){
  const candidates=(sup.hostCandidates??[]).filter(h=>h.confidence==='EXPLICIT_ENGINEERING');
  const unique=new Map(candidates.map(h=>[h.componentId+'|'+h.segmentId+'|'+h.stationMm,h]));
  if(unique.size>1)return {error:'Ambiguous explicit hosts: '+[...unique.keys()].join(', ')};
  let h=[...unique.values()][0];
  if(!h) {
    // Generic AdapterGraph may reference a unique physical endpoint directly.
    const endpoints=graph.segments.filter(s=>s.startAnchorId===sup.supportAnchorId||s.endAnchorId===sup.supportAnchorId);
    if(endpoints.length!==1)return {error:'No unique explicit engineering host or endpoint; source retained without inferred restraint.'};
    const s=endpoints[0];h={componentId:s.componentId,segmentId:s.id,endpoint:true};
  }
  const segment=graph.segments.find(s=>s.id===h.segmentId&&s.componentId===h.componentId);
  if(!segment)return {error:'Declared host segment does not exist.'};
  const a=readPt(graph.anchors.find(x=>x.id===segment.startAnchorId)?.point,scale);
  const b=readPt(graph.anchors.find(x=>x.id===segment.endAnchorId)?.point,scale);
  if(!a||!b)return {error:'Host endpoint missing.'};
  const v=b.map((x,i)=>x-a[i]),len=Math.hypot(...v);
  if(h.endpoint)h.stationMm=segment.startAnchorId===sup.supportAnchorId?0:len;
  if(!(len>0)||!Number.isFinite(h.stationMm)||h.stationMm<0||h.stationMm>len+.01)return {error:'Invalid or missing host station.'};
  const expected=a.map((x,i)=>x+v[i]*h.stationMm/len);
  if(Math.hypot(...expected.map((x,i)=>x-point[i]))>1)return {error:'Support anchor and declared host station disagree.'};
  const i=v.map(Math.abs).indexOf(Math.max(...v.map(Math.abs))),axis=['X','Y','Z'][i];
  const axisAligned=v.every((x,j)=>j===i||Math.abs(x)<=0.01);
  return {host:h,axis:axisAligned?axis:null,accept:s=>s.meta?.sourceComponentId===h.componentId&&s.meta?.sourceSegmentId===h.segmentId};
}
