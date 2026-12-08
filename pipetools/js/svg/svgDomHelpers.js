import {
  IDENTITY_MATRIX,
  anchoredTextBBox,
  boxFromPoints,
  multiplyMatrices,
  normalizeBoxObject,
  parsePointList,
  parseSvgTransform,
  transformBox,
} from './svgBoxMath.js';

const NON_RENDERED_ANCESTOR_TAGS = new Set(['defs', 'clippath', 'font', 'glyph', 'marker', 'mask', 'metadata', 'pattern', 'symbol']);

export function hasNonRenderedAncestor(node, root) {
  let current = node;
  while (current && current !== root) {
    current = current.parentElement || current.parentNode || null;
    if (current && NON_RENDERED_ANCESTOR_TAGS.has(tagName(current))) return true;
  }
  return false;
}

export function safeQueryAll(root, selector) {
  try {
    return [...(root?.querySelectorAll?.(selector) || [])];
  } catch {
    return [];
  }
}

export function tagName(node) {
  return String(node?.tagName || node?.nodeName || '').toLowerCase();
}

export function stringAttr(node, name) {
  return typeof node?.getAttribute === 'function' ? String(node.getAttribute(name) ?? '').trim() : '';
}

export function classNameValue(node) {
  const value = node?.className;
  if (typeof value === 'string') return value;
  if (typeof value?.baseVal === 'string') return value.baseVal;
  return '';
}

export function firstNumberAttr(node, name) {
  const first = String(stringAttr(node, name) || '').split(/[\s,]+/).find(Boolean);
  const value = Number(first);
  return Number.isFinite(value) ? value : NaN;
}

export function inheritedNumberAttr(node, name) {
  let current = node;
  while (current) {
    const value = firstNumberAttr(current, name);
    if (Number.isFinite(value)) return value;
    current = current.parentElement || current.parentNode || null;
  }
  return NaN;
}

export function styleValue(node, name) {
  const style = stringAttr(node, 'style');
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;]+)`, 'i').exec(style);
  return match?.[1]?.trim() || '';
}

export function inheritedStyleNumber(node, name) {
  let current = node;
  while (current) {
    const raw = styleValue(current, name);
    const value = Number(raw);
    if (raw && Number.isFinite(value)) return value;
    current = current.parentElement || current.parentNode || null;
  }
  return NaN;
}

export function inheritedAttributeChain(node, name) {
  const values = [];
  let current = node;
  while (current) {
    const value = stringAttr(current, name);
    if (value) values.push(value);
    current = current.parentElement || current.parentNode || null;
  }
  return values.reverse();
}

export function composedTransformMatrix(node, root) {
  const chain = [];
  let current = node;
  while (current && current !== root?.parentNode) {
    chain.push(current);
    if (current === root) break;
    current = current.parentElement || current.parentNode || null;
  }
  return chain.reverse().reduce(
    (matrix, item) => multiplyMatrices(matrix, parseSvgTransform(stringAttr(item, 'transform'))),
    IDENTITY_MATRIX.slice(),
  );
}

export function stableElementPath(node, root) {
  if (!node) return '';
  const parts = [];
  let current = node;
  while (current && current !== root?.parentNode) {
    const tag = tagName(current);
    if (!tag || tag === '#document') break;
    parts.push(`${tag}[${indexAmongSameTag(current)}]`);
    if (current === root) break;
    current = current.parentElement || current.parentNode || null;
  }
  return parts.reverse().join('/');
}

export function indexAmongSameTag(node) {
  const tag = tagName(node);
  const parent = node.parentElement || node.parentNode;
  if (!parent?.children) return 1;
  let index = 0;
  for (const child of parent.children) {
    if (tagName(child) === tag) index += 1;
    if (child === node) return index;
  }
  return 1;
}

export function safeMeasureElement(node, measure, root = null) {
  if (measure) {
    const box = normalizeBoxObject(measure(node));
    if (box) return box;
  }
  const canDomMeasure = root ? root.isConnected !== false : node?.isConnected !== false;
  if (canDomMeasure && typeof node?.getBBox === 'function') {
    try {
      const box = normalizeBoxObject(node.getBBox());
      if (box) return box;
    } catch {
      // Detached/test SVG nodes commonly cannot measure geometry.
    }
  }
  return null;
}

export function staticNodeBox(node, defaultTextFontSize = 100) {
  const tag = tagName(node);
  if (tag === 'line') {
    const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((k) => firstNumberAttr(node, k));
    if ([x1, y1, x2, y2].every(Number.isFinite)) return boxFromPoints([{ x: x1, y: y1 }, { x: x2, y: y2 }]);
  }
  if (tag === 'rect') {
    const x = firstNumberAttr(node, 'x') || 0, y = firstNumberAttr(node, 'y') || 0;
    const width = firstNumberAttr(node, 'width'), height = firstNumberAttr(node, 'height');
    if ([x, y, width, height].every(Number.isFinite)) return { x, y, width, height };
  }
  if (tag === 'circle') {
    const [cx, cy, r] = ['cx', 'cy', 'r'].map((k) => firstNumberAttr(node, k));
    if ([cx, cy, r].every(Number.isFinite)) return { x: cx - r, y: cy - r, width: 2 * r, height: 2 * r };
  }
  if (tag === 'ellipse') {
    const [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map((k) => firstNumberAttr(node, k));
    if ([cx, cy, rx, ry].every(Number.isFinite)) return { x: cx - rx, y: cy - ry, width: 2 * rx, height: 2 * ry };
  }
  if (tag === 'polyline' || tag === 'polygon' || tag === 'path') {
    const points = parsePointList(stringAttr(node, tag === 'path' ? 'd' : 'points'));
    if (points.length) return boxFromPoints(points);
  }
  if (tag === 'text' || tag === 'tspan') {
    const x = inheritedNumberAttr(node, 'x'), y = inheritedNumberAttr(node, 'y');
    const text = String(node.textContent || '').trim();
    const fontSize = inheritedNumberAttr(node, 'font-size') || inheritedStyleNumber(node, 'font-size') || defaultTextFontSize;
    if (Number.isFinite(x) && Number.isFinite(y)) {
      return anchoredTextBBox(x, y, text, fontSize, stringAttr(node, 'text-anchor'), stringAttr(node, 'dominant-baseline'));
    }
  }
  return null;
}

const FAST_PRIMITIVE_TAGS = new Set(['line', 'rect', 'circle', 'ellipse', 'polyline', 'polygon']);

export function measureElementBox(node, root, measure, defaultTextFontSize = 100) {
  const custom = measure ? safeMeasureElement(node, measure, root) : null;
  const local = custom || (FAST_PRIMITIVE_TAGS.has(tagName(node))
    ? (staticNodeBox(node, defaultTextFontSize) || safeMeasureElement(node, null, root))
    : (safeMeasureElement(node, null, root) || staticNodeBox(node, defaultTextFontSize)));
  if (!local) return null;
  return transformBox(local, composedTransformMatrix(node, root)) || local;
}
