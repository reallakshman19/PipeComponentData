import {mapSectionLineToSpanPatch} from './pipeSpan/continuousModel.js';
import {restoreRackSpanStudy} from './pipeSpan/rackSpanExchange.js';
import {createSpanProject} from './pipeSpan/project.js';
import { DEFAULT_SPAN_INPUT, DISABLED_MODULES, MODULES } from './data.js';
import { createInitialBundleState, hydrateBundleFromHandoff, toggleBundleUnits } from './bundle/bundleState.js';
import { disposeBundleMain } from './bundle/bundleView.js';
import { getDbFamilies, loadDbIndex } from './db/dbIndex.js';
import { toBundleHandoff, toPipeSpanHandoff } from './handoff/pipeHandoff.js';
import { loadComponentRows } from './loaders/componentLoader.js';
import {createPipeSpanActions} from './pipeSpan/componentCatalog.js';
import { applySearchResultToState, runPipeSpecSearch } from './pipespecAdapters.js';
import { filterPipeSpecRows } from './pipespecFilters.js';
import { actionFromFilterKey, createInitialPipeSpecState, reducePipeSpecState, selectedRowForId } from './pipespecState.js';
import { renderDashboards, renderMain, renderSelectionPanels, renderTabs } from './render.js?v=unified-workbench-v1';
import { createSearchController } from './search/searchController.js';
import { createInitialSectionDesignerState } from './sectionDesigner/state.js';
import { applySectionDesignerAction, ensureSectionCatalogLoaded } from './sectionDesigner/ui.js';
import { applyTheme, loadSettings, resetSettings as resetStoredSettings, saveSettings, toggleTheme as toggleStoredTheme } from './settings/settingsStore.js';
import { createNetworkStressJobActions } from './network3d/stressJobActions.js';
import { restoreEngineeringProjectState } from './network3d/projectStore.js';
import { captureSessionSnapshot, restoreSessionOnBoot } from './storage/sessionRestore.js';
import { updateUiScope } from './uiScopePatch.js';
import { bindDelegatedCopyButtons } from './utils/copyHelper.js';
import { applyValveCanvasPolicy } from './valveCanvasPolicy.js';
const DATA_ROOT = '..';
const DB_INDEX_URL = './data/db-index.json';
const renderGuard = { active: false, queued: false, burst: 0 };
const disabledModules = new Set(DISABLED_MODULES);
const initialSettings = loadSettings();
applyTheme(initialSettings.theme);

let loadToken = 0;
let pipeSpecState = createInitialPipeSpecState({ filters: { component: 'VALVE', subtype: 'GATE', endType: 'FLANGED', facing: 'RF', classRating: '150' } });

const state = {
  modules: MODULES,
  activeModule: 'PipeSpec DB',
  filters: {},
  settings: initialSettings,
  tablePrefs: { showAllColumns: initialSettings.tableShowAllColumns, compact: initialSettings.tableCompact, layout: initialSettings.pipeSpecLayout },
  spanInput: { ...DEFAULT_SPAN_INPUT, ...initialSettings.pipeSpanDefaults },
  bundleState: createInitialBundleState(initialSettings),
  search: null, dbLoadIssues: {}, dbIndex: null, dbFamilies: [], currentDbFamily: null,
  loadedComponent: null, loadingComponent: null, allRows: [], rows: [],
  selectedId: null, selectedRow: null,
  pipeCatalogRows: [], flangeCatalogRows: [], sectionCatalogLoaded: false,spanComponentRows:[],spanComponentLoading:false,
  sectionDesigner: createInitialSectionDesignerState('default'),
  network3d: { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '', ...restoreEngineeringProjectState() },
};
function applyPrefsSnapshot(next, spanBase = state.spanInput) {
  applyTheme(next.theme);
  state.settings = next;
  state.tablePrefs = { showAllColumns: next.tableShowAllColumns, compact: next.tableCompact, layout: next.pipeSpecLayout };
  state.spanInput = { ...spanBase, ...next.pipeSpanDefaults };
}

const actions = {
  setModule(name) {
    if (!name || disabledModules.has(name) || state.activeModule === name) return;
    if (state.activeModule === '2D Bundle Calc') disposeBundleMain();
    state.activeModule = name;
    syncStateFromPipeSpec();
    persistSession();
    if (name === 'Section Designer' || name === '3D Stress & Network' || name === '2D Bundle Calc' || name === 'Pipe Span') void ensureSectionCatalogLoaded(state, DATA_ROOT, requestRender);
    requestRender();
  },
  setFilter(key, value) {
    searchController.cancelPending();
    if (key === 'component') { void setComponent(value); return; }
    if (!state.loadingComponent) ++loadToken;
    if (pipeSpecState.searchQuery) {
      pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'CLEAR_SEARCH' });
      const input = document.getElementById('global-search'); if (input) input.value = '';
    }
    const before = JSON.stringify(pipeSpecState.filters);
    pipeSpecState = reducePipeSpecState(pipeSpecState, actionFromFilterKey(key, value));
    if (JSON.stringify(pipeSpecState.filters) === before && pipeSpecState.selectedRowId) return;
    state.search = null;
    applyFilters();
    persistSession();
    requestRender();
  },
  clearFilters() {
    searchController.cancelPending(); if (!state.loadingComponent) ++loadToken;
    const comp = pipeSpecState.filters.component || state.loadedComponent || 'VALVE';
    pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'CLEAR_SEARCH' });
    pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'SET_COMPONENT', value: comp });
    const input = document.getElementById('global-search');
    if (input) input.value = '';
    if (state.loadedComponent !== comp) { void setComponent(comp, true); return; }
    state.search = null;
    applyFilters();
    persistSession();
    requestRender();
  },
  selectRow(id) {
    if (pipeSpecState.selectedRowId === id) return;
    pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'SELECT_ROW', value: id });
    syncStateFromPipeSpec();
    persistSession();
    if (state.activeModule === 'PipeSpec DB' && document.querySelector('#table-frame tbody')) {
      renderSelectionPanels(state, actions);
      applyValveCanvasPolicy(state.selectedRow);
      return;
    }
    requestRender();
  },
  toggleTableCols() { state.tablePrefs.showAllColumns = !state.tablePrefs.showAllColumns; requestRender(); },
  toggleTableDensity() { state.tablePrefs.compact = !state.tablePrefs.compact; requestRender(); },
  setPipeSpecLayout(layout) { state.tablePrefs.layout = layout; requestRender(); },
  ...createPipeSpanActions(state,DATA_ROOT,requestRender,DEFAULT_SPAN_INPUT),
  updateBundleState(updater) {
    state.bundleState = typeof updater === 'function' ? updater(state.bundleState) : { ...state.bundleState, ...updater };
    requestRender();
  },
  setBundleUnits(units) {
    state.bundleState = toggleBundleUnits(state.bundleState, units);
    state.settings = saveSettings({ bundleUnits: state.bundleState.units });
    requestRender();
  },
  openRackSpanStudy(id) {
    const line=state.sectionDesigner.lines.find(l=>l.id===id);if(!line)return;
    const project=line.pipeSpanStudy?restoreRackSpanStudy(line.pipeSpanStudy,id):createSpanProject({...DEFAULT_SPAN_INPUT,...state.settings.pipeSpanDefaults,...mapSectionLineToSpanPatch(line,state.sectionDesigner.globalSettings,{pipeRows:state.pipeCatalogRows})},{pipeRows:state.pipeCatalogRows,componentRows:state.spanComponentRows},{name:'Rack '+id+' — Pipe Span'});
    actions.replaceSpanProject(project);actions.setModule('Pipe Span');
  },
  handoffToPipeSpan(row) {
    const handoff = toPipeSpanHandoff(row);
    if (!handoff.ok) return;
    state.spanInput = { ...state.spanInput, ...handoff.spanPatch };
    actions.setModule('Pipe Span');
  },
  handoffToBundle(row) {
    const handoff = toBundleHandoff(row);
    if (!handoff.ok) { state.handoffWarning = handoff.reason; requestRender(); return; }
    state.handoffWarning = null;
    state.bundleState = hydrateBundleFromHandoff(state.bundleState, handoff);
    actions.setModule('2D Bundle Calc');
  },
  toggleTheme() {
    state.settings = toggleStoredTheme();
    requestRender();
  },
  updateSettings(patch) {
    const next = saveSettings(patch);
    applyPrefsSnapshot(next);
    state.bundleState = toggleBundleUnits({ ...state.bundleState, globals: { ...state.bundleState.globals, ...next.bundleDefaults } }, next.bundleUnits);
    requestRender();
  },
  resetSettings() {
    const fresh = resetStoredSettings();
    applyPrefsSnapshot(fresh, DEFAULT_SPAN_INPUT);
    state.bundleState = createInitialBundleState(fresh);
    requestRender();
  },
  rerender() { requestRender(); },
  updateSectionDesigner(action) {
    state.sectionDesigner = applySectionDesignerAction(state, action);
    requestRender();
  },
  ...createNetworkStressJobActions(state,requestRender),
  applySearchFacet(key, value, token) { searchController.applyFacet(key, value, token); },
  removeSearchFacet(key) { searchController.removeFacet(key); },
  clearSearchOnly() { void searchController.executeSearch('', false); },
};

const searchController = createSearchController({
  state,
  getPipeSpecState: () => pipeSpecState,
  setPipeSpecState: (next) => { pipeSpecState = next; },
  getLoadToken: () => loadToken,
  bumpLoadToken: () => ++loadToken,
  runPipeSpecSearch,
  applySearchResultToState,
  reducePipeSpecState,
  applyFilters,
  loadFamilyRows,
  syncStateFromPipeSpec,
  requestRender,
  persistSession,
});

function persistSession() {
  captureSessionSnapshot(state, pipeSpecState);
}

start().catch((error) => showFatal(error));

async function start() {

  bindDelegatedCopyButtons(document);
  document.getElementById('theme-toggle-btn')?.addEventListener('click', () => actions.toggleTheme());
  state.dbIndex = await loadDbIndex({ url: DB_INDEX_URL });
  state.dbFamilies = getDbFamilies(state.dbIndex);
  await restoreSessionOnBoot({
    state, disabledModules, createInitialPipeSpecState,
    getPipeSpecState: () => pipeSpecState,
    setPipeSpecState: (next) => { pipeSpecState = next; },
    reducePipeSpecState, searchController, loadFamilyRows, applyFilters, syncStateFromPipeSpec, requestRender,
  });
  if(['Pipe Span','Section Designer','3D Stress & Network','2D Bundle Calc'].includes(state.activeModule))void ensureSectionCatalogLoaded(state,DATA_ROOT,requestRender);
}

async function setComponent(value, force = false) {
  const component = String(value ?? '').toUpperCase();
  if (!component) return;
  if (!force && component === pipeSpecState.filters.component && component === state.loadedComponent && !state.search && !state.loadingComponent) {
    ++loadToken; const input=document.getElementById('global-search'); if(input)input.value=''; return;
  }
  const token = ++loadToken;
  state.loadingComponent = component;
  state.search = null;
  const input = document.getElementById('global-search');
  if (input && !force) input.value = '';
  state.allRows = [];
  state.rows = [];
  pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'CLEAR_SEARCH' });
  pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'SET_COMPONENT', value: component });
  syncStateFromPipeSpec();
  requestRender();

  const rows = await loadFamilyRows(component);
  if (token !== loadToken) return;
  state.loadingComponent = null;
  state.loadedComponent = component;
  state.allRows = rows;
  applyFilters();
  persistSession();
  requestRender();
}

async function loadFamilyRows(component) {
  const result = await loadComponentRows(component, { root: DATA_ROOT, dbIndex: state.dbIndex });
  state.dbLoadIssues[component] = result.issues || [];
  return result.rows;
}

function applyFilters() {
  const visible = filterPipeSpecRows(state.allRows, pipeSpecState.filters);
  pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'ROWS_CHANGED', rows: visible });
  if (!pipeSpecState.selectedRowId && visible[0]) {
    pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'SELECT_ROW', value: visible[0].id });
  }
  state.rows = visible;
  syncStateFromPipeSpec();
}

function syncStateFromPipeSpec() {
  state.filters = { ...pipeSpecState.filters, valveType: pipeSpecState.filters.subtype };
  state.search = pipeSpecState.searchQuery ? {
    query: pipeSpecState.searchQuery,
    chips: pipeSpecState.searchChips,
    facets: pipeSpecState.searchFacets,
    globalCount: pipeSpecState.globalCount,
    matchType: pipeSpecState.matchType ?? 'none', warnings: pipeSpecState.parsedSearch?.warnings ?? [],
  } : null;
  state.selectedId = pipeSpecState.selectedRowId;
  state.selectedRow = selectedRowForId(state.rows, pipeSpecState.selectedRowId);
}

function requestRender() {
  renderGuard.burst += 1;
  if (renderGuard.active) { renderGuard.queued = true; return; }
  renderGuard.active = true;
  const burst = renderGuard.burst;
  let flushed = false;
  const flush = () => {
    if (flushed) return;
    flushed = true;
    clearTimeout(fallbackTimer);
    renderGuard.queued = false;
    renderGuard.burst = 0;
    try { render(); } finally {
      renderGuard.active = false;
      if (renderGuard.queued || renderGuard.burst > burst) requestRender();
    }
  };
  const fallbackTimer = setTimeout(flush, 50);
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(flush);
}

function render() {
  applyTheme(state.settings?.theme ?? 'dark');
  updateTopbarChips();
  renderTabs(state, actions.setModule);
  renderDashboards(state, actions);
  updateUiScope();
  renderMain(state, actions);
  if (state.activeModule === 'PipeSpec DB') applyValveCanvasPolicy(state.selectedRow);
}

function updateTopbarChips() {
  const unitEl = document.getElementById('unit-system-chip');
  if (unitEl) {
    if (state.activeModule === '2D Bundle Calc') unitEl.textContent = state.bundleState.units === 'Imperial' ? 'in / ft / lbs' : 'mm / m / N';
    else if (state.activeModule === 'Pipe Span') unitEl.textContent = 'mm / m / N';
    else if (state.activeModule === 'Section Designer') unitEl.textContent = state.sectionDesigner.globalSettings.unitSystem === 'imperial' ? 'in / ft / °F' : 'mm / m / °C';
    else unitEl.textContent = 'mm / kg';
  }
  const themeLbl = document.querySelector('#theme-toggle-btn [data-theme-label]');
  if (themeLbl) themeLbl.textContent = state.settings?.theme === 'light' ? 'Light' : 'Dark';
}

async function showFatal(error) {
  console.error(error);
  document.body.innerHTML = `<pre style="white-space:pre-wrap;color:#fee2e2;background:#111827;padding:24px;min-height:100vh">PipeTools failed to start\n\n${error?.stack || error?.message || error}</pre>`;
}
