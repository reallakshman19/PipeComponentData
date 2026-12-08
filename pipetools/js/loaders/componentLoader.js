import { buildComponentUrls, getComponentEntry } from './catalogLoader.js';
import { readCache, writeCache } from './cacheStore.js';
import { loadedRows, emptyRows, makeIssue } from './resultState.js';
import { normalizeRows } from './rowNormalizer.js';
import { canonicalCatalogRows } from '../../../src/db/runtimeCatalog.js';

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
    const loaded = await Promise.all(urls.map((url) => fetchPayload(url)));
    const failed = loaded.find((item) => item.issue);
    if (failed) return emptyRows(failed.issue);
    const rows = normalizeRows(canonicalCatalogRows(loaded.flatMap((item) => item.rows)));
    const metadata = { sources: loaded.map((item) => item.url), sourceCount: loaded.length, catalogSource: entry.source ?? 'fallback-catalog' };
    return writeCache(cacheKey, loadedRows(rows, metadata));
  } catch (cause) {
    return emptyRows(makeIssue('LOAD_EXCEPTION', cause.message, { urls }));
  }
}

async function fetchPayload(url) {
  const response = await fetch(url);
  if (!response.ok) return { url, issue: makeIssue('LOAD_FAILED', `HTTP ${response.status}`, { url }) };
  const payload = await response.json();
  return { url, rows: payload.rows ?? [], metadata: payload.metadata ?? payload.summary ?? {} };
}

