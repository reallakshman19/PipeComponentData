import {
  boxCenter,
  boxIntersectsObject,
  parsePointList,
  pointInsideBox,
} from './svgBoxMath.js';
import {
  firstNumberAttr,
  hasNonRenderedAncestor,
  measureElementBox,
  safeQueryAll,
  stableElementPath,
  stringAttr,
  styleValue,
  tagName,
} from './svgDomHelpers.js';

const GEOMETRY_SELECTOR = 'path,line,polyline,polygon,rect,circle,ellipse';
const TEXT_SELECTOR = 'text,tspan';
const DEFAULT_ARTIFACT_WHEN = 'populated';

export function suppressSvgSlotArtifacts(svgRoot, slotBinding, slotPopulation, options = {}) {
  const result = { sourceCode: slotBinding?.sourceCode || slotPopulation?.sourceCode || '', hiddenArtifactCount: 0, hiddenArtifactPaths: [], slots: [] };
  if (!svgRoot?.querySelectorAll || !slotBinding?.slots || !Array.isArray(slotPopulation?.slots)) return result;

  const threshold = confidenceThreshold(slotBinding, options);
  const bySlot = new Map(slotPopulation.slots.map((slot) => [slot.slot, slot]));
  const hiddenNodes = new Set();

  for (const [slotLabel, slot] of Object.entries(slotBinding.slots)) {
    const detail = bySlot.get(slotLabel);
    const state = isHighConfidencePopulated(detail, threshold) ? 'populated' : 'missing';
    const artifactBoxes = artifactBoxesForState(slot?.target?.artifactBoxes, state);
    if (!artifactBoxes.length) continue;

    const hiddenForSlot = artifactBoxes.flatMap((artifact) => hideArtifactsInBox(svgRoot, slotLabel, artifact, options, hiddenNodes));
    if (!hiddenForSlot.length) continue;

    const paths = hiddenForSlot.map((entry) => entry.path).filter(Boolean);
    result.hiddenArtifactCount += hiddenForSlot.length;
    result.hiddenArtifactPaths.push(...paths);
    result.slots.push({ slot: slotLabel, state, hiddenArtifactCount: hiddenForSlot.length, hiddenArtifactPaths: paths });

    if (detail && typeof detail === 'object') {
      detail.hiddenArtifactCount = Number(detail.hiddenArtifactCount || 0) + hiddenForSlot.length;
      detail.hiddenArtifactPaths = [...(detail.hiddenArtifactPaths || []), ...paths];
      detail.hiddenGeometryCount = Number(detail.hiddenGeometryCount || 0) + hiddenForSlot.length;
      detail.hiddenGeometryPaths = [...(detail.hiddenGeometryPaths || []), ...paths];
    }
  }

  if (result.hiddenArtifactCount) {
    slotPopulation.hiddenArtifactCount = Number(slotPopulation.hiddenArtifactCount || 0) + result.hiddenArtifactCount;
    slotPopulation.hiddenArtifactPaths = [...(slotPopulation.hiddenArtifactPaths || []), ...result.hiddenArtifactPaths];
    slotPopulation.hiddenGeometryCount = Number(slotPopulation.hiddenGeometryCount || 0) + result.hiddenArtifactCount;
    slotPopulation.hiddenGeometryPaths = [...(slotPopulation.hiddenGeometryPaths || []), ...result.hiddenArtifactPaths];
  }
  return result;
}

function hideArtifactsInBox(svgRoot, slotLabel, artifact, options, hiddenNodes) {
  const box = normalizedBox(artifact?.box);
  if (!box) return [];
  const selector = artifact.includeText === true ? `${GEOMETRY_SELECTOR},${TEXT_SELECTOR}` : GEOMETRY_SELECTOR;
  const hidden = [];

  for (const node of safeQueryAll(svgRoot, selector)) {
    if (!node || hiddenNodes.has(node) || hasNonRenderedAncestor(node, svgRoot)) continue;
    if (/\bBoundingBox\b/.test(stringAttr(node, 'class')) || !artifactNodeAllowed(node, artifact)) continue;
    const bbox = artifactNodeBBox(node, svgRoot, artifact, options);
    if (!bbox || !artifactNodeMatchesBox(node, bbox, box)) continue;
    hideArtifactNode(node, slotLabel, artifact.reason || 'configured SVG slot artifact');
    hiddenNodes.add(node);
    hidden.push({ path: stableElementPath(node, svgRoot), node, bbox });
  }
  return hidden;
}

function artifactNodeAllowed(node, artifact = {}) {
  if (isProtectedNativeSlotNode(node)) return false;
  const tag = tagName(node);
  const tags = stringList(artifact.tags).map((item) => item.toLowerCase());
  if (tags.length && !tags.includes(tag)) return false;

  const strokeColors = stringList(artifact.strokeColors).map(normalizeColor).filter(Boolean);
  if (strokeColors.length) {
    const stroke = normalizeColor(strokeColor(node));
    if (!stroke || !strokeColors.includes(stroke)) return false;
  }
  return true;
}

function isProtectedNativeSlotNode(node) {
  if (!node?.getAttribute) return false;
  return node.getAttribute('data-pipetools-source-backed') === 'true'
    || node.getAttribute('data-pipetools-native-value') === 'true'
    || node.getAttribute('data-pipetools-pipe1-value-slot') === 'true'
    || node.getAttribute('data-pipetools-pipe1-static-label') === 'true'
    || node.getAttribute('data-pipetools-native-static-label') === 'true'
    || Boolean(node.getAttribute('data-pipetools-slot-key'));
}

function artifactNodeBBox(node, root, artifact = {}, options = {}) {
  const box = measureElementBox(node, root, options.measureSvgElement, 100);
  if (!box) return null;
  const maxWidth = positiveNumber(artifact.maxWidth);
  const maxHeight = positiveNumber(artifact.maxHeight);
  if (maxWidth && box.width > maxWidth) return null;
  if (maxHeight && box.height > maxHeight) return null;
  return box;
}

function artifactNodeMatchesBox(node, bbox, box) {
  const center = boxCenter(bbox);
  if (pointInsideBox(center, box, 0) || nodeEndpointInsideBox(node, box)) return true;
  return boxIntersectsObject(box, bbox);
}

function nodeEndpointInsideBox(node, box) {
  const tag = tagName(node);
  if (tag === 'line') {
    return pointInsideBox({ x: firstNumberAttr(node, 'x1'), y: firstNumberAttr(node, 'y1') }, box, 0)
      || pointInsideBox({ x: firstNumberAttr(node, 'x2'), y: firstNumberAttr(node, 'y2') }, box, 0);
  }
  if (tag === 'polyline' || tag === 'polygon') {
    return parsePointList(stringAttr(node, 'points')).some((point) => pointInsideBox(point, box, 0));
  }
  return false;
}

function hideArtifactNode(node, slotLabel, reason) {
  node?.setAttribute?.('data-pipetools-slot', slotLabel);
  node?.setAttribute?.('data-pipetools-slot-artifact-hidden', 'true');
  node?.setAttribute?.('data-pipetools-slot-artifact-reason', reason);
  node?.setAttribute?.('display', 'none');
  node?.setAttribute?.('aria-hidden', 'true');
}

function artifactBoxesForState(value, state) {
  return (Array.isArray(value) ? value : []).filter((artifact) => {
    const when = String(artifact?.when || DEFAULT_ARTIFACT_WHEN).trim().toLowerCase();
    return when === 'always' || when === state;
  });
}

function isHighConfidencePopulated(detail, threshold) {
  return detail?.status === 'populated' && Number(detail.confidence) >= threshold;
}

function confidenceThreshold(slotBinding, options) {
  const raw = Number(options.confidenceThreshold ?? slotBinding?.confidenceThreshold ?? 0.85);
  return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : 0.85;
}

function normalizedBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return null;
  const values = box.map(Number);
  return values.every(Number.isFinite) && values[0] < values[2] && values[1] < values[3] ? values : null;
}

function positiveNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function stringList(value) {
  const list = Array.isArray(value) ? value : value == null ? [] : [value];
  return list.map((item) => String(item ?? '').trim()).filter(Boolean);
}

function strokeColor(node) {
  let current = node;
  while (current) {
    const stroke = stringAttr(current, 'stroke') || styleValue(current, 'stroke');
    if (stroke) return stroke;
    current = current.parentElement || current.parentNode;
  }
  return '';
}

function normalizeColor(value) {
  const text = String(value || '').trim().toLowerCase();
  if (!text || text === 'none') return '';
  if (text === '#00f' || text === 'blue') return '#0000ff';
  if (text === '#0f0' || text === 'green' || text === 'lime') return '#00ff00';
  const rgb = text.match(/^rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i);
  if (rgb) return `#${rgb.slice(1).map((part) => Number(part).toString(16).padStart(2, '0')).join('')}`;
  return text;
}
