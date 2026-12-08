import { createSearchChips } from './chips.js';
import { parseEngineeringSearch } from './parser.js';
import { rowMatchesFilters, scoreRow } from './score.js';
import { buildDynamicSearchFacets } from './searchFacets.js';

export function applySearchToRows(query, rows, options = {}) {
  const parsed = parseEngineeringSearch(query);
  const hasFilters = Object.keys(parsed.filters).length > 0;
  let strictRows = rows.filter((row) => rowMatchesFilters(row, parsed.filters));
  if (!hasFilters && parsed.ambiguousComponents?.length) {
    strictRows = strictRows.filter((row) => {
      const comp = String(row.componentType ?? row.component ?? '').toUpperCase();
      return comp === 'FLANGE' || (comp === 'VALVE' && String(row.endType ?? '').toUpperCase() === 'FLANGED');
    });
  }
  const strict = strictRows
    .map((row) => ({ row, score: scoreRow(row, parsed.filters), matchType: 'structured' }))
    .sort((a, b) => b.score - a.score || String(a.row.id).localeCompare(String(b.row.id)));

  const allowFuzzy = !hasFilters && !parsed.ambiguousComponents?.length && !options.disableFallback;
  const results = strict.length || !allowFuzzy ? strict : fuzzyFallback(query, rows);
  const matchedRows = results.map((item) => item.row);
  const facets = buildDynamicSearchFacets(matchedRows, parsed.filters, options);
  return { parsed, chips: createSearchChips(parsed), facets, results, rows: matchedRows };
}

function fuzzyFallback(query, rows) {
  const needles = String(query ?? '').toUpperCase().split(/\s+/).filter(Boolean);
  if (!needles.length) return [];
  return rows
    .map((row) => ({ row, score: textScore(row, needles), matchType: 'fuzzy' }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);
}

function textScore(row, needles) {
  const haystack = [
    row.id, row.componentType, row.subtype, row.valveType, row.flangeType, row.fittingType,
    row.reducerType, row.oletType, row.supportKind, row.endType, row.facing,
    row.classRating, row.nps, row.largeNps, row.smallNps, row.dn, row.schedule,
  ].join(' ').toUpperCase();
  return needles.reduce((score, token) => score + (haystack.includes(token) ? 10 : 0), 0);
}

export { createSearchChips, parseEngineeringSearch };
