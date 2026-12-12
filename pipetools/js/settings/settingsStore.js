import { DEFAULT_SPAN_INPUT } from '../data.js';

export const SETTINGS_STORAGE_KEY = 'pipetools.ui.settings.v1';

const THEMES = new Set(['dark', 'light']);
const LAYOUTS = new Set(['split', 'focus-table', 'focus-svg']);
const BUNDLE_UNITS = new Set(['SI', 'Imperial']);

export const DEFAULT_PIPE_SPAN_DEFAULTS = Object.freeze({
  insulationDensityKgM3: DEFAULT_SPAN_INPUT.insulationDensityKgM3,
  waterDensityKgM3: DEFAULT_SPAN_INPUT.waterDensityKgM3,
  vapourDensityKgM3:DEFAULT_SPAN_INPUT.vapourDensityKgM3,
  steelDensityGcm3:DEFAULT_SPAN_INPUT.steelDensityGcm3,
  bearingBaseOdMm:DEFAULT_SPAN_INPUT.bearingBaseOdMm,
  youngsModulusNmm2: DEFAULT_SPAN_INPUT.youngsModulusNmm2,
  allowableDeflectionMm: DEFAULT_SPAN_INPUT.allowableDeflectionMm,
  allowableStressNmm2: DEFAULT_SPAN_INPUT.allowableStressNmm2,
  bearingLengthMm: DEFAULT_SPAN_INPUT.bearingLengthMm,
  bearingBaseMmFor42In: DEFAULT_SPAN_INPUT.bearingBaseMmFor42In,
  allowableIndentationStressNmm2: DEFAULT_SPAN_INPUT.allowableIndentationStressNmm2,
});

export const DEFAULT_BUNDLE_DEFAULTS = Object.freeze({
  insulationDensity: 130,
  ambientTemp: 21.1,
  frictionFactor: 0.3,
  designFactor: 1.1,
  windForce: 715.13,
  freqFactorC: 2.45,
  rackAllowableStressPsi:20000,rackMinFrequencyHz:4,rackClearanceMm:101.6,rackPipeDensityKgM3:7849,
});

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'dark',
  tableCompact: true,
  tableShowAllColumns: false,
  pipeSpecLayout: 'split',
  bundleUnits: 'SI',
  showAdvanced3d: false,
  showSourceEngineeringStatus: false,
  defaultStaticMethod: 'auto',
  pipeSpanDefaults: DEFAULT_PIPE_SPAN_DEFAULTS,
  bundleDefaults: DEFAULT_BUNDLE_DEFAULTS,
});

let memorySettings = null;

export function cloneDefaultSettings() {
  return {
    ...DEFAULT_SETTINGS,
    pipeSpanDefaults: { ...DEFAULT_PIPE_SPAN_DEFAULTS },
    bundleDefaults: { ...DEFAULT_BUNDLE_DEFAULTS },
  };
}

export function sanitizeSettings(raw) {
  const base = cloneDefaultSettings();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  return {
    theme: THEMES.has(raw.theme) ? raw.theme : base.theme,
    tableCompact: typeof raw.tableCompact === 'boolean' ? raw.tableCompact : base.tableCompact,
    tableShowAllColumns: typeof raw.tableShowAllColumns === 'boolean' ? raw.tableShowAllColumns : base.tableShowAllColumns,
    pipeSpecLayout: LAYOUTS.has(raw.pipeSpecLayout) ? raw.pipeSpecLayout : base.pipeSpecLayout,
    bundleUnits: BUNDLE_UNITS.has(raw.bundleUnits) ? raw.bundleUnits : base.bundleUnits,
    showAdvanced3d: typeof raw.showAdvanced3d==='boolean'?raw.showAdvanced3d:base.showAdvanced3d,
    showSourceEngineeringStatus: typeof raw.showSourceEngineeringStatus==='boolean'?raw.showSourceEngineeringStatus:base.showSourceEngineeringStatus,
    defaultStaticMethod: ['auto','physical-flexibility-cases','piping-load-cases'].includes(raw.defaultStaticMethod)?raw.defaultStaticMethod:base.defaultStaticMethod,
    pipeSpanDefaults: sanitizeNumberGroup(raw.pipeSpanDefaults, DEFAULT_PIPE_SPAN_DEFAULTS, true),
    bundleDefaults: sanitizeNumberGroup(raw.bundleDefaults, DEFAULT_BUNDLE_DEFAULTS, false),
  };
}

export function parseSettingsJson(text) {
  if (typeof text !== 'string' || !text.trim()) return cloneDefaultSettings();
  try {
    return sanitizeSettings(JSON.parse(text));
  } catch {
    return cloneDefaultSettings();
  }
}

export function loadSettings(storage = safeStorage()) {
  try {
    const raw = storage?.getItem?.(SETTINGS_STORAGE_KEY);
    if (raw) {
      memorySettings = parseSettingsJson(raw);
      return memorySettings;
    }
  } catch {
    // Fall back to in-memory or factory defaults when storage throws.
  }
  memorySettings = memorySettings ? sanitizeSettings(memorySettings) : cloneDefaultSettings();
  return memorySettings;
}

export function saveSettings(patch = {}, storage = safeStorage()) {
  const current = loadSettings(storage);
  const next = sanitizeSettings({
    ...current,
    ...patch,
    pipeSpanDefaults: { ...current.pipeSpanDefaults, ...(patch.pipeSpanDefaults ?? {}) },
    bundleDefaults: { ...current.bundleDefaults, ...(patch.bundleDefaults ?? {}) },
  });
  memorySettings = next;
  try {
    storage?.setItem?.(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota or disabled storage errors; memory state remains updated.
  }
  return next;
}

export function resetSettings(storage = safeStorage()) {
  const fresh = cloneDefaultSettings();
  memorySettings = fresh;
  try {
    storage?.removeItem?.(SETTINGS_STORAGE_KEY);
  } catch {
    // Ignore storage access failures.
  }
  return fresh;
}

export function applyTheme(theme = 'dark', doc = globalThis.document) {
  const resolved = THEMES.has(theme) ? theme : 'dark';
  if (doc?.documentElement) {
    doc.documentElement.dataset.theme = resolved;
    doc.documentElement.style.colorScheme = resolved;
  }
  return resolved;
}

export function toggleTheme(storage = safeStorage(), doc = globalThis.document) {
  const current = loadSettings(storage);
  const nextTheme = current.theme === 'light' ? 'dark' : 'light';
  const saved = saveSettings({ theme: nextTheme }, storage);
  applyTheme(saved.theme, doc);
  return saved;
}

export function getThemeCanvasPalette(theme = 'dark') {
  if (theme === 'light') {
    return {
      bg: '#f8fafc',
      grid: '#cbd5e1',
      pipe: '#0284c7',
      center: '#7c3aed',
      dim: '#334155',
      text: '#0f172a',
      highlight: '#d97706',
    };
  }
  return {
    bg: '#0b1524',
    grid: '#24354c',
    pipe: '#38bdf8',
    center: '#c084fc',
    dim: '#cbd5e1',
    text: '#e5f0ff',
    highlight: '#fbbf24',
  };
}

function sanitizeNumberGroup(candidate, defaults, strictPositive) {
  const out = { ...defaults };
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return out;
  for (const [key, fallback] of Object.entries(defaults)) {
    const val = Number(candidate[key]);
    if (!Number.isFinite(val)) continue;
    if (strictPositive && (val < 0 || (val === 0 && key !== 'vapourDensityKgM3'))) continue;
    if (!strictPositive && key !== 'ambientTemp' && val < 0) continue;
    out[key] = val;
  }
  return out;
}

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
