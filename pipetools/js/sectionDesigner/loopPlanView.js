import { displayNumber, esc, getUnitLabel, toEngineUnit } from './units.js';
import { tierElevationMm } from '../../../src/engine/rack/tierElevation.js';

export function createLoopPlanViewportState() {
  return { scale: 1, panX: 0, panY: 0, baseVb: null, focusDim: null };
}

export function renderLoopPlanBar(sd, loopResults, layoutResult) {
  const ui = sd.ui || {};
  const unit = sd.globalSettings.unitSystem || 'metric';
  const lenU = getUnitLabel(unit, 'length');
  const linked = ui.linkSectionToLoop !== false;
  const tierFilter = String(ui.loopPlanTierFilter || 'all');
  const numTiers = Math.max(1, parseInt(sd.structuralSettings?.numTiers || 3, 10));
  const lines = loopResults?.lines || [];
  const tierOpts = [`<option value="all" ${tierFilter === 'all' ? 'selected' : ''}>All tiers</option>`];
  for (let t = 1; t <= numTiers; t += 1) {
    const elevation = displayNumber(unit, 'length', tierElevationMm(sd.structuralSettings ?? {}, t) / 304.8, 1);
    const future=layoutResult?.layout?.some(item=>item.tier===t&&item.emptyTierReservation);
    tierOpts.push(`<option value="${t}" ${tierFilter === String(t) ? 'selected' : ''}>Tier ${t} (${elevation} ${esc(lenU)})${future?' · Future space':''}</option>`);
  }

  const visible = lines.filter(l=>tierFilter==='all'||String(layoutResult?.layout?.find(item=>item.id===l.id)?.tier??l.tier??1)===tierFilter);
  const sel = visible.find((l) => l.id === sd.selectedLineId) || visible[0] || null;
  const imported = sd.lines.find(l=>l.id===sel?.id)?.physicalRoute;
  const layoutLine = sel ? (layoutResult?.layout || []).find((i) => i.id === sel.id && !i.isFutureSlot) : null;
  const dim = sel?.dimensions || {};
  const anyOverride = lines.some((l) => l.dimensions?.isOverridden);
  const wVal = sel ? displayNumber(unit, 'length', dim.W_ft, 2) : '';
  const hVal = sel ? displayNumber(unit, 'length', dim.H_ft, 2) : '';
  const lReqStr = sel ? `${displayNumber(unit, 'length', dim.L_req_ft, 2)} ${lenU}` : '—';
  const guideStr = sel ? `G1=${displayNumber(unit, 'length', dim.G1_ft, 2)}${lenU} · G2=${displayNumber(unit, 'length', dim.G2_ft, 2)}${lenU}` : '';
  const linkedCoord = layoutLine ? ` · Y offset ${Math.round(layoutLine.x_mm)} mm` : '';

  const selEditor = imported?`<span class="muted">${esc(sel.id)} · Authored route</span>`:sel ? `<div class="sd-loop-editor">
    <span class="sd-loop-sel-tag" style="border-color:${esc(sel.color || '#38bdf8')}">${esc(sel.id)} (#${esc(sel.nestingPosition)}${esc(linkedCoord)})</span>
    <label class="sd-inline-lbl">Loop width (X), ${esc(lenU)}<input id="sd-loop-input-W" type="number" step="0.1" min="0.05" class="sd-in-sm" data-loop-override-dim="W_ft" data-line-id="${esc(sel.id)}" value="${esc(wVal)}" /></label>
    <label class="sd-inline-lbl">Loop leg (Y), ${esc(lenU)}<input id="sd-loop-input-H" type="number" step="0.1" min="0" class="sd-in-sm" data-loop-override-dim="H_ft" data-line-id="${esc(sel.id)}" value="${esc(hVal)}" /></label>
    <span class="sd-loop-meta">L<sub>req</sub>=${esc(lReqStr)} · ${esc(guideStr)}</span>
    ${dim.H_ft==null?'<span class="sd-loop-warn">Loop leg unavailable. Enter 0 for a straight run or a positive leg length.</span>':''}${dim.isUnderRequired ? '<span class="sd-loop-warn" role="status">2 × leg + width &lt; L<sub>req</sub></span>' : ''}
    ${dim.isOverridden ? `<button type="button" class="sd-mini-btn" data-loop-reset-override="${esc(sel.id)}">Reset ${esc(sel.id)}</button>` : ''}
  </div>` : '';

  return `<div class="sd-loop-bar">
    <button type="button" class="detail-icon-btn ${linked ? 'primary-tool' : ''}" data-loop-ui-toggle="linkSectionToLoop" title="Switch between actual geometry and the nesting diagram">${linked ? 'Rack geometry' : 'Nesting diagram'}</button>
    ${linked?`<label class="sd-inline-lbl">Projection <select class="seg-select" data-rack-plan-projection><option value="XY">Plan (XY)</option><option value="XZ" ${ui.rackPlanProjection==='XZ'?'selected':''}>Elevation (XZ)</option><option value="ISO" ${ui.rackPlanProjection==='ISO'?'selected':''}>Isometric</option></select></label>`:''}
    <label class="sd-inline-lbl">Tier
      <select class="seg-select" data-loop-tier-filter>${tierOpts.join('')}</select>
    </label>
    ${anyOverride ? '<button type="button" class="sd-mini-btn" data-loop-reset-all>Reset All W/H</button>' : ''}
    ${selEditor}
  </div>`;
}

export function bindLoopPlanInteractions(root, { state, viewport, onDispatch }) {
  const svg = root.querySelector('#sd-loop-plan-svg');
  const unit = state.globalSettings?.unitSystem || 'metric';

  const refit=()=>Object.assign(viewport,{scale:1,panX:0,panY:0});
  root.querySelector('[data-loop-ui-toggle="linkSectionToLoop"]')?.addEventListener('click', () => {
    refit();
    const nextLinked = !(state.ui?.linkSectionToLoop !== false);
    onDispatch({ type: 'UPDATE_UI', patch: { linkSectionToLoop: nextLinked } });
  });

  root.querySelector('[data-loop-tier-filter]')?.addEventListener('change', (e) => {
    refit();
    onDispatch({ type: 'UPDATE_UI', patch: { loopPlanTierFilter: e.target.value || 'all' } });
  });
  root.querySelector('[data-rack-plan-projection]')?.addEventListener('change',e=>{
    refit();onDispatch({type:'UPDATE_UI',patch:{rackPlanProjection:e.target.value}});
  });

  root.querySelectorAll('[data-loop-override-dim]').forEach((inp) => {
    inp.addEventListener('change', () => {
      const valFt = toEngineUnit(unit, 'length', inp.value);
      onDispatch({
        type: 'UPDATE_LOOP_OVERRIDE',
        id: inp.dataset.lineId,
        dim: inp.dataset.loopOverrideDim,
        value: valFt,
      });
    });
  });

  root.querySelector('[data-loop-reset-override]')?.addEventListener('click', (e) => {
    onDispatch({ type: 'CLEAR_LOOP_OVERRIDES', id: e.currentTarget.dataset.loopResetOverride });
  });

  root.querySelector('[data-loop-reset-all]')?.addEventListener('click', () => {
    onDispatch({ type: 'CLEAR_LOOP_OVERRIDES' });
  });

  root.querySelectorAll('[data-loop-edit-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = el.dataset.loopEditId;
      const dim = el.dataset.loopEditDim === 'H_ft' ? 'H_ft' : 'W_ft';
      if (state.selectedLineId === id) {
        const input = root.querySelector(dim === 'H_ft' ? '#sd-loop-input-H' : '#sd-loop-input-W');
        input?.focus();
        input?.select?.();
      } else {
        viewport.focusDim = dim;
        onDispatch({ type: 'SELECT_LINE', id });
      }
    });
  });

  svg?.querySelectorAll('[data-loop-line-id]').forEach((el) => {
    const select=e=>{
      if (e.target.closest?.('[data-loop-edit-id]')) return;
      onDispatch({ type: 'SELECT_LINE', id: el.dataset.loopLineId });
    };
    el.addEventListener('click',select);
    el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(e);}});
  });

  if (viewport.focusDim) {
    const dim = viewport.focusDim;
    viewport.focusDim = null;
    const input = root.querySelector(dim === 'H_ft' ? '#sd-loop-input-H' : '#sd-loop-input-W');
    input?.focus();
    input?.select?.();
  }

  if (!svg) return;
  const vbAttr = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
  if (vbAttr.length === 4 && vbAttr.every(Number.isFinite)) {
    viewport.baseVb = { x: vbAttr[0], y: vbAttr[1], w: vbAttr[2], h: vbAttr[3] };
  }
  applyLoopViewBox(svg, viewport);

  let panSession = null;
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    viewport.scale = Math.max(0.2, Math.min(8, viewport.scale * (e.deltaY > 0 ? 1.12 : 0.9)));
    applyLoopViewBox(svg, viewport);
  }, { passive: false });

  svg.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('[data-loop-edit-id], [data-loop-line-id]')) return;
    if (e.button !== 0) return;
    panSession = { clientX: e.clientX, clientY: e.clientY, startPanX: viewport.panX, startPanY: viewport.panY };
    svg.setPointerCapture?.(e.pointerId);
  });

  svg.addEventListener('pointermove', (e) => {
    if (!panSession || !viewport.baseVb) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const curW = viewport.baseVb.w * viewport.scale;
    const curH = viewport.baseVb.h * viewport.scale;
    viewport.panX = panSession.startPanX - (e.clientX - panSession.clientX) * (curW / rect.width);
    viewport.panY = panSession.startPanY - (e.clientY - panSession.clientY) * (curH / Math.max(1, rect.height));
    applyLoopViewBox(svg, viewport);
  });

  svg.addEventListener('pointerup', () => { panSession = null; });
  svg.addEventListener('pointercancel', () => { panSession = null; });

  root.querySelectorAll('[data-sd-zoom]').forEach((btn) => btn.addEventListener('click', () => {
    const mode = btn.dataset.sdZoom;
    if (mode === 'in') viewport.scale = Math.max(0.2, viewport.scale * 0.82);
    else if (mode === 'out') viewport.scale = Math.min(8, viewport.scale * 1.22);
    else { viewport.scale = 1; viewport.panX = 0; viewport.panY = 0; }
    applyLoopViewBox(svg, viewport);
  }));
}

function applyLoopViewBox(svg, viewport) {
  if (!svg || !viewport.baseVb) return;
  const b = viewport.baseVb;
  const w = b.w * viewport.scale;
  const h = b.h * viewport.scale;
  const x = b.x + (b.w - w) / 2 + viewport.panX;
  const y = b.y + (b.h - h) / 2 + viewport.panY;
  svg.setAttribute('viewBox', `${x} ${y} ${w} ${h}`);
}
