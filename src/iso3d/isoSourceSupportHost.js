/** Resolve explicit straight support host and station before attaching editor constraints. */
import { applyNodeSupport } from './isoSupportModel.js';
import { mapSupportPreset, splitClosestSegmentAtPoint } from './isoUxmlAttrHelper.js';
import { isoVerticalSupport } from './isoVerticalSupport.js';
import { defaultSupportClearances } from './isoSupportClearances.js';
import { readSupportGapAttributes } from './isoSupportExchange.js';

function unconfirmedDirectionalGaps(restraints) {
  return restraints.flatMap(r => {
    const role = r?.kind === 'GUIDE' ? 'guide' : r?.kind === 'LINESTOP' ? 'stop' : null;
    return role && Number.isFinite(r.gap) && r.gap > 0 ? [{ role, mm:r.gap }] : [];
  });
}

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

export function importIsoSourceSupports(doc, g, { anchorById, compById, explicitAnchors, readPt, scale }) {
  for (const sup of g.supports ?? []) {
    const a = anchorById.get(sup.supportAnchorId);
    const pt = a ? readPt(a.point ?? a.coords, scale) : null;
    if (!pt) continue;
    const host=resolveSourceSupportHost(sup,g,pt,readPt,scale);
    if(host.error){(doc.importWarnings??=[]).push(sup.id+': '+host.error);continue;}
    const acceptHost=host.accept;
    const hostNodes = new Set(doc.segments.filter(acceptHost).flatMap(s=>[s.startNodeId,s.endNodeId]));
    let targetNodeId = doc.nodes.find((n) => hostNodes.has(n.id)&&Math.hypot(n.x-pt[0], n.y-pt[1], n.z-pt[2]) <= 1.0)?.id ?? null;
    if (!targetNodeId) {
      const split = splitClosestSegmentAtPoint(doc, pt, 2.5, acceptHost);
      if (split) { doc = split.doc; targetNodeId = split.nodeId; }
    }
    if (!targetNodeId) { (doc.importWarnings??=[]).push('Unresolved support host: '+sup.id); continue; }
    if(host.host.confidence==='EXPLICIT_ENGINEERING'&&compById.get(host.host.componentId)?.rawAttributes?.SOURCE==='pipetools-iso3d')explicitAnchors.set(sup.supportAnchorId,targetNodeId);
    const r = sup.restraint ?? {};
    const warn=message=>(doc.importWarnings??=[]).push(sup.id+': '+message);
    const source = compById.get(sup.componentId), editorPreset = source?.rawAttributes?.['PIPETOOLS-SUPPORT-PRESET'];
    const legacy = !editorPreset && /^SUP_N\d+$/.test(source?.id ?? '') && compById.get(host.host.componentId)?.rawAttributes?.SOURCE === 'pipetools-iso3d';
    const marked = isoVerticalSupport(editorPreset), mapped = mapSupportPreset(sup);
    const additional = Array.isArray(r.additionalRestraints) ? r.additionalRestraints : [];
    const matchingCombo = marked && additional.some(item => item?.kind === 'GUIDE' && item.frame === 'PIPE' && item.direction === 'LATERAL') === marked.guide
      && additional.some(item => item?.kind === 'LINESTOP' && item.frame === 'PIPE' && item.direction === 'AXIAL') === marked.stop
      && additional.length === Number(marked.guide) + Number(marked.stop);
    const guideStop = editorPreset === 'GUIDE_STOP' && mapped === 'GUIDE' && r.frame === 'PIPE' && r.direction === 'LATERAL'
      && additional.length === 1 && additional[0].kind === 'LINESTOP' && additional[0].frame === 'PIPE' && additional[0].direction === 'AXIAL';
    const validMark = guideStop || mapped === 'VERTICAL' && matchingCombo && r.unilateral === marked.liftOff;
    if (editorPreset && !validMark) { warn('Conflicting editor support marker and UXML restraint. No restraint was applied.'); continue; }
    const gapData = readSupportGapAttributes(source?.rawAttributes);
    if (gapData?.invalid) { warn('Invalid PipeTools clearance data. Source retained without an inferred restraint.'); continue; }
    const unconfirmedGaps = gapData?.unconfirmedGaps ?? (gapData?.clearances ? [] : unconfirmedDirectionalGaps([r, ...additional]));
    let preset = validMark ? editorPreset : mapped === 'VERTICAL' && r.unilateral === true && !legacy ? 'REST' : mapped;
    if (!validMark && preset === 'REST' && host.axis && unconfirmedGaps.length) {
      const guide = unconfirmedGaps.some(g => g.role === 'guide');
      const stop = host.axis !== 'Z' && unconfirmedGaps.some(g => g.role === 'stop');
      if (guide || stop) preset = ['REST', ...(guide ? ['GUIDE'] : []), ...(stop ? ['STOP'] : [])].join('_');
    }
    if(!preset){warn('Unsupported source restraint kind; not applied.');continue;}
    if (isoVerticalSupport(preset) && r.direction && !['Z', 'VERTICAL'].includes(String(r.direction).toUpperCase())) {
      warn('Unsupported rest or hold-down direction. No restraint was applied.'); continue;
    }
    const vertical = isoVerticalSupport(preset);
    if((preset==='GUIDE'||preset==='STOP'||guideStop||vertical?.guide||vertical?.stop)&&!host.axis){warn('Non-Cartesian host axis; directional restraint not applied.');continue;}
    if(preset==='SPRING'&&r.direction&&r.direction!=='Z'){warn('Unsupported spring direction; not applied.');continue;}
    if(preset==='FRICTION_SHOE'&&![r.gap,r.frictionCoefficient,r.normalStiffness].every(Number.isFinite)){warn('Missing friction contact inputs; not applied.');continue;}
    if(legacy && r.unilateral && preset==='VERTICAL')warn('Legacy PipeTools vertical preset retained as a bilateral hold down.');
    if(additional.length && !validMark)warn('Additional restraint/gap retained in source, not applied in screening model.');
    if(doc.nodes.find(n=>n.id===targetNodeId)?.meta?.isoSupport){warn('Multiple support records on same editor node; second restraint not applied.');continue;}
    const stiffness = r.stiffness ?? r.springRateNPerMm;
    if (preset === 'SPRING' && !(Number(stiffness) > 0)) {
      const spring = { id:sup.id, direction:r.direction ?? 'Z', hostSegmentId:host.host.segmentId, stiffnessNPerMm:null };
      doc.nodes = doc.nodes.map(n=>n.id===targetNodeId ? {...n,meta:{...n.meta,unresolvedSourceSpring:spring}} : n);
      warn('Spring stiffness missing or invalid. Source retained; restraint not applied.');
      continue;
    }
    const clearances = gapData?.clearances ?? (unconfirmedGaps.length
      ? defaultSupportClearances(preset, host.axis).map(row => unconfirmedGaps.some(g => g.role === row.role)
        ? { ...row, neg:null, pos:null }
        : row.role === 'rest' && vertical?.liftOff ? { ...row, neg:r.gap ?? 0 } : row)
      : undefined);
    const res = applyNodeSupport(doc, targetNodeId, {
      preset, tangentAxis:host.axis, stiffnessNPerMm: stiffness,
      gapMm: r.gap, frictionCoefficient: r.frictionCoefficient,
      normalStiffnessNPerMm: r.normalStiffness, supportLabel: sup.componentId,
      clearances:clearances?.length ? clearances : undefined, unconfirmedGaps,
    });
    if (res.ok) doc = res.doc;
    else (doc.importWarnings??=[]).push(sup.id+': '+res.error+' Source retained; restraint not applied.');
  }
  return doc;
}
