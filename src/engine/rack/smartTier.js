import { readFinite } from '../../validation/preSolveChecks.js';
import { parseNps } from '../props/catalogBridge.js';
import { tierElevationMm } from './tierElevation.js';

export const SMART_TIER_DIVISORS = Object.freeze({ size: 10, temperatureC: 240 });
const SIZE_TEMPERATURE_RULE = 'size-temperature';
const serviceTiers = new Map([
  ['process', 1], ['process liquid', 1], ['liquid', 1],
  ['process gas', 2], ['gas', 2], ['utility', 2], ['utilities', 2],
  ['flare', 3], ['flare gas', 3],
]);

export function serviceTier(service) {
  const name = String(service ?? '').trim().toLowerCase().replace(/[-_\s]+/g, ' ');
  return serviceTiers.get(name) ?? null;
}

export function rackTier(line, count) {
  const value = readFinite(line.tier);
  const tier = Number.isInteger(value) && value > 0 ? value : (serviceTier(line.service) ?? 1);
  return Math.min(count, tier);
}

export function smartTierWeights(line, globalSettings = {}) {
  const nps = parseNps(line.sizeNps);
  const rawTemperature = line.tOperate ?? globalSettings.tOperate;
  const temperatureF = typeof rawTemperature === 'string' && !rawTemperature.trim() ? null : readFinite(rawTemperature);
  const size = nps > 0 ? nps / SMART_TIER_DIVISORS.size : null;
  const temperature = temperatureF === null ? null : Math.max(0, (temperatureF - 32) * 5 / 9) / SMART_TIER_DIVISORS.temperatureC;
  const product = size === null || temperature === null ? null : size * temperature;
  return { size, temperature, score: Number.isFinite(product) ? product : null };
}

export function rackPlacementOrder(line, globalSettings) {
  return line.tierOrderingRule === SIZE_TEMPERATURE_RULE ? smartTierWeights(line, globalSettings).score : readFinite(line.loop_order);
}

function keepReason(line, target, settings, weights) {
  if (line.physicalRoute) return 'Authored route';
  if (line.spacing_override != null) return 'Fixed transverse position';
  if (line.userOrderIndex != null) return 'Manual placement order';
  if (line.tierLocked) return 'Tier locked';
  if (target === null) return 'Service has no tier rule';
  if (readFinite(settings.emptyTierReserveMm?.[target]) > 0) return `Tier ${target} is reserved for future space`;
  if (weights.score === null) return 'Enter a valid NPS and operating temperature';
  return null;
}

export function planSmartTierFix(lines = [], settings = {}, globalSettings = {}) {
  const currentCount = Math.min(8, Math.max(1, Math.trunc(readFinite(settings.numTiers) ?? 3)));
  const rows = lines.map(line => {
    const from = rackTier(line, currentCount);
    const target = serviceTier(line.service);
    const weights = smartTierWeights(line, globalSettings);
    const kept = keepReason(line, target, settings, weights);
    const to = kept ? from : target;
    const changed = !kept && (line.tier !== to || line.tierOrderingRule !== SIZE_TEMPERATURE_RULE || line.loop_order !== weights.score);
    return { id: line.id, from, to, kept, weights, changed };
  });
  const numTiers = rows.reduce((count, row) => Math.max(count, row.to), currentCount);
  const elevations = { ...settings.tierElevations_mm };
  const step = readFinite(settings.tierDiff_mm) ?? 3000;
  for (let tier = currentCount + 1; tier <= numTiers; tier += 1) {
    if (readFinite(elevations[tier]) === null) elevations[tier] = tierElevationMm({ ...settings, tierElevations_mm: elevations }, tier - 1) + step;
  }
  const updated = lines.map((line, i) => rows[i].changed ? {
    ...line, tier: rows[i].to, loop_order: rows[i].weights.score, tierOrderingRule: SIZE_TEMPERATURE_RULE,
  } : line);
  const logs = rows.map(row => `[SMART_TIER] ${row.id} ${row.from} → ${row.to} · ${row.kept ?? `Layout score ${row.weights.score.toFixed(3)}`}`);
  return { lines: updated, numTiers, tierElevations_mm: elevations, logs, rows, changed: rows.some(row => row.changed) };
}
