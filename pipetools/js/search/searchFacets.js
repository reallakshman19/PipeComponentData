import { catalogRating, catalogSchedule } from '../catalogIdentity.js';
import { rowSizeValue } from '../pipespecFilters.js';

const FAMILY_LABELS = {
  PIPE: 'Pipe', VALVE: 'Valve', FLANGE: 'Flange', FITTING: 'Fitting',
  GASKET: 'Gasket', LINE_BLANK: 'Line Blank', SUPPORT: 'Support', REDUCER: 'Reducer', OLET: 'Olet',
};

export function buildDynamicSearchFacets(rows = [], parsedFilters = {}, options = {}) {
  const groups = [];
  const components = countFacet(rows, (r) => r.componentType ?? r.component ?? r.componentFamily);
  if (components.length > 1 || (!parsedFilters.component && components.length >= 1)) {
    groups.push({ key: 'component', label: 'Components', items: components.map((it) => ({ ...it, display: FAMILY_LABELS[it.value] || it.value })) });
  }
  const subtypes = countFacet(rows, (r) => r.subtype ?? r.valveType ?? r.flangeType ?? r.fittingType ?? r.reducerType ?? r.oletType ?? r.supportKind);
  if (subtypes.length && !hasSubtypeFilter(parsedFilters)) {
    groups.push({ key: 'subtype', label: 'Types', items: subtypes.map((it) => ({ ...it, display: prettyToken(it.value) })) });
  }
  const classes = countFacet(rows, (r) => r.classRating).sort(sortNumericFacet);
  if (classes.length && !parsedFilters.classRating) {
    groups.push({ key: 'classRating', label: 'Class', items: classes.map((it) => ({ ...it, display: `CL ${it.value}` })) });
  }
  const schedules = countFacet(rows, catalogSchedule).sort(sortScheduleFacet);
  const ratings = countFacet(rows, catalogRating).sort(sortNumericFacet);
  if (schedules.length && !parsedFilters.schedule) {
    groups.push({ key: 'schedule', label: 'Schedule', items: schedules.map((it) => ({ ...it, display: formatSchedule(it.value) })) });
  }
  if (ratings.length && !parsedFilters.schedule && !parsedFilters.pressureRating) {
    // Use the established query syntax for ratings; parser maintains backwards compatibility.
    const psi=ratings.filter(it=>/psi$/i.test(it.value)),classes=ratings.filter(it=>! /psi$/i.test(it.value));
    if(classes.length)groups.push({key:'schedule',label:'Rating',items:classes.map(it=>({...it,display:'Class '+it.value}))});
    if(psi.length)groups.push({key:'pressureRating',label:'Pressure',items:psi.map(it=>({...it,display:it.value}))});
  }
  const ends = countFacet(rows, (r) => r.endType ?? r.endConnection);
  if (ends.length > 1 && !parsedFilters.endType) {
    groups.push({ key: 'endType', label: 'End', items: ends.map((it) => ({ ...it, display: prettyToken(it.value) })) });
  }
  const facings = countFacet(rows, (r) => r.facing);
  if (facings.length > 1 && !parsedFilters.facing) {
    groups.push({ key: 'facing', label: 'Facing', items: facings.map((it) => ({ ...it, display: it.value })) });
  }
  const sizes = countFacet(rows, (r) => rowSizeValue(r)).sort(sortSizeFacet);
  const showSizes = Boolean(!parsedFilters.nps && sizes.length > 0 && (sizes.length <= 42 || parsedFilters.subtype || parsedFilters.valveType || parsedFilters.flangeType || parsedFilters.fittingType || parsedFilters.reducerType || parsedFilters.oletType || parsedFilters.classRating || parsedFilters.schedule || options.alwaysShowSizes));
  if (showSizes) {
    groups.push({ key: 'nps', label: 'Sizes', items: sizes.map((it) => ({ ...it, display: formatNpsDisplay(it.value) })) });
  }
  return { totalRows: rows.length, groups, components, subtypes, classes, schedules, ratings, ends, facings, sizes };
}

export function formatNpsDisplay(raw) {
  const parts = String(raw ?? '').split(/[x×]/i).map(p=>p.replace(/^0\+/, '').replaceAll('+', ' ').trim());
  return parts[0] ? parts.map(p=>p+'"').join('×') : '—';
}

export function formatSchedule(raw) {
  const s = String(raw ?? '').toUpperCase();
  if (/^\d{4}$/.test(s)) return `${s}#`;
  return s.startsWith('SCH') || s === 'STD' || s === 'XS' || s === 'XXS' ? s : `SCH ${s}`;
}

export function queryTokenForFacet(key, value) {
  if (key === 'classRating') return `${value}#`;
  if (key === 'dn') return `DN${value}`;
  if (key === 'nps') return formatNpsDisplay(value).replaceAll('"', '').replace('×', 'x') + (String(value).includes('x') ? '' : '"');
  if (key === 'schedule') return /^\d+$/.test(String(value)) ? (/^\d{4}$/.test(String(value)) ? `${value}#` : `SCH ${value}`) : String(value);
  return String(value ?? '').replaceAll('_', ' ');
}

function hasSubtypeFilter(f = {}) {
  return Boolean(f.subtype || f.valveType || f.flangeType || f.fittingType || f.reducerType || f.oletType || f.gasketType || f.supportKind);
}
function rowSizeKey(r) {
  if (r.nps) return String(r.nps);
  if (r.largeNps && r.smallNps) return `${r.largeNps}x${r.smallNps}`;
  return r.largeNps ? String(r.largeNps) : null;
}
function countFacet(rows, getter) {
  const map = new Map();
  for (const r of rows) {
    const val = getter(r);
    if (val == null || val === '') continue;
    const key = String(val);
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()].map(([value, count]) => ({ value, count }));
}
function prettyToken(v) {
  return String(v ?? '').replaceAll('_', ' ').replace(/\b\w+/g, (w) => (w.length <= 3 && !/CAP/i.test(w)) ? w.toUpperCase() : w[0] + w.slice(1).toLowerCase());
}
function sortNumericFacet(a, b) { return Number(a.value) - Number(b.value); }
function sortScheduleFacet(a, b) {
  const [na, nb] = [parseFloat(String(a.value).replace(/[^\d.]/g, '')), parseFloat(String(b.value).replace(/[^\d.]/g, ''))];
  return (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) ? na - nb : String(a.value).localeCompare(String(b.value));
}
function sortSizeFacet(a, b) {
  const [na, nb] = [parseNpsValue(a.value), parseNpsValue(b.value)];
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return String(a.value).localeCompare(String(b.value));
}
function parseNpsValue(v) {
  const part = String(v ?? '').split('x')[0].replaceAll('+', ' ').trim();
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(part);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(part);
  if (frac) return Number(frac[1]) / Number(frac[2]);
  return Number(part);
}
