/** Read-only PipeSpec DB loader scoped for 3D Iso Draw element selection (zero solver link). */

import { loadComponentRows } from '../loaders/componentLoader.js';

const TYPE_TO_DB_FAMILY = Object.freeze({
  PIPE: 'PIPE',
  ELBOW: 'FITTING',
  TEE: 'FITTING',
  OLET: 'OLET',
  REDUCER: 'REDUCER',
  VALVE: 'VALVE',
  FLANGE: 'FLANGE',
  GASKET: 'GASKET',
});

export function dbFamilyForIsoType(type) {
  return TYPE_TO_DB_FAMILY[String(type ?? 'PIPE').toUpperCase()] ?? 'PIPE';
}

const DEFAULT_SUBTYPE_FOR_ISO = Object.freeze({
  ELBOW: 'ELBOW_90',
  TEE: 'TEE_EQUAL',
});

const caches = new WeakMap();
const requestIds = new WeakMap();
const cacheFor = index => { if (!caches.has(index)) caches.set(index,new Map()); return caches.get(index); };

async function fetchFamily(family, dbIndex, root = '..') {
  if (!dbIndex) return { rows: [], issues: [{ message: 'DB Index not loaded yet.' }] };
  const familyCache=cacheFor(dbIndex);
  if (familyCache.has(family)) return familyCache.get(family);
  const res = await loadComponentRows(family, { root, dbIndex });
  if (!res.issues?.length && res.rows?.length) familyCache.set(family, res);
  return res;
}

function matchNpsForSegment(iso, pipeRows, targetRows, family) {
  const seg = iso.doc?.segments?.find((s) => s.id === iso.doc.selectedSegmentId) ?? iso.doc?.segments?.at(-1);
  if (!seg?.diameter || !pipeRows?.length) return null;
  const pipe = pipeRows.find((r) => Math.abs((r.odMm ?? r.dimensions?.odMm?.value ?? 0) - seg.diameter) <= 2.0);
  if (!pipe?.nps) return null;
  const hasMatch = (targetRows ?? []).some((r) => String(r.nps ?? r.largeNps ?? '') === String(pipe.nps));
  return hasMatch ? pipe.nps : null;
}

/** Load matching PipeSpec DB rows (+ PIPE table + SUPPORT rows) for the selected iso element. */
export async function ensureIsoCatalogForSegment(state, segmentType, rerender) {
  const family = dbFamilyForIsoType(segmentType);
  const iso = state.iso3d;
  const dbIndex = state.dbIndex;
  if (!dbIndex) return;
  const familyCache=cacheFor(dbIndex);
  const request=(requestIds.get(state)??0)+1; requestIds.set(state,request);
  const selected=iso.doc.selectedSegmentId, segments=iso.doc.segments, nodes=iso.doc.nodes;

  const needTarget = !familyCache.has(family);
  const needPipe = !(iso.catalog.pipeRows?.length || familyCache.has('PIPE'));
  const needSup = !(iso.catalog.supportRows?.length || familyCache.has('SUPPORT'));

  if (!needTarget && !needPipe && !needSup) {
    const targetRes = familyCache.get(family);
    const pipeRes = iso.catalog.pipeRows?.length ? { rows: iso.catalog.pipeRows } : familyCache.get('PIPE');
    const supportRes = iso.catalog.supportRows?.length ? { rows: iso.catalog.supportRows } : familyCache.get('SUPPORT');
    const nps = matchNpsForSegment(iso, pipeRes.rows, targetRes.rows, family);
    state.iso3d = {
      ...iso,
      catalog: {
        ...iso.catalog,
        family,
        loading: false,
        rows: targetRes.rows ?? [],
        pipeRows: pipeRes.rows ?? [],
        supportRows: supportRes.rows ?? [],
        filters: {
          component: family,
          ...(DEFAULT_SUBTYPE_FOR_ISO[String(segmentType).toUpperCase()] ? { subtype: DEFAULT_SUBTYPE_FOR_ISO[String(segmentType).toUpperCase()] } : {}),
          ...(nps ? { nps } : {}),
        },
        issues: targetRes.issues ?? [],
      },
    };
    rerender();
    return;
  }

  iso.catalog = {
    ...iso.catalog,
    family,
    loading: true,
    filters: {
      component: family,
      ...(DEFAULT_SUBTYPE_FOR_ISO[String(segmentType).toUpperCase()] ? { subtype: DEFAULT_SUBTYPE_FOR_ISO[String(segmentType).toUpperCase()] } : {}),
    },
  };
  rerender();

  const [targetRes, pipeRes, supportRes] = await Promise.all([
    fetchFamily(family, dbIndex, '..'),
    iso.catalog.pipeRows?.length ? Promise.resolve({ rows: iso.catalog.pipeRows }) : fetchFamily('PIPE', dbIndex, '..'),
    iso.catalog.supportRows?.length ? Promise.resolve({ rows: iso.catalog.supportRows }) : fetchFamily('SUPPORT', dbIndex, '..'),
  ]);

  if (requestIds.get(state)!==request || state.dbIndex!==dbIndex || state.iso3d.doc.selectedSegmentId!==selected || state.iso3d.doc.segments!==segments || state.iso3d.doc.nodes!==nodes || state.iso3d.catalog.family!==family) {
    if (requestIds.get(state)===request && state.iso3d.catalog.loading) { state.iso3d={...state.iso3d,catalog:{...state.iso3d.catalog,loading:false,family:null}}; rerender(); }
    return;
  }
  const nps = matchNpsForSegment(state.iso3d, pipeRes.rows, targetRes.rows, family);
  state.iso3d = {
    ...state.iso3d,
    catalog: {
      ...state.iso3d.catalog,
      family,
      loading: false,
      rows: targetRes.rows ?? [],
      pipeRows: pipeRes.rows ?? [],
      supportRows: supportRes.rows ?? [],
      filters: {
        ...state.iso3d.catalog.filters,
        ...(nps ? { nps } : {}),
      },
      issues: targetRes.issues ?? [],
    },
  };
  rerender();
}
