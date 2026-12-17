/** Sticky 1-row Element / Node Stepper Bar for 3D Iso Draw (Seg/Node nav, Tee⇄Weldolet, quick drawers). */

import { toggleBranchFittingKind } from '../../../src/iso3d/isoAutoFitting.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { ensureIsoCatalogForSegment } from './isoCatalogLoader.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Render compact 1-row Segment / Node Stepper Bar with Branch, Tee⇄WOL, Spec, Proc & +Sup buttons. */
export function renderIsoStepperBarHtml(iso, seg) {
  const segs = iso.doc.segments, nodes = iso.doc.nodes;
  if (!segs.length) return '';
  const mode = iso.stepperMode === 'node' ? 'node' : 'seg';
  const curNode = nodes.find((n) => n.id === (iso.doc.selectedNodeId ?? iso.doc.activeNodeId)) ?? nodes[0];
  const deg = curNode ? segs.filter((s) => s.startNodeId === curNode.id || s.endNodeId === curNode.id).length : 0;
  const curSeg = seg ?? segs.at(-1);
  const od = curSeg?.diameter ? `${Math.round(curSeg.diameter)}` : '?';
  const sch = curSeg?.meta?.schedule ? ` Sch${curSeg.meta.schedule}` : '';
  const segLabel = curSeg ? `${curSeg.id} · ${String(curSeg.type ?? '').slice(0, 4)} ${od}${sch}` : 'No Seg';
  const supTag = curNode?.restraint && curNode.restraint !== 'FREE' ? ` · ${curNode.restraint}` : '';
  const jTag = curNode?.meta?.fittingKind === 'OLET' ? ' WOL' : deg >= 3 ? ' TEE' : '';
  const nodeLabel = curNode ? `${curNode.id}${jTag}${supTag}` : 'N1';

  return `<div class="iso-stepper-bar" data-iso-stepper-bar>
    <div class="iso-stepper-nav">
      <button type="button" class="iso-mini-btn" data-iso-step-mode title="Switch Segment / Node stepper">${mode === 'node' ? 'Node' : 'Seg'}</button>
      <button type="button" class="iso-mini-btn" data-iso-step-dir="-1" aria-label="Previous item">◀</button>
      <span class="iso-stepper-pill">${esc(mode === 'node' ? nodeLabel : segLabel)}</span>
      <button type="button" class="iso-mini-btn" data-iso-step-dir="1" aria-label="Next item">▶</button>
    </div>
    <div class="iso-stepper-actions">
      ${mode === 'node' && curNode ? `<button type="button" class="iso-mini-btn ${iso.doc.activeNodeId === curNode.id ? 'is-on' : ''}" data-iso-branch-node="${esc(curNode.id)}">${iso.doc.activeNodeId === curNode.id ? 'Active*' : 'Branch Here'}</button>${deg === 3 ? `<button type="button" class="iso-mini-btn" data-iso-toggle-branch="${esc(curNode.id)}" ${iso.editMode === true ? '' : 'disabled'} title="Switch between Welding Tee and Weldolet">Tee⇄WOL</button>` : ''}`
        : curSeg ? `<button type="button" class="iso-mini-btn" data-iso-branch-node="${esc(curSeg.endNodeId)}" title="Continue or branch from ${esc(curSeg.endNodeId)}">↳ ${esc(curSeg.endNodeId)}</button>
        <button type="button" class="iso-mini-btn ${iso.activeDrawer === 'spec' ? 'is-on' : ''}" data-iso-quick-open="spec">Spec</button>
        <button type="button" class="iso-mini-btn ${iso.activeDrawer === 'process' ? 'is-on' : ''}" data-iso-quick-open="process">Proc</button>` : ''}
      <button type="button" class="iso-mini-btn ${iso.activeDrawer === 'support' ? 'is-on' : ''}" data-iso-quick-open="support">+Sup</button>
    </div>
  </div>`;
}

export function bindIsoStepperBar(host, state, onMutateDoc, rerender) {
  host.querySelector('[data-iso-step-mode]')?.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, stepperMode: state.iso3d.stepperMode === 'node' ? 'seg' : 'node' };
    rerender();
  });
  host.querySelectorAll('[data-iso-step-dir]').forEach((b) => b.addEventListener('click', () => {
    const dir = Number(b.dataset.isoStepDir), iso = state.iso3d, doc = iso.doc;
    if (iso.stepperMode === 'node' && doc.nodes.length) {
      const idx = Math.max(0, doc.nodes.findIndex((n) => n.id === (doc.selectedNodeId ?? doc.activeNodeId)));
      const next = doc.nodes[(idx + dir + doc.nodes.length) % doc.nodes.length];
      state.iso3d = { ...iso, doc: { ...doc, selectedNodeId: next.id, activeNodeId: next.id }, supportTargetNodeId: next.id };
    } else if (doc.segments.length) {
      const idx = Math.max(0, doc.segments.findIndex((s) => s.id === (doc.selectedSegmentId ?? doc.segments.at(-1).id)));
      const next = doc.segments[(idx + dir + doc.segments.length) % doc.segments.length];
      state.iso3d = { ...iso, doc: { ...doc, selectedSegmentId: next.id, selectedNodeId: null }, processTargetSegId: next.id };
      if (iso.activeDrawer === 'spec') void ensureIsoCatalogForSegment(state, next.type, rerender);
    }
    rerender();
  }));
  host.querySelectorAll('[data-iso-branch-node]').forEach((b) => b.addEventListener('click', () => {
    const nid = b.dataset.isoBranchNode;
    state.iso3d = { ...state.iso3d, doc: { ...state.iso3d.doc, activeNodeId: nid, selectedNodeId: nid }, supportTargetNodeId: nid, infoBanner: `Active branch point: ${nid}` };
    rerender();
  }));
  host.querySelectorAll('[data-iso-toggle-branch]').forEach((b) => b.addEventListener('click', () => {
    const g = assertIsoEditMode(state.iso3d, 'toggle Tee/Weldolet');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; rerender(); return; }
    const nid = b.dataset.isoToggleBranch;
    const res = toggleBranchFittingKind(state.iso3d.doc, nid, state.iso3d.catalog?.pipeRows ?? []);
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.reason }; rerender(); return; }
    onMutateDoc(res.doc, `${nid}: switched junction to ${res.branchKind}`);
  }));
  host.querySelectorAll('[data-iso-quick-open]').forEach((b) => b.addEventListener('click', () => {
    const target = b.dataset.isoQuickOpen;
    const curSeg = state.iso3d.doc.segments.find((s) => s.id === state.iso3d.doc.selectedSegmentId) ?? state.iso3d.doc.segments.at(-1);
    const nid = state.iso3d.doc.selectedNodeId ?? state.iso3d.doc.activeNodeId ?? curSeg?.endNodeId;
    state.iso3d = { ...state.iso3d, activeDrawer: target, lastDrawerTab: target, drawExpanded: false, processTargetSegId: curSeg?.id ?? state.iso3d.processTargetSegId, supportTargetNodeId: nid };
    if (target === 'spec') void ensureIsoCatalogForSegment(state, curSeg?.type ?? state.iso3d.drawType, rerender);
    rerender();
  }));
}
