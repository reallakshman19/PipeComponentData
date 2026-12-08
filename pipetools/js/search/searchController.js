import { parseEngineeringSearch } from './parser.js';
import { queryTokenForFacet } from './searchFacets.js';
import { loadRuntimeSearchIndex } from './searchIndexLoader.js';

const COMP_WORD_RE = /\b(?:VALVE|VALVES|VLV|PIPE|PIPES|FLANGE|FLANGES|FLG|FITTING|FITTINGS|FIT|GASKET|GASKETS|GSK|SUPPORT|SUPPORTS|SUP|REDUCER|REDUCERS|RED|OLET|OLETS)\b/gi;
const SUBTYPE_KEYS = ['subtype', 'valveType', 'flangeType', 'fittingType', 'reducerType', 'oletType', 'gasketType', 'supportKind'];

export function mergeSearchQuery(currentQuery, facetKey, facetToken) {
  let base = String(currentQuery ?? '').trim();
  if (!base) return String(facetToken ?? '').trim();
  if (facetKey === 'component') {
    base = base.replace(COMP_WORD_RE, '').replace(/\s+/g, ' ').trim();
    return base ? `${facetToken} ${base}`.trim() : String(facetToken ?? '').trim();
  }
  const cleanTok = String(facetToken ?? '').trim();
  if (!cleanTok) return base;
  return `${base} ${cleanTok}`.replace(/\s+/g, ' ').trim();
}

export function removeFacetFromQuery(currentQuery, facetKey) {
  const parsed = parseEngineeringSearch(currentQuery);
  const nextFilters = { ...parsed.filters };
  if (facetKey === 'subtype' || SUBTYPE_KEYS.includes(facetKey)) {
    for (const k of SUBTYPE_KEYS) delete nextFilters[k];
  } else if (facetKey === 'component') {
    delete nextFilters.component;
    for (const k of SUBTYPE_KEYS) delete nextFilters[k];
  } else if (facetKey === 'nps' || facetKey === 'dn') {
    delete nextFilters.nps;
    delete nextFilters.dn;
  } else {
    delete nextFilters[facetKey];
  }
  const tokens = [];
  if (nextFilters.component) tokens.push(nextFilters.component);
  for (const k of SUBTYPE_KEYS.slice(1)) {
    if (nextFilters[k]) tokens.push(queryTokenForFacet('subtype', nextFilters[k]));
  }
  if (nextFilters.endType) tokens.push(nextFilters.endType);
  if (nextFilters.facing) tokens.push(nextFilters.facing);
  if (nextFilters.classRating) tokens.push(queryTokenForFacet('classRating', nextFilters.classRating));
  if (nextFilters.schedule) tokens.push(queryTokenForFacet('schedule', nextFilters.schedule));
  if (nextFilters.nps) tokens.push(queryTokenForFacet('nps', nextFilters.nps));
  if (nextFilters.dn) tokens.push(`DN${nextFilters.dn}`);
  return tokens.join(' ').trim();
}

export function createSearchController(ctx) {
  const { state, getPipeSpecState, setPipeSpecState, getLoadToken, bumpLoadToken, runPipeSpecSearch, applySearchResultToState, reducePipeSpecState, applyFilters, loadFamilyRows, syncStateFromPipeSpec, requestRender, persistSession } = ctx;

  async function executeSearch(rawQuery, switchTab = false) {
    const query = String(rawQuery ?? '').trim();
    const token = bumpLoadToken();
    const input = document.getElementById('global-search');
    if (input && input.value.trim() !== query) input.value = query;

    if (!query) {
      setPipeSpecState(reducePipeSpecState(getPipeSpecState(), { type: 'CLEAR_SEARCH' }));
      applyFilters();
      persistSession?.();
      if (switchTab && state.activeModule !== 'PipeSpec DB') state.activeModule = 'PipeSpec DB';
      requestRender();
      return;
    }

    const indexRows = await loadRuntimeSearchIndex().catch(() => []);
    if (token !== getLoadToken()) return;

    const pool = indexRows.length ? indexRows : state.allRows;
    const globalRes = runPipeSpecSearch(query, pool, { disableFallback: indexRows.length > 0 });
    const targetComp = pickTargetComponent(globalRes, state.loadedComponent);

    if (targetComp && targetComp !== state.loadedComponent) {
      const rows = await loadFamilyRows(targetComp);
      if (token !== getLoadToken()) return;
      state.allRows = rows;
      state.loadedComponent = targetComp;
      setPipeSpecState(reducePipeSpecState(getPipeSpecState(), { type: 'SET_COMPONENT', value: targetComp }));
    }

    const familyRes = targetComp ? runPipeSpecSearch(query, state.allRows) : { ...globalRes, rows: [] };
    const mergedRes = {
      ...familyRes,
      parsed: {
        ...globalRes.parsed,
        filters: { ...globalRes.parsed?.filters, ...(targetComp ? { component: targetComp } : {}) },
      },
      facets: indexRows.length ? globalRes.facets : familyRes.facets,
      globalCount: globalRes.rows.length,
    };

    let nextSpec = applySearchResultToState(getPipeSpecState(), mergedRes);
    if (!nextSpec.selectedRowId && familyRes.rows[0]) {
      nextSpec = reducePipeSpecState(nextSpec, { type: 'SELECT_ROW', value: familyRes.rows[0].id });
    }
    setPipeSpecState(nextSpec);
    state.rows = familyRes.rows;
    syncStateFromPipeSpec();
    persistSession?.();
    if (switchTab && state.activeModule !== 'PipeSpec DB') state.activeModule = 'PipeSpec DB';
    requestRender();
  }

  function bindInput() {
    const input = document.getElementById('global-search');
    const goBtn = document.getElementById('search-go-btn');
    if (!input) return;
    let timer;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { void executeSearch(input.value, false); }, 130); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); void executeSearch(input.value, true); } });
    goBtn?.addEventListener('click', () => { clearTimeout(timer); void executeSearch(input.value, true); });
  }

  function applyFacet(facetKey, facetValue, facetToken) {
    const input = document.getElementById('global-search');
    const next = mergeSearchQuery(input?.value ?? getPipeSpecState().searchQuery, facetKey, facetToken || facetValue);
    void executeSearch(next, true);
  }

  function removeFacet(facetKey) {
    const input = document.getElementById('global-search');
    const next = removeFacetFromQuery(input?.value ?? getPipeSpecState().searchQuery, facetKey);
    void executeSearch(next, false);
  }

  return { executeSearch, bindInput, applyFacet, removeFacet };
}

function pickTargetComponent(globalRes, loadedComponent) {
  const explicit = globalRes.parsed?.filters?.component;
  if (explicit) return explicit;
  const comps = globalRes.facets?.components ?? [];
  if (!comps.length) return loadedComponent || null;
  if (comps.length === 1) return comps[0].value;
  if (loadedComponent && comps.some((c) => c.value === loadedComponent)) return loadedComponent;
  return [...comps].sort((a, b) => b.count - a.count)[0].value;
}
