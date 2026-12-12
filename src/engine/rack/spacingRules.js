import { readFinite } from '../../validation/preSolveChecks.js';

export const spacingRuleFields = {
  clearanceMm: { label: 'Base clearance (mm)' },
  guideDefaultMm: { label: 'Default guide clearance (mm)' },
  guideRule: { label: 'Combine guide clearances', options: { average: 'Average', maximum: 'Maximum' } },
  bracketMm: { label: 'Bracket allowance (mm)' },
  flangeRule: { label: 'Flange allowance', options: {
    flagged: 'Legacy stagger flags (screening)', sum: 'Sum flange radii', envelope: 'Largest section on each line',
  } },
  movementRule: { label: 'Layout movement allowance', options: { factor: 'Axial growth × factor', fixed: 'Fixed allowance' } },
  movementFactor: { label: 'Thermal allowance factor' },
  movementMm: { label: 'Fixed movement allowance (mm)' },
};

export const blankSpacingValue = value => value == null || (typeof value === 'string' && !value.trim());
export const rackPairKey = (a, b) => JSON.stringify([String(a), String(b)].sort());
export const projectSpacingFields = { clearanceMm: 'rackSpacingMargin', movementFactor: 'bowingMultiplier' };

function defaults(preset) {
  return {
    clearanceMm: 75, guideDefaultMm: 50, guideRule: 'average', bracketMm: preset === 'envelope' ? 0 : 25,
    flangeRule: preset === 'envelope' ? 'envelope' : 'flagged', movementRule: 'factor', movementFactor: 0.15, movementMm: 0,
  };
}

function readRules(input, scope, diagnostics, omitProjectFields = false) {
  const values = {};
  if (input == null) return values;
  if (typeof input !== 'object' || Array.isArray(input)) {
    diagnostics.push({ severity: 'ERROR', code: 'RACK_SPACING_RULE_INVALID', message: `${scope} requires a spacing settings object.` });
    return values;
  }
  for (const [key, raw] of Object.entries(input)) {
    const field = Object.hasOwn(spacingRuleFields, key) ? spacingRuleFields[key] : null;
    if (field && !(omitProjectFields && Object.hasOwn(projectSpacingFields, key))) {
      if (blankSpacingValue(raw)) continue;
      const value = field.options ? raw : readFinite(raw);
      if (field.options ? typeof value === 'string' && Object.hasOwn(field.options, value) : Number.isFinite(value) && value >= 0) {
        values[key] = value;
        continue;
      }
    }
    diagnostics.push({ severity: 'ERROR', code: 'RACK_SPACING_RULE_INVALID', message: `${scope} · ${field?.label ?? key} has an unsupported value.` });
  }
  return values;
}

export function prepareSpacingRules(structure = {}, lines = [], diagnostics = []) {
  const firstIssue = diagnostics.length;
  const preset = structure.spacingMethod === 'envelope' ? 'envelope' : 'standard';
  const set = structure.spacingRules;
  const presetValues = defaults(preset), project = {};
  const margin = structure.rackSpacingMargin;
  if (margin !== undefined) {
    const clearance = readFinite(margin);
    if (clearance === null || clearance < 0) throw new RangeError('Rack spacing margin must be a finite, non-negative distance in millimeters.');
    project.clearanceMm = clearance;
  }
  const rawFactor = structure.bowingMultiplier;
  if (!blankSpacingValue(rawFactor)) {
    const factor = readFinite(rawFactor);
    if (factor === null || factor < 0) diagnostics.push({ severity: 'ERROR', code: 'RACK_BOWING_MULTIPLIER_INVALID', message: 'Thermal allowance factor must be a finite, non-negative number.' });
    else project.movementFactor = factor;
  }
  const tiers = {}, pairs = {};
  const invalid = message => diagnostics.push({ severity: 'ERROR', code: 'RACK_SPACING_RULE_INVALID', message });
  if (structure.spacingMethod != null && !['standard','envelope'].includes(structure.spacingMethod)) invalid('Select a supported spacing preset.');
  if (set != null) {
    if (set.version !== 1) invalid('Unsupported spacing rule version. The preview uses the preset values.');
    else {
      Object.assign(project, readRules(set.project, 'Project', diagnostics, true));
      const count = Number(structure.numTiers ?? 3);
      for (const [tier, input] of Object.entries(set.tiers ?? {})) {
        if (!/^\d+$/.test(tier) || Number(tier) < 1 || Number(tier) > count) invalid(`Spacing override refers to unavailable Tier ${tier}.`);
        else tiers[tier] = readRules(input, `Tier ${tier}`, diagnostics);
      }
      const ids = new Set(lines.map(line => String(line.id)));
      if (set.pairs != null && !Array.isArray(set.pairs)) invalid('Pair spacing overrides require a list.');
      for (const entry of Array.isArray(set.pairs) ? set.pairs : []) {
        const [a, b] = Array.isArray(entry?.lineIds) ? entry.lineIds : [];
        const key = rackPairKey(a, b);
        if (entry?.lineIds?.length !== 2 || a === b || !ids.has(a) || !ids.has(b) || Object.hasOwn(pairs, key)) {
          invalid('Spacing pair overrides require two distinct current lines and one entry per pair.');
          continue;
        }
        pairs[key] = readRules(entry.rules, `${a} / ${b}`, diagnostics);
      }
    }
  }
  return { version: 1, valid: diagnostics.length === firstIssue, preset, presetValues, project, tiers, pairs };
}

export function resolveSpacingRules(book, a, b) {
  const values = { ...book.presetValues }, sources = Object.fromEntries(Object.keys(values).map(key => [key, 'Preset']));
  const add = (rules, name) => {
    for (const [key, value] of Object.entries(rules ?? {})) {
      values[key] = value;
      sources[key] = name;
    }
  };
  add(book.project, 'Project');
  if (a && b) {
    if (Number(a.tier) === Number(b.tier)) add(book.tiers[a.tier], `Tier ${a.tier}`);
    add(book.pairs[rackPairKey(a.id, b.id)], 'Pair');
  }
  return { preset: book.preset, values, sources };
}
