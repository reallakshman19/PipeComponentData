/** Writer emitting exact WT01_C2 piping-adapter/v1 (CEG, MM/C/kPa) UXML from 3D Iso docs. */
import { resolveSupportSpec, supportGapAttributes } from './isoSupportExchange.js';
import { writeIsoAxes } from './isoUxmlAxes.js';
import { generatedSupportHost } from './isoGeneratedSupportHost.js';
import { assertIsoSourceCanRegenerate, reconcileIsoSource } from './isoSourceMap.js';
import { BORE_TO_STD_SECTION } from './isoUxmlAttrHelper.js';
import { isoLineNo, isoPieceRating } from './isoDesignations.js';
import { ISO_ELBOW_REPAIR_ATTRIBUTE, ISO_ELBOW_REPAIR_TOLERANCE_MM } from './isoSourceElbowRepair.js';
const rnd = (v, d = 4) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const toC = (f) => (Number.isFinite(Number(f)) ? rnd(((Number(f) - 32) * 5) / 9) : null);
const toKPa = (m) => (Number.isFinite(Number(m)) ? rnd(Number(m) * 1000) : null);
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (v) => { const L = Math.hypot(...v) || 1; return [v[0] / L, v[1] / L, v[2] / L]; };
const ptObj = ({ x, y, z }) => ({ x:Number(x), y:Number(y), z:Number(z) });
const nodeMeta = node => ({ isoEditorNodeId:node.id, ...(node.meta?.nodeName ? {nodeName:node.meta.nodeName} : {}) });

const SEG_KIND = Object.freeze({
  PIPE: ['PIPE_AXIS', 'PIPE_END_1', 'PIPE_END_2'],
  VALVE: ['VALVE_AXIS', 'VALVE_END_1', 'VALVE_END_2'],
  FLANGE: ['FLANGE_AXIS', 'FLANGE_END_1', 'FLANGE_END_2'],
  GASKET: ['GASKET_AXIS', 'GASKET_END_1', 'GASKET_END_2'],
  REDUCER: ['REDUCER_AXIS', 'REDUCER_END_1', 'REDUCER_END_2'],
  OLET: ['OLET_BRANCH', 'OLET_HEADER_TAP', 'OLET_BRANCH_OUT'],
  TEE: ['TEE_MAIN_RUN', 'TEE_RUN_IN', 'TEE_RUN_OUT'],
});

function inferBore(odMm) {
  if (!(odMm > 0)) return 200;
  let best = 200, diff = Infinity;
  for (const [b, [od]] of Object.entries(BORE_TO_STD_SECTION)) {
    const d = Math.abs(od - odMm);
    if (d < diff) { diff = d; best = Number(b); }
  }
  return diff < 6 ? best : Math.round(odMm * 0.9);
}

function buildAttrs(seg, bore, lineRef) {
  const m = seg.meta ?? {};
  const od = Number(seg.diameter ?? m.od_mm ?? 0) || null;
  const wall = Number(seg.thickness ?? m.wall_mm ?? 0) || null;
  const mat = seg.material || 'Carbon Steel';
  const raw = {
    SIZE: String(bore),
    ...(m.sectionUnavailable ? {'WALL-SPEC-UNAVAILABLE': true} : {}),
    ...(m.schedule ? { SCHEDULE: String(m.schedule) } : {}),
    ...(isoPieceRating(seg) ? { RATING: String(isoPieceRating(seg)) } : {}),
    ...(m.lineNo ? { 'PIPETOOLS-LINE-NO': m.lineNo } : {}),
    MATERIAL: m.materialBasis==='user' ? mat : m.rawMaterial ?? (/stainless/i.test(mat) ? 'SS304' : 'A106-B'),
    ...(m.materialBasis==='user' ? { 'PIPETOOLS-MATERIAL-NAME':mat } : {}),
    ...(m.tOperate != null ? { 'TEMPERATURE-1': toC(m.tOperate) } : {}),
    ...(m.tInstall != null ? { 'INSTALLATION-TEMPERATURE': toC(m.tInstall) } : {}),
    ...(m.internalMPa != null ? { 'PRESSURE-1': toKPa(m.internalMPa) } : {}),
    ...(m.externalMPa != null ? { 'EXTERNAL-PRESSURE': toKPa(m.externalMPa) } : {}),
    ...(m.allowableMPa != null ? { 'ALLOWABLE-STRESS': toKPa(m.allowableMPa) } : {}),
    ...(m.source?{'PRESSURE-DESIGN-SOURCE':m.source}:{}),
    ...(m.axialBasis ? { 'PRESSURE-AXIAL-BASIS': String(m.axialBasis) } : {}),
    ...(m.corrosionMm != null ? { 'CORROSION-ALLOWANCE': m.corrosionMm } : {}),
    ...(m.millTolerance != null ? { 'MILL-TOLERANCE': m.millTolerance } : {}),
    ...(m.qualityFactor != null ? { 'QUALITY-FACTOR': m.qualityFactor } : {}),
    ...(m.weldStrengthFactor != null ? { 'WELD-STRENGTH-FACTOR': m.weldStrengthFactor } : {}),
    ...(m.coefficientY != null ? { 'COEFFICIENT-Y': m.coefficientY } : {}),
    ...(m.insulationMm != null ? { 'INSULATION-THICKNESS': m.insulationMm } : {}),
    ...(m.insulationDensityKgM3 != null ? { 'INSULATION-DENSITY-KG-M3': m.insulationDensityKgM3 } : {}),
    ...(m.fluidDensityKgM3 != null ? { 'FLUID-DENSITY-KG-M3': m.fluidDensityKgM3 } : {}),
    ...(m.densityKgM3 != null ? { 'MATERIAL-DENSITY-KG-M3': m.densityKgM3 } : {}),
    ...(m.massKgPerM != null ? { catalogueWeightKgPerM: m.massKgPerM } : {}),
    ...(m.catalogRowId ? { 'CATALOGUE-RECORD-ID': String(m.catalogRowId) } : {}),
    ...(seg.type==='REDUCER' && m.eccentricFlatSide ? { 'PIPETOOLS-ECCENTRIC-FLAT':m.eccentricFlatSide } : {}),
    ...(Number.isFinite(m.massKg ?? m.weightKg) ? { 'PIPETOOLS-COMPONENT-MASS-KG':m.massKg ?? m.weightKg } : {}),
    ...(m.massSource==='manual' ? { 'PIPETOOLS-MANUAL-MASS':'true' } : {}),
    ...(Number.isFinite(m.faceToFaceMm) ? { 'PIPETOOLS-INSTALLED-LENGTH-MM':m.faceToFaceMm } : {}),
    ...(m.installedLengthSource==='manual' ? { 'PIPETOOLS-MANUAL-LENGTH':'true' } : {}),
    ...(m.sectionBasis ? { 'PIPETOOLS-SECTION-BASIS': m.sectionBasis } : {}),
    ...(m.materialBasis ? { 'PIPETOOLS-MATERIAL-BASIS': m.materialBasis } : {}),
    ...(m.allowableBasis ? { 'PIPETOOLS-ALLOWABLE-BASIS': m.allowableBasis } : {}),
    ...(m.service ? { SERVICE: String(m.service) } : {}),
    ...(m.rigid === true ? { RIGID: true } : {}),
    ...(seg.type==='RIGID' && m.customRigidName ? { 'PIPETOOLS-CUSTOM-RIGID-NAME':m.customRigidName } : {}),
    'PIPELINE-REFERENCE': lineRef,
    SOURCE: 'pipetools-iso3d',
  };
  return {
    raw,
    norm: { type: seg.type, subtype: String(m.subtype ?? ''), nps: String(bore), dn: '', schedule: String(m.schedule ?? ''), classRating: String(isoPieceRating(seg)), facing: '', endType: '', supportKind: '' },
    derived: {
      bore, outletBore: m.outletOdMm ? inferBore(m.outletOdMm) : null, branchBore: null, sourceAnchorRolesExplicit: true,
      engineeringGeometry: { ...(od ? { odMm: od } : {}), ...(wall ? { wallThicknessMm: wall } : {}), ...(m.outletOdMm ? { reducerSmallOdMm: m.outletOdMm } : {}), ...(m.outletWallMm ? { reducerSmallWallThicknessMm: m.outletWallMm } : {}) },
      engineeringAttributes: { ...raw },
      dimensions: { ...(od ? { odMm: od } : {}), ...(wall ? { wallMm: wall, wallThicknessMm: wall } : {}), ...(od && wall ? { boreMm: rnd(od - 2 * wall, 2) } : {}), ...(m.densityKgM3 ? { materialDensityKgM3: m.densityKgM3 } : {}) },
    },
  };
}

/** Convert 3D Iso sketch doc into canonical WT01_C2 piping-adapter/v1 AdapterGraph. */
export function isoDocToPipingAdapterGraph(doc, { now = new Date().toISOString() } = {}) {
  return writeIsoAxes(buildAdapterGraph(doc, now), doc?.sourceMap?.graph);
}

function buildAdapterGraph(doc, now) {
  if (!doc || !Array.isArray(doc.nodes) || !Array.isArray(doc.segments) || !doc.nodes.length) {
    throw Error('Valid 3D Iso document with nodes & segments is required for piping-adapter export.');
  }
  const nMap = new Map(doc.nodes.map((n) => [n.id, n]));
  for (const n of doc.nodes) {
    if (![n.x, n.y, n.z].every((c) => Number.isFinite(Number(c)))) throw Error(`Invalid coordinate on node ${n.id}.`);
  }
  const source = reconcileIsoSource(doc, draft => buildAdapterGraph(draft, now));
  if (source?.graph) return source.graph;
  assertIsoSourceCanRegenerate(doc,source);
  const defaultLineRef = doc.segments.find((s) => s.meta?.sourceRackLineId)?.meta.sourceRackLineId || 'ISO3D-LINE';
  const workSegs = structuredClone(doc.segments);
  const workNodes = new Map(doc.nodes.map((n) => [n.id, { ...n }]));
  const previews = [];

  for (const s of [...workSegs]) {
    if (s.type !== 'ELBOW') continue;
    const ep1 = workNodes.get(s.startNodeId), ep2 = workNodes.get(s.endNodeId);
    const sIn = workSegs.find((x) => x.id !== s.id && x.type === 'PIPE' && (x.startNodeId === s.startNodeId || x.endNodeId === s.startNodeId));
    const sOut = workSegs.find((x) => x.id !== s.id && x.type === 'PIPE' && (x.startNodeId === s.endNodeId || x.endNodeId === s.endNodeId));
    if (!ep1 || !ep2 || !sIn || !sOut || resolveSupportSpec(ep1) || resolveSupportSpec(ep2)) continue;
    const a = workNodes.get(sIn.startNodeId === ep1.id ? sIn.endNodeId : sIn.startNodeId);
    const b = workNodes.get(sOut.startNodeId === ep2.id ? sOut.endNodeId : sOut.startNodeId);
    if (!a || !b) continue;
    const uIn = norm(sub(ep1, a)), uOut = norm(sub(b, ep2)), v = sub(ep2, ep1);
    const dp = dot(uIn, uOut), den = 1 - dp * dp;
    if (Math.abs(dp) > 0.9 || den < 1e-4) continue;
    const t1 = (dot(v, uIn) - dot(v, uOut) * dp) / den;
    const t2 = (dot(v, uOut) - dot(v, uIn) * dp) / den;
    if (!(t1 > 1 && t2 > 1 && Math.abs(t1 - t2) <= Math.max(5, 0.05 * t1))) continue;
    const cpId = `CP_${s.id}`;
    workNodes.set(cpId, { id: cpId, x: ep1.x + uIn[0] * t1, y: ep1.y + uIn[1] * t1, z: ep1.z + uIn[2] * t1, meta: {} });
    if (sIn.startNodeId === ep1.id) sIn.startNodeId = cpId; else sIn.endNodeId = cpId;
    if (sOut.startNodeId === ep2.id) sOut.startNodeId = cpId; else sOut.endNodeId = cpId;
    previews.push({ seg: s, ep1, cp: workNodes.get(cpId), ep2 });
    workSegs.splice(workSegs.indexOf(s), 1);
  }

  const components = [], anchors = [], ports = [], segments = [], supports = [];

  workSegs.forEach((s) => {
    const lineRef = isoLineNo(s) || defaultLineRef;
    const cid = String(s.id), bore = inferBore(s.diameter ?? nMap.get(s.startNodeId)?.diameter);
    const a1 = `${cid}:a1`, a2 = `${cid}:a2`, [segType, r1, r2] = SEG_KIND[s.type] ?? SEG_KIND.PIPE;
    const { raw, norm: nm, derived } = buildAttrs(s, bore, lineRef);
    const nA = workNodes.get(s.startNodeId), nB = workNodes.get(s.endNodeId);
    anchors.push(
      { id: a1, componentId: cid, role: 'EP1', point: ptObj(nA), meta:nodeMeta(nA), sourceField: 'EP1', confidence: 'EXACT_SOURCE', derivationMethod: 'CEG_ANCHOR', diagnostics: [] },
      { id: a2, componentId: cid, role: 'EP2', point: ptObj(nB), meta:nodeMeta(nB), sourceField: 'EP2', confidence: 'EXACT_SOURCE', derivationMethod: 'CEG_ANCHOR', diagnostics: [] },
    );
    ports.push(
      { id: `${cid}:${r1}`, componentId: cid, anchorId: a1, role: r1, bore, connectsTo: 'ENDPOINT', maxDegree: 1, diagnostics: [] },
      { id: `${cid}:${r2}`, componentId: cid, anchorId: a2, role: r2, bore, connectsTo: 'ENDPOINT', maxDegree: 1, diagnostics: [] },
    );
    segments.push({ id: `${cid}:SEG`, componentId: cid, type: segType, startAnchorId: a1, endAnchorId: a2, supportAnchorId: '', bore, length: Math.hypot(nB.x-nA.x,nB.y-nA.y,nB.z-nA.z), lengthUnit: 'MM', diagnostics: [] });
    components.push({ id: cid, sourceRefs: [{ format: 'CEG', componentId: cid }], type: s.type, normalizedType: s.type, pipelineRef: lineRef, lineKey: '', refNo: '', seqNo: '', name: cid, bore, branchBore: null, boreUnit: 'MM', sizeRaw: String(bore), skey: '', ca: {}, rawAttributes: raw, normalized: nm, derived, anchorIds: [a1, a2], portIds: [`${cid}:${r1}`, `${cid}:${r2}`], segmentIds: [`${cid}:SEG`], supportId: '', confidence: 'EXACT_SOURCE', diagnostics: [] });

  });

  previews.forEach(({ seg, ep1, cp, ep2 }) => {
    const lineRef = isoLineNo(seg) || defaultLineRef;
    const cid = `ELB_${seg.id}`, bore = inferBore(seg.diameter);
    const { raw, norm: nm, derived } = buildAttrs(seg, bore, lineRef);
    const a1 = `${cid}:a1`, ac = `${cid}:a2`, a2 = `${cid}:a3`;
    anchors.push(
      { id: a1, componentId: cid, role: 'EP1', point: ptObj(ep1), meta:nodeMeta(ep1), sourceField: 'EP1', confidence: 'EXACT_SOURCE', derivationMethod: 'CEG_ANCHOR', diagnostics: [] },
      { id: ac, componentId: cid, role: 'CP', point: ptObj(cp), meta:nodeMeta(cp), sourceField: 'CP', confidence: 'EXACT_SOURCE', derivationMethod: 'CEG_ANCHOR', diagnostics: [] },
      { id: a2, componentId: cid, role: 'EP2', point: ptObj(ep2), meta:nodeMeta(ep2), sourceField: 'EP2', confidence: 'EXACT_SOURCE', derivationMethod: 'CEG_ANCHOR', diagnostics: [] },
    );
    raw['BEND-RADIUS-MM'] = String(Math.round(seg.meta?.bendRadiusMm ?? 250));
    if (seg.meta?.bulkTopologyRatio) Object.assign(raw,{[ISO_ELBOW_REPAIR_ATTRIBUTE]:ISO_ELBOW_REPAIR_TOLERANCE_MM,
      'PIPETOOLS-BULK-ELBOW-RATIO':seg.meta.bulkTopologyRatio});
    if (seg.meta?.bendFactorMethod) raw['BEND-FACTOR-METHOD'] = String(seg.meta.bendFactorMethod);
    if (seg.meta?.bendPressureCorrection) raw['BEND-PRESSURE-CORRECTION'] = String(seg.meta.bendPressureCorrection);
    components.push({ id: cid, sourceRefs: [{ format: 'CEG', componentId: cid }], type: 'ELBOW', normalizedType: 'ELBOW', pipelineRef: lineRef, lineKey: '', refNo: '', seqNo: '', name: cid, bore, branchBore: null, boreUnit: 'MM', sizeRaw: String(bore), skey: '', ca: {}, rawAttributes: raw, normalized: nm, derived: { ...derived, engineeringGeometryStatus: 'VISUAL_CORNER_ONLY' }, anchorIds: [a1, ac, a2], portIds: [], segmentIds: [], supportId: '', confidence: 'EXACT_SOURCE', diagnostics: [{ severity: 'WARNING', code: 'ENGINEERING_PREVIEW_BEND', message: 'Preview bend corner' }] });
  });

  for (const n of doc.nodes) {
    const sup = resolveSupportSpec(n);
    if (!sup) continue;
    const association=generatedSupportHost(n,workSegs,workNodes), host=association?.segment;
    const lineRef = host && isoLineNo(host) || defaultLineRef;
    const [kind, rest] = sup, cid = `SUP_${n.id}`, aid = `${cid}:a1`;
    anchors.push({ id: aid, componentId: cid, role: 'SUPPORT_POINT', point: ptObj(n), sourceField: 'SUPPORT_POINT', confidence: 'EXACT_SOURCE', derivationMethod: 'CEG_ANCHOR', diagnostics: [] });
    ports.push({ id: `${cid}:SUPPORT_POINT`, componentId: cid, anchorId: aid, role: 'SUPPORT_POINT', bore: 200, connectsTo: 'ENDPOINT', maxDegree: 1, diagnostics: [] });
    segments.push({ id: `${cid}:SEG`, componentId: cid, type: 'SUPPORT_ASSOCIATION', startAnchorId: aid, endAnchorId: '', supportAnchorId: '', bore: 200, length: null, lengthUnit: 'MM', diagnostics: [] });
    components.push({ id: cid, sourceRefs: [{ format: 'CEG', componentId: cid }], type: 'SUPPORT', normalizedType: 'SUPPORT', pipelineRef: lineRef, lineKey: '', refNo: '', seqNo: '', name: n.meta?.isoSupport?.supportLabel || cid, bore: 200, branchBore: null, boreUnit: 'MM', sizeRaw: '200', skey: '', ca: {}, rawAttributes: { 'SUPPORT-KIND': kind, 'PIPELINE-REFERENCE': lineRef, ...supportGapAttributes(n), ...(kind === 'REST' || n.meta?.isoSupport?.preset === 'GUIDE_STOP' ? { 'PIPETOOLS-SUPPORT-PRESET': n.meta?.isoSupport?.preset ?? 'VERTICAL' } : {}) }, normalized: { type: 'SUPPORT', subtype: kind, nps: '', dn: '', schedule: '', classRating: '', facing: '', endType: '', supportKind: kind }, derived: { bore: 200, outletBore: null, branchBore: null, sourceAnchorRolesExplicit: true }, anchorIds: [aid], portIds: [`${cid}:SUPPORT_POINT`], segmentIds: [`${cid}:SEG`], supportId: `${cid}:SUPPORT`, confidence: 'EXACT_SOURCE', diagnostics: [] });
    supports.push({ id: `${cid}:SUPPORT`, componentId: cid, supportAnchorId: aid, supportKind: kind, hostCandidates: association?[association.candidate]:[], restraint: rest, diagnostics: association?[]:[{severity:'WARNING',code:'UNRESOLVED_SUPPORT_HOST',message:'No compatible incident member for editor restraint.'}] });
  }

  return {
    schemaVersion: 'uxml-topology-v1', profile: 'UXML-TOPOLOGY-FULL',
    header: { projectId: '', modelId: '', createdBy: 'piping-adapter', createdAt: now, purpose: 'cross-repo-piping-exchange', notes: '' },
    units: { coordinates: 'MM', bore: 'MM', length: 'MM', weight: 'KG', pressure: 'kPa', temperature: 'C', rotation: 'DEGREES' },
    adapter: { schema: 'piping-adapter/v1', importSessionId: '', idNamespace: 'CEG', datasetVersions: {} },
    sources: [], mappings: [], pipelines: [], components, anchors, ports, segments, supports,
    topologyHints: [], rayEvidence: [], lossContract: source?.lossIds?.length ? [{ severity: 'WARNING', code: 'SOURCE_RECONSTRUCTION_LIMITED', message: 'Edited source records require regenerated physical identities; original mapping not fully preserved.', affectedIds: source.lossIds }] : [], diagnostics: [],
  };
}
