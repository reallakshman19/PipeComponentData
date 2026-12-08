import { engineeringSnapshot, restoreEngineeringSnapshot } from './engineeringSession.js';
import { reconcileBundleIds } from '../bundle/bundleState.js';
import { loadSessionState, saveSessionState } from './hudStateStore.js';

export function captureSessionSnapshot(state, pipeSpecState) {
  return saveSessionState({
    activeModule: state.activeModule,
    component: pipeSpecState.filters?.component,
    filters: pipeSpecState.filters,
    searchQuery: pipeSpecState.searchQuery,
    selectedRowId: pipeSpecState.selectedRowId,
    engineering:engineeringSnapshot(state),
  });
}

export async function restoreSessionOnBoot(ctx) {
  const { state, disabledModules, createInitialPipeSpecState, getPipeSpecState, setPipeSpecState, reducePipeSpecState, searchController, loadFamilyRows, applyFilters, syncStateFromPipeSpec, requestRender } = ctx;
  const freshBoot = typeof window !== 'undefined' && new URLSearchParams(window.location?.search || '').has('fresh');
  const saved = freshBoot ? null : loadSessionState();

  if (saved?.activeModule && state.modules.includes(saved.activeModule) && !disabledModules.has(saved.activeModule)) {
    state.activeModule = saved.activeModule;
  }
  if(saved?.engineering){restoreEngineeringSnapshot(state,saved.engineering);reconcileBundleIds(state.bundleState);}
  searchController.bindInput();

  if (saved?.searchQuery) {
    const input = document.getElementById('global-search');
    if (input) input.value = saved.searchQuery;
    await searchController.executeSearch(saved.searchQuery, false);
    if (saved.selectedRowId && state.rows.some((r) => String(r.id) === saved.selectedRowId)) {
      setPipeSpecState(reducePipeSpecState(getPipeSpecState(), { type: 'SELECT_ROW', value: saved.selectedRowId }));
      syncStateFromPipeSpec();
    }
    requestRender();
    return;
  }

  if (saved?.component) {
    setPipeSpecState(createInitialPipeSpecState({
      filters: saved.filters || { component: saved.component },
      selectedRowId: saved.selectedRowId,
    }));
  }

  const currentSpec = getPipeSpecState();
  state.allRows = await loadFamilyRows(currentSpec.filters.component);
  state.loadedComponent = currentSpec.filters.component;
  if (saved?.selectedRowId) {
    setPipeSpecState(reducePipeSpecState(getPipeSpecState(), { type: 'SELECT_ROW', value: saved.selectedRowId }));
  }
  applyFilters();
  requestRender();
}
