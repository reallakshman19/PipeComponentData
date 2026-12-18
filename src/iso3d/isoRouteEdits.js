/** Segment splitting, inline fitting/valve splicing, and deletion edits for 3D Iso sketch. */

import { pushIsoHistory } from './isoRouteModel.js';

const cloneData = (v) => structuredClone(v);

/** Split an existing segment at fraction t in (0.02, 0.98), preserving specs/process on both parts. */
export function splitSegmentAtFraction(doc, segmentId, fraction = 0.5, {virtualStation=false}={}) {
  const t = Number(fraction);
  if (!Number.isFinite(t) || t <= 0.02 || t >= 0.98) throw Error('Split fraction must stay within (0.02, 0.98).');
  const idx = doc.segments.findIndex((s) => s.id === segmentId);
  if (idx < 0) throw Error(`Unknown segment: ${segmentId}`);
  const seg = doc.segments[idx];
  const a = doc.nodes.find((n) => n.id === seg.startNodeId);
  const b = doc.nodes.find((n) => n.id === seg.endNodeId);
  if (!a || !b) throw Error('Segment endpoint missing.');

  const base = pushIsoHistory(doc);
  const splitNode = {
    id: `N${doc.nextNodeSeq}`,
    x: Math.round((a.x + (b.x - a.x) * t) * 1000) / 1000,
    y: Math.round((a.y + (b.y - a.y) * t) * 1000) / 1000,
    z: Math.round((a.z + (b.z - a.z) * t) * 1000) / 1000,
    meta: virtualStation ? {isoVirtualStation:{segmentId}} : {},
  };
  const first = { ...cloneData(seg), endNodeId: splitNode.id };
  const second = { ...cloneData(seg), id: `S${doc.nextSegSeq}`, startNodeId: splitNode.id, endNodeId: b.id };
  const segments = base.segments.map((s) => cloneData(s));
  segments.splice(idx, 1, first, second);

  return {
    doc: {
      ...base,
      nextNodeSeq: doc.nextNodeSeq + 1,
      nextSegSeq: doc.nextSegSeq + 1,
      nodes: [...base.nodes.map((n) => cloneData(n)), splitNode],
      segments,
      activeNodeId: splitNode.id,
      selectedNodeId: splitNode.id,
      selectedSegmentId: first.id,
    },
    splitNodeId: splitNode.id,
    createdSegmentId: second.id,
  };
}

/** Convert/insert an inline component along a segment or splice a centered component span. */
export function insertInlineComponent(doc, segmentId, { type = 'VALVE', lengthMm = null, fraction = 0.5 } = {}) {
  const kind = String(type || 'VALVE').toUpperCase();
  const seg = doc.segments.find((s) => s.id === segmentId);
  if (!seg) throw Error(`Unknown segment: ${segmentId}`);
  const a = doc.nodes.find((n) => n.id === seg.startNodeId);
  const b = doc.nodes.find((n) => n.id === seg.endNodeId);
  const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

  if (lengthMm == null || lengthMm >= L * 0.9) {
    const base = pushIsoHistory(doc);
    const segments = base.segments.map((s) => (s.id === segmentId ? { ...cloneData(s), type: kind } : cloneData(s)));
    return { doc: { ...base, segments, selectedSegmentId: segmentId, selectedNodeId: null }, componentSegmentId: segmentId };
  }
  const half = (lengthMm / 2) / L;
  const f1 = Math.max(0.05, Math.min(0.9, fraction - half));
  const step1 = splitSegmentAtFraction(doc, segmentId, f1);
  const f2 = Math.max(0.05, Math.min(0.95, lengthMm / (L * (1 - f1))));
  const step2 = splitSegmentAtFraction(step1.doc, step1.createdSegmentId, f2);
  const segments = step2.doc.segments.map((s) => (s.id === step1.createdSegmentId ? { ...cloneData(s), type: kind } : cloneData(s)));
  const undoDoc = { ...step2.doc, history: pushIsoHistory(doc).history, segments, selectedSegmentId: step1.createdSegmentId };
  return { doc: undoDoc, componentSegmentId: step1.createdSegmentId };
}

/** Delete currently selected segment safely while keeping origin N1 intact. */
export function deleteSelection(doc) {
  if (!doc.selectedSegmentId) return doc;
  const base = pushIsoHistory(doc);
  const segments = base.segments.filter((s) => s.id !== doc.selectedSegmentId);
  const connected = new Set(segments.flatMap((s) => [s.startNodeId, s.endNodeId]));
  const nodes = base.nodes.filter((n) => n.id === 'N1' || connected.has(n.id));
  const active = nodes.some((n) => n.id === doc.activeNodeId) ? doc.activeNodeId : nodes.at(-1)?.id ?? 'N1';
  return { ...base, nodes, segments, activeNodeId: active, selectedSegmentId: null, selectedNodeId: active };
}
