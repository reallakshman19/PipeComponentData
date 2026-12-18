/** Contextual PipeSpec DB mobile curved dial picker + automatic downstream propagation. */

import { mountCurvedDial } from '../mobileDialControl.js';
import { buildLeftDialModel, buildRightDialModel, buildHorizontalDialModel, buildPrimaryReadout } from '../mobileDialModel.js';
import { filterPipeSpecRows, getRowSubtype, reconcileCatalogSelection } from '../pipespecFilters.js';
import { assignCatalogRowToSegment, applyManualSectionToSegment } from '../../../src/iso3d/isoCatalogBinding.js';
import { resolveSegmentOverlayInfo } from '../../../src/iso3d/isoOverlayModes.js';
import { renderIsoMemberInputBasis } from './isoInputBasisView.js';
import { pushIsoHistory } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { dbFamilyForIsoType, ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { mountQuickOdSchDials, renderQuickOdSchDialsHtml } from './isoInputDials.js';
import { currentIsoPlacement, isoCatalogContext, isoFlangeCatalogFacts, rememberIsoCatalogChoice } from './isoCatalogContext.js';
import { beginIsoComponentTool, beginIsoPlacement, pickIsoPlacementRow } from './isoPlacementControls.js';
import { openIsoCatalogGesture } from './isoGestureEditor.js';
import { formatIsoFittingGeometry } from './isoCanvasGestureActions.js';
import { ISO_INLINE_COMPONENTS } from '../../../src/iso3d/isoRouteEdits.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function countDownstreamTargets(doc, sourceId) {
  const segs = doc?.segments ?? [];
  const start = segs.find((s) => s.id === sourceId);
  if (!start) return [];
  const out = [];
  const seen = new Set([sourceId]);
  const q = [start];
  while (q.length) {
    const cur = q.shift();
    for (const n of segs) {
      if (seen.has(n.id) || n.startNodeId !== cur.endNodeId) continue;
      seen.add(n.id);
      if (n.meta?.manualLock !== true) out.push(n.id);
      q.push(n);
    }
  }
  return out;
}

export function renderIsoSpecDrawerHtml(iso) {
  const seg = iso.doc.segments.find((s) => s.id === iso.doc.selectedSegmentId) ?? iso.doc.segments.at(-1);
  if (!seg) {
    return `<div class="iso-drawer-empty">Draw a pipe leg first, then tap any element to assign a PipeSpec DB component.</div>`;
  }
  const draft = currentIsoPlacement(iso), context = isoCatalogContext(iso, seg), basis = context.valveFace?.valve ?? seg;
  const m = basis.meta ?? {};
  const attachment = iso.doc.nodes.find(node => node.meta?.branchFitting?.branchSegmentId === seg.id && node.meta.branchFitting.catalogRowId);
  const od = m.pipe?.od_mm ?? basis.diameter ?? '';
  const wt = m.pipe?.wall_mm ?? basis.thickness ?? '';
  const sch = m.schedule ?? '';
  const downIds = countDownstreamTargets(iso.doc, seg.id);
  const expectedFamily = dbFamilyForIsoType(context.type);
  const familyMismatch = iso.catalog.family !== expectedFamily || iso.catalog.contextKey !== context.key;
  const rows = familyMismatch ? [] : (iso.catalog.rows ?? []);
  const filtered = filterPipeSpecRows(rows, iso.catalog.filters ?? {});
  const previewRows = filtered.slice(0, 20);
  const showConvertBar = !draft && !iso.doc.selectedNodeId && seg.type === 'PIPE' && iso.drawType !== 'PIPE';
  const inline = ISO_INLINE_COMPONENTS.includes(iso.drawType);
  const editOn = iso.editMode === true;
  const dis = editOn ? '' : 'disabled';
  const wallCheck = resolveSegmentOverlayInfo(basis,iso.doc,null,'wall');

  return `<div class="iso-spec-drawer" data-iso-spec-drawer>
    <div class="iso-drawer-head">
      <div><strong>${draft ? `${esc(draft.type)} for ${esc(draft.segmentId ?? draft.nodeId)}` : `${esc(seg.id)} · ${esc(seg.type)}`}</strong>
        ${attachment && !draft ? `<span class="iso-pill">${esc(attachment.meta.branchFitting.subtype ?? 'Olet')} at ${esc(attachment.id)}</span>` : ''}
        <span class="iso-pill">${od && wt ? `${od} × ${wt} mm${sch ? ` (Sch ${sch})` : ''}` : 'Unassigned OD/Wall'}</span>
        ${wallCheck ? `<span class="iso-pill">Code wall: ${esc(wallCheck.readout)}</span>` : ''}
      </div>
      <div class="iso-head-actions">
        <button type="button" class="iso-mini-btn ${iso.cascadeDownstream ? 'is-on' : ''}" data-iso-toggle-cascade aria-pressed="${iso.cascadeDownstream}">${iso.cascadeDownstream ? `Cascade +${downIds.length}*` : 'Selected Only'}</button>
        <button type="button" class="iso-mini-btn ${m.manualLock ? 'is-warn' : ''}" data-iso-toggle-lock ${dis}>${m.manualLock ? 'Locked' : 'Unlock'}</button>
        <button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button>
      </div>
    </div>

    ${iso.gestureDimensions === seg.id ? `<div class="iso-edit-sec" data-iso-fitting-geometry><strong>Fitting geometry</strong>${formatIsoFittingGeometry(seg).map(([label,value])=>`<div>${esc(label)} · ${esc(value)}</div>`).join('')}<small>Choose a compatible fitting below. Branch and bend direction follow the connected pipe geometry.</small></div>` : ''}
    ${draft ? `<p class="iso-muted">${context.valveFace ? `Match ${esc(context.valveFace.valve.id)}${context.valveFace.rating ? ` · Class ${esc(context.valveFace.rating)}` : ''}${context.valveFace.facing ? ` · ${esc(context.valveFace.facing)}` : ''}. ` : context.sizeSource ? `Size from ${esc(context.sizeSource.id)}. ` : ''}Choose a row to preview placement.</p>` : `${renderIsoMemberInputBasis(seg)}
    <div class="iso-manual-row">
      <label title="Mouse-wheel scrolls standard NPS OD">OD (mm) ⇅<input type="number" step="0.1" min="1" data-iso-spec-od value="${esc(od)}" placeholder="219.08"></label>
      <label title="Mouse-wheel steps Wall">Wall (mm)<input type="number" step="0.01" min="0.5" data-iso-spec-wt value="${esc(wt)}" placeholder="8.18"></label>
      <label title="Mouse-wheel scrolls ASME Schedule">Sch ⇅<input type="text" data-iso-spec-sch value="${esc(sch)}" placeholder="40"></label>
      <button type="button" class="iso-apply-btn" data-iso-apply-manual-spec ${dis}>Set &amp; Cascade</button>
    </div>
    ${renderQuickOdSchDialsHtml()}`}
    ${showConvertBar ? `<div class="iso-convert-bar"><button type="button" class="iso-mini-btn" data-iso-convert-seg="inline" ${dis}>${inline ? 'Place' : 'Fit at node'} ${esc(iso.drawType)}</button>${inline ? ` <button type="button" class="iso-mini-btn" data-iso-convert-seg="replace" ${dis}>Resize &amp; replace ${esc(seg.id)}</button>` : ''}</div>` : ''}

    <div class="iso-dial-deck ${iso.catalog.loading || familyMismatch ? 'is-loading' : ''}">
      <div class="iso-h-dial-wrap"><div class="iso-dial-host" data-iso-dial="h"></div></div>
      <div class="iso-edge-dials">
        <div class="iso-dial-host" data-iso-dial="left"></div>
        <div class="iso-dial-center">
          <div class="iso-match-count">${familyMismatch ? `Loading ${esc(expectedFamily)}...` : `${filtered.length} ${esc(iso.catalog.family ?? expectedFamily)} matches`}</div>
          <div class="iso-spec-rows">
            ${previewRows.length ? previewRows.map((r) => {
              const facts = context.type==='FLANGE' ? isoFlangeCatalogFacts(r) : buildPrimaryReadout(r).slice(0, 2).map((p) => `${p.label}:${p.value}`).join(' · ');
              const active = (draft?.row?.id ?? m.catalogRowId) === r.id;
              return `<div class="iso-catalog-row-wrap"><button type="button" class="iso-catalog-chip ${active ? 'is-active' : ''}" data-iso-pick-row="${esc(r.id)}" ${dis}>
                <span>${esc(r.subtype || r.componentType)} · ${esc(r.nps || (r.largeNps ? `${r.largeNps}×${r.smallNps}` : ''))}" ${r.schedule ? `Sch ${esc(r.schedule)}` : r.classRating ? `CL ${esc(r.classRating)}` : ''}</span>
                <small>${esc(facts)}</small>
              </button>${/ELBOW|TEE|CAP|BLIND/.test(String(r.subtype || r.componentType).toUpperCase()) && iso.doc.selectedNodeId ? `<button type="button" class="iso-mini-btn iso-carve-chip" data-iso-fit-node-row="${esc(r.id)}" ${dis}>Fit @ ${esc(iso.doc.selectedNodeId)}</button>` : ''}</div>`;
            }).join('') : `<span class="iso-muted">${iso.catalog.loading || familyMismatch ? 'Loading PipeSpec DB...' : 'No catalog rows match filter.'}</span>`}
          </div>
        </div>
        <div class="iso-dial-host" data-iso-dial="right"></div>
      </div>
    </div>
  </div>`;
}

export function mountAndBindIsoSpecDrawer(host, state, getSeg, onMutateDoc, rerender) {
  const iso = state.iso3d;
  const seg = getSeg();
  if (!host || !seg) return;

  host.querySelectorAll('[data-iso-convert-seg]').forEach((b) => b.addEventListener('click', () => {
    beginIsoComponentTool(state, seg, rerender, b.dataset.isoConvertSeg === 'replace' ? 'replace' : 'centre');
  }));

  const context = isoCatalogContext(iso, seg);
  if (iso.catalog.family !== dbFamilyForIsoType(context.type) || iso.catalog.contextKey !== context.key) {
    if (!iso.catalog.loading) void ensureIsoCatalogForSegment(state, context.type, rerender);
    return;
  }

  const rows = iso.catalog.rows ?? [];
  const filters = iso.catalog.filters ?? { component: iso.catalog.family || 'PIPE' };
  const leftModel = buildLeftDialModel(rows, filters);
  const rightModel = buildRightDialModel(rows, filters);
  const hModel = buildHorizontalDialModel(rows, filters, rightModel, iso.catalog.preferBranch);

  const onDialSelect = (filterKey, value) => {
    if (!filterKey) return;
    let nextFilters;
    if (filterKey === 'npsBranch') {
      const run = String(filters.nps ?? '').split(/[x×]/i)[0];
      nextFilters = { ...filters, nps: value && run ? `${run}x${value}` : run };
    } else {
      nextFilters = reconcileCatalogSelection(rows, filters, filterKey, value);
    }
    const current = { ...state.iso3d, catalog: { ...state.iso3d.catalog, filters: nextFilters } };
    state.iso3d = rememberIsoCatalogChoice(current, context.type, { [filterKey]: value });
    rerender();
  };

  mountCurvedDial(host.querySelector('[data-iso-dial="left"]'), { axis: 'vertical', side: 'left', visibleCount: 5, ...leftModel, onSelect: (v) => onDialSelect(leftModel.filterKey, v) });
  mountCurvedDial(host.querySelector('[data-iso-dial="right"]'), { axis: 'vertical', side: 'right', visibleCount: 5, ...rightModel, onSelect: (v) => onDialSelect(rightModel.filterKey, v) });
  mountCurvedDial(host.querySelector('[data-iso-dial="h"]'), { axis: 'horizontal', side: 'center', ...hModel, onSelect: (v) => onDialSelect(hModel.filterKey, v) });
  mountQuickOdSchDials(host, { seg, iso, pipeRows: state.iso3d.catalog.pipeRows });

  host.querySelector('[data-iso-toggle-cascade]')?.addEventListener('click', () => {
    state.iso3d = { ...state.iso3d, cascadeDownstream: !state.iso3d.cascadeDownstream };
    rerender();
  });

  host.querySelector('[data-iso-toggle-lock]')?.addEventListener('click', () => {
    const base = pushIsoHistory(state.iso3d.doc);
    const segments = base.segments.map((s) => (s.id === seg.id ? { ...s, meta: { ...s.meta, manualLock: !s.meta?.manualLock } } : s));
    onMutateDoc({ ...base, segments }, null);
  });

  host.querySelector('[data-iso-apply-manual-spec]')?.addEventListener('click', () => {
    const odMm = host.querySelector('[data-iso-spec-od]')?.value;
    const wallMm = host.querySelector('[data-iso-spec-wt]')?.value;
    const schedule = host.querySelector('[data-iso-spec-sch]')?.value;
    const res = applyManualSectionToSegment(state.iso3d.doc, seg.id, { odMm, wallMm, schedule }, { cascade: state.iso3d.cascadeDownstream });
    if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
    onMutateDoc(res.doc, `Set OD ${odMm} × ${wallMm} mm on ${res.updatedSegmentIds.join(', ')}`);
  });

  host.querySelectorAll('[data-iso-fit-node-row]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.isoFitNodeRow);
      const nid = state.iso3d.doc.selectedNodeId ?? state.iso3d.doc.activeNodeId;
      if (!row || !nid) return;
      const st = String(getRowSubtype(row)).toUpperCase();
      const type = st.includes('ELBOW') ? 'ELBOW' : st.includes('TEE') ? 'TEE' : st.includes('BLIND') ? 'FLANGE' : 'CAP';
      beginIsoPlacement(state, { kind:'node', type, nodeId:nid, row }, rerender, true);
    });
  });

  host.querySelectorAll('[data-iso-pick-row]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.isoPickRow);
      if (!row) return;
      if (!assertIsoEditMode(state.iso3d, 'choose component').ok) return;
      if (!currentIsoPlacement(state.iso3d) && openIsoCatalogGesture(state,seg,row,rerender) || pickIsoPlacementRow(state, seg, row, rerender)) return;
      const res = assignCatalogRowToSegment(state.iso3d.doc, seg.id, row, {
        cascade: state.iso3d.cascadeDownstream,
        pipeRows: state.iso3d.catalog.pipeRows,
      });
      if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
      state.iso3d = rememberIsoCatalogChoice(state.iso3d, seg.type, { subtype:getRowSubtype(row), classRating:row.classRating, pressureRating:row.pressureRating });
      const msg = `Applied ${row.nps ?? ''} ${row.schedule ? `Sch ${row.schedule}` : ''} -> updated ${res.updatedSegmentIds.join(', ')}${res.warnings?.length ? ` (${res.warnings[0]})` : ''}`;
      onMutateDoc(res.doc, msg);
    });
  });
}
