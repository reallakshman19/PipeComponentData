import { dimensionFacts, formatFact, weightFacts } from '../dimensionDisplay.js';
import { getDimensionCalloutMode } from './dimensionCalloutModeStore.js';
import { calloutTemplateFor } from './dimensionCalloutTemplates.js';
import { filterOverlayFacts } from './svgSlotMatcher.js';

const NS = 'http://www.w3.org/2000/svg';
const ARROW_ID = 'dimension-callout-arrow';
const DOT_ID = 'dimension-callout-dot';
const LAYER_SIZE = 1000;
const LABEL_HEIGHT = 28;
const LABEL_GAP = 7;
const LABEL_MARGIN = 16;
const WITNESS = 34;
const FULL_LIMIT = 8;
const COMPACT_LIMIT = 4;
const LABEL_OFFSETS = [
  [0, 0], [0, -44], [0, 44], [46, 0], [-46, 0],
  [56, -38], [-56, -38], [56, 38], [-56, 38], [0, -88], [0, 88],
];

export function renderDimensionCallouts(row, symbol, viewport, options = {}) {
  if (!viewport) return [];
  viewport.__pipeToolsDimensionRow = row;
  viewport.__pipeToolsDimensionSymbol = symbol;
  viewport.__pipeToolsSuppressedOverlayLabels = Array.isArray(options.suppressLabels) ? options.suppressLabels : viewport.__pipeToolsSuppressedOverlayLabels || [];
  clearDimensionCallouts(viewport);
  const mode = getDimensionCalloutMode();
  viewport.dataset.dimensionCalloutMode = mode;
  if (mode === 'off' || viewport.__pipeToolsNativeOnly) return [];
  const hostEl = viewport.clientWidth ? viewport : viewport.parentElement;
  const boxW = Math.max(320, Math.round(hostEl?.clientWidth || 720));
  const boxH = Math.max(240, Math.round(hostEl?.clientHeight || 460));
  const callouts = layoutCallouts(calloutsForMode(buildCallouts(row, symbol, { suppressLabels: viewport.__pipeToolsSuppressedOverlayLabels }), mode), boxW, boxH);
  if (!callouts.length) return [];
  const layer = svgNode('svg', {
    class: `dimension-callout-layer dimension-callout-mode-${mode} dimension-callout-family-${String(symbol?.family || 'unknown').toLowerCase()} dimension-callout-source-template`,
    viewBox: `0 0 ${boxW} ${boxH}`,
    preserveAspectRatio: 'xMidYMid meet',
    'aria-label': `Source-backed DB dimension fallback callouts (${mode})`,
  });
  layer.append(defs());
  callouts.forEach((callout) => layer.append(calloutNode(callout, boxW, boxH)));
  viewport.append(layer);
  return callouts;
}

export function refreshDimensionCallouts(scope = document) {
  let total = 0;
  scope?.querySelectorAll?.('[data-source-svg-viewport]').forEach((viewport) => {
    total += renderDimensionCallouts(viewport.__pipeToolsDimensionRow, viewport.__pipeToolsDimensionSymbol, viewport, { suppressLabels: viewport.__pipeToolsSuppressedOverlayLabels || [] }).length;
  });
  return total;
}

export function clearDimensionCallouts(scope = document.querySelector('.source-svg-canvas')) {
  scope?.querySelectorAll?.('.dimension-callout-layer').forEach((node) => node.remove());
}

export function buildCallouts(row = {}, symbol = {}, options = {}) {
  const template = calloutTemplateFor(symbol);
  const facts = factMap(filterOverlayFacts([...dimensionFacts(row), ...weightFacts(row)], row, symbol));
  const suppressed = suppressedLabelSet(options.suppressLabels);
  const used = new Set();
  const calls = [];

  for (const fact of facts.values()) {
    if (isSuppressedFact(fact, suppressed)) used.add(fact.label);
  }

  for (const [slotName, labels, arrow = true] of template.fields || []) {
    const fact = firstUnusedFact(facts, labels, used, suppressed);
    if (!fact) continue;
    const value = formatFact(fact);
    if (!isRenderable(value) || !isRenderable(fact.label)) continue;
    used.add(fact.label);
    calls.push({ slot: template.slots[slotName], slotName, label: fact.label, value, arrow, priority: priorityFor(fact.label, slotName), source: 'template', factPath: fact.path });
  }
  fallbackFacts(facts, used, template.slots, suppressed).forEach((callout) => calls.push(callout));
  return calls.slice(0, FULL_LIMIT);
}

export function calloutsForMode(callouts, mode) {
  if (mode === 'compact') {
    const primary = callouts.filter((callout) => callout.priority <= 2).slice(0, COMPACT_LIMIT);
    return primary.length ? primary : callouts.slice(0, Math.min(2, callouts.length));
  }
  return callouts.slice(0, FULL_LIMIT);
}

function priorityFor(label, slotName = '') {
  const text = `${label} ${slotName}`.toLowerCase();
  if (/f2f|face|height|h\/w|hw|c-e|center|centre/.test(text)) return 1;
  if (/od|o\.d|id|i\.d|wall|thk|thick|rf dia|pcd|bolt/.test(text)) return 2;
  if (/weight/.test(text)) return 4;
  return 3;
}

function factMap(facts) {
  const map = new Map();
  facts.filter(Boolean).forEach((fact) => {
    const value = formatFact(fact);
    if (isRenderable(value) && isRenderable(fact.label) && !map.has(fact.label)) map.set(fact.label, fact);
  });
  return map;
}

function firstUnusedFact(facts, labels = [], used, suppressed) {
  return labels.map((label) => facts.get(label)).find((fact) => fact && !used.has(fact.label) && !isSuppressedFact(fact, suppressed));
}

function fallbackFacts(facts, used, slots, suppressed) {
  const badgeSlots = [slots.badge1, slots.badge2, slots.badge3, slots.badge4].filter(Boolean);
  return [...facts.values()]
    .filter((fact) => !used.has(fact.label) && !isSuppressedFact(fact, suppressed))
    .slice(0, Math.max(0, 3 - used.size))
    .map((fact, index) => ({ slot: badgeSlots[index] || slots.badge1, slotName: `badge${index + 1}`, label: fact.label, value: formatFact(fact), arrow: false, priority: priorityFor(fact.label, `badge${index + 1}`), source: 'fallback-fact', factPath: fact.path }));
}

function suppressedLabelSet(labels = []) {
  return new Set((Array.isArray(labels) ? labels : [labels]).map(normalizedFactKey).filter(Boolean));
}

function isSuppressedFact(fact, suppressed) {
  if (!fact || !suppressed?.size) return false;
  return [fact.label, fact.path].map(normalizedFactKey).some((key) => suppressed.has(key));
}

function normalizedFactKey(value) {
  return String(value || '').trim().toLowerCase().replace(/[._\s/\\-]+/g, '');
}

function isRenderable(value) {
  const text = String(value ?? '').trim();
  return Boolean(text) && !/^(?:—|–|-|null|undefined)$/i.test(text);
}

function scaleSlotCoords(slot = {}, boxW = LAYER_SIZE, boxH = LAYER_SIZE) {
  const sx = boxW / LAYER_SIZE, sy = boxH / LAYER_SIZE;
  const scaled = { ...slot };
  if (Number.isFinite(Number(slot.lx))) scaled.lx = Math.round(Number(slot.lx) * sx);
  if (Number.isFinite(Number(slot.ly))) scaled.ly = Math.round(Number(slot.ly) * sy);
  if (Number.isFinite(Number(slot.x1))) scaled.x1 = Math.round(Number(slot.x1) * sx);
  if (Number.isFinite(Number(slot.y1))) scaled.y1 = Math.round(Number(slot.y1) * sy);
  if (Number.isFinite(Number(slot.x2))) scaled.x2 = Math.round(Number(slot.x2) * sx);
  if (Number.isFinite(Number(slot.y2))) scaled.y2 = Math.round(Number(slot.y2) * sy);
  return scaled;
}

function layoutCallouts(callouts, boxW = LAYER_SIZE, boxH = LAYER_SIZE) {
  const placed = [];
  return callouts.map((callout) => {
    const label = calloutLabel(callout);
    const base = scaleSlotCoords(callout.slot || {}, boxW, boxH);
    const candidate = firstNonOverlappingSlot(label, base, placed, boxW, boxH);
    placed.push(candidate.box);
    return { ...callout, labelText: label, layoutSlot: candidate.slot, labelBox: candidate.box, adjusted: candidate.adjusted };
  });
}

function calloutLabel(callout) {
  const prefix = shouldPrefixDiameter(callout) ? 'Ø ' : '';
  return `${prefix}${callout.label}: ${callout.value}`;
}

function shouldPrefixDiameter(callout) {
  const text = `${callout.slotName} ${callout.label}`.toLowerCase();
  return /diameter|od|id|rf dia|pcd|hw dia/.test(text) && !/count|size|weight/.test(text);
}

function firstNonOverlappingSlot(label, baseSlot, placed, boxW = LAYER_SIZE, boxH = LAYER_SIZE) {
  let best = null;
  for (const [dx, dy] of LABEL_OFFSETS) {
    const rawSlot = { ...baseSlot, lx: Number(baseSlot.lx ?? boxW / 2) + dx, ly: Number(baseSlot.ly ?? boxH / 2) + dy };
    const candidate = clampSlotWithLabel(rawSlot, label, boxW, boxH);
    if (!best) best = candidate;
    if (!placed.some((box) => overlaps(candidate.box, box))) return { ...candidate, adjusted: dx !== 0 || dy !== 0 || candidate.clamped };
  }
  return { ...best, adjusted: true };
}

function labelBox(label, slot) {
  const width = Math.min(340, Math.max(92, String(label).length * 7.2 + 18));
  const height = LABEL_HEIGHT;
  const x = slot.anchor === 'middle' ? Number(slot.lx ?? 500) - width / 2 : Number(slot.lx ?? 500);
  const y = Number(slot.ly ?? 500) - height + 8;
  return { x, y, width, height };
}

function clampSlotWithLabel(slot, label, boxW = LAYER_SIZE, boxH = LAYER_SIZE) {
  const box = labelBox(label, slot);
  const next = { ...slot };
  let dx = 0, dy = 0;
  if (box.x < LABEL_MARGIN) dx = LABEL_MARGIN - box.x;
  if (box.x + box.width > boxW - LABEL_MARGIN) dx = boxW - LABEL_MARGIN - box.width - box.x;
  if (box.y < LABEL_MARGIN) dy = LABEL_MARGIN - box.y;
  if (box.y + box.height > boxH - LABEL_MARGIN) dy = boxH - LABEL_MARGIN - box.height - box.y;
  next.lx = Number(next.lx ?? boxW / 2) + dx;
  next.ly = Number(next.ly ?? boxH / 2) + dy;
  return { slot: next, box: labelBox(label, next), clamped: dx !== 0 || dy !== 0 };
}

function overlaps(a, b) {
  return a.x < b.x + b.width + LABEL_GAP && a.x + a.width + LABEL_GAP > b.x && a.y < b.y + b.height + LABEL_GAP && a.y + a.height + LABEL_GAP > b.y;
}

function calloutNode(callout, boxW = LAYER_SIZE, boxH = LAYER_SIZE) {
  const slot = callout.layoutSlot || callout.slot;
  if (!slot) return svgNode('g');
  const kind = geometryKind(callout, slot);
  const group = svgNode('g', { class: `dimension-callout dimension-callout-${callout.slotName} dimension-callout-kind-${kind} dimension-callout-source-${callout.source || 'template'}${callout.adjusted ? ' dimension-callout-adjusted' : ''}` });
  geometryNodes(kind, slot, boxW, boxH).forEach((node) => group.append(node));
  group.append(labelNode(callout.labelText || `${callout.label}: ${callout.value}`, slot));
  return group;
}

function geometryKind(callout, slot) {
  if (!callout.arrow || slot.kind === 'badge') return 'badge';
  if (slot.kind) return slot.kind;
  if (/height|branch|small|large/.test(String(callout.slotName))) return 'dimension-y';
  if (/diameter|od|id/.test(`${callout.slotName} ${callout.label}`.toLowerCase())) return 'diameter';
  if (/thick|wall|rf height/.test(`${callout.slotName} ${callout.label}`.toLowerCase())) return 'leader';
  return 'dimension-x';
}

function geometryNodes(kind, slot, boxW, boxH) {
  if (!Number.isFinite(Number(slot.x1)) || kind === 'badge') return [];
  if (kind === 'leader') return leaderNodes(slot);
  if (kind === 'dimension-y') return dimensionYNodes(slot, boxW);
  if (kind === 'diameter') return diameterNodes(slot);
  return dimensionXNodes(slot, boxH);
}

function dimensionXNodes(slot, boxH = LAYER_SIZE) {
  const [x1, y1, x2, y2] = [slot.x1, slot.y1, slot.x2, slot.y2].map(Number);
  const side = y1 > boxH / 2 ? -1 : 1;
  return [
    lineNode('dimension-callout-witness', x1, y1 + WITNESS * side, x1, y1 - 10 * side),
    lineNode('dimension-callout-witness', x2, y2 + WITNESS * side, x2, y2 - 10 * side),
    lineNode('dimension-callout-line dimension-callout-dimension-line', x1, y1, x2, y2, { 'marker-start': `url(#${ARROW_ID})`, 'marker-end': `url(#${ARROW_ID})` }),
  ];
}

function dimensionYNodes(slot, boxW = LAYER_SIZE) {
  const [x1, y1, x2, y2] = [slot.x1, slot.y1, slot.x2, slot.y2].map(Number);
  const side = x1 > boxW / 2 ? -1 : 1;
  return [
    lineNode('dimension-callout-witness', x1 + WITNESS * side, y1, x1 - 10 * side, y1),
    lineNode('dimension-callout-witness', x2 + WITNESS * side, y2, x2 - 10 * side, y2),
    lineNode('dimension-callout-line dimension-callout-dimension-line', x1, y1, x2, y2, { 'marker-start': `url(#${ARROW_ID})`, 'marker-end': `url(#${ARROW_ID})` }),
  ];
}

function diameterNodes(slot) {
  const [x1, y1, x2, y2] = [slot.x1, slot.y1, slot.x2, slot.y2].map(Number);
  return [
    lineNode('dimension-callout-centre-mark', (x1 + x2) / 2 - 12, (y1 + y2) / 2, (x1 + x2) / 2 + 12, (y1 + y2) / 2),
    lineNode('dimension-callout-line dimension-callout-diameter-line', x1, y1, x2, y2, { 'marker-start': `url(#${ARROW_ID})`, 'marker-end': `url(#${ARROW_ID})` }),
  ];
}

function leaderNodes(slot) {
  const [x1, y1, x2, y2] = [slot.x1, slot.y1, slot.x2, slot.y2].map(Number);
  return [
    lineNode('dimension-callout-line dimension-callout-leader-line', x1, y1, x2, y2, { 'marker-end': `url(#${ARROW_ID})` }),
    svgNode('circle', { class: 'dimension-callout-leader-dot', cx: x1, cy: y1, r: 4 }),
  ];
}

function lineNode(className, x1, y1, x2, y2, attrs = {}) {
  return svgNode('line', { class: className, x1, y1, x2, y2, ...attrs });
}

function labelNode(text, slot) {
  const label = String(text || '').trim();
  const box = labelBox(label, slot);
  const group = svgNode('g', { class: 'dimension-callout-label-group' });
  group.append(svgNode('rect', { class: 'dimension-callout-box', x: box.x, y: box.y, width: box.width, height: box.height, rx: 8, ry: 8 }));
  const textNode = svgNode('text', { class: 'dimension-callout-label', x: box.x + 9, y: box.y + 19 });
  textNode.textContent = label;
  group.append(textNode);
  return group;
}

function defs() {
  const defsNode = svgNode('defs');
  const marker = svgNode('marker', { id: ARROW_ID, markerWidth: 10, markerHeight: 10, refX: 5, refY: 5, orient: 'auto-start-reverse', markerUnits: 'strokeWidth' });
  marker.append(svgNode('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'dimension-callout-arrow' }));
  defsNode.append(marker);
  const dot = svgNode('marker', { id: DOT_ID, markerWidth: 8, markerHeight: 8, refX: 4, refY: 4, orient: 'auto' });
  dot.append(svgNode('circle', { cx: 4, cy: 4, r: 3, class: 'dimension-callout-arrow' }));
  defsNode.append(dot);
  return defsNode;
}

function svgNode(tag, attrs = {}) {
  const node = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, String(value)));
  return node;
}
