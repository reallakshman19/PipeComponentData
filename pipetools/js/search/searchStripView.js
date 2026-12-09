import { queryTokenForFacet } from './searchFacets.js';

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

export function renderSearchStrip(state) {
  if (!state.search) return '';
  const total = state.search.globalCount ?? state.rows?.length ?? 0;
  const chips = (state.search.chips ?? []).map((chip) => {
    const key = chip.key || chipKeyForLabel(chip.label);
    return `<button type="button" class="chip search-chip active" data-remove-facet="${esc(key)}" title="Click to remove ${esc(chip.label)} filter">${esc(chip.label)}: ${esc(chip.value)} <span aria-hidden="true">×</span></button>`;
  }).join('');

  const facetGroups = (state.search.facets?.groups ?? []).map((group) => {
    const buttons = group.items.map((item) => {
      const token = queryTokenForFacet(group.key, item.value);
      const cls = group.key === 'nps' ? 'seg-btn facet-btn size-pill' : 'seg-btn facet-btn';
      return `<button type="button" class="${cls}" data-facet-key="${esc(group.key)}" data-facet-value="${esc(item.value)}" data-facet-token="${esc(token)}">${esc(item.display)} <small>${item.count}</small></button>`;
    }).join('');
    return `<div class="facet-group" data-facet-group="${esc(group.key)}"><span class="segment-label">${esc(group.label)}</span>${buttons}</div>`;
  }).join('');

  const emptyNote = total === 0
    ? `<span class="search-empty-note">No exact database match for "${esc(state.search.query)}" — try removing a filter or changing size/rating.</span>`
    : '';
  const warnings = [state.searchWarning, ...(state.search.warnings ?? [])].filter(Boolean).map(w=>`<span class="search-empty-note" role="status">${esc(w)}</span>`).join('');
  const clearBtn = '<button type="button" class="seg-btn search-clear-btn" data-clear-search="true">Clear search</button>';

  return `<section class="strip search-strip" data-search-strip="true"><div class="strip-title">Search</div><div class="search-strip-body">
    <div class="segment-row search-active-row"><span class="chip search-query-pill">"${esc(state.search.query)}" · ${total} match${total === 1 ? '' : 'es'}</span>${chips}${emptyNote}${warnings}${clearBtn}</div>
    ${facetGroups ? `<div class="search-facet-groups" data-dynamic-facets="true">${facetGroups}</div>` : ''}
  </div></section>`;
}

export function bindSearchStripActions(host, actions) {
  if (!host) return;
  host.querySelectorAll('[data-facet-token]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.applySearchFacet?.(btn.dataset.facetKey, btn.dataset.facetValue, btn.dataset.facetToken);
    });
  });
  host.querySelectorAll('[data-remove-facet]').forEach((btn) => {
    btn.addEventListener('click', () => {
      actions.removeSearchFacet?.(btn.dataset.removeFacet);
    });
  });
  host.querySelector('[data-clear-search]')?.addEventListener('click', () => actions.clearSearchOnly?.());
}

export function buildQuickSizePillsHtml(values = [], selected = null, displayFn = (v) => `${v}"`) {
  if (!values.length || values.length > 24) return '';
  return `<div class="size-quick-rail" data-size-quick-rail="true">${values.map((v) =>
    `<button type="button" class="seg-btn size-pill ${String(selected) === String(v) ? 'active' : ''}" data-group="nps" data-card="${esc(v)}">${esc(displayFn(v))}</button>`,
  ).join('')}</div>`;
}

function chipKeyForLabel(label) {
  return ({
    Component: 'component', Type: 'subtype', End: 'endType', Facing: 'facing',
    Class: 'classRating', Size: 'nps', DN: 'dn', Schedule: 'schedule', Warning: 'warning',
  })[label] ?? 'subtype';
}
