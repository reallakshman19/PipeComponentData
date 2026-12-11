import { tierElevationMm } from './tierElevation.js';
import { planSmartTierFix } from './smartTier.js';
import { rackInsulationMm } from './pipeBearing.js';
import { readFinite } from '../../validation/preSolveChecks.js';
import { blankSpacingValue, prepareSpacingRules, resolveSpacingRules } from './spacingRules.js';
import { outboardLine, rackColumnWidth } from './rackColumnWidth.js';

const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);

export function rackGuideClearanceMm(value, fallback = 50) {
  const clearance = readFinite(typeof value === 'string' ? value.trim() : value);
  return Number.isFinite(clearance) && clearance >= 0 ? clearance : fallback;
}

export const rackEnvelopeRadiusMm = (line) => Math.max(
  num(line.OD_in) * 12.7 + rackInsulationMm(line.insulationThk), num(line.flgRad_in) * 25.4,
);

function spacingOperands(line, fallback) {
  const insulation = readFinite(line.insulationThk);
  const guide = readFinite(blankSpacingValue(line.guide_mm) ? null : line.guide_mm);
  return {
    lineId: line.id ?? null,
    pipeOd: { mm: num(line.OD_in) * 25.4, source: line.pipeDataSource ?? 'Declared', catalogRowId: line.pipeSourceId ?? null },
    insulation: { enteredMm: insulation, mm: rackInsulationMm(line.insulationThk), source: insulation !== null && insulation >= 0 ? 'Declared' : 'Unavailable' },
    flange: { mm: line.flangeMissing ? null : num(line.flgRad_in) * 50.8, source: line.flangeDataSource ?? 'Declared', catalogRowId: line.flangeSourceId ?? null, candidateIds: line.flangeCandidateIds ?? [] },
    guide: { enteredMm: guide, mm: rackGuideClearanceMm(guide, fallback), source: guide !== null && guide >= 0 ? 'Declared' : 'Default guide clearance' },
    growth: { mm: Number.isFinite(line.delta_in) ? line.delta_in * 25.4 : null, source: line.growthBasis ?? null, material: line.material ?? null, operatingF: line.tOperate ?? null, installationF: line.tInstall ?? null },
    flangeStaggerRequested: Boolean(line.stagger),
  };
}

export function rackPairSpacing(a, b, book) {
  const rules = resolveSpacingRules(book, a, b);
  const { clearanceMm, guideDefaultMm, guideRule, bracketMm, flangeRule, movementRule, movementFactor, movementMm } = rules.values;
  const operands = [spacingOperands(a, guideDefaultMm), spacingOperands(b, guideDefaultMm)];
  const [left, right] = operands;
  const pipeRadiiMm = (left.pipeOd.mm + right.pipeOd.mm) / 2;
  const insulationMm = left.insulation.mm + right.insulation.mm;
  const flanges = operands.map(line => (line.flange.mm ?? 0) / 2);
  const staggered = flangeRule === 'flagged' && left.flangeStaggerRequested && right.flangeStaggerRequested;
  const flangeMm = flangeRule === 'envelope' ? flanges.reduce((sum, r, i) => sum + Math.max(0, r - operands[i].pipeOd.mm / 2 - operands[i].insulation.mm), 0)
    : staggered ? Math.max(...flanges) : flanges[0] + flanges[1];
  const guideWidth = guideRule === 'maximum' ? Math.max(left.guide.mm, right.guide.mm) : (left.guide.mm + right.guide.mm) / 2;
  const guideIncreaseMm = Math.max(0, guideWidth - clearanceMm);
  const growthMm = Math.max(Math.abs(left.growth.mm ?? 0), Math.abs(right.growth.mm ?? 0));
  const bowing = movementRule === 'fixed' ? movementMm : growthMm * movementFactor;
  const terms = { pipeRadiiMm, insulationMm, flangeMm, baseMm: clearanceMm, guideIncreaseMm, bracketMm, movementMm: bowing };
  const missing = operands.flatMap(line => [
    ...(line.insulation.source === 'Unavailable' ? [{ lineId: line.lineId, field: 'Insulation thickness' }] : []),
    ...(line.flange.mm === null ? [{ lineId: line.lineId, field: 'Flange OD' }] : []),
    ...(movementRule === 'factor' && movementFactor > 0 && line.growth.mm === null ? [{ lineId: line.lineId, field: 'Thermal growth' }] : []),
  ]);
  const flangeInGeometry = flangeRule === 'envelope' ? flangeMm : 0;
  return {
    physicalGap: pipeRadiiMm + insulationMm + flangeInGeometry, flangeAllowance: flangeMm - flangeInGeometry,
    bowing, standardGap: clearanceMm + guideIncreaseMm + bracketMm, guideWidth, bracketAllowanceMm: bracketMm,
    spacing: Object.values(terms).reduce((sum, value) => sum + value, 0),
    audit: {
      units: 'mm', rules, operands, terms, missing, combinedGuideMm: guideWidth, largestAxialGrowthMm: growthMm,
      flangeBasis: flangeRule === 'envelope' ? 'Largest section on each line' : staggered ? 'Legacy stagger assumption' : 'Sum flange radii',
      formula: 'required center spacing = pipe radii + insulation + flange + base clearance + guide increment + bracket + movement allowance',
    },
  };
}

export function calculateRackPipeSpacing(previous = {}, current = {}, clearanceMm = 75, bowingMultiplier = 0.15) {
  const { audit, ...numbers } = rackPairSpacing(previous, current, prepareSpacingRules({ rackSpacingMargin: clearanceMm, bowingMultiplier }));
  return numbers;
}

export function calculateEnvelopePipeSpacing(previous, current, clearanceMm, bowingMultiplier) {
  const { audit, ...numbers } = rackPairSpacing(previous, current, prepareSpacingRules({ spacingMethod: 'envelope', rackSpacingMargin: clearanceMm, bowingMultiplier }));
  return numbers;
}

export function collectPairSpacing(layout, book, diagnostics) {
  const pairs = [], tiers = new Map();
  for (const l of layout) {
    if (l.isFutureSlot || !Number.isFinite(l.x_mm)) continue;
    if (!tiers.has(l.tier)) tiers.set(l.tier, []);
    tiers.get(l.tier).push(l);
  }
  for (const [tier, rows] of tiers) {
    rows.sort((a, b) => a.x_mm - b.x_mm);
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i], b = rows[j], detail = rackPairSpacing(a, b, book);
      const distanceMm = b.x_mm - a.x_mm, marginMm = distanceMm - detail.spacing;
      pairs.push({ tier, leftId: a.id, rightId: b.id, distanceMm, marginMm, ...detail });
      if (marginMm < -1e-8) {
        diagnostics.push({ severity: 'ERROR', code: book.preset === 'envelope' ? 'RACK_ENVELOPE_CONFLICT' : 'RACK_FIXED_SPACING_CONFLICT',
          message: `Tier ${tier} ${a.id} / ${b.id} center spacing ${distanceMm.toFixed(1)} mm is below ${detail.spacing.toFixed(1)} mm.` });
      }
    }
  }
  return pairs;
}

export function applySmartTierFixToLines(lines = [], structuralSettings = {}) {
  const { lines: updated, numTiers, tierElevations_mm, logs } = planSmartTierFix(lines, structuralSettings);
  return { lines: updated, numTiers, tierElevations_mm, logs };
}

export function solveEnvelopeLayout(processed, ctx) {
  const { numTiers, futureSpacePct, clearanceMm, bowingMultiplier, spacingRules, runLengthFt, structSettings, warnings, diagnostics, logs, reserved=[] } = ctx;
  const groups = Array.from({ length: numTiers }, (_, i) => ({ tier: i + 1, lines: [] }));
  const out = [...reserved];
  const reserve = futureSpacePct / 100;
  const rad = rackEnvelopeRadiusMm;
  for (const l of processed) groups[l.tier - 1].lines.push(l);
  for (const group of groups) {
    const outer = group.lines.filter(outboardLine);
    const ls = group.lines.filter(l => !outboardLine(l)).sort((a, b) => (a.userOrderIndex ?? Infinity) - (b.userOrderIndex ?? Infinity) || b.loopOrder - a.loopOrder || a.inputIndex - b.inputIndex);
    const y_mm = tierElevationMm(structSettings, group.tier);
    out.push(...outer.map(l => ({ ...l, x_mm: Number(l.spacing_override), y_mm, envelopeRadiusMm: rad(l), manualPosition: true })));
    if (!ls.length) continue;
    let pos = [rad(ls[0])];
    for (let i = 1; i < ls.length; i += 1) pos.push(Math.max(...pos.map((x, j) => x + rackPairSpacing(ls[j], ls[i], spacingRules).spacing)));
    const span = pos[pos.length - 1] + rad(ls[ls.length - 1]);
    const future = span * reserve;
    pos = pos.map((v, i) => v + (i >= Math.ceil(ls.length / 2) ? future : 0) - (span + (ls.length > 1 ? future : 0)) / 2);
    const row = ls.map((l, i) => ({ ...l, x_mm: l.spacing_override == null ? pos[i] : Number(l.spacing_override), y_mm, envelopeRadiusMm: rad(l), manualPosition: l.spacing_override != null }));
    out.push(...row);
  }
  const pairs = collectPairSpacing(out, spacingRules, diagnostics);
  const columns = rackColumnWidth(out, structSettings, diagnostics);
  logs.push(`[MATH] Physical envelope mode laid out ${processed.length} line(s), column C/C width ${columns.width_mm.toFixed(0)} mm.`);
  diagnostics.forEach(({ message }) => logs.push(`[FAIL] ${message}`));
  return {
    schemaVersion: 'piperack-envelope-v1',
    status: diagnostics.some((d) => d.severity === 'ERROR') ? 'NOT_QUALIFIED' : 'CALCULATED',
    layout: out,
    tiers: Object.fromEntries(groups.map((g) => [g.tier, out.filter((l) => l.tier === g.tier)])),
    ...columns, clearanceMm, bowingMultiplier, runLengthFt, spacingMethod: 'envelope', spacingRules, spacingBreakdowns: pairs, warnings, diagnostics, logs,
    summary: { lineCount: processed.length, tierCount: numTiers, futureSlotCount: reserved.length, warningCount: warnings.length },
  };
}
