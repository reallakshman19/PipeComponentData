import { dimensionFacts, formatFact, weightFacts, activeFaceToFaceFact } from '../dimensionDisplay.js';
import { boxIntersectsObject, distance, pointInsideBox } from './svgBoxMath.js';
import { hasNonRenderedAncestor, measureElementBox, safeQueryAll, stableElementPath, stringAttr, tagName } from './svgDomHelpers.js';
import { normalizeSvgText } from './svgTextInventory.js';

const DEFAULT_CONFIDENCE_THRESHOLD = 0.85;
const DEFAULT_PLACEHOLDERS = ['-', '–', '—'];
const TARGET_TOLERANCE = 50;
const GEOMETRY_SELECTOR = 'path,line,polyline,polygon,rect,circle,ellipse';
const TEXT_TAGS = new Set(['text', 'tspan']);

export function matchTargetForSlot(inventory, slotLabel, slot, options = {}) {
  const usedNodes = options.usedNodes || new Set();
  const direct = findDirectNativeSlotCandidate(inventory, slotLabel, slot, usedNodes);
  if (direct) return direct;

  const target = slot?.target || {};
  const threshold = Number(options.threshold ?? DEFAULT_CONFIDENCE_THRESHOLD);
  const targetBox = normalizedBox(target.targetBox);
  if (!targetBox) return { confidence: 0, reason: 'slot has no valid targetBox', matchedBy: [] };

  const labelCandidates = findLabelCandidates(inventory, slot, target);
  const targetCandidates = findTargetCandidates(inventory, slotLabel, slot, target, usedNodes);
  if (!targetCandidates.length) {
    return { confidence: 0, reason: 'no placeholder or allowed text inside targetBox', matchedBy: ['targetRegion'], labelCandidateCount: labelCandidates.length };
  }

  const scored = targetCandidates
    .map((candidate) => scoreTargetCandidate(candidate, targetCandidates, labelCandidates, target))
    .sort((a, b) => b.confidence - a.confidence || a.distanceToLabel - b.distanceToLabel || a.target.path.localeCompare(b.target.path));

  const best = scored[0];
  const runnerUp = scored[1];
  if (runnerUp && best.confidence - runnerUp.confidence < 0.04) {
    best.confidence = Math.max(0, best.confidence - 0.12);
    best.matchedBy.push('ambiguityPenalty');
    best.reason = 'ambiguous target candidates inside targetBox';
  }
  best.reason = best.confidence < threshold
    ? best.reason || `confidence ${best.confidence.toFixed(2)} below threshold ${threshold}`
    : best.reason || 'placeholder inside targetBox and nearest expected label';
  return best;
}

export function cleanupSlotPlaceholders(inventory, slotLabel, slot, usedNodes) {
  const target = slot?.target || {};
  if (target.cleanupPlaceholders === false) return [];
  const box = normalizedBox(target.cleanupBox) || normalizedBox(target.targetBox);
  if (!box) return [];

  const cleanupText = [...DEFAULT_PLACEHOLDERS, ...stringList(target.placeholderText), ...stringList(target.cleanupPlaceholderText)]
    .map(normalizeSvgText).filter(Boolean);
  const cleaned = [];
  for (const entry of inventory) {
    if (!entry?.node || usedNodes.has(entry.node) || !pointInsideBox(entry.center, box, 0)) continue;
    if (!cleanupText.includes(entry.normalizedText)) continue;
    entry.node.textContent = '';
    entry.node.setAttribute?.('data-pipetools-slot', slotLabel);
    entry.node.setAttribute?.('data-pipetools-placeholder-cleaned', 'true');
    entry.node.setAttribute?.('aria-hidden', 'true');
    usedNodes.add(entry.node);
    cleaned.push(entry);
  }
  return cleaned;
}

export function hideMissingSlotGeometry(svgRoot, slotLabel, slot, options = {}, hiddenNodes = new Set()) {
  const target = slot?.target || {};
  if (svgRoot?.hasAttribute?.('data-original-dxf')) {
    const group = [...svgRoot.querySelectorAll('[data-native-scaffold]')].find(n=>n.getAttribute('data-native-scaffold')===slotLabel);
    if (!group) return [];
    group.setAttribute('display','none');
    return [{path:stableElementPath(group,svgRoot),node:group}];
  }
  if (target.hideGeometryWhenMissing !== true) return [];
  const box = normalizedBox(target.geometryBox) || null;
  if (!box || !svgRoot?.querySelectorAll) return [];

  const measure = typeof options.measureSvgElement === 'function' ? options.measureSvgElement : null;
  const includeBody = target.geometryIncludeBody === true;
  const hidden = [];
  for (const node of safeQueryAll(svgRoot, GEOMETRY_SELECTOR)) {
    if (!node || hiddenNodes.has(node) || TEXT_TAGS.has(tagName(node))) continue;
    if (hasNonRenderedAncestor(node, svgRoot) || /\bBoundingBox\b/.test(stringAttr(node, 'class'))) continue;
    if (!includeBody && isProtectedComponentBody(node)) continue;
    const bbox = measureElementBox(node, svgRoot, measure, 100);
    if (!bbox || !boxIntersectsObject(box, bbox)) continue;
    hideGeometryNode(node, slotLabel);
    hiddenNodes.add(node);
    hidden.push({ path: stableElementPath(node, svgRoot), node, bbox });
  }
  return hidden;
}

function isProtectedComponentBody(node) {
  let cur = node;
  while (cur) {
    if (cur.getAttribute?.('data-pipetools-pipe-ring') === 'true') return true;
    cur = cur.parentElement || cur.parentNode || null;
  }
  const stroke = String(stringAttr(node, 'stroke') || '').replace(/\s+/g, '').toLowerCase();
  if (!stroke) return false;
  if (stroke === '#00ffff' || stroke === 'rgb(0,255,255)') return true;
  if (stroke === 'rgb(15,15,15)' || stroke === '#000' || stroke === '#000000' || stroke === '#0f172a' || stroke === '#111827') return true;
  return false;
}

export function factList(row) {
  return [...dimensionFacts(row), ...weightFacts(row)].filter((fact) => isRenderable(fact?.label) && isRenderable(formatFact(fact)));
}

export function factForSlot(facts, slotLabel, slot, row = null) {
  if(row && String(row.componentType??row.component??'').toUpperCase()==='VALVE' && isF2FSlot(slotLabel,slot)) {
    const active=activeFaceToFaceFact(row);
    if(active)return facts.find(f=>f.path===active.path)??null;
    // Do not substitute an alternative construction; existing non-F2F slots are unaffected.
    if(row.endType??row.endConnection)return null;
  }
  const candidates = orderedSlotKeys(slotLabel, slot, row);
  const blocked = blockedFactKeysForRow(slotLabel, slot, row);
  for (const key of candidates) {
    if (blocked.has(key)) continue;
    const match = facts.find((fact) => {
      const fKeys = [fact.label, fact.path].map(normalizedKey).filter(Boolean);
      return !fKeys.some((k) => blocked.has(k)) && fKeys.includes(key);
    });
    if (match) return match;
  }
  return null;
}

function orderedSlotKeys(slotLabel, slot, row) {
  const f = rowFacing(row), et = rowEndType(row);
  const facingPriority = [];
  if (isF2FSlot(slotLabel, slot)) {
    if (et === 'BW') facingPriority.push('bwlength', 'buttweldlengthmm', 'dimensionsbuttweldlengthmm', 'bwshort', 'buttweldshortmm');
    else if (et === 'FLANGED' && f === 'RTJ') facingPriority.push('f2frtj', 'facetofacertjmm', 'dimensionsfacetofacertjmm');
    else if (et === 'FLANGED' && f === 'RF') facingPriority.push('f2frf', 'facetofacerfmm', 'dimensionsfacetofacerfmm');
  }
  return [...new Set([
    ...facingPriority,
    ...stringList(slot.preferredValueKeys),
    ...(slot.strictValueKeys ? [] : [slotLabel,
    slot.semanticLabel,
    slot.displayLabel,
    ...stringList(slot.suppressOverlayLabels)]),
  ].map(normalizedKey).filter(Boolean))];
}

function blockedFactKeysForRow(slotLabel, slot, row) {
  const blocked = new Set();
  if (!row || !isF2FSlot(slotLabel, slot)) return blocked;
  const et = rowEndType(row), f = rowFacing(row);
  if (et === 'FLANGED') {
    ['bwlength', 'buttweldlengthmm', 'dimensionsbuttweldlengthmm', 'bwshort', 'buttweldshortmm', 'dimensionsbuttweldshortmm'].forEach((k) => blocked.add(k));
    if (f === 'RF') ['f2frtj', 'facetofacertjmm', 'dimensionsfacetofacertjmm'].forEach((k) => blocked.add(k));
    if (f === 'RTJ') ['f2frf', 'facetofacerfmm', 'dimensionsfacetofacerfmm'].forEach((k) => blocked.add(k));
  } else if (et === 'BW') {
    ['f2frf', 'facetofacerfmm', 'dimensionsfacetofacerfmm', 'f2frtj', 'facetofacertjmm', 'dimensionsfacetofacertjmm'].forEach((k) => blocked.add(k));
  }
  return blocked;
}

function isF2FSlot(slotLabel, slot) {
  const n = normalizedKey(slot?.semanticLabel || slotLabel);
  return n === 'facetoface' || n === 'f2f';
}
function rowEndType(row) { return String(row?.endType || '').trim().toUpperCase(); }
function rowFacing(row) { return String(row?.facing || '').trim().toUpperCase(); }

export function filterOverlayFacts(facts = [], row = {}, symbol = {}) {
  const fam = String(symbol?.family || row?.componentType || '').trim().toUpperCase();
  if (fam !== 'VALVE') return facts;
  const blocked = blockedFactKeysForRow('Face to Face', {}, row);
  const allowed = new Set(['f2frf', 'f2frtj', 'bwlength', 'ce', 'facetoface', 'f2f']);
  return facts.filter((fact) => {
    const keys = [fact?.label, fact?.path].map(normalizedKey).filter(Boolean);
    return keys.some((k) => allowed.has(k)) && !keys.some((k) => blocked.has(k));
  });
}

export function effectiveSuppressLabels(slotLabel, slot, fact) {
  return [slotLabel, slot.semanticLabel, slot.displayLabel, fact.label, fact.path, ...stringList(slot.suppressOverlayLabels)].filter(isRenderable);
}

export function isRenderable(value) {
  const text = String(value ?? '').trim();
  return Boolean(text) && !/^(?:—|–|-|null|undefined)$/i.test(text);
}

export function normalizedBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const values = box.map(Number);
  return values.every(Number.isFinite) && values[0] < values[2] && values[1] < values[3] ? values : null;
}

export function stringList(value) {
  return (Array.isArray(value) ? value : value == null ? [] : [value]).map((item) => String(item ?? '').trim()).filter(Boolean);
}

export function normalizedKey(value) {
  return String(value || '').trim().toLowerCase().replace(/[._\s/\\-]+/g, '');
}

function findDirectNativeSlotCandidate(inventory, slotLabel, slot, usedNodes) {
  const wanted = new Set((slot?.target?.valueAnchor ? [slot?.semanticLabel || slotLabel] : [slotLabel, slot?.semanticLabel, slot?.displayLabel, ...stringList(slot?.labelText), ...stringList(slot?.suppressOverlayLabels)]).map(normalizedKey).filter(Boolean));
  const candidates = inventory
    .filter((entry) => entry?.node && !usedNodes.has(entry.node))
    .map((entry) => {
      const keys = [entry.node?.dataset?.pipetoolsSlotKey, entry.node?.dataset?.pipetoolsNativeSlotKey, stringAttr(entry.node, 'data-pipetools-slot-key'), stringAttr(entry.node, 'data-pipetools-native-slot-key')].map((v) => String(v || '').trim()).filter(Boolean);
      const nativeSlotKey = keys.find((key) => wanted.has(normalizedKey(key)));
      return nativeSlotKey ? { target: entry, confidence: 0.99, matchedBy: ['nativeSlotKey'], distanceToLabel: 0, nativeSlotKey, reason: `semantic native slot key matched ${nativeSlotKey}` } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.target.path.localeCompare(b.target.path));
  return candidates[0] || null;
}

function findLabelCandidates(inventory, slot, target) {
  const labelTexts = stringList(slot.labelText).map(normalizeSvgText).filter(Boolean);
  if (!labelTexts.length) return [];
  const labelBox = normalizedBox(target.labelBox);
  return inventory
    .map((entry) => {
      const match = labelTexts.includes(entry.normalizedText) ? 1 : labelTexts.some((l) => l.length >= 3 && entry.normalizedText.includes(l)) ? 0.75 : 0;
      if (match <= 0 || (labelBox && !pointInsideBox(entry.center, labelBox, TARGET_TOLERANCE))) return null;
      return { entry, score: match + (labelBox && pointInsideBox(entry.center, labelBox, 0) ? 0.2 : 0), inLabelBox: Boolean(labelBox) };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.entry.path.localeCompare(b.entry.path));
}

function findTargetCandidates(inventory, slotLabel, slot, target, usedNodes) {
  const targetBox = normalizedBox(target.targetBox);
  const allowed = [...DEFAULT_PLACEHOLDERS, ...stringList(target.placeholderText), ...stringList(target.allowedExistingText), ...stringList(slot.placeholderNear), ...stringList(slot.labelText), slot.displayLabel, slot.semanticLabel, slotLabel].map(normalizeSvgText).filter(Boolean);
  return inventory
    .filter((entry) => !usedNodes.has(entry.node))
    .map((entry) => {
      const inside = pointInsideBox(entry.center, targetBox, 0);
      const near = !inside && pointInsideBox(entry.center, targetBox, TARGET_TOLERANCE);
      if (!inside && !near) return null;
      const t = entry.normalizedText;
      const textScore = (!t && allowed.includes('')) || allowed.includes(t) ? 0.2 : allowed.some((a) => a && t.includes(a) && a.length >= 3) ? 0.12 : 0;
      return textScore > 0 ? { entry, inside, near, textScore } : null;
    })
    .filter(Boolean);
}

function scoreTargetCandidate(candidate, candidates, labelCandidates, target) {
  const matchedBy = [];
  let confidence = candidate.inside ? (matchedBy.push('targetRegion'), 0.45) : candidate.near ? (matchedBy.push('targetRegionTolerance'), 0.18) : 0;
  confidence += Math.min(0.2, candidate.textScore);
  if (candidate.textScore > 0) matchedBy.push('placeholderText');
  const ranked = labelCandidates.map((label) => ({ label, d: distance(candidate.entry.center, label.entry.center) })).sort((a, b) => a.d - b.d);
  const nearestLabel = ranked[0]?.label || null;
  const distanceToLabel = ranked[0]?.d ?? Number.POSITIVE_INFINITY;
  if (nearestLabel) { confidence += 0.15; matchedBy.push(nearestLabel.inLabelBox ? 'labelRegion' : 'labelText'); }
  const maxDist = Number(target.maxDistanceFromLabel) > 0 ? Number(target.maxDistanceFromLabel) : 0;
  if (nearestLabel && (!maxDist || distanceToLabel <= maxDist)) { confidence += 0.10; matchedBy.push('maxDistanceFromLabel'); }
  else if (maxDist && nearestLabel && distanceToLabel > maxDist) { confidence -= 0.12; matchedBy.push('distancePenalty'); }
  const units = stringList(target.unitTextNearby).map(normalizeSvgText);
  if (units.length && candidates.some((item) => item.entry !== candidate.entry && units.includes(item.entry.normalizedText) && distance(item.entry.center, candidate.entry.center) <= 600)) {
    confidence += 0.05; matchedBy.push('unitTextNearby');
  }
  if (candidates.length === 1) { confidence += 0.05; matchedBy.push('uniqueTarget'); }
  else if (candidates.length > 2) { confidence -= Math.min(0.18, (candidates.length - 1) * 0.04); matchedBy.push('repeatedTargetPenalty'); }
  return { target: candidate.entry, confidence: Math.max(0, Math.min(0.99, confidence)), matchedBy, distanceToLabel, reason: '' };
}

function hideGeometryNode(node, slotLabel) {
  if (!node?.setAttribute) return;
  if (!node.getAttribute?.('data-pipetools-previous-display')) {
    const prev = node.getAttribute?.('display');
    if (prev != null) node.setAttribute('data-pipetools-previous-display', prev);
  }
  if (!node.getAttribute?.('data-pipetools-previous-visibility')) {
    const prev = node.getAttribute?.('visibility');
    if (prev != null) node.setAttribute('data-pipetools-previous-visibility', prev);
  }
  node.setAttribute('data-pipetools-slot', slotLabel);
  node.setAttribute('data-pipetools-missing-slot-geometry-hidden', 'true');
  node.setAttribute('display', 'none');
  node.setAttribute('aria-hidden', 'true');
}
