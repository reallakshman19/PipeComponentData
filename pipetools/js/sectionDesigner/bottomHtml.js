import { renderPlanMiniMapSvg } from './planMiniMapSvg.js';
import { esc, formatUnit, getUnitLabel, numeric } from './units.js';

export function renderBottomSplit(state, layoutResult) {
  const ui = state.ui || {};
  const termOpen = ui.terminalOpen !== false;
  const sumOpen = ui.summaryOpen !== false;
  const tab = ui.bottomTab || 'weights';
  const height = Math.max(termOpen ? 195 : 34, sumOpen ? 195 : 34);
  return `<div class="sd-bottom-split" style="height:${height}px">
    <section class="sd-bottom-pane">
      <div class="sd-pane-head">
        <button type="button" class="sd-head-toggle" data-sd-ui="terminalOpen">${termOpen ? '▾' : '▸'} Calculation Terminal (${(state.logStream || []).length})</button>
        <button type="button" class="sd-mini-btn" data-sd-action="clear-logs">Clear</button>
      </div>
      ${termOpen ? `<div class="sd-terminal-body">${renderLogs(state.logStream)}</div>` : ''}
    </section>
    <section class="sd-bottom-pane">
      <div class="sd-pane-head">
        <button type="button" class="sd-head-toggle" data-sd-ui="summaryOpen">${sumOpen ? '▾' : '▸'} Summary</button>
        <div class="sd-subtabs">
          <button type="button" class="sd-subtab ${tab === 'weights' ? 'active' : ''}" data-sd-bottom-tab="weights">Tier Weights</button>
          <button type="button" class="sd-subtab ${tab === 'spacing' ? 'active' : ''}" data-sd-bottom-tab="spacing">Spacing Breakdown</button>
          <button type="button" class="sd-subtab ${tab === 'loops' ? 'active' : ''}" data-sd-bottom-tab="loops">Loop Nesting</button>
        </div>
      </div>
      ${sumOpen ? `<div class="sd-table-body">${renderBottomTable(tab, state, layoutResult)}</div>` : ''}
    </section>
  </div>`;
}

function renderLogs(logs = []) {
  if (!logs.length) return '<div class="sd-log-line muted">No calculation logs yet.</div>';
  return logs.map((log) => {
    const cls = log.includes('[FAIL]') || log.includes('ERROR') ? 'fail'
      : log.includes('[WARN]') ? 'warn' : 'ok';
    return `<div class="sd-log-line ${cls}">${esc(log)}</div>`;
  }).join('');
}

function renderBottomTable(tab, state, layoutResult) {
  if (tab === 'spacing') return renderSpacingTable(layoutResult);
  if (tab === 'loops') return renderLoopTable(state);
  return renderWeightsTable(state.lines);
}

function renderWeightsTable(lines = []) {
  const rows = lines.map((l) => {
    const sizeW = (numeric(l.sizeNps, 0) / 10).toFixed(2);
    const tempW = Math.max(0, ((numeric(l.tOperate, 70) - 32) * (5 / 9)) / 240).toFixed(2);
    const order = l.loop_order != null ? Number(l.loop_order).toFixed(2) : 'auto (I×δ)';
    return `<tr><td class="mono sky">${esc(l.id)}</td><td>T${esc(l.tier)}</td><td class="mono">${sizeW}</td><td class="mono">${tempW}</td><td class="mono">${esc(order)}</td></tr>`;
  }).join('');
  return `<table class="sd-table"><thead><tr><th>Line</th><th>Tier</th><th>Size Wt</th><th>Temp Wt</th><th>Total Order</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderSpacingTable(layoutResult) {
  const pairs = layoutResult?.spacingBreakdowns || [];
  if (!pairs.length) return '<div class="sd-log-line muted">Add at least 2 pipes on a tier to view pairwise spacing breakdown.</div>';
  const rows = pairs.map((p) => `<tr>
    <td class="mono sky">T${esc(p.tier)}: ${esc(p.leftId)} ↔ ${esc(p.rightId)}</td>
    <td class="mono">${numeric(p.physicalGap, 0).toFixed(0)}</td>
    <td class="mono">${numeric(p.flangeAllowance, 0).toFixed(0)}</td>
    <td class="mono">${numeric(p.bowing, 0).toFixed(0)}</td>
    <td class="mono">${numeric(p.standardGap, 0).toFixed(0)}</td>
    <td class="mono ok"><strong>${numeric(p.spacing, 0).toFixed(0)} mm</strong></td>
  </tr>`).join('');
  return `<table class="sd-table"><thead><tr><th>Pair</th><th>PhysGap</th><th>FlgAllow</th><th>Bowing</th><th>StdGap</th><th>Required S<sub>pipe</sub></th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderLoopTable(state) {
  const res = state.loopResults;
  if (!res?.lines?.length) {
    return '<div class="sd-log-line muted">Click <b>Run Loop Nesting</b> in the top bar to compute nested expansion loop dimensions (W, H, L_req, G1, G2).</div>';
  }
  const unit = state.globalSettings.unitSystem || 'metric';
  const lenU = getUnitLabel(unit, 'length');
  const shortU = getUnitLabel(unit, 'shortLength');
  const rows = res.lines.map((l) => {
    const miss = l.status === 'MISSING_DATA' || (l.status === 'NOT_QUALIFIED' && !l.dimensions?.isUnderRequired);
    const star = l.dimensions?.isOverridden ? '*' : '';
    const wCls = l.dimensions?.isUnderRequired ? 'mono fail' : 'mono';
    return `<tr>
      <td class="mono sky">${esc(l.id)}</td>
      <td class="mono">${esc(l.sizeNps)}&quot;</td>
      <td class="mono">${miss ? '—' : formatUnit(unit, 'shortLength', l.deltaIn, 1)}</td>
      <td class="mono">${miss || !Number.isFinite(l.loopOrder) ? '—' : l.loopOrder.toFixed(1)}</td>
      <td>#${esc(l.nestingPosition)}</td>
      <td class="${wCls}">${miss ? '—' : `${formatUnit(unit, 'length', l.dimensions.W_ft, 2)}${star}`}</td>
      <td class="${wCls}">${miss ? '—' : `${formatUnit(unit, 'length', l.dimensions.H_ft, 2)}${star}`}</td>
      <td class="mono">${miss ? '—' : formatUnit(unit, 'length', l.dimensions.L_req_ft, 2)}</td>
      <td class="mono">${miss ? '—' : formatUnit(unit, 'length', l.dimensions.G1_ft, 2)}</td>
      <td class="mono">${miss ? '—' : formatUnit(unit, 'length', l.dimensions.G2_ft, 2)}</td>
    </tr>`;
  }).join('');
  return `<table class="sd-table"><thead><tr><th>Line</th><th>Size</th><th>ΔL (${esc(shortU)})</th><th>Order</th><th>Pos</th><th>W (${esc(lenU)})</th><th>H (${esc(lenU)})</th><th>L<sub>req</sub> (${esc(lenU)})</th><th>G1 (${esc(lenU)})</th><th>G2 (${esc(lenU)})</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function renderPlanViewDock(state, layoutResult) {
  const ui = state.ui || {};
  const open = ui.planViewOpen !== false;
  const width = ui.planViewWidth || 360;
  const tiers = layoutResult?.tiers || {};
  const svgW = Math.max(210, width - 28);

  const cards = open ? Object.keys(tiers).map((tierNum) => {
    const tierLayout = (layoutResult?.layout || []).filter((l) => l.tier === Number(tierNum));
    return `<div class="sd-minimap-card">
      <div class="sd-minimap-title">Tier ${esc(tierNum)} (${tierLayout.filter((i) => !i.isFutureSlot).length} lines)</div>
      ${renderPlanMiniMapSvg(tierLayout, layoutResult?.width_mm, state.lines, state.loopResults, svgW)}
    </div>`;
  }).join('') : '';

  return `${open ? '<div id="sd-plan-resizer" class="sd-splitter" role="separator" aria-orientation="vertical" title="Drag to resize Plan View"></div>' : ''}
  <aside id="sd-plan-dock" class="sd-plan-dock ${open ? '' : 'collapsed'}" style="width:${open ? width : 38}px" aria-label="Plan view minimaps">
    <div class="sd-plan-head">
      ${open ? '<span>Plan View (Per Tier)</span>' : ''}
      <button type="button" class="sd-mini-btn" data-sd-ui="planViewOpen" title="${open ? 'Collapse Plan View' : 'Expand Plan View'}">${open ? '⇥' : '⇤'}</button>
    </div>
    ${open ? `<div class="sd-plan-body">${cards}</div>` : ''}
  </aside>`;
}
