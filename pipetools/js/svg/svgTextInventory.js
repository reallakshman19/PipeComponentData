import {
  anchoredTextBBox,
  boxCenter,
  distance,
  multiplyMatrices,
  normalizeBoxObject,
  parseSvgTransform,
  pointInsideBox,
  transformBox,
  transformPoint,
} from './svgBoxMath.js';
import {
  classNameValue,
  composedTransformMatrix,
  firstNumberAttr,
  inheritedAttributeChain,
  inheritedNumberAttr,
  inheritedStyleNumber,
  stableElementPath,
  stringAttr,
  tagName,
} from './svgDomHelpers.js';

const TEXT_SELECTOR = 'text, tspan';

export {
  boxCenter,
  distance,
  multiplyMatrices,
  parseSvgTransform,
  pointInsideBox,
  transformBox,
  transformPoint,
};

export function buildSvgTextInventory(svgRoot, options = {}) {
  const root = svgRoot?.nodeType ? svgRoot : null;
  if (!root?.querySelectorAll) return [];

  const measure = typeof options.measureTextNode === 'function' ? options.measureTextNode : null;
  const includeContainerText = options.includeContainerText === true;
  const nodes = [...root.querySelectorAll(TEXT_SELECTOR)].filter((node) => {
    const text = rawTextContent(node);
    if (!text) return false;
    return includeContainerText || !hasTextLikeChild(node);
  });

  return nodes.map((node) => entryForNode(node, root, measure)).filter(Boolean);
}

export function normalizeSvgText(value) {
  return String(value ?? '')
    .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function entryForNode(node, root, measure) {
  const text = rawTextContent(node);
  if (!text) return null;
  const path = stableElementPath(node, root);
  const matrix = composedTransformMatrix(node, root);
  const measured = measure ? normalizeBoxObject(measure(node, { path, text })) : null;
  const domBox = measured || safeDomBox(node, root);
  const localPoint = inheritedPoint(node);
  const localBox = domBox || fallbackBox(node, text, localPoint);
  const bbox = transformBox(localBox, matrix) || localBox;
  const transformedPoint = transformPoint(localPoint, matrix);
  const center = boxCenter(bbox) || transformedPoint || localPoint || null;
  return {
    path,
    node,
    text,
    normalizedText: normalizeSvgText(text),
    rawText: String(node.textContent ?? ''),
    x: transformedPoint?.x ?? center?.x ?? null,
    y: transformedPoint?.y ?? center?.y ?? null,
    bbox,
    center,
    tagName: tagName(node),
    parentPath: node.parentElement || node.parentNode ? stableElementPath(node.parentElement || node.parentNode, root) : '',
    transform: inheritedAttributeChain(node, 'transform').join(' '),
    className: stringAttr(node, 'class') || classNameValue(node),
    style: stringAttr(node, 'style'),
  };
}

function safeDomBox(node, root = null) {
  if (root?.isConnected === false || node?.isConnected === false) return null;
  if (typeof node.getBBox !== 'function') return null;
  try {
    return normalizeBoxObject(node.getBBox());
  } catch {
    return null;
  }
}

function fallbackBox(node, text, point) {
  const p = point || { x: 0, y: 0 };
  const fontSize = inheritedNumberAttr(node, 'font-size') || inheritedStyleNumber(node, 'font-size') || 80;
  return anchoredTextBBox(p.x, p.y, text, fontSize, stringAttr(node, 'text-anchor'), stringAttr(node, 'dominant-baseline'));
}

function inheritedPoint(node) {
  let current = node;
  while (current) {
    const x = firstNumberAttr(current, 'x');
    const y = firstNumberAttr(current, 'y');
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
    current = current.parentElement || current.parentNode || null;
  }
  return null;
}

function hasTextLikeChild(node) {
  return [...(node.children || [])].some((child) => {
    const tag = tagName(child);
    return tag === 'text' || tag === 'tspan' || hasTextLikeChild(child);
  });
}

function rawTextContent(node) {
  const text = String(node?.textContent ?? '').replace(/\s+/g, ' ').trim();
  return !text || /^(?:null|undefined)$/i.test(text) ? '' : text;
}
