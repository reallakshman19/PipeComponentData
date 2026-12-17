import {clearRecoverySession} from './sessionRecovery.js';
const KEYS = {
  specsHudOpen: 'pipetools.hud.specsOpen.v1',
  specDockOpen: 'pipetools.hud.specDockOpen.v1',
  mobilePane: 'pipetools.mobile.pane.v1',
  mobileFiltersOpen: 'pipetools.mobile.filtersOpen.v1',
  mobileDialStage: 'pipetools.mobile.dialStage.v1',
  session: 'pipetools.session.v1',
};

const VALID_PANES = new Set(['list', 'drawing', 'details']);
const VALID_STAGE_TABS = new Set(['drawing', 'rows', 'specs', 'inspector']);

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readBool(key, fallback) {
  const s = storage();
  if (!s) return fallback;
  const raw = s.getItem(key);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

function writeBool(key, value) {
  storage()?.setItem(key, value ? 'true' : 'false');
  return Boolean(value);
}

export function loadSpecsHudOpen() {
  return readBool(KEYS.specsHudOpen, false);
}

export function saveSpecsHudOpen(open) {
  return writeBool(KEYS.specsHudOpen, Boolean(open));
}

export function loadSpecDockOpen() {
  return readBool(KEYS.specDockOpen, true);
}

export function saveSpecDockOpen(open) {
  return writeBool(KEYS.specDockOpen, Boolean(open));
}

export function loadMobilePane() {
  const raw = String(storage()?.getItem(KEYS.mobilePane) ?? '').trim().toLowerCase();
  return VALID_PANES.has(raw) ? raw : 'list';
}

export function saveMobilePane(pane) {
  const clean = String(pane ?? '').trim().toLowerCase();
  const safe = VALID_PANES.has(clean) ? clean : 'list';
  storage()?.setItem(KEYS.mobilePane, safe);
  return safe;
}

export function loadMobileFiltersOpen() {
  return readBool(KEYS.mobileFiltersOpen, false);
}

export function saveMobileFiltersOpen(open) {
  return writeBool(KEYS.mobileFiltersOpen, Boolean(open));
}

export function loadMobileDialStageTab() {
  const raw = String(storage()?.getItem(KEYS.mobileDialStage) ?? '').trim().toLowerCase();
  return VALID_STAGE_TABS.has(raw) ? raw : 'drawing';
}

export function saveMobileDialStageTab(tab) {
  const clean = String(tab ?? '').trim().toLowerCase();
  const safe = VALID_STAGE_TABS.has(clean) ? clean : 'drawing';
  storage()?.setItem(KEYS.mobileDialStage, safe);
  return safe;
}

export function loadSessionState() {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(KEYS.session);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      s.removeItem(KEYS.session);
      return null;
    }
    const cleanFilters = parsed.filters && typeof parsed.filters === 'object' && !Array.isArray(parsed.filters)
      ? parsed.filters
      : null;
    return {
      activeModule: typeof parsed.activeModule === 'string' && parsed.activeModule ? parsed.activeModule : 'PipeSpec DB',
      component: typeof parsed.component === 'string' && parsed.component ? parsed.component.toUpperCase() : null,
      filters: cleanFilters,
      searchQuery: typeof parsed.searchQuery === 'string' ? parsed.searchQuery : '',
      selectedRowId: parsed.selectedRowId == null ? null : String(parsed.selectedRowId),
      engineering:parsed.engineering??null,
      updatedAt:Number.isFinite(parsed.updatedAt)?parsed.updatedAt:0,
    };
  } catch {
    // Corrupt local input is not a durable revision; overflow recovery remains intact.
    try{s.removeItem(KEYS.session);}catch{/* Storage itself may be unavailable. */}
    return null;
  }
}

let latestTimestamp=0;
export function saveSessionState(snapshot = {}) {
  const s = storage();
  if (!snapshot || typeof snapshot !== 'object') return null;
  const payload = {
    activeModule: typeof snapshot.activeModule === 'string' ? snapshot.activeModule : 'PipeSpec DB',
    component: typeof snapshot.component === 'string' ? snapshot.component.toUpperCase() : null,
    filters: snapshot.filters && typeof snapshot.filters === 'object' ? snapshot.filters : null,
    searchQuery: typeof snapshot.searchQuery === 'string' ? snapshot.searchQuery : '',
    selectedRowId: snapshot.selectedRowId == null ? null : String(snapshot.selectedRowId),
    engineering:snapshot.engineering??null,
    updatedAt: latestTimestamp=Math.max(Date.now(),latestTimestamp+1),
  };
  try {
    if(!s)throw Error('Local storage unavailable');
    s.setItem(KEYS.session, JSON.stringify(payload));
    return {...payload,persisted:true};
  } catch(error) { return {...payload,persisted:false,storageError:error?.message??String(error)}; }
}

export function clearSessionState() {
  try{storage()?.removeItem(KEYS.session);}catch{/* Recovery clear still attempted. */}
  return clearRecoverySession().catch(()=>false);
}
