import { planSmartTierFix, SMART_TIER_DIVISORS } from '../../../src/engine/rack/smartTier.js';
import { esc } from './units.js';

export function renderSmartTierControls(state) {
  const open = Boolean(state.ui?.smartTierPreviewOpen);
  const { size, temperatureC } = SMART_TIER_DIVISORS;
  const policy = `<p>Process and liquid → Tier 1. Gas and utilities → Tier 2. Flare → Tier 3.</p>
    <div class="sd-formula-box">Placement score = (NPS / ${size}) × (max(0, operating °C) / ${temperatureC})</div>`;
  const toggle = `<button type="button" class="sd-mini-btn" data-sd-action="smart-tier-fix" aria-expanded="${open}">${open ? 'Hide tier preview' : 'Preview Smart Tier Fix'}</button>`;
  if (!open) return `<div class="sd-kv-list">${policy}${toggle}</div>`;

  const { rows, changed, numTiers } = planSmartTierFix(state.lines, state.structuralSettings, state.globalSettings);
  const moves = rows.filter(row => row.from !== row.to).length;
  const status = !changed ? 'No automatic changes available.' : moves ? `${moves} proposed tier ${moves === 1 ? 'move' : 'moves'} across ${numTiers} tiers.`
    : 'Tier assignments match. Apply ranks automatic placement within each tier.';
  const items = rows.map(row => `<tr data-smart-tier-line="${esc(row.id)}"><th scope="row">${esc(row.id)}</th><td>${row.from} → ${row.to}</td><td>${row.kept ? esc(row.kept) : row.changed ? `Score ${row.weights.score.toFixed(3)}` : 'Current'}</td></tr>`).join('');
  return `<div class="sd-kv-list">${policy}${toggle}<div data-smart-tier-preview><p role="status">${status}</p>
    <table class="sd-table"><thead><tr><th>Line</th><th>Tier</th><th>Placement</th></tr></thead><tbody>${items}</tbody></table></div>
    <button type="button" class="sd-amber-btn" data-sd-apply-tier-plan ${changed ? '' : 'disabled'}>Apply tier plan</button></div>`;
}

export function bindSmartTierControls(root, state, dispatch) {
  root.querySelector('[data-sd-action="smart-tier-fix"]')?.addEventListener('click', () => {
    dispatch({ type: 'UPDATE_UI', patch: { smartTierPreviewOpen: !state.ui?.smartTierPreviewOpen } });
  });
  root.querySelector('[data-sd-apply-tier-plan]')?.addEventListener('click', () => dispatch({ type: 'APPLY_SMART_TIER_FIX' }));
}
