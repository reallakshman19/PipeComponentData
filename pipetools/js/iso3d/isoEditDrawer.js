/** Edit, Resize, 5-Leg Expansion Reroute, Node Move & Topology Diagnostics drawer for 3D Iso Draw. */

import { isRigidIsoSegment, resizeIsoSegment, moveIsoNodeRigid, previewOffsetReroute, commitOffsetReroute } from '../../../src/iso3d/isoGeometryActions.js';
import { validateIsoTopology, autoConnectIsoNodes, classifyTeeMainBranch } from '../../../src/iso3d/isoTopology.js';
import { fitIsoElbowAtNode, fitIsoTeeAtNode, fitIsoTerminalAtNode } from '../../../src/iso3d/isoFittingFitters.js';
import { toggleBranchFittingKind } from '../../../src/iso3d/isoAutoFitting.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { renderIsoCanvasSvg } from './isoCanvasRenderer.js';
import { reportResizeResult,previewRangeInput } from './isoRangeEditHelper.js';
import { ensureIsoCatalogForSegment } from './isoCatalogLoader.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function segLengthMm(doc, seg) {
  if (!seg) return 0;
  const a = doc.nodes.find((n) => n.id === seg.startNodeId);
  const b = doc.nodes.find((n) => n.id === seg.endNodeId);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) : 0;
}

const editTargetSeg = (doc) => doc.selectedNodeId ? null : doc.segments.find((s) => s.id === doc.selectedSegmentId);

export function renderIsoEditDrawerHtml(iso) {
  const doc = iso.doc;
  const seg = editTargetSeg(doc);
  const node = doc.nodes.find((n) => n.id === (doc.selectedNodeId ?? doc.activeNodeId)) ?? doc.nodes[0];
  const topo = validateIsoTopology(doc);
  const pipeLen = Math.round(segLengthMm(doc, seg) * 10) / 10;
  const canEditPipe = Boolean(seg && !isRigidIsoSegment(seg));
  const deg = node ? doc.segments.filter((s) => s.startNodeId === node.id || s.endNodeId === node.id).length : 0;
  const teeCls = deg === 3 ? classifyTeeMainBranch(doc, node.id) : null;
  const prev = iso.reroutePreview;
  const defOff = prev?.segmentId === seg?.id ? prev.offsetMm : 800;
  const defLead = prev?.segmentId === seg?.id ? prev.leadMm : Math.max(100, Math.round(pipeLen * 0.2));
  const defTail = prev?.segmentId === seg?.id ? prev.tailMm : Math.max(100, Math.round(pipeLen * 0.2));
  const editOn = iso.editMode === true;
  const dis = editOn ? '' : 'disabled';

  return `<div class="iso-sheet" data-iso-edit-drawer>
    <div class="iso-drawer-head">
      <div><strong>Geometry &amp; Topology</strong>
        <span class="iso-pill ${topo.ok && topo.summary.groupCount <= 1 ? 'is-ok' : 'is-err'}">${topo.summary.groupCount} run${topo.summary.groupCount === 1 ? '' : 's'} · ${topo.issues.length} note${topo.issues.length === 1 ? '' : 's'}</span>
      </div>
      <button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button>
    </div>
    ${!editOn ? `<div class="iso-warn-box"><span>🔒 View Mode: edit actions locked.</span> <button type="button" class="iso-mini-btn" data-iso-toggle-edit-mode>Enable Edit</button></div>` : ''}

    ${canEditPipe ? `<div class="iso-edit-sec">
      <div class="iso-edit-title">Pipe Resize · ${esc(seg.id)} (${pipeLen} mm)</div>
      <div class="iso-form-grid">
        <label>Length (mm)<input type="number" step="any" min="0" data-iso-resize-len value="${segLengthMm(doc,seg)}"></label>
        <label>Anchor End<select data-iso-resize-fixed><option value="start" ${iso.resizeFixedEnd!=='end'?'selected':''}>${esc(seg.startNodeId)} fixed</option><option value="end" ${iso.resizeFixedEnd==='end'?'selected':''}>${esc(seg.endNodeId)} fixed</option></select></label>
      </div>
      <button type="button" class="iso-mini-btn" data-iso-apply-resize ${dis}>Resize Pipe</button>
    </div>

    <div class="iso-edit-sec">
      <div class="iso-edit-title">5-Leg Expansion Jog / Reroute</div>
      <div class="iso-form-grid">
        <label>Axis<select data-iso-jog-axis>${['Z', 'X', 'Y'].map((a) => `<option value="${a}" ${(prev?.axis ?? 'Z') === a ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        <label>Offset (mm)<input type="number" step="50" data-iso-jog-off value="${defOff}"></label>
        <label>Lead (mm)<input type="number" step="50" min="1" data-iso-jog-lead value="${defLead}"></label>
        <label>Tail (mm)<input type="number" step="50" min="1" data-iso-jog-tail value="${defTail}"></label>
      </div>
      <div class="iso-head-actions">
        <button type="button" class="iso-mini-btn" data-iso-preview-jog ${dis}>Preview Jog</button>
        <button type="button" class="iso-apply-btn" data-iso-commit-jog ${dis}>Apply 5-Leg Jog</button>
      </div>
      ${prev?.ok ? `<div class="iso-pill is-ok">Preview: ${prev.originalLengthMm} → ${prev.newLengthMm} mm (4 elbows)</div>` : ''}
    </div>` : `<div class="iso-drawer-empty">Select a flexible PIPE span to resize or add a 5-leg expansion loop.</div>`}

    ${node ? `<div class="iso-edit-sec">
      <div class="iso-edit-title">Node ${esc(node.id)} · deg ${deg}${teeCls?.ok ? ' (Tee main+branch)' : ''}</div>
      <div class="iso-form-grid">
        <label>X (mm)<input type="number" step="10" data-iso-node-x value="${node.x}"></label>
        <label>Y (mm)<input type="number" step="10" data-iso-node-y value="${node.y}"></label>
        <label>Z (mm)<input type="number" step="10" data-iso-node-z value="${node.z}"></label>
      </div>
      <div class="iso-head-actions">
        <button type="button" class="iso-mini-btn" data-iso-move-node ${dis}>Move Rigid</button>
        ${deg >= 1 && deg <= 3 ? `<button type="button" class="iso-mini-btn" data-iso-carve-fitting="${deg === 1 ? 'CAP' : deg === 2 ? 'ELBOW' : 'TEE'}" ${dis}>${deg === 1 ? 'Carve Cap' : deg === 2 ? 'Carve Elbow C2E' : 'Carve Tee C2E'}</button>` : ''}
        ${deg === 3 ? `<button type="button" class="iso-mini-btn" data-iso-toggle-branch="${esc(node.id)}" ${dis}>Tee⇄Weldolet</button>` : ''}
      </div>
    </div>` : ''}

    <div class="iso-edit-sec">
      <div class="iso-drawer-head">
        <strong>Topology Audit</strong>
        <button type="button" class="iso-mini-btn" data-iso-auto-connect ${dis}>Auto-Connect 1 mm</button>
      </div>
      ${topo.issues.length ? `<div class="iso-warn-box">${topo.issues.map((i) => `<div>• [${esc(i.code)}] ${esc(i.message)}</div>`).join('')}</div>` : `<div class="iso-pill is-ok">Clean connected topology (0 issues)</div>`}
    </div>
  </div>`;
}

export function bindIsoEditDrawer(host, state, onMutateDoc, rerender) {
  const root = host.querySelector('[data-iso-edit-drawer]');
  if (!root) return;
  const reqEdit = (label) => {
    const g = assertIsoEditMode(state.iso3d, label);
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; rerender(); return false; }
    return true;
  };
  const doc = state.iso3d.doc;
  const seg = editTargetSeg(doc);
  const node = doc.nodes.find((n) => n.id === (doc.selectedNodeId ?? doc.activeNodeId)) ?? doc.nodes[0];

  root.querySelector('[data-iso-resize-fixed]')?.addEventListener('change',e=>{state.iso3d={...state.iso3d,resizeFixedEnd:e.target.value};state.iso3d.dragPreview=previewRangeInput(state.iso3d);const btn=host.querySelector('[data-iso-resize-anchor]');if(btn)btn.textContent='⚓ '+(e.target.value==='end'?seg.endNodeId:seg.startNodeId)+' fixed ⇄';const canvas=host.querySelector('#iso3d-canvas-host');if(canvas)canvas._isoProj=renderIsoCanvasSvg(canvas,state.iso3d);});
  root.querySelector('[data-iso-apply-resize]')?.addEventListener('click', () => {
    if (!reqEdit('resize pipe')) return;
    const lengthMm = root.querySelector('[data-iso-resize-len]')?.value;
    const fixedEnd = root.querySelector('[data-iso-resize-fixed]')?.value;
    const res = resizeIsoSegment(state.iso3d.doc, seg?.id, { lengthMm, fixedEnd });
    reportResizeResult(state,res,seg?.id,onMutateDoc,rerender);
  });

  const buildPreview = () => previewOffsetReroute(state.iso3d.doc, {
    segmentId: seg?.id,
    axis: root.querySelector('[data-iso-jog-axis]')?.value,
    offsetMm: root.querySelector('[data-iso-jog-off]')?.value,
    leadMm: root.querySelector('[data-iso-jog-lead]')?.value,
    tailMm: root.querySelector('[data-iso-jog-tail]')?.value,
  });

  root.querySelector('[data-iso-preview-jog]')?.addEventListener('click', () => {
    if (!reqEdit('preview jog')) return;
    const prev = buildPreview();
    if (!prev.ok) { state.iso3d = { ...state.iso3d, reroutePreview: null, errorBanner: prev.error }; rerender(); return; }
    state.iso3d = { ...state.iso3d, reroutePreview: prev, errorBanner: null, infoBanner: `Jog preview ready (${prev.newLengthMm} mm)` };
    rerender();
  });

  root.querySelector('[data-iso-commit-jog]')?.addEventListener('click', () => {
    if (!reqEdit('apply 5-leg jog')) return;
    const prev = state.iso3d.reroutePreview?.segmentId === seg?.id ? state.iso3d.reroutePreview : buildPreview();
    const res = commitOffsetReroute(state.iso3d.doc, prev);
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
    state.iso3d.reroutePreview = null;
    onMutateDoc(res.doc, `Applied 5-leg expansion jog (${res.createdSegmentIds.join(', ')})`);
  });

  root.querySelector('[data-iso-move-node]')?.addEventListener('click', () => {
    if (!reqEdit('move node')) return;
    const x = Number(root.querySelector('[data-iso-node-x]')?.value);
    const y = Number(root.querySelector('[data-iso-node-y]')?.value);
    const z = Number(root.querySelector('[data-iso-node-z]')?.value);
    const res = moveIsoNodeRigid(state.iso3d.doc, node?.id, [x, y, z], { preserveRigid: true });
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
    onMutateDoc(res.doc, `Moved ${node.id} rigidly (${res.movedCount} node(s))`);
  });

  root.querySelector('[data-iso-auto-connect]')?.addEventListener('click', () => {
    if (!reqEdit('auto-connect nodes')) return;
    const res = autoConnectIsoNodes(state.iso3d.doc, 1.0);
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
    onMutateDoc(res.doc, `Auto-connected ${res.merged.join(', ')}`);
  });
  root.querySelector('[data-iso-toggle-branch]')?.addEventListener('click', () => {
    if (!reqEdit('toggle Tee/Weldolet')) return;
    const res = toggleBranchFittingKind(state.iso3d.doc, node?.id, state.iso3d.catalog?.pipeRows ?? []);
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.reason }; rerender(); return; }
    onMutateDoc(res.doc, `${node.id}: switched branch fitting to ${res.branchKind}`);
  });

  root.querySelector('[data-iso-carve-fitting]')?.addEventListener('click', (e) => {
    if (!reqEdit('carve fitting')) return;
    const kind = e.currentTarget.dataset.isoCarveFitting;
    const adjPipe = state.iso3d.doc.segments.find((s) => (s.startNodeId === node.id || s.endNodeId === node.id) && !isRigidIsoSegment(s));
    const pipeOd = Number(adjPipe?.meta?.pipe?.od_mm ?? adjPipe?.diameter ?? 0);
    const rows = state.iso3d.catalog.rows ?? [];
    const hit = rows.find((r) => {
      if (!String(r.subtype ?? r.componentType ?? '').toUpperCase().includes(kind)) return false;
      const rOd = Number(r.odMm ?? r.dimensions?.odMm?.value ?? 0);
      return !(pipeOd > 0 && rOd > 0) || Math.abs(rOd - pipeOd) <= Math.max(4, pipeOd * 0.06);
    });
    if (!hit) {
      state.iso3d = { ...state.iso3d, activeDrawer: 'spec', doc: { ...state.iso3d.doc, selectedNodeId: node.id }, infoBanner: `Pick a size-matching ${kind} in PipeSpec DB to carve ${node.id}` };
      void ensureIsoCatalogForSegment(state, kind === 'CAP' ? 'ELBOW' : kind, rerender);
      rerender();
      return;
    }
    const fn = kind === 'ELBOW' ? fitIsoElbowAtNode : kind === 'TEE' ? fitIsoTeeAtNode : fitIsoTerminalAtNode;
    const res = fn(state.iso3d.doc, node.id, hit, { pipeRows: state.iso3d.catalog.pipeRows });
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
    onMutateDoc(res.doc, `Carved physical ${kind} at ${node.id}`);
  });
}
