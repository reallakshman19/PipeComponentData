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

const familyCache = new Map();

async function fetchFamily(family, dbIndex, root = '..') {
  if (!dbIndex) return { rows: [], issues: [{ message: 'DB Index not loaded yet.' }] };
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

  if (state.iso3d.catalog.family !== family) return;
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
