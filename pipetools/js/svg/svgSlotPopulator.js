import { formatFact } from '../dimensionDisplay.js';
import { materializeAnchoredSlotNodes } from './svgSlotAnchorMaterializer.js';
import {
  cleanupSlotPlaceholders,
  effectiveSuppressLabels,
  factForSlot,
  factList,
  hideMissingSlotGeometry,
  isRenderable,
  matchTargetForSlot,
} from './svgSlotMatcher.js';
import { buildSvgTextInventory } from './svgTextInventory.js';

const DEFAULT_CONFIDENCE_THRESHOLD = 0.85;
const DEFAULT_NATIVE_TEXT_STYLE = Object.freeze({
  fontSize: '112',
  fontFamily: 'Arial, Helvetica, sans-serif',
  fontWeight: '600',
  fill: '#111827',
  stroke: '#ffffff',
  strokeWidth: '3',
});

export { matchTargetForSlot };

export function populateSvgSlots(svgRoot, sourceCode, slotBinding, row = {}, options = {}) {
  const empty = emptyResult(sourceCode);
  if (!svgRoot || !slotBinding?.slots || slotBinding.sourceCode !== sourceCode) return empty;

  const slotEntries = Object.entries(slotBinding.slots);
  const facts = factList(row);
  let inventory = options.inventory || buildSvgTextInventory(svgRoot, options);
  const anchorInfo = materializeAnchoredSlotNodes(svgRoot, slotBinding, slotEntries, facts, inventory, options, row);
  if (anchorInfo.materializedCount > 0) inventory = buildSvgTextInventory(svgRoot, options);

  const threshold = confidenceThreshold(slotBinding, options);
  const populatedLabels = [];
  const missingLabels = [];
  const suppressed = new Set();
  const usedNodes = new Set();
  const hiddenGeometryNodes = new Set();
  const slots = [];
  const cleanedPlaceholderPaths = [];
  const hiddenGeometryPaths = [];

  for (const [slotLabel, slot] of slotEntries) {
    const fact = factForSlot(facts, slotLabel, slot, row);
    const value = fact ? formatFact(fact) : '';

    if (!fact || !isRenderable(value)) {
      missingLabels.push(slotLabel);
      const cleaned = cleanupSlotPlaceholders(inventory, slotLabel, slot, usedNodes);
      const hidden = hideMissingSlotGeometry(svgRoot, slotLabel, slot, options, hiddenGeometryNodes);
      cleanedPlaceholderPaths.push(...cleaned.map((entry) => entry.path));
      hiddenGeometryPaths.push(...hidden.map((entry) => entry.path));
      slots.push({...notPopulated(sourceCode, slotLabel, 0, 'no source-backed DB fact', {}, cleaned, hidden),purpose:slot.purpose||'',sourceFactAvailable:false,reasonCode:slot.purpose==='cleanup-unbacked-native-dimension'?'CLEANUP_ONLY':'SOURCE_UNAVAILABLE'});
      continue;
    }

    if (!inventory.length) {
      missingLabels.push(slotLabel);
      slots.push({...notPopulated(sourceCode, slotLabel, 0, 'no SVG text inventory entries'),sourceFactAvailable:true,expectedFactPath:fact.path,reasonCode:'TARGET_UNAVAILABLE'});
      continue;
    }

    const match = matchTargetForSlot(inventory, slotLabel, slot, { threshold, usedNodes, svgRoot });
    if (!match || match.confidence < threshold || !match.target?.node || usedNodes.has(match.target.node)) {
      missingLabels.push(slotLabel);
      const confidence = match?.confidence ?? 0;
      const reason = match?.reason || `confidence ${confidence.toFixed(2)} below threshold ${threshold}`;
      slots.push({...notPopulated(sourceCode, slotLabel, confidence, reason, match, [], []),sourceFactAvailable:true,expectedFactPath:fact.path,reasonCode:'TARGET_UNAVAILABLE'});
      continue;
    }

    const target = match.target;
    const before = target.text;
    target.node.textContent = (slot.displayPrefix || '') + value;
    markPopulatedNode(target.node, slotLabel, fact.path, match.confidence, slot, slotBinding, anchorInfo.defaultScaleFontSize);
    usedNodes.add(target.node);

    const cleaned = cleanupSlotPlaceholders(inventory, slotLabel, slot, usedNodes);
    cleanedPlaceholderPaths.push(...cleaned.map((entry) => entry.path));

    const detail = {
      sourceCode,
      slot: slotLabel,
      status: 'populated',
      confidence: roundConfidence(match.confidence),
      targetPath: target.path,
      targetTextBefore: before,
      targetTextAfter: target.node.textContent,
      matchedBy: match.matchedBy,
      reason: match.reason,
      nativeSlotKey: match.nativeSlotKey || '',
      factLabel: fact.label,
      factPath: fact.path,
      displayValue: value,
      suppressedOverlayLabels: effectiveSuppressLabels(slotLabel, slot, fact),
      cleanedPlaceholderPaths: cleaned.map((entry) => entry.path),
      cleanedPlaceholderCount: cleaned.length,
      hiddenGeometryPaths: [],
      hiddenGeometryCount: 0,
    };
    slots.push(detail);
    populatedLabels.push(slotLabel);
    detail.suppressedOverlayLabels.forEach((label) => suppressed.add(label));
  }

  const result = {
    sourceCode,
    populatedLabels,
    missingLabels,
    suppressedOverlayLabels: [...suppressed],
    populatedCount: populatedLabels.length,
    failedCount: slots.filter((slot) => slot.status !== 'populated').length,
    confidenceThreshold: threshold,
    cleanedPlaceholderCount: cleanedPlaceholderPaths.length,
    cleanedPlaceholderPaths,
    hiddenGeometryCount: hiddenGeometryPaths.length,
    hiddenGeometryPaths,
    slots,
  };
  emitSlotDiagnostics(result, options);
  return result;
}

export function suppressLabelsForPopulatedSlots(slotPopulation, minConfidence = DEFAULT_CONFIDENCE_THRESHOLD) {
  const labels = new Set();
  for (const slot of slotPopulation?.slots || []) {
    if (slot?.status === 'populated' && Number(slot.confidence) >= minConfidence) {
      for (const label of slot.suppressedOverlayLabels || []) {
        if (isRenderable(label)) labels.add(label);
      }
    }
  }
  return [...labels];
}

export function slotDiagnosticsSummary(slotPopulation) {
  const slots = Array.isArray(slotPopulation?.slots) ? slotPopulation.slots : [];
  return {
    sourceCode: slotPopulation?.sourceCode || '',
    slotCount: slots.length,
    populatedCount: slots.filter((slot) => slot.status === 'populated').length,
    failedCount: slots.filter((slot) => slot.status !== 'populated').length,
    confidenceThreshold: Number(slotPopulation?.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD),
    cleanedPlaceholderCount: Number(slotPopulation?.cleanedPlaceholderCount || 0),
    cleanedPlaceholderPaths: slotPopulation?.cleanedPlaceholderPaths || [],
    hiddenGeometryCount: Number(slotPopulation?.hiddenGeometryCount || 0),
    hiddenGeometryPaths: slotPopulation?.hiddenGeometryPaths || [],
    slots: slots.map((slot) => ({
      slot: slot.slot,
      status: slot.status,
      confidence: slot.confidence,
      reason: slot.reason,
      reasonCode: slot.reasonCode || '',
      sourceFactAvailable: slot.sourceFactAvailable,
      expectedFactPath: slot.expectedFactPath || '',
      purpose: slot.purpose || '',
      matchedBy: slot.matchedBy || [],
      nativeSlotKey: slot.nativeSlotKey || '',
      targetPath: slot.targetPath || '',
      targetTextBefore: slot.targetTextBefore || '',
      targetTextAfter: slot.targetTextAfter || '',
      factLabel: slot.factLabel || '',
      factPath: slot.factPath || '',
      displayValue: slot.displayValue || slot.targetTextAfter || '',
      suppressedOverlayLabels: slot.suppressedOverlayLabels || [],
      cleanedPlaceholderCount: Number(slot.cleanedPlaceholderCount || 0),
      cleanedPlaceholderPaths: slot.cleanedPlaceholderPaths || [],
      hiddenGeometryCount: Number(slot.hiddenGeometryCount || 0),
      hiddenGeometryPaths: slot.hiddenGeometryPaths || [],
    })),
  };
}

function markPopulatedNode(node, slotLabel, factPath, confidence, slot = {}, slotBinding = {}, scaleFontSize = null) {
  node?.setAttribute?.('data-pipetools-slot', slotLabel);
  node?.setAttribute?.('data-pipetools-source-backed', 'true');
  node?.setAttribute?.('data-pipetools-native-value', 'true');
  node?.setAttribute?.('data-pipetools-slot-confidence', String(roundConfidence(confidence)));
  if (factPath) node?.setAttribute?.('data-pipetools-slot-source-path', factPath);
  if (factPath) node?.setAttribute?.('data-pipetools-fact-path', factPath);
  applyNativeSlotTextStyle(node, slot, slotBinding, scaleFontSize);
}

function applyNativeSlotTextStyle(node, slot = {}, slotBinding = {}, scaleFontSize = null) {
  if (!node?.setAttribute || slot.nativeTextStyle === false) return;
  const anchorFont = Number(slot?.target?.valueAnchor?.fontSize);
  const explicitFont = Number(slot?.nativeTextStyle?.fontSize ?? slotBinding?.nativeTextStyle?.fontSize);
  const chosenFont = Number.isFinite(anchorFont) && anchorFont > 0
    ? anchorFont
    : Number.isFinite(explicitFont) && explicitFont > 0
      ? explicitFont
      : slot?.target?.valueAnchor && Number.isFinite(Number(scaleFontSize)) && Number(scaleFontSize) > 0
        ? Number(scaleFontSize)
        : null;
  const style = { ...DEFAULT_NATIVE_TEXT_STYLE, ...(slotBinding.nativeTextStyle || {}), ...(slot.nativeTextStyle || {}) };
  if (chosenFont) style.fontSize = String(Math.round(chosenFont));
  if (chosenFont && slot?.nativeTextStyle?.strokeWidth == null && slotBinding?.nativeTextStyle?.strokeWidth == null) {
    style.strokeWidth = String(Math.max(2, Math.round(chosenFont * 0.04)));
  }
  const existingClass = String(node.getAttribute?.('class') || '').split(/\s+/).filter(Boolean);
  if (!existingClass.includes('pipetools-native-slot-value')) existingClass.push('pipetools-native-slot-value');
  node.setAttribute('class', existingClass.join(' '));
  node.setAttribute('font-size', String(style.fontSize));
  node.setAttribute('font-family', String(style.fontFamily));
  node.setAttribute('font-weight', String(style.fontWeight));
  node.setAttribute('fill', String(style.fill));
  if (style.stroke === false || style.stroke === 'none' || Number(style.strokeWidth) <= 0) {
    node.setAttribute('stroke', 'none');
    node.setAttribute('stroke-width', '0');
  } else {
    node.setAttribute('stroke', String(style.stroke));
    node.setAttribute('stroke-width', String(style.strokeWidth));
  }
  node.setAttribute('paint-order', 'stroke fill');
  node.setAttribute('stroke-linejoin', 'round');
  if (style.letterSpacing != null) node.setAttribute('letter-spacing', String(style.letterSpacing));
  if (node.style?.setProperty) {
    node.style.setProperty('--pipetools-native-font-size', `${style.fontSize}px`);
    if (style.stroke !== false && style.stroke !== 'none') {
      node.style.setProperty('--pipetools-native-stroke-width', `${style.strokeWidth}px`);
    }
  }
}

function notPopulated(sourceCode, slot, confidence, reason, match = {}, cleaned = [], hidden = []) {
  return {
    sourceCode,
    slot,
    status: 'not-populated',
    confidence: roundConfidence(confidence),
    targetPath: match?.target?.path || '',
    targetTextBefore: match?.target?.text || '',
    targetTextAfter: '',
    matchedBy: match?.matchedBy || [],
    nativeSlotKey: match?.nativeSlotKey || '',
    reason,
    suppressedOverlayLabels: [],
    cleanedPlaceholderPaths: cleaned.map((entry) => entry.path),
    cleanedPlaceholderCount: cleaned.length,
    hiddenGeometryPaths: hidden.map((entry) => entry.path),
    hiddenGeometryCount: hidden.length,
  };
}

function emitSlotDiagnostics(result, options) {
  const summary = slotDiagnosticsSummary(result);
  if (options.diagnosticsTarget?.dataset) options.diagnosticsTarget.dataset.svgSlotDiagnostics = JSON.stringify(summary);
  try {
    if (globalThis?.localStorage?.getItem?.('pipetools.svgSlotDebug') === '1') console.debug?.('[PipeTools] SVG slot diagnostics', summary);
  } catch { /* optional */ }
}

function emptyResult(sourceCode) {
  return {
    sourceCode: sourceCode || '',
    populatedLabels: [],
    missingLabels: [],
    suppressedOverlayLabels: [],
    populatedCount: 0,
    failedCount: 0,
    confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
    cleanedPlaceholderCount: 0,
    cleanedPlaceholderPaths: [],
    hiddenGeometryCount: 0,
    hiddenGeometryPaths: [],
    slots: [],
  };
}

function confidenceThreshold(slotBinding, options) {
  const raw = Number(options.confidenceThreshold ?? slotBinding?.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD);
  return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : DEFAULT_CONFIDENCE_THRESHOLD;
}

function roundConfidence(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number * 1000) / 1000 : 0;
}
