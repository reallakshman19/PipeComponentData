import { renderPlanMiniMapSvg } from './planMiniMapSvg.js';
import { renderLoopSummary } from './loopSummary.js';
import { esc } from './units.js';
import { rackPlacementOrder, smartTierWeights } from '../../../src/engine/rack/smartTier.js';
import { spacingRuleFields } from '../../../src/engine/rack/spacingRules.js';

export function renderBottomSplit(state, layoutResult) {
  const ui = state.ui || {};
  const termOpen = ui.terminalOpen !== false;
  const sumOpen = ui.summaryOpen !== false;
  const tab = ui.bottomTab || 'weights';
  const height = Math.max(termOpen ? 195 : 34, sumOpen ? 195 : 34);
  const fullSummary = sumOpen && (tab === 'loops' || tab === 'spacing');
  return `<div class="sd-bottom-split${fullSummary ? ' sd-bottom-full-summary' : ''}"${fullSummary ? '' : ` style="height:${height}px"`}>
    <section class="sd-bottom-pane">
      <div class="sd-pane-head">
        <button type="button" class="sd-head-toggle" data-sd-ui="terminalOpen">${termOpen ? '▾' : '▸'} Calculation Terminal (${(state.logStream || []).length})</button>
        <button type="button" class="sd-mini-btn" data-sd-action="clear-logs">Clear</button>
      </div>
      ${termOpen ? `<div class="sd-terminal-body">${renderLogs(state.logStream)}</div>` : ''}
    </section>
    <section class="sd-bottom-pane" id="sd-results" tabindex="-1">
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
  if (tab === 'loops') return renderLoopSummary(state);
  return renderWeightsTable(state.lines, state.globalSettings);
}

function renderWeightsTable(lines = [], global) {
  const rows = lines.map((l) => {
    const weights = smartTierWeights(l, global);
    const sizeW = weights.size?.toFixed(2) ?? '—';
    const tempW = weights.temperature?.toFixed(2) ?? '—';
    const order = rackPlacementOrder(l, global)?.toFixed(3) ?? 'Auto (I × |Δ|)';
    return `<tr><td class="mono sky">${esc(l.id)}</td><td>T${esc(l.tier)}</td><td class="mono">${sizeW}</td><td class="mono">${tempW}</td><td class="mono">${esc(order)}</td></tr>`;
  }).join('');
  return `<table class="sd-table"><thead><tr><th>Line</th><th>Tier</th><th>Size Wt</th><th>Temp Wt</th><th>Layout score</th></tr></thead><tbody>${rows}</tbody></table>`;
}

const formatMm = value => Number.isFinite(value) ? value.toFixed(2) : '—';

function renderSpacingTable(layoutResult) {
  const pairs = layoutResult?.spacingBreakdowns || [];
  if (!pairs.length) return '<div class="sd-log-line muted">Add at least 2 pipes on a tier to view pairwise spacing breakdown.</div>';
  const rows = pairs.map(p => {
    const margin = Number.isFinite(p.distanceMm) ? p.distanceMm - p.spacing : null;
    return `<tr data-sd-spacing-pair="${esc(p.leftId)} ${esc(p.rightId)}">
      <th scope="row">T${esc(p.tier)} ${esc(p.leftId)} ↔ ${esc(p.rightId)}</th><td data-sd-spacing-actual="${esc(p.distanceMm)}">${formatMm(p.distanceMm)}</td>
      <td data-sd-spacing-required="${esc(p.spacing)}">${formatMm(p.spacing)}</td><td class="${margin !== null && margin < -1e-8 ? 'sd-amber' : ''}">${margin > 0 ? '+' : ''}${formatMm(margin)}</td></tr>`;
  }).join('');
  return `<p class="sd-loop-summary-note">${layoutResult.spacingMethod === 'envelope' ? 'Envelope' : 'Standard'} layout spacing · See Whole-rack analysis for static and displaced pipe clearance.</p>
    <table class="sd-table sd-spacing-summary"><thead><tr><th>Pair</th><th>Actual centers (mm)</th><th>Required centers (mm)</th><th>Margin (mm)</th></tr></thead><tbody>${rows}</tbody></table>
    ${renderSpacingAllowances(layoutResult)}`;
}

function renderSpacingAllowances(layout) {
  const cell = (term, value, note = '') => `<td data-spacing-term="${term}" data-spacing-mm="${esc(value)}">${formatMm(value)}${note ? `<small>${esc(note)}</small>` : ''}</td>`;
  const rows = layout.spacingBreakdowns.map(p => {
    const { terms, missing, rules, flangeBasis, combinedGuideMm } = p.audit;
    const note = (field, value) => missing.some(item => item.field === field) ? 'Input incomplete' : value;
    return `<tr data-sd-spacing-allowance-pair="${esc(p.leftId)} ${esc(p.rightId)}">
      <th scope="row">T${esc(p.tier)} ${esc(p.leftId)} ↔ ${esc(p.rightId)}</th>${cell('pipe', terms.pipeRadiiMm)}${cell('insulation', terms.insulationMm, note('Insulation thickness', ''))}${cell('flange', terms.flangeMm, note('Flange OD', flangeBasis))}${cell('base', terms.baseMm, rules.sources.clearanceMm)}${cell('guide', terms.guideIncreaseMm, formatMm(combinedGuideMm) + ' ' + rules.values.guideRule)}${cell('bracket', terms.bracketMm, rules.sources.bracketMm)}${cell('thermal', terms.movementMm, note('Thermal growth', rules.values.movementRule === 'fixed' ? 'Fixed allowance' : 'Axial growth × factor'))}</tr>`;
  }).join('');
  return `<details class="sd-loop-summary-details sd-spacing-allowances" open><summary>Allowance breakdown (mm)</summary>
    <div class="sd-spacing-scroll" tabindex="0" role="region" aria-label="Spacing allowances in millimeters"><table class="sd-table sd-spacing-summary"><thead><tr><th>Pair</th><th>Pipe radii</th><th>Insulation</th><th>Flange</th><th>Base</th><th>Guide above base</th><th>Bracket</th><th>Movement</th></tr></thead><tbody>${rows}</tbody></table></div></details>
    <details class="sd-loop-summary-details"><summary>Inputs and rule sources</summary>${layout.spacingBreakdowns.map(renderPairSources).join('')}</details>`;
}

function renderPairSources(pair) {
  const { rules, operands, formula, missing } = pair.audit;
  const ruleItems = Object.entries(rules.values).map(([key, value]) => `<li>${esc(spacingRuleFields[key].label)} · ${esc(spacingRuleFields[key].options?.[value] ?? value)} · ${esc(rules.sources[key])}</li>`).join('');
  const lineItems = operands.map(l => `<li>${esc(l.lineId)} · Pipe OD ${formatMm(l.pipeOd.mm)} mm (${esc(l.pipeOd.catalogRowId ?? l.pipeOd.source)}) · Insulation ${formatMm(l.insulation.enteredMm)} mm · Flange OD ${formatMm(l.flange.mm)} mm (${esc(l.flange.catalogRowId ?? l.flange.source)}) · Guide ${formatMm(l.guide.mm)} mm (${esc(l.guide.source)}) · Axial growth ${formatMm(l.growth.mm)} mm</li>`).join('');
  return `<details><summary>${esc(pair.leftId)} ↔ ${esc(pair.rightId)}</summary><p>${esc(formula)}</p><ul>${lineItems}${ruleItems}</ul>
    ${missing.length ? `<p>Incomplete inputs · ${esc(missing.map(x => x.lineId + ' ' + x.field).join(', '))}</p>` : ''}</details>`;
}

export function renderPlanViewDock(state, layoutResult, preview) {
  const ui = state.ui || {};
  const open = ui.planViewOpen !== false;
  const width = ui.planViewWidth || 360;
  const tiers = layoutResult?.tiers || {};
  const svgW = Math.max(210, width - 28);

  const cards = open ? Object.keys(tiers).map((tierNum) => {
    const tierLayout = (layoutResult?.layout || []).filter((l) => l.tier === Number(tierNum));
    const real=tierLayout.filter(item=>!item.isFutureSlot).length,reserved=tierLayout.some(item=>item.emptyTierReservation);
    return `<div class="sd-minimap-card">
      <div class="sd-minimap-title"><span>Tier ${esc(tierNum)} · ${reserved?'Future space':real+(real===1?' line':' lines')}</span><button type="button" data-minimap-open-tier="${esc(tierNum)}" aria-label="Open tier ${esc(tierNum)} plan">Plan</button></div>
      ${renderPlanMiniMapSvg(tierLayout, layoutResult?.width_mm, state.lines, state.loopResults, svgW,{...preview,selectedLineId:state.selectedLineId})}
    </div>`;
  }).join('') : '';

  return `${open ? '<div id="sd-plan-resizer" class="sd-splitter" role="separator" aria-orientation="vertical" title="Drag to resize Plan View"></div>' : ''}
  <aside id="sd-plan-dock" class="sd-plan-dock ${open ? '' : 'collapsed'}" style="width:${open ? width : 38}px" aria-label="Plan view minimaps">
    <div class="sd-plan-head">
      ${open ? '<span>Plan View (Per Tier)</span>' : ''}
      <button type="button" class="sd-mini-btn" data-sd-ui="planViewOpen" aria-expanded="${open}" aria-label="${open ? 'Collapse Plan View' : 'Expand Plan View'}" title="${open ? 'Collapse Plan View' : 'Expand Plan View'}">${open ? '⇥' : '⇤'}</button>
    </div>
    ${open ? `<div class="sd-plan-body">${cards}</div>` : ''}
  </aside>`;
}
