#!/usr/bin/env node
import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectDxfSymbol } from '../js/svg/dxfManifestLookup.js';
import { canonicalCatalogRows } from '../../src/db/runtimeCatalog.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const NORMALIZED_DIR = path.join(REPO_ROOT, 'data/normalized');
const INDEX_PATH = path.join(REPO_ROOT, 'pipetools/data/db-index.json');
const SEARCH_INDEX_PATH = path.join(REPO_ROOT, 'pipetools/data/search-index.json');

const FAMILY_CONFIG = [
  family('PIPE', 'Pipe', /^pipes(?:[.-]|$)/, 'PROJECT_PIPE_TABLE', ['PIPE'], ['componentType', 'nps', 'dn', 'schedule'], ['id', 'nps', 'dn', 'schedule', 'standard', 'source', 'dataStatus'], ['componentType', 'nps', 'dn', 'schedule', 'dataStatus', 'materialFamily'], true),
  family('VALVE', 'Valve', /^valves(?:[.-]|$)/, 'ASME B16.10', ['GATE', 'GLOBE', 'BALL', 'BALL_FULL_BORE', 'BALL_REDUCED_BORE', 'BALL_SHORT_PATTERN', 'CONTROL', 'SWING_CHECK', 'WAFER_CHECK', 'BUTTERFLY_WAFER', 'BUTTERFLY_LUG', 'BUTTERFLY_TRIPLE_OFFSET', 'ESDV', 'XCV', 'PRESSURE_SAFETY'], ['componentType', 'valveType', 'endType', 'nps', 'classRating', 'facing'], ['id', 'valveType', 'nps', 'dn', 'classRating', 'facing', 'standard', 'source', 'dataStatus'], ['componentType', 'valveType', 'subtype', 'endType', 'facing', 'classRating', 'nps', 'dn', 'dataStatus'], true),
  family('FLANGE', 'Flange', /^flanges(?:[.-]|$)/, 'ASME B16.5 / B16.47 / BS 10 / API 6B / compact source', ['WN', 'SO', 'BLIND', 'BS10_TABLE', 'API6B_WN', 'API6B_THREADED', 'API6B_BLIND', 'COMPACT_SOURCE'], ['componentType', 'subtype', 'facing', 'nps', 'classRating'], ['id', 'subtype', 'nps', 'dn', 'classRating', 'facing', 'standard', 'source', 'dataStatus'], ['componentType', 'subtype', 'facing', 'classRating', 'pressureRating', 'standard', 'nps', 'dataStatus'], true),
  family('FITTING', 'Fitting', /^fittings(?:[.-]|$)/, 'ASME B16.9 / B16.11', ['ELBOW_90', 'ELBOW_45', 'TEE_STRAIGHT', 'TEE_REDUCING', 'CROSS', 'CAP', 'COUPLING', 'HALF_COUPLING', 'STREET_ELBOW_90', 'SWAGE_NIPPLE', 'NIPPLE', 'STUB_END_SHORT', 'STUB_END_LONG', 'ELBOW_90_SR', 'RETURN_180_LR', 'RETURN_180_SR', 'SQUARE_HEAD_PLUG', 'HEX_HEAD_PLUG', 'ROUND_HEAD_PLUG', 'HEX_HEAD_BUSHING', 'FLUSH_BUSHING'], ['componentType', 'subtype', 'endType', 'nps', 'schedule'], ['id', 'subtype', 'endType', 'nps', 'dn', 'schedule', 'standard', 'source', 'dataStatus'], ['componentType', 'subtype', 'endType', 'schedule', 'nps', 'dn', 'dataStatus'], true),
  family('GASKET', 'Gasket', /^gaskets(?:[.-]|$)/, 'ASME B16.20 / B16.21', ['FLAT_RING', 'RTJ', 'SPIRAL_WOUND'], ['componentType', 'subtype', 'facing', 'nps', 'classRating'], ['id', 'subtype', 'nps', 'classRating', 'facing', 'standard', 'source', 'dataStatus'], ['componentType', 'subtype', 'facing', 'classRating', 'nps', 'dataStatus'], true),
  family('LINE_BLANK', 'Line Blank', /^lineblanks(?:[.-]|$)/, 'ASME B16.48', ['FIGURE_8_BLANK', 'PADDLE_BLANK', 'PADDLE_SPACER'], ['componentType', 'subtype', 'facing', 'nps', 'classRating'], ['id', 'subtype', 'nps', 'dn', 'classRating', 'facing', 'standard', 'source', 'dataStatus'], ['componentType', 'subtype', 'facing', 'classRating', 'nps', 'dataStatus'], true),
  family('SUPPORT', 'Support', /^supports(?:[.-]|$)/, 'PROJECT_SUPPORT_DEFAULTS', ['SHOE', 'GUIDE'], ['componentFamily', 'supportKind'], ['id', 'supportKind', 'attachmentRule', 'standard', 'source', 'dataStatus'], ['componentFamily', 'supportKind', 'attachmentRule', 'dataStatus'], false),
  family('REDUCER', 'Reducer', /^reducers(?:[.-]|$)/, 'ASME B16.9', ['CONCENTRIC', 'ECCENTRIC'], ['componentType', 'reducerType', 'largeNps', 'smallNps', 'largeSchedule'], ['id', 'reducerType', 'largeNps', 'smallNps', 'largeSchedule', 'standard', 'source', 'dataStatus'], ['componentType', 'subtype', 'schedule', 'nps', 'dataStatus'], true),
  family('OLET', 'Olet', /^olets(?:[.-]|$)/, 'ASME B16.11 / MSS SP-97', ['WELDOLET', 'SOCKOLET', 'THREDOLET', 'ELBOLET', 'LATROLET'], ['componentType', 'oletType', 'nps', 'scheduleOrRating', 'dataStatus'], ['id', 'oletType', 'nps', 'dn', 'scheduleOrRating', 'standard', 'source', 'dataStatus'], ['componentType', 'subtype', 'schedule', 'nps', 'dn', 'dataStatus'], true),
];

function family(familyKey, label, pattern, standard, subtypes, keyFields, searchFields, availableFilters, svgSupported) {
  return { family: familyKey, label, pattern, standard, subtypes, keyFields, searchFields, availableFilters, svgSupported };
}

const mode = process.argv.includes('--write') ? 'write' : 'check';
const { index, searchIndex } = await buildDbAndSearchIndexes();
const serialized = `${JSON.stringify(index, null, 2)}\n`;
const serializedSearch = `${JSON.stringify(searchIndex)}\n`;

if (mode === 'write') {
  await writeFile(INDEX_PATH, serialized, 'utf8');
  await writeFile(SEARCH_INDEX_PATH, serializedSearch, 'utf8');
  console.log(`Wrote ${path.relative(REPO_ROOT, INDEX_PATH)} (${index.families.length} families) and ${path.relative(REPO_ROOT, SEARCH_INDEX_PATH)} (${searchIndex.rowCount} rows).`);
} else {
  const current = parseCurrentIndex(await readFile(INDEX_PATH, 'utf8'), INDEX_PATH);
  const currentSearch = parseCurrentIndex(await readFile(SEARCH_INDEX_PATH, 'utf8').catch(() => ''), SEARCH_INDEX_PATH);
  if (!sameIndex(current, index) || !sameSearchIndex(currentSearch, searchIndex)) {
    console.error('PipeTools DB or search index is stale. Run: node pipetools/data/sync-db-index.mjs --write');
    process.exit(1);
  }
  console.log(`PipeTools DB index is synchronized: ${index.families.length} families, ${searchIndex.rowCount} unique searchable rows.`);
}

function parseCurrentIndex(text, targetPath = INDEX_PATH) {
  try {
    return JSON.parse(text);
  } catch (error) {
    console.error(`Cannot parse ${path.relative(REPO_ROOT, targetPath)}: ${error.message}`);
    process.exit(1);
  }
}

function sameIndex(left, right) {
  return stableStringify(materialRuntimeIndex(left)) === stableStringify(materialRuntimeIndex(right));
}

function sameSearchIndex(left, right) {
  return Boolean(left && left.schema === right.schema && Number(left.rowCount) === Number(right.rowCount) && stableStringify(left.entries ?? []) === stableStringify(right.entries ?? []));
}

function materialRuntimeIndex(index = {}) {
  const families = Array.isArray(index.families) ? index.families : [];
  return {
    schema: index.schema,
    generatedBy: index.generatedBy,
    families: families
      .map((item = {}) => ({
        family: item.family,
        label: item.label,
        componentType: item.componentType,
        subtypes: item.subtypes ?? [],
        standard: item.standard,
        repositoryPaths: item.repositoryPaths ?? [],
        runtimeUrls: item.runtimeUrls ?? [],
        repositoryPath: item.repositoryPath,
        runtimeUrl: item.runtimeUrl,
        rowCount: item.rowCount,
        sourceRowCount: item.sourceRowCount,
        sourcePackCount: item.sourcePackCount,
        keyFields: item.keyFields ?? [],
        searchFields: item.searchFields ?? [],
        availableFilters: item.availableFilters ?? [],
        svgSupported: item.svgSupported,
        nativeDrawingRows: item.nativeDrawingRows,
        referenceDrawingRows: item.referenceDrawingRows,
      }))
      .sort((a, b) => String(a.family).localeCompare(String(b.family))),
  };
}

function stableStringify(value) {
  return JSON.stringify(value);
}

async function buildDbAndSearchIndexes() {
  const fileNames = (await readdir(NORMALIZED_DIR)).filter((name) => name.endsWith('.json')).sort();
  const manifest = JSON.parse(await readFile(path.join(REPO_ROOT,'pipetools/symbols/dxf/dxf-symbol-manifest.json'),'utf8'));
  const families = [];
  const indexedFiles = new Set();
  const searchEntries = [];

  for (const config of FAMILY_CONFIG) {
    const files = fileNames.filter((name) => config.pattern.test(name));
    if (!files.length) throw new Error(`No normalized packs found for ${config.family}`);
    files.forEach((name) => indexedFiles.add(name));
    const runtimeFiles=config.family==='GASKET'&&files.includes('gaskets-expanded.json')?files.filter(name=>name!=='gaskets.json'):files;
    const packs = await Promise.all(runtimeFiles.map((name) => readPack(name)));
    const rows = canonicalCatalogRows(packs.flatMap((pack) => pack.rows));
    const drawingRoutes=rows.map(row=>selectDxfSymbol(manifest,row));
    for (const row of rows) searchEntries.push(compactSearchEntry(config.family, row));
    const sources = new Set(rows.map(sourceOfRow).filter(Boolean));
    const repositoryPaths = runtimeFiles.map((name) => `data/normalized/${name}`);
    const runtimeUrls = runtimeFiles.map((name) => `../data/normalized/${name}`);
    const rowCount = rows.length;
    families.push({
      family: config.family,
      label: config.label,
      componentType: config.family,
      subtypes: config.subtypes,
      standard: config.standard,
      repositoryPaths,
      runtimeUrls,
      repositoryPath: repositoryPaths[0],
      runtimeUrl: runtimeUrls[0],
      rowCount,
      sourceRowCount: rowCount,
      sourceFileCount: sources.size || packs.length,
      sourcePackCount: packs.length,
      keyFields: config.keyFields,
      searchFields: config.searchFields,
      availableFilters: config.availableFilters,
      svgSupported: config.svgSupported,
      nativeDrawingRows: drawingRoutes.filter(Boolean).length,
      referenceDrawingRows: drawingRoutes.filter(symbol=>symbol?.referenceOnly).length,
      notes: [`Generated from ${packs.length} committed normalized pack(s); rowCount/sourceRowCount count normalized runtime rows only.`],
    });
  }

  const unindexed = fileNames.filter((name) => !indexedFiles.has(name));
  if (unindexed.length) {
    throw new Error(`Unindexed normalized packs: ${unindexed.map((name) => `data/normalized/${name}`).join(', ')}`);
  }

  const index = {
    schema: 'pipetools-db-index/v3',
    generatedBy: 'pipetools/data/sync-db-index.mjs',
    policy: {
      loadOrder: 'Load this index first, then lazy-load every runtimeUrls pack for the selected family and de-duplicate by stable row id.',
      rawSourcePolicy: 'Do not publish docs/Pipedata/Database raw DB tree to Pages; publish normalized DB packs only.',
      coveragePolicy: 'sourceRowCount is the committed normalized runtime row count; raw source coverage is audited separately under data/audit.',
      syncPolicy: 'Run node pipetools/data/sync-db-index.mjs --write whenever data/normalized changes; CI runs --check to block stale indexes.',
      svgPolicy: 'svgSupported is an advertised legacy/native routing flag only; DXF-manifest symbols may still resolve even when this flag is false. Unsupported rows must show explicit SVG-not-available, not a wrong fallback.'
    },
    families,
  };
  searchEntries.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const searchIndex = { schema: 'pipetools-search-index/v1', generatedBy: 'pipetools/data/sync-db-index.mjs', rowCount: searchEntries.length, entries: searchEntries };
  return { index, searchIndex };
}

function compactSearchEntry(family, row = {}) {
  const sub = row.subtype ?? row.valveType ?? row.flangeType ?? row.fittingType ?? row.reducerType ?? row.oletType ?? row.supportKind ?? row.type ?? null;
  const end = row.endType ?? row.endConnection ?? null;
  const sch = row.schedule ?? row.largeSchedule ?? row.scheduleOrRating ?? null;
  const nps = row.nps != null ? String(row.nps) : (row.largeNps && row.smallNps ? `${row.largeNps}x${row.smallNps}` : null);
  const entry = { id: row.id, c: family };
  if (sub) entry.sub = String(sub).toUpperCase();
  if (end) entry.end = String(end).toUpperCase();
  if (row.facing) entry.fac = String(row.facing).toUpperCase();
  if (row.classRating != null) entry.cls = String(row.classRating);
  if (nps) entry.nps = nps;
  if (row.largeNps != null) entry.lnps = String(row.largeNps);
  if (row.smallNps != null) entry.snps = String(row.smallNps);
  if (row.inletNps != null) entry.inps = String(row.inletNps);
  if (row.outletNps != null) entry.onps = String(row.outletNps);
  if (row.outletClassRating != null) entry.ocls = String(row.outletClassRating);
  if (row.dn != null) entry.dn = Number(row.dn);
  if (sch != null) entry.sch = String(sch).toUpperCase();
  if (family==='PIPE' && row.materialFamily) entry.mf = row.materialFamily;
  if (family==='PIPE' && row.material) entry.mat = row.material;
  if (row.sourceSeries && row.pressureRating != null) entry.pr = String(row.pressureRating);
  const std = row.standard ?? row.provenance?.standard;
  if (std) entry.std = String(std);
  const st = row.dataStatus ?? row.status ?? row.provenance?.dataStatus;
  if (st) entry.st = String(st);
  return entry;
}

function sourceOfRow(row = {}) {
  return row.source ?? row.provenance?.source ?? null;
}

async function readPack(name) {
  const filePath = path.join(NORMALIZED_DIR, name);
  const payload = JSON.parse(await readFile(filePath, 'utf8'));
  if (!Array.isArray(payload.rows)) throw new Error(`Missing rows[] in data/normalized/${name}`);
  return { name, rows: payload.rows, payload };
}
