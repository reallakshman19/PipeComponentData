/** Contextual PipeSpec DB mobile curved dial picker + automatic downstream propagation. */

import { mountCurvedDial } from '../mobileDialControl.js';
import { buildLeftDialModel, buildRightDialModel, buildHorizontalDialModel, buildPrimaryReadout } from '../mobileDialModel.js';
import { filterPipeSpecRows, reconcileCatalogSelection } from '../pipespecFilters.js';
import { assignCatalogRowToSegment, applyManualSectionToSegment } from '../../../src/iso3d/isoCatalogBinding.js';
import { fitIsoElbowAtNode, fitIsoTeeAtNode, fitIsoTerminalAtNode } from '../../../src/iso3d/isoFittingFitters.js';
import { straightPipePressureDesign } from '../../../src/iso3d/solvers/engine/props/pressureDesign.js';
import { insertInlineComponent, pushIsoHistory } from '../../../src/iso3d/isoRouteModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { dbFamilyForIsoType, ensureIsoCatalogForSegment } from './isoCatalogLoader.js';
import { mountQuickOdSchDials, renderQuickOdSchDialsHtml } from './isoInputDials.js';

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
  const m = seg.meta ?? {};
  const od = m.pipe?.od_mm ?? seg.diameter ?? '';
  const wt = m.pipe?.wall_mm ?? seg.thickness ?? '';
  const sch = m.schedule ?? '';
  const downIds = countDownstreamTargets(iso.doc, seg.id);
  const expectedFamily = dbFamilyForIsoType(seg.type);
  const familyMismatch = Boolean(iso.catalog.family && iso.catalog.family !== expectedFamily);
  const rows = familyMismatch ? [] : (iso.catalog.rows ?? []);
  const filtered = filterPipeSpecRows(rows, iso.catalog.filters ?? {});
  const previewRows = filtered.slice(0, 20);
  const showConvertBar = seg.type === 'PIPE' && iso.drawType && iso.drawType !== 'PIPE';
  const editOn = iso.editMode === true;
  const dis = editOn ? '' : 'disabled';
  const wallCheck = od > 0 && wt > 0 && m.internalMPa > 0 && m.allowableMPa > 0
    ? straightPipePressureDesign({ pressureMPa: m.internalMPa, odMm: od, nominalWallMm: wt, allowableMPa: m.allowableMPa, qualityFactor: m.qualityFactor ?? 1, weldStrengthFactor: m.weldStrengthFactor ?? 1, coefficientY: m.coefficientY ?? 0.4, corrosionMm: m.corrosionMm ?? 0, millTolerancePct: m.millTolerance ?? 0 })
    : null;

  return `<div class="iso-spec-drawer" data-iso-spec-drawer>
    <div class="iso-drawer-head">
      <div><strong>${esc(seg.id)} · ${esc(seg.type)}</strong>
        <span class="iso-pill">${od && wt ? `${od} × ${wt} mm${sch ? ` (Sch ${sch})` : ''}` : 'Unassigned OD/Wall'}</span>
        ${wallCheck ? `<span class="iso-pill ${wallCheck.status === 'FAILED' ? 'is-err' : 'is-ok'}">Req t: ${wallCheck.requiredNominalMm?.toFixed(2)} mm</span>` : ''}
      </div>
      <div class="iso-head-actions">
        <button type="button" class="iso-mini-btn ${iso.cascadeDownstream ? 'is-on' : ''}" data-iso-toggle-cascade aria-pressed="${iso.cascadeDownstream}">${iso.cascadeDownstream ? `Cascade +${downIds.length}*` : 'Selected Only'}</button>
        <button type="button" class="iso-mini-btn ${m.manualLock ? 'is-warn' : ''}" data-iso-toggle-lock ${dis}>${m.manualLock ? 'Locked' : 'Unlock'}</button>
        <button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button>
      </div>
    </div>

    <div class="iso-manual-row">
      <label title="Mouse-wheel scrolls standard NPS OD">OD (mm) ⇅<input type="number" step="0.1" min="1" data-iso-spec-od value="${esc(od)}" placeholder="219.08"></label>
      <label title="Mouse-wheel steps Wall">Wall (mm)<input type="number" step="0.01" min="0.5" data-iso-spec-wt value="${esc(wt)}" placeholder="8.18"></label>
      <label title="Mouse-wheel scrolls ASME Schedule">Sch ⇅<input type="text" data-iso-spec-sch value="${esc(sch)}" placeholder="40"></label>
      <button type="button" class="iso-apply-btn" data-iso-apply-manual-spec ${dis}>Set &amp; Cascade</button>
    </div>
    ${renderQuickOdSchDialsHtml()}
    ${showConvertBar ? `<div class="iso-convert-bar"><span>Tool: <strong>${esc(iso.drawType)}</strong></span><div><button type="button" class="iso-mini-btn" data-iso-convert-seg="inline" ${dis}>Splice ${esc(iso.drawType)}</button> <button type="button" class="iso-mini-btn" data-iso-convert-seg="replace" ${dis}>Convert ${esc(seg.id)}</button></div></div>` : ''}

    <div class="iso-dial-deck ${iso.catalog.loading || familyMismatch ? 'is-loading' : ''}">
      <div class="iso-h-dial-wrap"><div class="iso-dial-host" data-iso-dial="h"></div></div>
      <div class="iso-edge-dials">
        <div class="iso-dial-host" data-iso-dial="left"></div>
        <div class="iso-dial-center">
          <div class="iso-match-count">${familyMismatch ? `Loading ${esc(expectedFamily)}...` : `${filtered.length} ${esc(iso.catalog.family ?? expectedFamily)} matches`}</div>
          <div class="iso-spec-rows">
            ${previewRows.length ? previewRows.map((r) => {
              const facts = buildPrimaryReadout(r).slice(0, 2).map((p) => `${p.label}:${p.value}`).join(' · ');
              const active = m.catalogRowId === r.id;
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

  const expectedFamily = dbFamilyForIsoType(seg.type);
  if (iso.catalog.family !== expectedFamily) {
    if (!iso.catalog.loading) void ensureIsoCatalogForSegment(state, seg.type, rerender);
    return;
  }

  host.querySelectorAll('[data-iso-convert-seg]').forEach((b) => b.addEventListener('click', () => {
    const g = assertIsoEditMode(state.iso3d, 'splice/convert component');
    if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
    try {
      const lengthMm = b.dataset.isoConvertSeg === 'inline' ? 300 : null;
      const res = insertInlineComponent(state.iso3d.doc, seg.id, { type: state.iso3d.drawType, lengthMm });
      void ensureIsoCatalogForSegment(state, state.iso3d.drawType, rerender);
      onMutateDoc(res.doc, `${lengthMm ? 'Spliced' : 'Converted'} ${state.iso3d.drawType} (${res.componentSegmentId})`);
    } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message }; rerender(); }
  }));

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
    state.iso3d = { ...state.iso3d, catalog: { ...state.iso3d.catalog, filters: nextFilters } };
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
      const st = String(row.subtype ?? row.componentType ?? '').toUpperCase();
      const pipeRows = state.iso3d.catalog.pipeRows;
      const res = st.includes('ELBOW') ? fitIsoElbowAtNode(state.iso3d.doc, nid, row, { pipeRows })
        : st.includes('TEE') ? fitIsoTeeAtNode(state.iso3d.doc, nid, row, { pipeRows })
        : fitIsoTerminalAtNode(state.iso3d.doc, nid, row, { kind: st.includes('BLIND') ? 'FLANGE_BLIND' : 'CAP', pipeRows });
      if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
      onMutateDoc(res.doc, `Fitted physical ${row.subtype ?? row.componentType} C2E at ${nid}`);
    });
  });

  host.querySelectorAll('[data-iso-pick-row]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const row = rows.find((r) => r.id === btn.dataset.isoPickRow);
      if (!row) return;
      const res = assignCatalogRowToSegment(state.iso3d.doc, seg.id, row, {
        cascade: state.iso3d.cascadeDownstream,
        pipeRows: state.iso3d.catalog.pipeRows,
      });
      if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
      const msg = `Applied ${row.nps ?? ''} ${row.schedule ? `Sch ${row.schedule}` : ''} -> updated ${res.updatedSegmentIds.join(', ')}${res.warnings?.length ? ` (${res.warnings[0]})` : ''}`;
      onMutateDoc(res.doc, msg);
    });
  });
}
