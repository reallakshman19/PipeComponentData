import { readFinite } from '../../validation/preSolveChecks.js';
import { resolveCatalogFlange } from '../props/catalogBridge.js';
import { solveRackLoopOrderKernel } from './loopOrder.js';
import { collectPairSpacing, rackPairSpacing, solveEnvelopeLayout } from './spacing.js';
import { rackEnvelopeWidth } from './clearance.js';
import { outboardLine, rackColumnWidth } from './rackColumnWidth.js';
import { blankSpacingValue, prepareSpacingRules, resolveSpacingRules } from './spacingRules.js';
import { emptyTierReservations } from './emptyTierReserve.js';
import { rackInsulationMm } from './pipeBearing.js';
import { tierElevationMm } from './tierElevation.js';
import { rackPlacementOrder, rackTier } from './smartTier.js';

const num = (v, fb = 0) => (Number.isFinite(Number(v)) ? Number(v) : fb);
const createFutureSlot = (tier, gapWidthMm) => ({ id: `FUTURE_${tier}`, isFutureSlot: true, gapWidth_mm: Math.round(gapWidthMm / 50) * 50, tier: Number(tier) });
function invalidSpacingInput(value) {
  if (blankSpacingValue(value)) return false;
  const number = readFinite(value);
  return number === null || number < 0;
}

export function solveRackLayoutKernel(lines = [], globalSettings = {}, structSettings = {}, assets = {}) {
  const runLengthFt = num(globalSettings.anchorDistanceFt, 200);
  const numTiers = Math.max(1, Math.min(8, parseInt(structSettings.numTiers || 3, 10)));
  const futureSpacePct = Math.max(0, num(structSettings.futureSpacePct, 20));
  const diagnostics = [];
  const warnings = [];
  const logs = ['[SOLVER] Initializing pipe rack layout solver.'];
  const sourceLines = Array.isArray(lines) ? lines : [];
  const spacingRules = prepareSpacingRules(structSettings, sourceLines, diagnostics);
  const { clearanceMm, movementFactor: bowingMultiplier } = resolveSpacingRules(spacingRules).values;
  const processed = sourceLines.map((line, inputIndex) => {
    if (outboardLine(line) && readFinite(line.spacing_override) === null) {
      if (line.physicalRoute) return null; // Actual Y is owned by the imported route.
      diagnostics.push({ severity: 'ERROR', code: 'RACK_CANTILEVER_POSITION_REQUIRED', lineId: line.id, message: `${line.id} requires a transverse Y position for its cantilever supports.` });
      return null;
    }
    for (const [value, label, code] of [[line.insulationThk, 'Insulation thickness', 'RACK_INSULATION_INVALID'], [line.guide_mm, 'Guide clearance', 'RACK_GUIDE_CLEARANCE_INVALID']]) {
      if (invalidSpacingInput(value)) diagnostics.push({ severity: 'ERROR', code, lineId: line.id, message: `Line ${line.id}: ${label} must be a finite, non-negative distance in mm.` });
    }
    if (line.insulationThk !== undefined && blankSpacingValue(line.insulationThk)) {
      const message = `Line ${line.id}: enter insulation thickness, or 0 mm for bare pipe. Spacing uses the known pipe dimensions.`;
      diagnostics.push({ severity: 'WARNING', code: 'RACK_INSULATION_UNAVAILABLE', lineId: line.id, message });
      warnings.push({ lineId: line.id, severity: 'warn', code: 'RACK_INSULATION_UNAVAILABLE', message });
    }
    const lineResult = solveRackLoopOrderKernel([line], { ...globalSettings, anchorDistanceFt: runLengthFt }, globalSettings.methodology ?? 'GUIDED_CANTILEVER', {}, assets);
    diagnostics.push(...(lineResult.diagnostics || []).filter(d => d.severity === 'WARNING'));
    warnings.push(...(lineResult.warnings || []));
    const resolved = lineResult.lines[0];
    const flange = resolveCatalogFlange({ ...line, allowFlangeRatioEstimate: Boolean(globalSettings.allowFlangeRatioEstimate) }, assets);
    const pipeMissing = !resolved || !(resolved.props?.OD > 0&&resolved.props?.wallIn>0&&2*resolved.props.wallIn<resolved.props.OD);
    if (pipeMissing) {
      diagnostics.push({ severity: 'ERROR', code: 'RACK_PIPE_MISSING', lineId: line.id, message: `Line ${line.id}: NPS ${line.sizeNps}" Sch ${line.schedule || '(unspecified)'} missing in PIPE DB.` });
      return null;
    }
    if(!Number.isFinite(resolved.deltaIn)){const msg=`Line ${line.id}: thermal expansion unavailable; spacing is a static geometric estimate without bowing allowance.`;warnings.push({lineId:line.id,severity:'warn',code:'RACK_THERMAL_SPACING_UNAVAILABLE',message:msg});diagnostics.push({severity:'WARNING',lineId:line.id,code:'RACK_THERMAL_SPACING_UNAVAILABLE',message:msg});}
    for(const detail of flange.warnings??[]){const message=`Line ${line.id}: ${detail}`;warnings.push({lineId:line.id,severity:'warn',code:'RACK_FLANGE_SOURCE',message});diagnostics.push({severity:'WARNING',lineId:line.id,code:'RACK_FLANGE_SOURCE',message});}
    if (flange.missing) {
      const msg = `Line ${line.id}: Flange ${line.sizeNps}" ${line.flange} missing in FLANGE DB.`;
      warnings.push({ lineId: line.id, severity: 'error', code: 'RACK_FLANGE_MISSING', message: msg });
      diagnostics.push({ severity: 'ERROR', code: 'RACK_FLANGE_MISSING', lineId: line.id, message: msg });
    } else if (flange.dataSource === 'ESTIMATE_B16_5_RATIO') {
      warnings.push({ lineId: line.id, severity: 'warn', code: 'RACK_FLANGE_ESTIMATE', message: `Line ${line.id}: Flange OD estimated (${Math.round(flange.flangeOdMm)}mm).` });
    }
    return {
      ...line, inputIndex, delta_in: resolved.deltaIn, I: resolved.props.I??null,
      material: resolved.material, tOperate: resolved.tOperate, tInstall: resolved.tInstall,
      growthBasis: { materialBasis: resolved.props.materialBasis, expansionInPer100ft: resolved.props.expansionInPer100ft, expansionLengthFt: resolved.props.expansionLengthFt },
      loopOrder: rackPlacementOrder(line, globalSettings) ?? resolved.loopOrder ?? 0,
      tier: rackTier(line, numTiers), OD_in: resolved.props.OD,
      odMm: resolved.props.odMm ?? resolved.props.OD * 25.4,
      wallMm: resolved.props.wallMm ?? resolved.props.wallIn * 25.4,
      flgRad_in: flange.flgRadIn ?? 0, flangeOdMmResolved: flange.flangeOdMm,
      flangeMissing: flange.missing, flangeDataSource: flange.dataSource, flangeSourceId:flange.sourceId??null,flangeCandidateIds:flange.candidateIds??[], pipeDataSource: resolved.props.pipeDataSource, pipeSourceId: resolved.props.pipeSourceId,
    };
  }).filter(Boolean);

  const reserved=emptyTierReservations(numTiers,structSettings,new Set(sourceLines.map(l=>rackTier(l,numTiers))),diagnostics);
  if (spacingRules.preset === 'envelope') {
    return solveEnvelopeLayout(processed, { numTiers, futureSpacePct, clearanceMm, bowingMultiplier, spacingRules, runLengthFt, structSettings, warnings, diagnostics, logs, reserved });
  }

  const tiers = Object.fromEntries(Array.from({ length: numTiers }, (_, i) => [i + 1, []]));
  processed.forEach((l) => tiers[l.tier].push(l));

  Object.keys(tiers).forEach((t) => {
    const tl = tiers[t];
    const userSorted = tl.filter((l) => l.userOrderIndex != null).sort((a, b) => a.userOrderIndex - b.userOrderIndex);
    const autoSorted = tl.filter((l) => l.userOrderIndex == null).sort((a, b) => b.loopOrder - a.loopOrder || a.inputIndex - b.inputIndex);
    const left = [];
    const right = [];
    autoSorted.forEach((l, idx) => (idx % 2 === 0 ? left.push(l) : right.unshift(l)));
    const combined = [...left, ...userSorted, ...right];
    combined.forEach((l, idx) => { l.userOrderIndex = idx; });
    if (combined.length > 0 && futureSpacePct > 0) {
      const inboard = combined.filter(l => !outboardLine(l));
      const occupied = num(structSettings.beamWidth_mm, 300) + num(structSettings.gussetGap_mm, 100) * 2
        + inboard.reduce((s, l) => s + num(l.OD_in) * 25.4 + rackInsulationMm(l.insulationThk) * 2 + num(l.flgRad_in) * 50.8 + clearanceMm, 0);
      if (inboard.length) combined.splice(combined.indexOf(inboard[Math.floor(inboard.length / 2)]), 0, createFutureSlot(t, occupied * (futureSpacePct / 100)));
    }
    tiers[t] = combined;
  });

  for(const slot of reserved)tiers[slot.tier].push(slot);
  const layout = [];
  Object.keys(tiers).forEach((tier) => {
    let currentX = 0;
    let lastPipe = null;
    const automatic = [];
    tiers[tier].forEach((line, idx) => {
      const y_mm = tierElevationMm(structSettings, tier);
      if (line.emptyTierReservation) {
        layout.push(line);
        return;
      }
      if (line.isFutureSlot) {
        const gapW = num(line.gapWidth_mm);
        const prevEnv = lastPipe ? num(lastPipe.OD_in) * 12.7 + rackInsulationMm(lastPipe.insulationThk) + clearanceMm * 0.5 : 0;
        const slotStart = currentX + prevEnv;
        currentX = slotStart + gapW;
        layout.push({ ...line, x_mm: slotStart + gapW / 2, y_mm });
        return;
      }
      if (line.spacing_override != null) {
        const x_mm = readFinite(line.spacing_override);
        if (x_mm === null) {
          diagnostics.push({ severity: 'ERROR', code: 'RACK_FIXED_POSITION_INVALID', message: `Tier ${tier} line ${line.id} requires finite fixed position.` });
          return;
        }
        layout.push({ ...line, x_mm, y_mm, manualPosition: true });
        return;
      }
      const insMm = rackInsulationMm(line.insulationThk);
      const curEnv = num(line.OD_in) * 12.7 + insMm;
      if (idx === 0 || !lastPipe) currentX += insMm + num(line.flgRad_in) * 25.4;
      else {
        const minimumX = Math.max(...automatic.map(prev => prev.x_mm + rackPairSpacing(prev, line, spacingRules).spacing));
        currentX = tiers[tier][idx - 1].isFutureSlot
          ? Math.max(minimumX, currentX + curEnv + clearanceMm * 0.5)
          : minimumX;
      }
      lastPipe = line;
      const positioned = { ...line, x_mm: currentX, y_mm };
      automatic.push(positioned);
      layout.push(positioned);
    });
  });

  Object.keys(tiers).forEach((t) => {
    const tl = layout.filter((item) => item.tier === Number(t) && !item.manualPosition);
    if (!tl.length) return;
    const envelope = rackEnvelopeWidth(tl, structSettings).tiers[0];
    if (!envelope) return;
    const mid = (envelope.left + envelope.right) / 2;
    tl.forEach((i) => { i.x_mm -= mid; });
  });

  const spacingBreakdowns = collectPairSpacing(layout, spacingRules, diagnostics);

  const columns = rackColumnWidth(layout, structSettings, diagnostics);
  const realCount = layout.filter((i) => !i.isFutureSlot).length;
  logs.push(`[MATH] Column C/C width ${columns.width_mm.toFixed(0)} mm across ${numTiers} tier(s), ${realCount} line(s).`);
  const hasErr = diagnostics.some((d) => d.severity === 'ERROR');
  return {
    schemaVersion: 'piperack-layout-v1',
    status: hasErr ? 'NOT_QUALIFIED' : 'SCREENING_ONLY',
    layout, ...columns, clearanceMm, bowingMultiplier, runLengthFt, spacingMethod: 'standard', spacingRules, tiers, spacingBreakdowns, warnings, diagnostics, logs,
    summary: { lineCount: realCount, tierCount: numTiers, futureSlotCount: layout.filter((i) => i.isFutureSlot).length, warningCount: warnings.length },
  };
}
