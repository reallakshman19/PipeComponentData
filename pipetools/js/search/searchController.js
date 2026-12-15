import { parseEngineeringSearch } from './parser.js';
import { queryTokenForFacet } from './searchFacets.js';
import { loadRuntimeSearchIndex } from './searchIndexLoader.js';

const SUBTYPE_KEYS = ['subtype', 'valveType', 'flangeType', 'fittingType', 'reducerType', 'oletType', 'gasketType', 'supportKind'];

export function mergeSearchQuery(currentQuery, facetKey, facetToken) {
  let base = String(currentQuery ?? '').trim();
  if (!base) return String(facetToken ?? '').trim();
  const previous = parseEngineeringSearch(base);
  base = removeFacetFromQuery(base, facetKey);
  if(facetKey==='component' && previous.ambiguousComponents?.length && String(facetToken).toUpperCase()==='VALVE')base += ' FLANGED';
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
  if(parsed.ambiguousComponents?.length && facetKey!=='component')tokens.push('FL');
  if (nextFilters.component) tokens.push(queryTokenForFacet('component',nextFilters.component));
  for (const k of SUBTYPE_KEYS) {
    if (nextFilters[k]) tokens.push(queryTokenForFacet('subtype', nextFilters[k]));
  }
  if (nextFilters.endType) tokens.push(nextFilters.endType);
  if (nextFilters.facing) tokens.push(nextFilters.facing);
  if (nextFilters.classRating) tokens.push(queryTokenForFacet('classRating', nextFilters.classRating));
  if (nextFilters.schedule) tokens.push(queryTokenForFacet('schedule', nextFilters.schedule));
  if (nextFilters.pressureRating) tokens.push(nextFilters.pressureRating);
  if (nextFilters.standard && /^(?:BS 10 Table |API 6B$)/i.test(nextFilters.standard)) tokens.push(nextFilters.standard);
  if (nextFilters.nps) tokens.push(queryTokenForFacet('nps', nextFilters.nps));
  if (nextFilters.dn) tokens.push(`DN${nextFilters.dn}`);
  return tokens.join(' ').trim();
}

export function createSearchController(ctx) {
  let timer, previousBrowsableFamily;
  const { state, getPipeSpecState, setPipeSpecState, getLoadToken, bumpLoadToken, runPipeSpecSearch, applySearchResultToState, reducePipeSpecState, applyFilters, loadFamilyRows, syncStateFromPipeSpec, requestRender, persistSession } = ctx;

  async function executeSearch(rawQuery, switchTab = false) {
    const query = String(rawQuery ?? '').trim();
    const token = bumpLoadToken();
    const input = document.getElementById('global-search');
    if (input && input.value.trim() !== query) input.value = query;

    if (!query) {
      let component = getPipeSpecState().filters.component;
      if(component==='SUPPORT'&&previousBrowsableFamily){component=previousBrowsableFamily;setPipeSpecState(reducePipeSpecState(getPipeSpecState(),{type:'SET_COMPONENT',value:component}));}
      if(component && (state.loadingComponent || state.loadedComponent !== component)) {
        const rows = await loadFamilyRows(component);
        if(token !== getLoadToken())return;
        state.allRows=rows; state.loadedComponent=component; state.loadingComponent=null;
      }
      state.searchWarning='';
      setPipeSpecState(reducePipeSpecState(getPipeSpecState(), { type: 'CLEAR_SEARCH' }));
      applyFilters();
      persistSession?.();
      if (switchTab && state.activeModule !== 'PipeSpec DB') state.activeModule = 'PipeSpec DB';
      requestRender();
      return;
    }

    const indexRows = await loadRuntimeSearchIndex().catch(() => []);
    const indexUnavailable = !indexRows.length;
    if (token !== getLoadToken()) return;

    state.searchWarning = indexUnavailable ? 'Global search index unavailable; results limited to the selected catalog family.' : '';
    const pool = indexRows.length ? indexRows : state.allRows;
    const globalRes = runPipeSpecSearch(query, pool, { disableFallback: indexRows.length > 0 });
    const currentFamily=getPipeSpecState().filters.component;
    if(currentFamily&&currentFamily!=='SUPPORT')previousBrowsableFamily=currentFamily;
    const targetComp = pickTargetComponent(globalRes, state.loadedComponent || currentFamily);

    if (targetComp && (targetComp !== state.loadedComponent || state.loadingComponent)) {
      const rows = await loadFamilyRows(targetComp);
      if (token !== getLoadToken()) return;
      state.allRows = rows;
      state.loadedComponent = targetComp;
      state.loadingComponent = null;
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

    if (indexUnavailable && targetComp) {
      mergedRes.globalCount = familyRes.rows.length;
      mergedRes.facets = familyRes.facets;
    }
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

  return { executeSearch, bindInput, applyFacet, removeFacet, cancelPending: () => clearTimeout(timer) };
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
