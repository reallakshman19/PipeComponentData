/** Double-tap tangent-aware support assignment & unilateral contact preset resolver. */

import { pushIsoHistory } from './isoRouteModel.js';

export const SUPPORT_PRESET_TYPES = Object.freeze([
  'FREE', 'ANCHOR', 'VERTICAL', 'GUIDE', 'STOP', 'PIN', 'SPRING', 'FRICTION_SHOE',
]);

const numOrBlank = (v) => {
  if (v === '' || v === null || v === undefined || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
};

/** Determine dominant connected pipe tangent axis at nodeId ('X' | 'Y' | 'Z'). */
export function resolveNodeDominantAxis(doc, nodeId) {
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  const center = byId.get(nodeId);
  if (!center) return 'X';
  let sx = 0, sy = 0, sz = 0;
  for (const s of doc.segments) {
    if (s.startNodeId !== nodeId && s.endNodeId !== nodeId) continue;
    const other = byId.get(s.startNodeId === nodeId ? s.endNodeId : s.startNodeId);
    if (!other) continue;
    sx += Math.abs(other.x - center.x);
    sy += Math.abs(other.y - center.y);
    sz += Math.abs(other.z - center.z);
  }
  if (sx >= sy && sx >= sz) return 'X';
  return sy >= sz ? 'Y' : 'Z';
}

/** Assign Double-Tap Support preset / spring / unilateral friction contact onto nodeId. */
export function applyNodeSupport(doc, nodeId, supportInput = {}) {
  const idx = doc.nodes.findIndex((n) => n.id === nodeId);
  if (idx < 0) return { ok: false, error: `Unknown node ${nodeId}.` };
  const kind = String(supportInput.preset ?? 'FREE').toUpperCase();
  if (!SUPPORT_PRESET_TYPES.includes(kind)) return { ok: false, error: `Unsupported preset ${kind}.` };

  const tangentAxis = ['X','Y','Z'].includes(supportInput.tangentAxis)?supportInput.tangentAxis:resolveNodeDominantAxis(doc, nodeId);
  const base = pushIsoHistory(doc);
  const node = structuredClone(base.nodes[idx]);
  const nextMeta = { ...(node.meta ?? {}) };
  delete nextMeta.restraint;
  delete nextMeta.springs;
  delete nextMeta.contacts;

  let engineRestraint = 'FREE';
  let supportTag = kind;
  if (kind === 'ANCHOR' || kind === 'PIN' || kind === 'VERTICAL') {
    engineRestraint = kind;
  } else if (kind === 'GUIDE' || kind === 'STOP') {
    engineRestraint = `${kind}_${tangentAxis}`;
    supportTag = engineRestraint;
  } else if (kind === 'SPRING') {
    const k = numOrBlank(supportInput.stiffnessNPerMm);
    if (!(k > 0)) return { ok: false, error: 'Spring support requires positive stiffness (N/mm).' };
    nextMeta.springs = { z: k };
    supportTag = `SPRING(${k} N/mm)`;
  } else if (kind === 'FRICTION_SHOE') {
    const mu = numOrBlank(supportInput.frictionCoefficient ?? 0.3);
    const gapMm = numOrBlank(supportInput.gapMm ?? 0);
    const kn = numOrBlank(supportInput.normalStiffnessNPerMm ?? 50000);
    if (!Number.isFinite(mu) || !Number.isFinite(gapMm) || !(mu >= 0) || !(gapMm >= 0) || !(kn > 0)) {
      return { ok: false, error: 'Friction/Gap contact requires mu >= 0, gapMm >= 0, and stiffness > 0.' };
    }
    nextMeta.contacts = [{
      id: `${nodeId}:shoe`,
      nodeId,
      axis: 'z',
      sign: -1,
      gapMm,
      frictionCoefficient: mu,
      normalStiffnessNPerMm: kn,
      ...(Number.isFinite(Number(supportInput.tangentialStiffnessNPerMm)) && Number(supportInput.tangentialStiffnessNPerMm) > 0
        ? { tangentialStiffnessNPerMm: Number(supportInput.tangentialStiffnessNPerMm) }
        : {}),
    }];
    supportTag = `SHOE(μ=${mu}, g=${gapMm})`;
  }

  nextMeta.isoSupport = {
    preset: kind,
    tag: supportTag,
    tangentAxis,
    supportCatalogId: supportInput.supportCatalogId ?? null,
    supportLabel: supportInput.supportLabel ?? null,
  };
  node.restraint = engineRestraint;
  node.meta = nextMeta;

  const nodes = base.nodes.map((n, i) => (i === idx ? node : structuredClone(n)));
  return { ok: true, doc: { ...base, nodes, selectedNodeId: nodeId, activeNodeId: nodeId } };
}
