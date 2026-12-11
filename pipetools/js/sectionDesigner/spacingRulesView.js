import { esc } from './units.js';
import { prepareSpacingRules, projectSpacingFields, rackPairKey, resolveSpacingRules, spacingRuleFields } from '../../../src/engine/rack/spacingRules.js';

function scopeFrom(state) {
  const count = Math.max(1, Math.min(8, parseInt(state.structuralSettings.numTiers || 3, 10) || 3)), ui = state.ui ?? {}, lines = state.lines;
  const type = ui.spacingScope === 'pair' && lines.length > 1 ? 'pair' : ui.spacingScope === 'tier' ? 'tier' : 'project';
  const tier = Math.min(count, Math.max(1, Number(ui.spacingTier) || 1));
  const a = lines.find(line => line.id === ui.spacingLineA) ?? lines[0];
  const b = lines.find(line => line.id === ui.spacingLineB && line.id !== a?.id) ?? lines.find(line => line.id !== a?.id);
  return { type, tier, a, b, count };
}

const option = (value, label, current) => `<option value="${esc(value)}"${String(value) === String(current) ? ' selected' : ''}>${esc(label)}</option>`;
const selection = (key, label, options) => `<label>${label}<select data-spacing-scope="${key}">${options.join('')}</select></label>`;

function field(key, raw, value, source, type) {
  const { label, options } = spacingRuleFields[key];
  const sourceName = type === 'project' ? 'Use preset' : 'Inherit';
  const inherited = options ? options[value] : value;
  const binding = type === 'project' && projectSpacingFields[key] ? `data-sd-struct="${projectSpacingFields[key]}"` : `data-spacing-rule="${key}"`;
  const input = options
    ? `<select ${binding}>${option('', sourceName + ' · ' + inherited, raw ?? '')}${Object.entries(options).map(([id, label]) => option(id, label, raw)).join('')}</select>`
    : `<input type="number" min="0" step="any" placeholder="${esc(inherited)}" ${binding} value="${esc(raw)}">`;
  return `<label>${esc(label)}${input}<small>${esc(source)}</small></label>`;
}

export function renderSpacingRules(state) {
  const structure = state.structuralSettings, set = structure.spacingRules?.version === 1 ? structure.spacingRules : {};
  const { type, tier, a, b, count } = scopeFrom(state);
  const savedBase = structure.rackSpacingMargin;
  const book = prepareSpacingRules({ ...structure, rackSpacingMargin: savedBase != null && Number(savedBase) >= 0 ? savedBase : undefined }, state.lines);
  const key = type === 'pair' ? rackPairKey(a.id, b.id) : null;
  const raw = type === 'project' ? { ...set.project, clearanceMm: savedBase, movementFactor: structure.bowingMultiplier }
    : type === 'tier' ? set.tiers?.[tier] ?? {} : (Array.isArray(set.pairs) ? set.pairs : []).find(p => p?.lineIds?.length === 2 && rackPairKey(...p.lineIds) === key)?.rules ?? {};
  const base = type === 'tier' ? resolveSpacingRules(book, { tier }, { tier }) : type === 'pair' ? resolveSpacingRules(book, a, b) : resolveSpacingRules(book);
  const scope = selection('spacingScope', 'Edit rules for', [option('project', 'Project', type), option('tier', 'Tier', type), ...(state.lines.length > 1 ? [option('pair', 'Line pair', type)] : [])]);
  const target = type === 'tier' ? selection('spacingTier', 'Tier', Array.from({ length: count }, (_, i) => option(i + 1, 'Tier ' + (i + 1), tier)))
    : type === 'pair' ? selection('spacingLineA', 'First line', state.lines.map(l => option(l.id, l.id, a.id))) + selection('spacingLineB', 'Second line', state.lines.filter(l => l.id !== a.id).map(l => option(l.id, l.id, b.id))) : '';
  const preset = type === 'project' ? `<label>Spacing preset<select data-sd-struct="spacingMethod" data-type="string">${option('standard', 'Standard (S_pipe)', book.preset)}${option('envelope', 'Envelope', book.preset)}</select></label>` : '';
  return `<div class="sd-spacing-editor">
    <div class="sd-grid-2">${scope}${preset}${target}</div>
    <div class="sd-grid-2">${Object.keys(spacingRuleFields).map(k => field(k, raw[k], base.values[k], base.sources[k], type)).join('')}</div>
    <p class="sd-loop-summary-note">Pair overrides take precedence over tier and project rules. Blank fields inherit. A fixed allowance uses its entered distance.</p>
  </div>`;
}

export function bindSpacingRules(root, state, dispatch) {
  root.querySelectorAll('[data-spacing-scope]').forEach(el => el.addEventListener('change', () =>
    dispatch({ type: 'UPDATE_UI', patch: { [el.dataset.spacingScope]: el.value } })));
  const { type, tier, a, b } = scopeFrom(state);
  root.querySelectorAll('[data-spacing-rule]').forEach(el => el.addEventListener('change', () => {
    const current = state.structuralSettings.spacingRules;
    const book = current?.version === 1 ? current : { version: 1 };
    const update = values => {
      const field = el.dataset.spacingRule, next = { ...values };
      if (el.value === '') delete next[field];
      else next[field] = el.type === 'number' ? Number(el.value) : el.value;
      return next;
    };
    let next;
    if (type === 'project') next = { ...book, project: update(book.project) };
    else if (type === 'tier') {
      const tiers = { ...book.tiers }, rules = update(tiers[tier]);
      if (Object.keys(rules).length) tiers[tier] = rules;
      else delete tiers[tier];
      next = { ...book, tiers };
    } else {
      const lineIds = [a.id, b.id].sort(), key = rackPairKey(...lineIds);
      const pairs = Array.isArray(book.pairs) ? book.pairs.filter(p => p?.lineIds?.length === 2) : [];
      const prior = pairs.find(p => rackPairKey(...p.lineIds) === key);
      const rules = update(prior?.rules);
      next = { ...book, pairs: [...pairs.filter(p => rackPairKey(...p.lineIds) !== key), ...(Object.keys(rules).length ? [{ lineIds, rules }] : [])] };
    }
    dispatch({ type: 'UPDATE_STRUCTURAL', key: 'spacingRules', value: next });
  }));
}
