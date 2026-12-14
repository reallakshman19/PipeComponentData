const OFFSET_STORAGE_KEY = 'pipetools.dxf.sourceSvgOffsets.v1';
const LAST_VIEW_STORAGE_KEY = 'pipetools.dxf.lastSvgView.v1';
export const OFFSET_RUNTIME_URL = new URL('../../data/dxf-symbol-offsets.json', import.meta.url).href;
export const OFFSET_PROMOTION_PATH = 'docs/Pipedata/Database/Gensets/dxf-symbol-offsets.json';
export const DEFAULT_SOURCE_SVG_OFFSET = Object.freeze({ panX: '0px', panY: '0px', scale: 0.9, source: 'built-in-default' });

let committedOffsetsPromise = null;

const SECTION_VIEW_VERSION = 'source-section-v1';
export function drawingSessionKey(sourceCode,rowId) {
 const code=normalizeCode(sourceCode);return code&&rowId!=null?code+'|row='+encodeURIComponent(String(rowId)):code;
}
function viewVersion(code) { return ['Pipe1','Gflt1'].includes(code.split('|row=')[0]) ? SECTION_VIEW_VERSION : null; }
function compatibleView(code,entry) { return Boolean(entry) && (!viewVersion(code) || entry.viewVersion === viewVersion(code)); }

export function loadLocalSvgOffset(sourceCode) {
  const code = normalizeCode(sourceCode);
  const entry = readLocalOffsets().offsets?.[code];
  return compatibleView(code,entry) ? normalizeOffset(entry) : null;
}

export async function loadSourceSvgOffset(sourceCode) {
  const code = normalizeCode(sourceCode);
  if (!code) return normalizeOffset(DEFAULT_SOURCE_SVG_OFFSET);
  const local = readLocalOffsets();
  if (compatibleView(code, local.offsets?.[code])) return normalizeOffset(local.offsets[code]);
  const committed = await readCommittedOffsets();
  return normalizeOffset(compatibleView(code, committed.offsets?.[code]) ? committed.offsets[code] : DEFAULT_SOURCE_SVG_OFFSET);
}

export function saveSourceSvgOffset(sourceCode, viewport) {
  const code = normalizeCode(sourceCode);
  if (!code) throw new Error('source code unavailable');
  const store = readLocalOffsets();
  store.offsets = store.offsets || {};
  store.offsets[code] = normalizeOffset({
    panX: viewport.panX,
    panY: viewport.panY,
    scale: viewport.scale,
    updatedAt: new Date().toISOString(),
    source: 'browser-fix-button',
    viewVersion: viewVersion(code)
  });
  writeLocalOffsets(store);
  return store.offsets[code];
}

export function clearSourceSvgOffset(sourceCode) {
  const code = normalizeCode(sourceCode);
  if (!code) return;
  const store = readLocalOffsets();
  if (store.offsets?.[code]) {
    delete store.offsets[code];
    writeLocalOffsets(store);
  }
}

export function loadLastSvgView(sourceCode) {
  const code = normalizeCode(sourceCode);
  if (!code) return null;
  try {
    const raw = globalThis.localStorage?.getItem(LAST_VIEW_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const entry = parsed?.views?.[code];
    if (!compatibleView(code,entry) || !Number.isFinite(Number(entry.scale)) || Number(entry.scale) <= 0) return null;
    return normalizeOffset({ ...entry, source: entry.source || 'last-session-view' });
  } catch {
    return null;
  }
}

export function saveLastSvgView(sourceCode, viewport = {}) {
  const code = normalizeCode(sourceCode);
  const scale = Number(viewport?.scale);
  if (!code || !Number.isFinite(scale) || scale <= 0) return null;
  const nextView = normalizeOffset({
    panX: viewport.panX ?? DEFAULT_SOURCE_SVG_OFFSET.panX,
    panY: viewport.panY ?? DEFAULT_SOURCE_SVG_OFFSET.panY,
    scale,
    updatedAt: new Date().toISOString(),
    source: viewport.source || 'last-session-view',
    viewVersion: viewVersion(code),
  });
  try {
    const raw = globalThis.localStorage?.getItem(LAST_VIEW_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const views = parsed?.views && typeof parsed.views === 'object' ? parsed.views : {};
    views[code] = nextView;
    globalThis.localStorage?.setItem(LAST_VIEW_STORAGE_KEY, JSON.stringify({ schema: 'PipeToolsLastSvgView.v1', views }));
  } catch { /* ignore storage errors */ }
  return nextView;
}

export function clearLastSvgView(sourceCode) {
  const code = normalizeCode(sourceCode);
  if (!code) return;
  try {
    const raw = globalThis.localStorage?.getItem(LAST_VIEW_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.views?.[code]) {
      delete parsed.views[code];
      globalThis.localStorage?.setItem(LAST_VIEW_STORAGE_KEY, JSON.stringify(parsed));
    }
  } catch { /* ignore */ }
}

export function exportSourceSvgOffsetsPayload() {
  const local = readLocalOffsets();
  return {
    schema: 'PipeToolsDxfSymbolOffsets.v1',
    notes: [
      `Runtime defaults are loaded from ${OFFSET_RUNTIME_URL}.`,
      `Promote reviewed browser fixes into ${OFFSET_PROMOTION_PATH}, then mirror that file to pipetools/data/dxf-symbol-offsets.json for GitHub Pages runtime.`,
      'Browser Fix Offset saves local overrides in localStorage. Copy this JSON into the defaults file to share calibrated offsets.'
    ],
    offsets: local.offsets || {}
  };
}

export function offsetStatusText(sourceCode, offset) {
  const code = normalizeCode(sourceCode) || 'unknown';
  if (!offset) return `${code}: default viewport`;
  return `${code}: pan ${offset.panX},${offset.panY} · zoom ${Math.round(Number(offset.scale || 1) * 100)}% · ${offset.source || 'offset'}`;
}

async function readCommittedOffsets() {
  if (!committedOffsetsPromise) {
    committedOffsetsPromise = fetch(OFFSET_RUNTIME_URL, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : { offsets: {} })
      .catch(() => ({ offsets: {} }));
  }
  return committedOffsetsPromise;
}

function readLocalOffsets() {
  try {
    const raw = globalThis.localStorage?.getItem(OFFSET_STORAGE_KEY);
    return raw ? JSON.parse(raw) : { offsets: {} };
  } catch {
    return { offsets: {} };
  }
}

function writeLocalOffsets(store) {
  globalThis.localStorage?.setItem(OFFSET_STORAGE_KEY, JSON.stringify({
    schema: 'PipeToolsDxfSymbolOffsets.v1',
    offsets: store.offsets || {}
  }));
}

function normalizeCode(sourceCode) {
  return String(sourceCode || '').trim();
}

function normalizeOffset(offset) {
  if (!offset) return null;
  const scale = Number(offset.scale);
  return {
    panX: String(offset.panX ?? DEFAULT_SOURCE_SVG_OFFSET.panX),
    panY: String(offset.panY ?? DEFAULT_SOURCE_SVG_OFFSET.panY),
    scale: Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_SOURCE_SVG_OFFSET.scale,
    updatedAt: offset.updatedAt || null,
    source: offset.source || 'unknown',
    ...(offset.viewVersion ? {viewVersion:offset.viewVersion} : {})
  };
}
