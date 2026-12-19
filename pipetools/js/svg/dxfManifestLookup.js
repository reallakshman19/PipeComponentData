const MANIFEST_JSON_URL = new URL('../../symbols/dxf/dxf-symbol-manifest.json', import.meta.url).href;
const MANIFEST_JS_URL = new URL('../../symbols/dxf/dxf-symbol-manifest.js', import.meta.url).href;
const FETCH_TIMEOUT_MS = 6000;
const SCRIPT_TAG = String.fromCharCode(115, 99, 114, 105, 112, 116);
const SVG_TAG = String.fromCharCode(115, 118, 103);

let manifestPromise;
let manifestUrl = MANIFEST_JSON_URL;
let symbols = [];
const svgTextPromiseCache = new Map();
const svgPrototypeCache = new Map();

const arr = (value) => Array.isArray(value) ? value : value ? [value] : [];
const aliases = new Map(Object.entries({
  WELD_NECK: 'WN', WELDNECK: 'WN', WN_FLANGE: 'WN', SLIP_ON: 'SO', SLIPON: 'SO', BLIND_FLANGE: 'BLIND',
  NON_METALLIC_FLAT_RING: 'FLAT_RING', FLAT: 'FLAT_RING', SWG: 'SPIRAL_WOUND', RING_TYPE_JOINT: 'RTJ',
  LONG_RADIUS_90_ELBOW: 'ELBOW_90', LR_90_ELBOW: 'ELBOW_90', ELBOW90: 'ELBOW_90', BEND_90: 'ELBOW_90',
  ELBOW45: 'ELBOW_45', BEND_45: 'ELBOW_45', EQUAL_TEE: 'TEE_STRAIGHT', STRAIGHT_TEE: 'TEE_STRAIGHT',
  REDUCING_TEE: 'TEE_REDUCING', RED_TEE: 'TEE_REDUCING', CONC: 'CONCENTRIC', ECC: 'ECCENTRIC',
  THREADOLET: 'THREDOLET', THREADOLET_: 'THREDOLET', SOCKETOLET: 'SOCKOLET',
  SWING_CHECK_VALVE: 'SWING_CHECK', WAFER_CHECK_VALVE: 'WAFER_CHECK', BUTTERFLY_VALVE: 'BUTTERFLY',
  BUTTERFLY_WAFER: 'BUTTERFLY', BUTTERFLY_LUG: 'BUTTERFLY',
  BALL_FULL_BORE: 'BALL', BALL_REDUCED_BORE: 'BALL', BALL_SHORT_PATTERN: 'BALL',
  THREADED_CROSS: 'CROSS', SW_CROSS: 'CROSS', SPECTACLE_BLIND: 'FIGURE_8_BLANK',
  FLANGE: 'FLANGED', FLG: 'FLANGED',
  BUTTWELD: 'BW', BUTT_WELD: 'BW', SOCKETWELD: 'SOCKET_WELD', SW: 'SOCKET_WELD',
}));

function norm(value) {
  const raw = String(value ?? '').trim().toUpperCase().replace(/^CL\s*/i, '').replace(/[#]/g, '').replace(/[\s\-\/]+/g, '_');
  return aliases.get(raw) || raw;
}

function rowField(row, key) {
  if (!row || typeof row !== 'object') return undefined;
  if (Object.hasOwn(row, key)) return row[key];
  const match = Object.keys(row).find((name) => norm(name) === norm(key));
  const value = match ? row[match] : undefined;
  return value && typeof value === 'object' && 'value' in value ? value.value : value;
}

function semanticValue(row, key) {
  const lookups = {
    componentType: ['componentType', 'componentFamily', 'family', 'component'],
    subtype: ['subtype', 'type', 'fittingType', 'flangeType', 'gasketType', 'reducerType', 'oletType'],
    valveType: ['valveType', 'subtype', 'type'],
    reducerType: ['reducerType', 'subtype', 'type'],
    oletType: ['oletType', 'subtype', 'type'],
    endType: ['endType', 'endConnection', 'connectionType'],
    facing: ['facing', 'faceType'],
    classRating: ['classRating', 'rating', 'pressureClass'],
    nps: ['nps', 'largeNps', 'nominalSize'],
    standard: ['standard', 'sourceStandard'],
  }[key] || [key];
  for (const name of lookups) {
    const value = rowField(row, name);
    if (value !== '' && value != null) return value;
  }
  return undefined;
}

function normalizeSymbol(symbol) {
  return {
    ...symbol,
    sourceCode: symbol.sourceCode || symbol.code,
    sourceDxf: symbol.sourceDxf || `${String(symbol.sourceCode || symbol.code || '').toLowerCase()}.dxf`,
    title: symbol.title || symbol.label || symbol.id,
    dbLookup: symbol.dbLookup || symbol.lookup || {},
    quality: symbol.quality || 'DXF_DERIVED',
  };
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { cache: 'no-cache', ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url) {
  const response = await fetchWithTimeout(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
}

function loadManifestFallback(url) {
  return new Promise((resolve, reject) => {
    const node = document.createElement(SCRIPT_TAG);
    node.src = url;
    node.async = true;
    node.dataset.pipetoolsDxfManifest = 'true';
    node.onload = resolve;
    node.onerror = () => reject(new Error(`Failed to load ${url}`));
    document.head.appendChild(node);
  });
}

export async function loadDxfSymbolManifest() {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      try {
        const manifest = await fetchJson(MANIFEST_JSON_URL);
        manifestUrl = MANIFEST_JSON_URL;
        symbols = arr(manifest.symbols).map(normalizeSymbol);
        return manifest;
      } catch (jsonError) {
        await loadManifestFallback(MANIFEST_JS_URL);
        if (!globalThis.DXF_SYMBOL_MANIFEST) throw jsonError;
        manifestUrl = MANIFEST_JS_URL;
        symbols = arr(globalThis.DXF_SYMBOL_MANIFEST.symbols).map(normalizeSymbol);
        return globalThis.DXF_SYMBOL_MANIFEST;
      }
    })().catch(error=>{manifestPromise=null;throw error;});
  }
  return manifestPromise;
}

export async function resolveDxfSymbolForComponent(row, profileCode) {
  await loadDxfSymbolManifest();
  if (!row || typeof row !== 'object') return { status: 'SVG_NOT_AVAILABLE', reason: 'No component row supplied', symbol: null };
  const symbol = selectDxfSymbol({symbols},row);
  if (!symbol) return { status: 'SVG_NOT_AVAILABLE', reason: 'No DXF manifest mapping matched this DB row', symbol: null, row };
  const profile = symbol.sourceAlternatives?.find(p => p.code === profileCode) ?? symbol.sourceAlternatives?.[0];
  const svgUrl = new URL(profile?.svg ?? symbol.svg, manifestUrl).href;
  return { status: 'OK', reason: 'Matched DXF manifest dbLookup fields', symbol, svgUrl, sourceCode: profile?.code ?? symbol.sourceCode, row, profile };
}

export async function getDxfSymbolKey(row) {
  const result = await resolveDxfSymbolForComponent(row);
  return result.status === 'OK' ? result.sourceCode : 'SVG_NOT_AVAILABLE';
}

export function parseSvgNode(svgText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(svgText || '').trim(), 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.querySelector(SCRIPT_TAG)) return null;
  const svg = doc.documentElement?.tagName?.toLowerCase() === SVG_TAG ? doc.documentElement : doc.querySelector(SVG_TAG);
  if (!svg) return null;
  const node = document.importNode(svg, true);
  node.removeAttribute('width');
  node.removeAttribute('height');
  node.dataset.dxfSymbolSvg = 'true';
  return node;
}

export async function fetchDxfSvgNode(svgUrl) {
  let cached = svgPrototypeCache.get(svgUrl);
  if (cached) return document.importNode(cached, true);
  let textPromise = svgTextPromiseCache.get(svgUrl);
  if (!textPromise) {
    textPromise = fetchWithTimeout(svgUrl).then(async (response) => {
      if (!response.ok) throw new Error(`DXF SVG file failed to load: ${response.status} ${response.statusText}`);
      return response.text();
    });
    svgTextPromiseCache.set(svgUrl, textPromise);
  }
  const svgText = await textPromise.catch((err) => {
    svgTextPromiseCache.delete(svgUrl);
    throw err;
  });
  const svgNode = parseSvgNode(svgText);
  if (!svgNode) {svgTextPromiseCache.delete(svgUrl);throw new Error('DXF SVG file is not a safe parseable SVG payload');}
  svgPrototypeCache.set(svgUrl, svgNode);
  return document.importNode(svgNode, true);
}

function lookupMatches(row, lookup) {
  const entries = Object.entries(lookup || {}).filter(([, value]) => value !== '' && value != null);
  return entries.length > 0 && entries.every(([key, expected]) => norm(semanticValue(row, key)) === norm(expected));
}

export function sourceConnectionMatches(symbol,row){
 const raw=String(semanticValue(row,'endType')||'').trim().toUpperCase();
 if(symbol.unresolvedConstruction&&raw)return false;
 const end=norm(raw);
 if(symbol.family==='FITTING'){
  // Old BW rows have no endType, but their committed source folder proves the connection.
  const source=String(row.source||'');
  const actual=end||(/\/Ftbw\//i.test(source)?'BW':/\/Ftsc\//i.test(source)?'THREADED':/\/Ftsw\//i.test(source)?'SOCKET_WELD':'');
  if(actual && symbol.endType && norm(actual)!==norm(symbol.endType))return false;
 }
 if(symbol.sourceCode==='Vlfl7' && end && end!=='WAFER')return false;
 if(symbol.sourceCode==='FLAP1' && /SERIES[_ ]?A/i.test(String(row.standard||'')))return false;
 return true;
}
export function selectDxfSymbol(manifest,row){
 return (manifest.symbols||[]).map(normalizeSymbol).filter(s=>lookupMatches(row,s.dbLookup)&&sourceConnectionMatches(s,row)).sort((a,b)=>scoreSymbol(b,row)-scoreSymbol(a,row))[0]||null;
}
function scoreSymbol(symbol, row) {
  const lookupWeight = Object.keys(symbol.dbLookup || {}).length * 10;
  const fieldWeight = ['facing', 'endType', 'classRating', 'nps'].reduce((score, key) => {
    const expected = symbol[key];
    const actual = semanticValue(row, key);
    return expected && actual && norm(expected) === norm(actual) ? score + 1 : score;
  }, 0);
  const rowStd = norm(semanticValue(row, 'standard'));
  const symStd = norm(symbol.standard);
  let stdScore = rowStd && symStd && (symStd.includes(rowStd) || rowStd.includes(symStd)) ? 5 : 0;
  if (symbol.sourceCode === 'FLAP1' && /16\.47|SERIES_?B/.test(rowStd)) stdScore += 6;
  if (symbol.sourceCode === 'Flan1' && /16\.5/.test(rowStd)) stdScore += 6;
  return lookupWeight + fieldWeight + stdScore;
}
