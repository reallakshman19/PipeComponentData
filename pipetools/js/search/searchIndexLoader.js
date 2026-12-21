import { projectCatalogIdentity } from '../catalogIdentity.js';
const DEFAULT_SEARCH_INDEX_URL = './data/search-index.json';

let cachedRowsPromise = null;

export async function loadRuntimeSearchIndex(options = {}) {
  const url = options.url ?? DEFAULT_SEARCH_INDEX_URL;
  if (!options.forceReload && cachedRowsPromise) return cachedRowsPromise;
  const loader = (async () => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Search index HTTP ${response.status}`);
    const payload = await response.json();
    return expandSearchIndexEntries(payload.entries ?? []);
  })().catch(() => {
    cachedRowsPromise = null;
    return [];
  });
  if (!options.forceReload) cachedRowsPromise = loader;
  return loader;
}

export function expandSearchIndexEntries(entries = []) {
  return entries.map((e) => projectCatalogIdentity({
    id: e.id,
    componentType: e.c,
    subtype: e.sub ?? null,
    valveType: e.c === 'VALVE' ? e.sub : null,
    flangeType: e.c === 'FLANGE' ? e.sub : null,
    fittingType: e.c === 'FITTING' ? e.sub : null,
    reducerType: e.c === 'REDUCER' ? e.sub : null,
    oletType: e.c === 'OLET' ? e.sub : null,
    supportKind: e.c === 'SUPPORT' ? e.sub : null,
    type: e.sub ?? e.c,
    endType: e.end ?? null,
    facing: e.fac ?? null,
    classRating: e.cls ?? null,
    ...(e.pr != null ? {pressureRating:e.pr} : {}),
    nps: e.nps ?? null,
    largeNps: e.lnps ?? null,
    smallNps: e.snps ?? null,
    ...(e.inps != null ? {inletNps:e.inps,inletClassRating:e.cls} : {}),
    ...(e.onps != null ? {outletNps:e.onps} : {}),
    ...(e.ocls != null ? {outletClassRating:e.ocls} : {}),
    dn: e.dn ?? null,
    schedule: e.sch ?? null,
    ...(e.mf ? {materialFamily:e.mf} : {}),
    ...(e.mat ? {material:e.mat} : {}),
    standard: e.std ?? null,
    dataStatus: e.st ?? 'PARTIAL',
    fromSearchIndex: true,
  }));
}
