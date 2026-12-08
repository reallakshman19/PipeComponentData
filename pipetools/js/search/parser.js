import { findCanonical } from './aliases.js';
import { applyInferenceRules } from './inference.js';
import { normalizeQuery, tokenizeQuery } from './normalize.js';

const CLASS_VALUES = new Set(['150', '300', '400', '600', '900', '1500', '2500']);
const RATING_SCH_VALUES = new Set(['3000', '6000']);
const SIZE_TOKEN_RE = /^(?:\d+(?:\.\d+)?|\d+\+\d+\/\d+|\d+(?:\+\d+\/\d+)?x\d+(?:\+\d+\/\d+)?)$/;

export function parseEngineeringSearch(query) {
  const normalized = normalizeQuery(query);
  const tokens = tokenizeQuery(query);
  let parsed = { raw: String(query ?? ''), normalized, filters: {}, tokens, warnings: [], unmatched: [] };
  assignAliasFilters(parsed);
  assignNumericFilters(parsed, tokens, normalized);
  parsed = applyInferenceRules(parsed);
  parsed.unmatched = collectUnmatched(tokens, parsed.filters);
  return parsed;
}

function assignAliasFilters(parsed) {
  const fields = ['component', 'valveType', 'flangeType', 'fittingType', 'reducerType', 'oletType', 'gasketType', 'supportKind', 'endType', 'facing', 'classRating', 'schedule'];
  for (const field of fields) {
    const value = findCanonical(field, parsed.normalized);
    if (value) parsed.filters[field] = value;
  }
  const hasTokenFl = parsed.tokens.includes('FL');
  const explicitOther = /\b(?:FLANGE|FLANGED|FLG|VALVE|PIPE|FITTING|REDUCER|OLET|GASKET|SUPPORT|GATE|GLOBE|BALL|CONTROL|CHECK|WN|SO|BLIND)\b/.test(parsed.normalized);
  if (hasTokenFl && !explicitOther) {
    delete parsed.filters.component;
    delete parsed.filters.endType;
    parsed.ambiguousComponents = ['VALVE', 'FLANGE'];
  }
}

function assignNumericFilters(parsed, tokens, normalized) {
  const dn = normalized.match(/\bDN\s*(\d+)\b/);
  if (dn) parsed.filters.dn = Number(dn[1]);

  const compound = normalized.match(/\b(\d+(?:\+\d+\/\d+)?)"?x(\d+(?:\+\d+\/\d+)?)(?:"|\b)/);
  if (compound) {
    parsed.filters.nps = `${compound[1]}x${compound[2]}`;
  } else {
    const explicitNps = normalized.match(/\bNPS\s*(\d+(?:\+\d+\/\d+|\.\d+)?)\b/) ||
      normalized.match(/\b(\d+(?:\+\d+\/\d+|\.\d+)?)\s*(?:"|IN|INCH)/);
    if (explicitNps) parsed.filters.nps = explicitNps[1];
  }

  const oletCls = normalized.match(/\b(?:CL|CLASS)?\s*(3000|6000)(?=\s*(?:#|LB\b)|\b)/);
  if (oletCls) parsed.filters.schedule = oletCls[1];

  const anyCls = normalized.match(/\b(?:CL|CLASS)\s*(\d+)\b/) || normalized.match(/\b(\d+)\s*(?:#|LB\b)/);
  if (anyCls && !oletCls) parsed.filters.classRating = anyCls[1];

  const anySch = !parsed.filters.schedule && normalized.match(/\b(?:SCH|SCHEDULE)\s*([0-9]+[A-Z]*)\b/);
  if (anySch) parsed.filters.schedule = anySch[1];

  if (!parsed.filters.nps) {
    const skipAngle = new Set([
      ...(parsed.filters.fittingType?.includes('90') ? ['90'] : []),
      ...(parsed.filters.fittingType?.includes('45') ? ['45'] : []),
    ]);
    const size = tokens.find((t) => SIZE_TOKEN_RE.test(t) && !CLASS_VALUES.has(t) && !RATING_SCH_VALUES.has(t) && !skipAngle.has(t));
    if (size) parsed.filters.nps = size;
  }
}

function collectUnmatched(tokens, filters) {
  const used = new Set(Object.values(filters).map(String));
  return tokens.filter((t) => {
    const bare = t.replace(/"$/, '');
    return !used.has(t) && !used.has(bare) && !CLASS_VALUES.has(bare) && !RATING_SCH_VALUES.has(bare) && !/^DN\d+$/.test(t);
  });
}
