import { buildComponentUrls } from '../loaders/catalogLoader.js';
import { loadComponentRows } from '../loaders/componentLoader.js';
import { esc } from './units.js';

const families = { PIPE: 'pipeCatalogRows', FLANGE: 'flangeCatalogRows' };
const pending = new WeakMap();

export function ensureSectionCatalogLoaded(state, dataRoot, onChange) {
  const dbIndex = state.dbIndex;
  const entries = Object.entries(families).map(([family, field]) => ({
    family, field, key: JSON.stringify(buildComponentUrls(dataRoot, family, dbIndex)),
  }));
  const key = JSON.stringify(entries.map((entry) => entry.key));
  if (pending.get(state)?.key === key) return pending.get(state).promise;

  const status = state.sectionCatalogStatus ??= {};
  const needed = entries.filter((entry) => status[entry.family]?.key !== entry.key || status[entry.family]?.state !== 'READY');
  if (!needed.length) return Promise.resolve();
  const ticket = { key };
  for (const entry of needed) {
    const sameSource = status[entry.family]?.key === entry.key;
    if (!sameSource) state[entry.field] = [];
    status[entry.family] = { key: entry.key, state: 'LOADING', issues: sameSource ? status[entry.family].issues : [] };
  }
  state.sectionCatalogLoaded = false;
  ticket.promise = Promise.allSettled(needed.map(({ family }) => loadComponentRows(family, { root: dataRoot, dbIndex })))
    .then((results) => {
      if (pending.get(state) !== ticket) return;
      for (const [i, { family, field, key: sourceKey }] of needed.entries()) {
        const result = results[i];
        const rows = result.value?.rows ?? [];
        const issues = result.status === 'fulfilled' ? [...(result.value.issues ?? [])]
          : [{ message: result.reason?.message ?? String(result.reason) }];
        if (!rows.length && !issues.length) issues.push({ message: 'Catalog returned no rows.' });
        state[field] = rows;
        status[family] = { key: sourceKey, state: issues.length ? (rows.length ? 'PARTIAL' : 'UNAVAILABLE') : 'READY', issues };
      }
      state.sectionCatalogLoaded = entries.every(({ family }) => status[family]?.state === 'READY');
      pending.delete(state);
      onChange?.();
    });
  pending.set(state, ticket);
  onChange?.();
  return ticket.promise;
}

export function renderSectionCatalogStatus(state) {
  const status = Object.entries(state.sectionCatalogStatus ?? {});
  const loading = status.some(([, family]) => family.state === 'LOADING');
  const problems = status.filter(([, family]) => family.issues.length);
  if (!problems.length) return loading ? '<p class="muted" role="status">Loading rack catalog…</p>' : '';
  const list = problems.flatMap(([name, family]) => family.issues.map((issue) => {
    const url = issue.context?.url;
    return `<li>${esc(name)} · ${esc(issue.message)}${url ? ` · ${esc(url)}` : ''}</li>`;
  })).join('');
  return `<div class="sd-alert-banner" data-section-catalog-status><details><summary>Incomplete rack catalog · ${problems.map(([name]) => esc(name)).join(', ')}</summary><ul>${list}</ul></details><button type="button" data-section-catalog-retry${loading?' disabled':''}>${loading?'Retrying…':'Retry catalog'}</button></div>`;
}

export function bindSectionCatalogRetry(root, retry) {
  root.querySelector('[data-section-catalog-retry]')?.addEventListener('click', () => retry?.());
}
