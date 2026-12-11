import { readFinite } from '../../validation/preSolveChecks.js';

export function tierElevationMm(settings, tier) {
  return readFinite(settings.tierElevations_mm?.[tier]) ?? (4600 + (tier - 1) * (readFinite(settings.tierDiff_mm) ?? 3000));
}
