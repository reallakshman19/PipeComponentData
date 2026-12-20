import { autoCarveCornerElbow, resolveElbowRadiusMm } from './isoAutoFitting.js';
import { isIsoNodeUnrestrained } from './isoFittingFitters.js';
import { pushIsoHistory } from './isoRouteModel.js';
import { isoLineNo, isoPieceRating } from './isoDesignations.js';
import { isoElbowCatalogFit } from './isoElbowCatalogFit.js';
import { isoFittingHasAttachedInputs } from './isoTeeAssembly.js';
import { buildIsoAdjacency, validateIsoTopology } from './isoTopology.js';
import { fitImportedIsoElbow, includeIsoInsertedElbows, ISO_ELBOW_REPAIR_ATTRIBUTE, planIsoSourceElbowRepairs, sourceElbowTopologyKey } from './isoSourceElbowRepair.js';

const xyz = node => [node.x,node.y,node.z];
const vector = (end,start) => end.map((v,i)=>v-start[i]);
const magnitude = v => Math.hypot(...v);
const dot = (a,b) => a.reduce((sum,v,i)=>sum+v*b[i],0);
const round = n => Number(n.toFixed(3));
const section = seg => [seg.meta?.pipe?.od_mm??seg.diameter,seg.meta?.pipe?.wall_mm??seg.thickness];
const warnFor = (doc,id) => doc.importWarnings?.find(warning=>warning.startsWith(id+':') && warning.endsWith('Source corner retained.'));

function sourcePoint(anchor,scale) {
  if (!anchor) return null;
  const point=Array.isArray(anchor.point)?anchor.point:xyz(anchor.point??{});
  return point.every(Number.isFinite)?point.map(v=>v*scale):null;
}

export function isoBulkTopologyItems(doc) {
  const source=doc.sourceMap, anchors=new Map(source?.graph.anchors.map(a=>[a.id,a]));
  const {issues:topology,keptCorners}=validateIsoTopology(doc);
  const sourceRows=[];
  for (const component of source?.graph.components??[]) {
    if (component.type!=='ELBOW' || component.segmentIds?.length) continue;
    const message=warnFor(doc,component.id);
    if (!message) continue;
    const anchor=component.anchorIds?.map(id=>anchors.get(id)).find(a=>a?.role==='CP');
    const point=sourcePoint(anchor,source.scale);
    const matches=point?doc.nodes.filter(n=>magnitude(vector(point,xyz(n)))<=1.5):[];
    const nodeId=matches.length===1?matches[0].id:null;
    const kept=keptCorners.find(row=>row.nodeId===nodeId);
    sourceRows.push({id:component.id,message,nodeId,kept,reviewable:topology.some(row=>row.code==='MISSING_ELBOW' && row.nodeId===nodeId)});
  }
  const claimed=new Set(sourceRows.map(row=>row.nodeId));
  return {
    sourceRows,
    keptCorners,
    corners:topology.filter(issue=>issue.code==='MISSING_ELBOW' && !claimed.has(issue.nodeId)),
    other:topology.filter(issue=>issue.code!=='MISSING_ELBOW'),
    warnings:(doc.importWarnings??[]).filter(message=>!sourceRows.some(row=>row.message===message)),
  };
}

function cornerData(doc,nodeId,ratioD,pipeRows,row) {
  const node=doc.nodes.find(n=>n.id===nodeId);
  if (!isIsoNodeUnrestrained(node) || isoFittingHasAttachedInputs(doc,node) || node.meta?.nodeName) {
    return {error:'This corner has a node name, support, equipment or case-specific input that needs review.'};
  }
  const legs=buildIsoAdjacency(doc.segments).get(nodeId)??[];
  if (legs.length!==2 || legs.some(s=>s.type!=='PIPE'||s.meta?.arc||s.meta?.rigid||s.meta?.manualLock)) {
    return {error:'Two unlocked straight pipes are required.'};
  }
  const [a,b]=legs, [od,wall]=section(a);
  if (isoLineNo(a)!==isoLineNo(b)) return {error:'Line No changes at this corner. Confirm which line owns the elbow.'};
  if (isoPieceRating(a)!==isoPieceRating(b)) return {error:'Class changes at this corner. Confirm which class owns the elbow.'};
  if (!(Number.isFinite(od)&&Number.isFinite(wall)&&wall>0&&od>2*wall) || section(b).some((v,i)=>v!==[od,wall][i]) ||
      (a.material??null)!==(b.material??null)) {
    return {error:'Both connected pipes must have the same usable OD, wall and material.'};
  }
  const center=xyz(node);
  const directions=legs.map(s=>doc.nodes.find(n=>n.id===(s.startNodeId===nodeId?s.endNodeId:s.startNodeId)))
    .map(n=>n?vector(xyz(n),center):[0,0,0]);
  const lengths=directions.map(magnitude);
  if (lengths.some(length=>length<=0.002)) return {error:'An adjoining pipe has no usable length.'};
  const axes=directions.map((v,i)=>v.map(c=>c/lengths[i]));
  const angle=Math.acos(Math.min(1,Math.max(-1,-dot(axes[0],axes[1]))));
  if (angle<=5*Math.PI/180 || angle>=175*Math.PI/180) return {error:'The corner angle is outside the auto-elbow range.'};
  const spec=row?isoElbowCatalogFit(row,angle,od,wall,pipeRows):null;
  if (spec?.error) return spec;
  const radius=spec?.radius??resolveElbowRadiusMm(a,{ratioD,pipeRows}), takeout=radius*Math.tan(angle/2);
  if (lengths.some(length=>length-takeout<=0.002)) {
    return {error:'Both legs must exceed the proposed '+round(takeout)+' mm tangent takeout.'};
  }
  return {angle,center,od,wall,radius,takeout,axes,legs,spec,remainders:lengths.map(length=>length-takeout)};
}

function fitSourceBackedCorner(doc,nodeId,data,ratioD) {
  const {sourceMap:source}=doc, baseline=doc.sourceTopologyBaseline??source;
  if (sourceElbowTopologyKey(doc)!==sourceElbowTopologyKey(baseline)) {
    return {error:'Source geometry has other manual edits. This corner needs individual review.'};
  }
  const graph=includeIsoInsertedElbows(source.graph,baseline.insertedElbows);
  let id='ISO-BULK-ELBOW:'+nodeId;
  while (graph.components.some(c=>c.id===id) || graph.anchors.some(a=>a.id.startsWith(id+':'))) id+=':NEW';
  const {center,axes,takeout,radius,angle,legs,od,wall,spec}=data;
  const coordinates=[center,...axes.map(axis=>center.map((v,i)=>v+axis[i]*takeout))];
  const anchors=['CP','EP1','EP2'].map((role,i)=>({id:id+':'+role,componentId:id,role,
    point:Object.fromEntries(['x','y','z'].map((key,j)=>[key,coordinates[i][j]/source.scale]))}));
  const component={id,type:'ELBOW',pipelineRef:legs[0].meta?.sourceLineRef,
    anchorIds:anchors.map(a=>a.id),segmentIds:[],derived:{dimensions:{odMm:od,wallMm:wall}},
    ...(spec?{normalized:{type:'ELBOW',subtype:spec.subtype}}:{}),
    rawAttributes:{SOURCE:'pipetools-iso3d','BEND-RADIUS-MM':radius,'ANGLE':angle*180/Math.PI,
      ...(spec?{'CATALOGUE-RECORD-ID':spec.catalogRowId,
        ...(spec.massKg!=null?{'PIPETOOLS-COMPONENT-MASS-KG':spec.massKg}:{})}:{'PIPETOOLS-BULK-ELBOW-RATIO':ratioD}),
      [ISO_ELBOW_REPAIR_ATTRIBUTE]:0}};
  const inserted={component,anchors}, withElbow=includeIsoInsertedElbows(graph,[inserted]);
  const fitted=fitImportedIsoElbow(doc,withElbow,component,source.scale,0);
  const original=fitImportedIsoElbow({...doc,nodes:baseline.nodes,segments:baseline.segments},withElbow,component,source.scale,0);
  if (!fitted.ok || !original.ok) return {error:fitted.error??original.error};
  const links={...baseline.anchors};
  for (const [anchor,tangent] of [[anchors[1],coordinates[1]],[anchors[2],coordinates[2]]]) {
    const endpoint=original.doc.nodes.find(n=>magnitude(vector(tangent,xyz(n)))<=0.002);
    if (!endpoint) return {error:'Could not bind the proposed source elbow to its tangent endpoint.'};
    links[anchor.id]=endpoint.id;
  }
  return {doc:{...fitted.doc,sourceTopologyBaseline:{nodes:original.doc.nodes,segments:original.doc.segments,anchors:links,
    repairs:baseline.repairs,insertedElbows:[...(baseline.insertedElbows??[]),inserted]}},
    sourceId:id};
}

export function planIsoBulkElbows(doc,{sourceIds=[],cornerIds=[],tolerance,ratioD=1.5,pipeRows=[],catalog={}}={}) {
  const audit=isoBulkTopologyItems(doc), rows=[], skipped=[];
  let current=doc;
  if (sourceIds.length) {
    const result=planIsoSourceElbowRepairs(doc,tolerance,sourceIds);
    if (result.ok) current={...result.doc,topologyTolerances:{...doc.topologyTolerances,elbows:Number(tolerance)}};
    for (const row of result.results??sourceIds.map(id=>({id,error:result.error}))) {
      (row.error?skipped:rows).push({id:row.id,detail:row.error??row.detail});
    }
  }
  for (const {nodeId} of audit.corners.filter(item=>cornerIds.includes(item.nodeId))) {
    const data=cornerData(current,nodeId,ratioD,pipeRows,catalog[nodeId]);
    const fitted=data.error?data:current.sourceMap?fitSourceBackedCorner(current,nodeId,data,ratioD):
      autoCarveCornerElbow(current,nodeId,{ratioD,pipeRows,atomic:true,radiusMm:data.radius});
    if (!fitted.doc || fitted.error || fitted.ok===false) {
      skipped.push({id:nodeId,detail:fitted.error??fitted.reason});
      continue;
    }
    current=fitted.doc;
    if (!current.sourceMap) {
      current={...current,segments:current.segments.map(s=>{
        if (s.id!==fitted.carvedSegmentId) return s;
        const meta={...s.meta,bulkTopologyRatio:ratioD};
        if (data.spec) {
          meta.catalogRowId=data.spec.catalogRowId;
          meta.subtype=data.spec.subtype;
          meta.catalogFittingBasis='CATALOGUE_ELBOW_C2E';
          delete meta.massKgPerM;
          delete meta.weightKg;
          delete meta.massKg;
          if (data.spec.massKg!=null) meta.massKg=data.spec.massKg;
        }
        if (Math.abs(data.angle-Math.PI/2)>1e-6) {
          delete meta.bendFactorMethod;
          delete meta.bendPressureCorrection;
        }
        return {...s,meta};
      })};
    }
    const basis=data.spec?'PipeSpec '+data.spec.catalogRowId:ratioD+'D proposed';
    rows.push({id:nodeId,detail:round(data.angle*180/Math.PI)+'° · '+basis+' · R '+round(data.radius)+' mm · C2E '+
      round(data.takeout)+' mm · straight remaining '+data.remainders.map(round).join(' / ')+' mm'});
  }
  if (!rows.length) return {error:'No selected elbow repairs fit the current geometry and inputs.',rows,skipped};
  return {doc:{...current,history:pushIsoHistory(doc).history},rows,skipped};
}
