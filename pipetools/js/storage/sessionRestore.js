import { resolveIsoRecovery } from '../iso3d/isoWorkProtection.js';
import {reconcileVisibleNavigation} from '../settings/analysisVisibility.js';
import { engineeringSnapshot, restoreEngineeringSnapshot } from './engineeringSession.js';
import { reconcileBundleIds } from '../bundle/bundleState.js';
import { loadSessionState, saveSessionState } from './hudStateStore.js';
import {latestSession,loadRecoverySession,saveRecoverySession} from './sessionRecovery.js';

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

// Persist the latest attempted revision without dropping valid in-memory edits.
export async function persistEngineeringSession(state,pipeSpecState,onStatus=()=>{}){
 const attempted=captureSessionSnapshot(state,pipeSpecState);if(!attempted)return {persisted:false};
 const {persisted,storageError,...payload}=attempted;
 if(persisted){onStatus({persisted:true,medium:'localStorage',payload});return {persisted:true,medium:'localStorage',payload};}
 onStatus({persisted:false,pending:true,payload,message:'Local session storage full or unavailable; saving recovery copy…'});
 try{const saved=await saveRecoverySession(payload);if(!saved)return {persisted:false,superseded:true,payload};const result={persisted:true,medium:'IndexedDB',payload,message:'Session saved in browser recovery storage.'};onStatus(result);return result;}
 catch(error){const result={persisted:false,payload,message:'Session not saved: '+(error?.message??storageError??'storage unavailable')+'. Editing remains available; download the recovery copy.'};onStatus(result);return result;}
}

export async function restoreSessionOnBoot(ctx) {
  const { state, disabledModules, createInitialPipeSpecState, getPipeSpecState, setPipeSpecState, reducePipeSpecState, searchController, loadFamilyRows, applyFilters, syncStateFromPipeSpec, requestRender } = ctx;
  const freshBoot = typeof window !== 'undefined' && new URLSearchParams(window.location?.search || '').has('fresh');
  const local=freshBoot?null:loadSessionState();
  let recovered=null;if(!freshBoot)try{recovered=await loadRecoverySession();}catch{/* Existing local revision remains usable. */}
  const saved=freshBoot?null:latestSession(local,recovered);

  if (saved?.activeModule && state.modules.includes(saved.activeModule) && !disabledModules.has(saved.activeModule)) {
    state.activeModule = saved.activeModule;
  }
  if (saved?.engineering) {
    const snapshot=saved.engineering, iso=await resolveIsoRecovery(snapshot.iso3d);
    restoreEngineeringSnapshot(state,{...snapshot,iso3d:iso});
    reconcileBundleIds(state.bundleState);
    if (snapshot.iso3d?.recovery) ctx.persistSession?.();
  }
  reconcileVisibleNavigation(state);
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
