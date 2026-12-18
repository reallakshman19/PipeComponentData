/** Reconstructs connected 3D Iso docs from external piping-adapter/v1 (CEG) UXML topologies. */
import { resolveSourceSupportHost } from './isoSourceSupportHost.js';
import { captureIsoSourceMap } from './isoSourceMap.js';
import { fitIsoElbowAtNode } from './isoFittingFitters.js';
import { applyNodeSupport } from './isoSupportModel.js';
import {
  computeElbowArcMeta,
  extractExternalProcessMeta,
  mapSupportPreset,
  mapUxmlSegmentType,
  resolveComponentOdWall,
  splitClosestSegmentAtPoint,
} from './isoUxmlAttrHelper.js';
const dist3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
const ptKey = (pt) => pt.map((c) => Math.round(c * 2) / 2).join(',');
export function buildExternalUxmlDoc(g, { scale = 1, readPt, maxSeqFrom, schemaName }) {
  const compById = new Map((g.components ?? []).map((c) => [c.id, c]));
  const anchorById = new Map((g.anchors ?? []).map((a) => [a.id, a]));
  const units = g.units ?? {};
  const nodes = [];
  const coordBuckets = new Map();
  const anchorToNode = new Map(), explicitAnchors=new Map();
  const ensureNodeForAnchor = (anchorId) => {
    if (!anchorId) return null;
    if (anchorToNode.has(anchorId)) return anchorToNode.get(anchorId);
    const a = anchorById.get(anchorId);
    const pt = a ? readPt(a.point ?? a.coords, scale) : null;
    if (!pt) return null;
    const editorId=compById.get(a.componentId)?.rawAttributes?.SOURCE==='pipetools-iso3d'?a.meta?.isoEditorNodeId:null;
    const key=editorId?'editor:'+editorId+':'+ptKey(pt):ptKey(pt);
    let node = coordBuckets.get(key);
    if (!node) {
      node = { id: `N${nodes.length + 1}`, x: pt[0], y: pt[1], z: pt[2], meta: structuredClone(a.meta ?? {}) };
      if(editorId)delete node.meta.isoEditorNodeId;
      if (a.restraint) node.restraint = a.restraint;
      nodes.push(node);
      coordBuckets.set(key, node);
    }
    anchorToNode.set(anchorId, node.id);
    if(editorId)explicitAnchors.set(anchorId,node.id);
    return node.id;
  };
  const segments = [];
  const pendingOlets = [];
  let sIdx = 1;
  const pushSeg = (startNodeId, endNodeId, type, od, wall, mat, meta) => {
    if (!startNodeId || !endNodeId || startNodeId === endNodeId) return;
    segments.push({
      id: `S${sIdx++}`, startNodeId, endNodeId, type,
      diameter: od, thickness: wall, material: mat, meta,
    });
  };
  for (const s of g.segments ?? []) {
    const sTypeUp = String(s.type ?? '').toUpperCase();
    if (sTypeUp === 'SUPPORT_ASSOCIATION') continue;
    const c = compById.get(s.componentId ?? s.id) ?? {};
    const type = mapUxmlSegmentType(s.type, c.normalizedType ?? c.type);
    const { od, wall, sch } = resolveComponentOdWall(c, s.bore);
    const { material, meta: pMeta } = extractExternalProcessMeta(c, units);
    const baseMeta = {
      ...pMeta, ...(sch ? { schedule: sch } : {}),
      ...(type === 'VALVE' || type === 'FLANGE' || type === 'GASKET' ? { rigid: true } : {}),
      ...(c.id ? { sourceComponentId: c.id, sourceSegmentId: s.id, sourceLineRef: c.pipelineRef } : {}),
    };
    if (type === 'TEE' && Array.isArray(c.anchorIds) && c.anchorIds.length >= 3) {
      const roleMap = new Map(c.anchorIds.map((aid) => [String(anchorById.get(aid)?.role ?? '').toUpperCase(), aid]));
      const cpId = roleMap.get('CP');
      const cpNodeId = ensureNodeForAnchor(cpId);
      if (cpNodeId) {
        const cpNode = nodes.find((n) => n.id === cpNodeId);
        if (cpNode) cpNode.meta = { ...cpNode.meta, fittingKind: 'WELDING_TEE', teeComponentId: c.id };
        const ep1Node = ensureNodeForAnchor(roleMap.get('EP1') ?? s.startAnchorId);
        const ep2Node = ensureNodeForAnchor(roleMap.get('EP2') ?? s.endAnchorId);
        const bpNode = ensureNodeForAnchor(roleMap.get('BP'));
        const eng = c.derived?.engineeringGeometry ?? {};
        pushSeg(ep1Node, cpNodeId, 'TEE', od, wall, material, { ...baseMeta, rigid: true });
        pushSeg(cpNodeId, ep2Node, 'TEE', od, wall, material, { ...baseMeta, rigid: true });
        if (bpNode) pushSeg(cpNodeId, bpNode, 'TEE', eng.branchOdMm ?? od, eng.branchWallThicknessMm ?? wall, material, { ...baseMeta, rigid: true });
        continue;
      }
    }
    const startNodeId = ensureNodeForAnchor(s.startAnchorId);
    const endNodeId = ensureNodeForAnchor(s.endAnchorId);
    if (!startNodeId || !endNodeId) {
      throw Error(`UXML segment ${s?.id ?? sIdx} has missing endpoint or zero 3D length.`);
    }
    const nMapTmp = new Map(nodes.map((n) => [n.id, n]));
    const a = nMapTmp.get(startNodeId), b = nMapTmp.get(endNodeId);
    if (!a || !b || a.id === b.id || dist3([a.x, a.y, a.z], [b.x, b.y, b.z]) <= 1e-3) {
      throw Error(`UXML segment ${s?.id ?? sIdx} has missing endpoint or zero 3D length.`);
    }
    pushSeg(startNodeId, endNodeId, type, od, wall, material, baseMeta);
    if (type === 'OLET') {
      pendingOlets.push({ oletStartNodeId: startNodeId, c, od, wall, material, meta: baseMeta });
    }
  }
  if (!nodes.length) throw Error('UXML import rejected: no valid 3D coordinate anchors found.');

  let doc = {
    schema: schemaName, unit: 'mm',
    nextNodeSeq: maxSeqFrom(nodes, 'N'), nextSegSeq: maxSeqFrom(segments, 'S'),
    nodes, segments,
    activeNodeId: nodes.at(-1)?.id ?? nodes[0].id,
    selectedNodeId: null, selectedSegmentId: segments[0]?.id ?? null,
    activeDefaults: { diameter: segments[0]?.diameter ?? null, thickness: segments[0]?.thickness ?? null, schedule: segments[0]?.meta?.schedule ?? null, catalogRowId: null, material: segments[0]?.material ?? null, process: {} },
    history: { past: [], future: [] },
  };

  for (const ol of pendingOlets) {
    const startN = doc.nodes.find((n) => n.id === ol.oletStartNodeId);
    if (!startN) continue;
    const eq = ol.c.derived?.engineeringGeometry?.equipmentJoint;
    const hostPt = eq ? [startN.x - (eq.normal?.x ?? 0) * (eq.shellRadiusMm ?? 0), startN.y - (eq.normal?.y ?? 0) * (eq.shellRadiusMm ?? 0), startN.z - (eq.normal?.z ?? 0) * (eq.shellRadiusMm ?? 0)] : [startN.x, startN.y, startN.z];
    const split = splitClosestSegmentAtPoint(doc, hostPt, 20);
    if (split) {
      doc = split.doc;
      doc.nodes = doc.nodes.map((n) => (n.id === split.nodeId ? { ...n, meta: { ...n.meta, fittingKind: 'OLET' } } : n));
      if (split.nodeId !== ol.oletStartNodeId) {
        doc.segments.push({ id: `S${doc.nextSegSeq++}`, startNodeId: split.nodeId, endNodeId: ol.oletStartNodeId, type: 'OLET', diameter: ol.od, thickness: ol.wall, material: ol.material, meta: { ...ol.meta, rigid: true } });
      }
    }
  }

  for (const sup of g.supports ?? []) {
    const a = anchorById.get(sup.supportAnchorId);
    const pt = a ? readPt(a.point ?? a.coords, scale) : null;
    if (!pt) continue;
    const host=resolveSourceSupportHost(sup,g,pt,readPt,scale);
    if(host.error){(doc.importWarnings??=[]).push(sup.id+': '+host.error);continue;}
    const acceptHost=host.accept;
    const hostNodes = new Set(doc.segments.filter(acceptHost).flatMap(s=>[s.startNodeId,s.endNodeId]));
    let targetNodeId = doc.nodes.find((n) => hostNodes.has(n.id)&&dist3([n.x, n.y, n.z], pt) <= 1.0)?.id ?? null;
    if (!targetNodeId) {
      const split = splitClosestSegmentAtPoint(doc, pt, 2.5, acceptHost);
      if (split) { doc = split.doc; targetNodeId = split.nodeId; }
    }
    if (!targetNodeId) { (doc.importWarnings??=[]).push('Unresolved support host: '+sup.id); continue; }
    if(host.host.confidence==='EXPLICIT_ENGINEERING'&&compById.get(host.host.componentId)?.rawAttributes?.SOURCE==='pipetools-iso3d')explicitAnchors.set(sup.supportAnchorId,targetNodeId);
    const preset = mapSupportPreset(sup);
    const r = sup.restraint ?? {};
    const warn=message=>(doc.importWarnings??=[]).push(sup.id+': '+message);
    if(!preset){warn('Unsupported source restraint kind; not applied.');continue;}
    if((preset==='GUIDE'||preset==='STOP')&&!host.axis){warn('Non-Cartesian host axis; directional restraint not applied.');continue;}
    if(preset==='SPRING'&&r.direction&&r.direction!=='Z'){warn('Unsupported spring direction; not applied.');continue;}
    if(preset==='FRICTION_SHOE'&&![r.gap,r.frictionCoefficient,r.normalStiffness].every(Number.isFinite)){warn('Missing friction contact inputs; not applied.');continue;}
    if(r.unilateral&&preset==='VERTICAL')warn('REST is screened as bilateral vertical restraint; lift-off not represented.');
    if(r.additionalRestraints?.length)warn('Additional restraint/gap retained in source, not applied in screening model.');
    if(doc.nodes.find(n=>n.id===targetNodeId)?.meta?.isoSupport){warn('Multiple support records on same editor node; second restraint not applied.');continue;}
    const res = applyNodeSupport(doc, targetNodeId, {
      preset, tangentAxis:host.axis, stiffnessNPerMm: r.stiffness??r.springRateNPerMm,
      gapMm: r.gap, frictionCoefficient: r.frictionCoefficient,
      normalStiffnessNPerMm: r.normalStiffness, supportLabel: sup.componentId,
    });
    if (res.ok) doc = res.doc;
    else (doc.importWarnings??=[]).push(sup.id+': '+res.error+' Source retained; restraint not applied.');
  }
  for (const elb of g.components ?? []) {
    if (String(elb.type ?? '').toUpperCase() !== 'ELBOW' || elb.segmentIds?.length) continue;
    const roleMap = new Map((elb.anchorIds ?? []).map((aid) => [String(anchorById.get(aid)?.role ?? '').toUpperCase(), aid]));
    const cpPt = readPt(anchorById.get(roleMap.get('CP'))?.point, scale);
    const ep1Pt = readPt(anchorById.get(roleMap.get('EP1'))?.point, scale);
    const ep2Pt = readPt(anchorById.get(roleMap.get('EP2'))?.point, scale);
    if (!cpPt || !ep1Pt || !ep2Pt) continue;
    const cpId=roleMap.get('CP'), cpAnchor=anchorById.get(cpId), editorId=elb.rawAttributes?.SOURCE==='pipetools-iso3d'?cpAnchor?.meta?.isoEditorNodeId:null;
    const generatedNode=editorId?coordBuckets.get('editor:'+editorId+':'+ptKey(cpPt)):null;
    const cpNode=generatedNode?doc.nodes.find(n=>n.id===generatedNode.id):doc.nodes.find((n)=>dist3([n.x,n.y,n.z],cpPt)<=1.5);
    const c2e = dist3(cpPt, ep1Pt);
    if (!cpNode || !(c2e > 1)) continue;
    const adj = doc.segments.find((s) => s.startNodeId === cpNode.id || s.endNodeId === cpNode.id);
    const eraw = elb.rawAttributes ?? {};
    const generated = eraw.SOURCE === 'pipetools-iso3d';
    const section = resolveComponentOdWall(elb);
    const missing = eraw['WALL-SPEC-UNAVAILABLE'] === true || (!generated && adj?.meta?.sectionUnavailable === true);
    const odMm = (generated ? section.od : adj?.diameter ?? section.od) ?? null;
    const candidateWall = missing ? null : (generated ? section.wall : adj?.thickness ?? section.wall);
    const wallMm = Number.isFinite(candidateWall) && candidateWall > 0 &&
      Number.isFinite(odMm) && candidateWall < odMm/2 ? candidateWall : null;
    const sourceSection = { odMm, wallMm, schedule: generated ? section.sch : adj?.meta?.schedule ?? section.sch, catalogRowId: eraw['CATALOGUE-RECORD-ID'] ?? null };
    const fit = fitIsoElbowAtNode(doc, cpNode.id, {
      id: elb.id, subtype: 'ELBOW', componentType: 'ELBOW', centerToEndMm: c2e,
    }, { sourceSection });
    if (fit.ok) {
      const arcMeta = computeElbowArcMeta(ep1Pt, cpPt, ep2Pt, c2e);
      doc = {
        ...fit.doc,
        segments: fit.doc.segments.map((s) => (s.id === fit.fittedSegmentId ? { ...s, meta: { ...s.meta, sourceComponentId: elb.id, sourceSegmentId: null, sourceLineRef: elb.pipelineRef, ...arcMeta, ...(eraw['BEND-FACTOR-METHOD'] ? { bendFactorMethod: eraw['BEND-FACTOR-METHOD'] } : {}), ...(eraw['BEND-PRESSURE-CORRECTION'] ? { bendPressureCorrection: eraw['BEND-PRESSURE-CORRECTION'] } : {}) } } : s)),
      };
      if (wallMm == null) (doc.importWarnings ??= []).push(elb.id + ': source elbow wall unknown; geometry retained.');
    } else (doc.importWarnings ??= []).push(elb.id + ': ' + fit.error + ' Source corner retained.');
  }
  doc.history = { past: [], future: [] };
  doc.activeNodeId = doc.nodes.at(-1)?.id ?? doc.nodes[0].id;
  doc.selectedSegmentId = doc.segments[0]?.id ?? null;
  doc.selectedNodeId = null;
  doc.sourceMap = captureIsoSourceMap(g, doc, scale, explicitAnchors);
  return doc;
}
