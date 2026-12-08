import {
  SLOT_BINDING_STRATEGY,
  SLOT_BINDING_VERSION,
  SLOT_COORDINATE_SPACE,
  SVG_SLOT_FORMATS,
  normalizeSourceCode,
  normalizeSvgSlotBinding,
  validateSvgSlotBinding,
} from './svgSlotBindingNormalize.js';

const DEFAULT_TIMEOUT_MS = 6000;
const SLOT_BASE_URL = './symbols/dxf/slots/';
const cache = new Map();

export {
  SLOT_BINDING_STRATEGY,
  SLOT_BINDING_VERSION,
  SLOT_COORDINATE_SPACE,
  SVG_SLOT_FORMATS,
  normalizeSvgSlotBinding,
  validateSvgSlotBinding,
};

export function clearSvgSlotBindingCache() {
  cache.clear();
}

export function getCachedSvgSlotBinding(sourceCode) {
  const key = normalizeSourceCode(sourceCode);
  if (!key) return null;
  const entry = cache.get(key);
  return entry && Object.hasOwn(entry, 'binding') ? entry.binding : null;
}

export async function loadSvgSlotBinding(sourceCode, options = {}) {
  const key = normalizeSourceCode(sourceCode);
  if (!key) return null;

  const cached = cache.get(key);
  if (cached) {
    if (Object.hasOwn(cached, 'binding')) return cached.binding;
    if (cached.promise) return cached.promise;
  }

  const promise = loadBindingUnchecked(key, options)
    .then((binding) => {
      cache.set(key, { binding });
      return binding;
    })
    .catch((error) => {
      if (options.log !== false) console.warn?.(`[PipeTools] SVG slot binding lookup failed for ${key}: ${error.message || error}`);
      cache.set(key, { binding: null });
      return null;
    });

  cache.set(key, { promise });
  return promise;
}

async function loadBindingUnchecked(sourceCode, options) {
  const url = options.url || `${options.baseUrl || SLOT_BASE_URL}${encodeURIComponent(sourceCode)}.json`;
  const response = await fetchWithTimeout(url, options.timeoutMs ?? DEFAULT_TIMEOUT_MS, options.fetchOptions);
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error(`${response.status} ${response.statusText}`);
  }
  const rawBinding = await response.json();
  const validation = validateSvgSlotBinding(rawBinding, { expectedSourceCode: sourceCode });
  if (!validation.ok) {
    if (options.log !== false) console.warn?.(`[PipeTools] Invalid SVG slot binding ${sourceCode}: ${validation.errors.join('; ')}`);
    return null;
  }
  return validation.binding;
}

async function fetchWithTimeout(url, timeoutMs, fetchOptions = {}) {
  if (typeof fetch !== 'function') throw new Error('fetch is not available');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, Number(timeoutMs) || DEFAULT_TIMEOUT_MS));
  try {
    return await fetch(url, { cache: 'no-cache', ...fetchOptions, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
