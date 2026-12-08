import { buildComponentUrls, getComponentEntry } from './catalogLoader.js';
import { readCache, writeCache } from './cacheStore.js';
import { loadedRows, emptyRows, makeIssue } from './resultState.js';
import { normalizeRows } from './rowNormalizer.js';
import { canonicalCatalogRows,catalogIdentityConflicts } from '../../../src/db/runtimeCatalog.js';

export async function loadComponentRows(component, options = {}) {
  const root = options.root ?? '..';
  const dbIndex = options.dbIndex ?? null;
  const entry = getComponentEntry(component, dbIndex);
  if (!entry) return emptyRows(makeIssue('UNKNOWN_COMPONENT', `Unknown component ${component}`));

  const urls = buildComponentUrls(root, entry.key, dbIndex);
  const cacheKey = urls.join('|');
  const cached = readCache(cacheKey);
  if (cached) return cached;

  try {
    const loaded = await Promise.all(urls.map(async url => {
      try { return await fetchPayload(url); }
      catch (cause) { return { url, issue: makeIssue('LOAD_EXCEPTION', cause.message, { url }) }; }
    }));
    const available = loaded.filter(item => !item.issue);
    const issues = loaded.filter(item => item.issue).map(item => item.issue);
    const raw=available.flatMap(item=>item.rows),identityConflicts=catalogIdentityConflicts(raw),byId=new Map(identityConflicts.map(x=>[x.id,x]));
    const rows=normalizeRows(canonicalCatalogRows(raw)).map(row=>byId.has(row.id)?{...row,catalogIdentityConflict:byId.get(row.id)}:row);
    const metadata = { identityConflicts,sources: available.map(item => item.url), sourceCount: available.length, expectedSourceCount: urls.length,
      unavailableSources: loaded.filter(item => item.issue).map(item => item.url), catalogSource: entry.source ?? 'fallback-catalog' };
    // Preserve usable records; do not cache incomplete catalogs or hide missing precedence sources.
    if (issues.length) return { rows, metadata, issues };
    return writeCache(cacheKey, loadedRows(rows, metadata));
  } catch (cause) {
    return emptyRows(makeIssue('LOAD_EXCEPTION', cause.message, { urls }));
  }
}

async function fetchPayload(url) {
  const response = await fetch(url);
  if (!response.ok) return { url, issue: makeIssue('LOAD_FAILED', `HTTP ${response.status}`, { url }) };
  const payload = await response.json();
  if (!Array.isArray(payload?.rows)) return { url, issue: makeIssue('INVALID_PACK', 'Catalog rows array unavailable', { url }) };
  return { url, rows: payload.rows, metadata: payload.metadata ?? payload.summary ?? {} };
}

