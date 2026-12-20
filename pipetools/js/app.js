import {advancedVisible,visibleModule,reconcileVisibleNavigation} from './settings/analysisVisibility.js';
import {releaseModuleWorkspaces} from './common/workspaceExecution.js';
import {createRackPhysicalEditorActions} from './network3d/rackPhysicalEditor.js';
import {createPipeSpanActions} from './pipeSpan/componentCatalog.js';
import {createNetworkStressJobActions} from './network3d/stressJobActions.js';
import {createRenderScheduler} from './renderScheduler.js';
import {disposeNetwork3d,cancelNetworkPending} from './network3d/ui.js';
import { createInitialIso3dState } from './iso3d/state.js'; import { disposeIso3d } from './iso3d/ui.js';
import {reconcilePortablePatch} from './network3d/portableProject.js';
import { updateTopbarChips } from './topbarState.js';
import { DEFAULT_SPAN_INPUT, DISABLED_MODULES, MODULES } from './data.js';
import { createInitialBundleState, hydrateBundleFromHandoff, toggleBundleUnits, applyBundleDefaults } from './bundle/bundleState.js';
import { disposeBundleMain } from './bundle/bundleView.js';
import { getDbFamilies, loadDbIndex } from './db/dbIndex.js';
import { toBundleHandoff, toPipeSpanHandoff } from './handoff/pipeHandoff.js';
import { loadComponentRows } from './loaders/componentLoader.js';
import { applySearchResultToState, runPipeSpecSearch } from './pipespecAdapters.js';
import { filterPipeSpecRows, reconcileCatalogSelection } from './pipespecFilters.js';
import { actionFromFilterKey, createInitialPipeSpecState, reducePipeSpecState, selectedRowForId } from './pipespecState.js';
import { renderDashboards, renderMain, renderSelectionPanels, renderTabs } from './render.js?v=unified-workbench-v1';
import { createSearchController } from './search/searchController.js';
import { createInitialSectionDesignerState } from './sectionDesigner/state.js';
import { applySectionDesignerAction, ensureSectionCatalogLoaded } from './sectionDesigner/ui.js';
import { applyTheme, loadSettings, resetSettings as resetStoredSettings, saveSettings, toggleTheme as toggleStoredTheme } from './settings/settingsStore.js';
import { bindIsoUnloadWarning } from './iso3d/isoWorkProtection.js';
import { persistEngineeringSession, restoreSessionOnBoot } from './storage/sessionRestore.js';
import { updateUiScope } from './uiScopePatch.js';
import { bindDelegatedCopyButtons } from './utils/copyHelper.js';
import { applyValveCanvasPolicy } from './valveCanvasPolicy.js';
const requestRender=createRenderScheduler(render);
const DATA_ROOT = '..';
const DB_INDEX_URL = './data/db-index.json';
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
  search: null, dbIndex: null, dbFamilies: [], currentDbFamily: null,
  loadedComponent: null, loadingComponent: null, allRows: [], rows: [],
  selectedId: null, selectedRow: null,
  pipeCatalogRows: [], flangeCatalogRows: [], sectionCatalogLoaded: false,spanComponentRows:[],spanComponentLoading:false,
  sectionDesigner: createInitialSectionDesignerState('default',initialSettings.defaultStaticMethod),
  network3d: { sourceMode: 'sectionLine', solverId: 'spatial-frame-3d', customJson: '' },
  iso3d: createInitialIso3dState(),
};
function applyPrefsSnapshot(next, spanBase = state.spanInput) {
  applyTheme(next.theme);
  if(advancedVisible(state.settings)&&!advancedVisible(next)){releaseModuleWorkspaces(state);disposeNetwork3d(state);}
  state.settings = next; reconcileVisibleNavigation(state);
  state.tablePrefs = { showAllColumns: next.tableShowAllColumns, compact: next.tableCompact, layout: next.pipeSpecLayout };
  state.spanInput = { ...spanBase, ...next.pipeSpanDefaults };
}

const actions = {
  setModule(name) {
    if (!name || disabledModules.has(name) || !state.modules.includes(name) || !visibleModule(name,state.settings) || state.activeModule === name) return;
    releaseModuleWorkspaces(state,name); if (state.activeModule === '2D Bundle Calc') disposeBundleMain();
    if (state.activeModule === '3D Iso Draw') disposeIso3d(state);
    if (state.activeModule === '3D Stress & Network') disposeNetwork3d(state);else cancelNetworkPending(state);
    state.activeModule = name;
    syncStateFromPipeSpec();
    persistSession();
    if (['Section Designer','3D Stress & Network','2D Bundle Calc','Pipe Span'].includes(name)) void ensureSectionCatalogLoaded(state, DATA_ROOT, requestRender);
    requestRender();
  },
  setFilter(key, value) {
    searchController.cancelPending();
    if (key === 'component') { if(value!=='SUPPORT')void setComponent(value); return; }
    if (!state.loadingComponent) ++loadToken;
    if (pipeSpecState.searchQuery) {
      pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'CLEAR_SEARCH' });
      const input = document.getElementById('global-search'); if (input) input.value = '';
    }
    const before = JSON.stringify(pipeSpecState.filters);
    const filters = reconcileCatalogSelection(state.allRows,pipeSpecState.filters,key,value);
    pipeSpecState = reducePipeSpecState(pipeSpecState, {type:'SET_CATALOG_FILTER',value:filters,rows:state.allRows});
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
    if (pipeSpecState.selectedRowId === id && document.querySelector('[data-pipespec-source-svg-host]')) return;
    pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'SELECT_ROW', value: id });
    syncStateFromPipeSpec();
    persistSession();
    if (state.activeModule === 'PipeSpec DB' && document.querySelector('#table-frame tbody')) {
      renderSelectionPanels(state, actions);
      applyValveCanvasPolicy(document.querySelector('[data-pipespec-source-svg-host]')?state.selectedRow:null);
      return;
    }
    requestRender();
  },
  toggleTableCols() { state.tablePrefs.showAllColumns = !state.tablePrefs.showAllColumns; requestRender(); },
  toggleTableDensity() { state.tablePrefs.compact = !state.tablePrefs.compact; requestRender(); },
  setPipeSpecLayout(layout) { state.tablePrefs.layout = layout; requestRender(); },
  ...createPipeSpanActions(state,DATA_ROOT,()=>{persistSession();requestRender();},DEFAULT_SPAN_INPUT,name=>actions.setModule(name)),
  updateBundleState(updater) {
    state.bundleState = typeof updater === 'function' ? updater(state.bundleState) : { ...state.bundleState, ...updater };
    reconcileVisibleNavigation(state);
    persistSession();
    requestRender();
  },
  setBundleUnits(units) {
    state.bundleState = toggleBundleUnits(state.bundleState, units);
    state.settings = saveSettings({ bundleUnits: state.bundleState.units });
    persistSession();
    requestRender();
  },
  handoffToPipeSpan(row) {
    const handoff = toPipeSpanHandoff(row);
    if (!handoff.ok) return;
    state.spanInput = { ...state.spanInput, ...handoff.spanPatch };
    persistSession();
    if(state.activeModule==='Pipe Span')requestRender();else actions.setModule('Pipe Span');
  },
  handoffToBundle(row) {
    const handoff = toBundleHandoff(row);
    if (!handoff.ok) {state.handoffWarning=handoff.reason;requestRender();return;}
    state.handoffWarning=null;
    state.bundleState = hydrateBundleFromHandoff(state.bundleState, handoff);
    persistSession();
    if(state.activeModule==='2D Bundle Calc')requestRender();else actions.setModule('2D Bundle Calc');
  },
  toggleTheme() {
    state.settings = toggleStoredTheme();
    requestRender();
  },
  updateSettings(patch) {
    const next = saveSettings(patch);
    applyPrefsSnapshot(next);
    state.bundleState = applyBundleDefaults(state.bundleState,next,patch);
    persistSession();
    requestRender();
  },
  resetSettings() {
    const fresh = resetStoredSettings();
    applyPrefsSnapshot(fresh, DEFAULT_SPAN_INPUT);
    state.bundleState = createInitialBundleState(fresh);
    persistSession();
    requestRender();
  },
  rerender(immediate=false) { requestRender(immediate===true); },
  retrySectionCatalog() { return ensureSectionCatalogLoaded(state,DATA_ROOT,requestRender); },
  updateSectionDesigner(action) {
    state.sectionDesigner = applySectionDesignerAction(state, action, requestRender);
    reconcileVisibleNavigation(state);
    persistSession();
    // Preset changes replace the owner model; do not leave the previous geometry interactive.
    requestRender(action?.type==='LOAD_PRESET');
  },
  ...createNetworkStressJobActions(state,requestRender),
  ...createRackPhysicalEditorActions(state,persistSession,requestRender),
  updateIso3dSession() { persistSession(); },
  updateNetwork3d(patch,immediate=false) {
    const sourceChanged=patch?.sourceMode!=null&&patch.sourceMode!==state.network3d?.sourceMode;
    if(sourceChanged)cancelNetworkPending(state);
    state.network3d = reconcilePortablePatch(state.network3d,patch||{});
    persistSession();
    requestRender(sourceChanged||immediate===true);
  },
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

let sessionSequence=0;
const syncIsoUnload=bindIsoUnloadWarning(state);
function persistSession() {
  syncIsoUnload();
  const sequence=++sessionSequence;
  void persistEngineeringSession(state,pipeSpecState,status=>{if(sequence!==sessionSequence)return;showSessionPersistence(status);});
}
function showSessionPersistence(status){
  let box=document.getElementById('engineering-session-status');
  if(!status.message){box?.remove();return;}
  if(!box){box=document.createElement('div');box.id='engineering-session-status';box.setAttribute('role','status');box.style.cssText='position:fixed;bottom:8px;right:8px;z-index:1000;max-width:min(90vw,440px);padding:8px;background:var(--surface,#253044);color:var(--text,#fff);border:1px solid currentColor;border-radius:6px';document.body.append(box);}
  box.replaceChildren(document.createTextNode(status.message));
  if(!status.persisted&&!status.pending){const button=document.createElement('button');button.textContent='Download recovery JSON';button.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(status.payload)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='pipetools-session-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};box.append(' ',button);}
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
    reducePipeSpecState, searchController, loadFamilyRows, applyFilters, syncStateFromPipeSpec, requestRender, persistSession,
  });
  syncIsoUnload();
  if (['Section Designer','3D Stress & Network','2D Bundle Calc','Pipe Span'].includes(state.activeModule)) void ensureSectionCatalogLoaded(state,DATA_ROOT,requestRender);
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
  const result=await loadComponentRows(component, { root: DATA_ROOT, dbIndex: state.dbIndex });
  state.catalogIssuesByFamily={...state.catalogIssuesByFamily,[component]:result.issues??[]};
  return result.rows;
}
function applyFilters() {
  const visible = filterPipeSpecRows(state.allRows, pipeSpecState.filters);
  pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'ROWS_CHANGED', rows: visible });
  if (!pipeSpecState.selectedRowId && visible[0]) pipeSpecState = reducePipeSpecState(pipeSpecState, { type: 'SELECT_ROW', value: visible[0].id });
  state.rows = visible; syncStateFromPipeSpec();
}
function syncStateFromPipeSpec() {
  state.filters = { ...pipeSpecState.filters, valveType: pipeSpecState.filters.subtype };
  state.search = pipeSpecState.searchQuery ? { query: pipeSpecState.searchQuery, chips: pipeSpecState.searchChips, facets: pipeSpecState.searchFacets, globalCount: pipeSpecState.globalCount, matchType: pipeSpecState.matchType ?? 'none', warnings: pipeSpecState.parsedSearch?.warnings ?? [] } : null;
  state.selectedId = pipeSpecState.selectedRowId;
  state.selectedRow = selectedRowForId(state.rows, pipeSpecState.selectedRowId);
}
function render() {
  applyTheme(state.settings?.theme ?? 'dark'); updateTopbarChips(state); renderTabs(state, actions.setModule); renderDashboards(state, actions); updateUiScope(); renderMain(state, actions);
  if (state.activeModule === 'PipeSpec DB') applyValveCanvasPolicy(document.querySelector('[data-pipespec-source-svg-host]')?state.selectedRow:null);
}

async function showFatal(error) {
  console.error(error);
  document.body.innerHTML = `<pre style="white-space:pre-wrap;color:#fee2e2;background:#111827;padding:24px;min-height:100vh">PipeTools failed to start\n\n${error?.stack || error?.message || error}</pre>`;
}
