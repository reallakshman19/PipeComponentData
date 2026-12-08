import { boxCenter } from './svgBoxMath.js';
import {
  classNameValue,
  hasNonRenderedAncestor,
  inheritedAttributeChain,
  measureElementBox,
  safeQueryAll,
  stableElementPath,
  stringAttr,
  styleValue,
  tagName,
} from './svgDomHelpers.js';

const GEOMETRY_SELECTOR = 'path,line,polyline,polygon,rect,circle,ellipse,text,tspan';
const NON_RENDERED_ANCESTOR_TAGS = new Set(['defs', 'clippath', 'font', 'glyph', 'marker', 'mask', 'metadata', 'pattern', 'symbol']);

export function buildSvgGeometryInventory(svgRoot, options = {}) {
  const root = svgRoot?.nodeType ? svgRoot : null;
  if (!root?.querySelectorAll) return [];

  const includeHidden = options.includeHidden !== false;
  const measure = typeof options.measureSvgElement === 'function' ? options.measureSvgElement : null;
  const nodes = safeQueryAll(root, GEOMETRY_SELECTOR).filter((node) => !hasNonRenderedAncestor(node, root));

  return nodes
    .map((node) => geometryEntry(node, root, measure))
    .filter(Boolean)
    .filter((entry) => includeHidden || isSvgGeometryVisible(entry.node));
}

export function computeVisibleSvgBBox(svgRoot, options = {}) {
  const entries = buildSvgGeometryInventory(svgRoot, { ...options, includeHidden: false })
    .filter((entry) => hasVisiblePaintAndSize(entry));
  return unionBoxes(entries.map((entry) => entry.bbox).filter(Boolean));
}

function hasVisiblePaintAndSize(entry) {
  const box = entry?.bbox;
  if (!box || (Number(box.width) <= 0 && Number(box.height) <= 0)) return false;
  if (entry.tagName === 'text' || entry.tagName === 'tspan') return true;
  const stroke = String(entry.stroke || '').trim().toLowerCase();
  const fill = String(entry.fill || '').trim().toLowerCase();
  return !(stroke === 'none' && fill === 'none');
}

export function isSvgGeometryVisible(node) {
  if (!node) return false;
  let current = node;
  while (current) {
    if (current !== node && NON_RENDERED_ANCESTOR_TAGS.has(tagName(current))) return false;
    if (/\bBoundingBox\b/.test(classNameValue(current))) return false;
    const display = stringAttr(current, 'display') || styleValue(current, 'display');
    if (String(display).trim().toLowerCase() === 'none') return false;
    const visibility = stringAttr(current, 'visibility') || styleValue(current, 'visibility');
    if (['hidden', 'collapse'].includes(String(visibility).trim().toLowerCase())) return false;
    if (current.isConnected && typeof globalThis.getComputedStyle === 'function') {
      try {
        const computed = globalThis.getComputedStyle(current);
        if (computed?.display === 'none' || ['hidden', 'collapse'].includes(computed?.visibility)) return false;
      } catch {
        // Ignore detached or non-styled test nodes.
      }
    }
    current = current.parentElement || current.parentNode || null;
  }
  return true;
}

function geometryEntry(node, root, measure) {
  const bbox = measureElementBox(node, root, measure, 100);
  if (!bbox) return null;
  return {
    path: stableElementPath(node, root),
    node,
    tagName: tagName(node),
    bbox,
    center: boxCenter(bbox),
    stroke: stringAttr(node, 'stroke') || styleValue(node, 'stroke'),
    fill: stringAttr(node, 'fill') || styleValue(node, 'fill'),
    className: stringAttr(node, 'class') || classNameValue(node),
    style: stringAttr(node, 'style'),
    transform: inheritedAttributeChain(node, 'transform').join(' '),
    visibility: stringAttr(node, 'visibility') || styleValue(node, 'visibility'),
    display: stringAttr(node, 'display') || styleValue(node, 'display'),
  };
}

function unionBoxes(boxes) {
  const valid = boxes.filter((b) => b && [b.x, b.y, b.width, b.height].every((v) => Number.isFinite(Number(v))));
  if (!valid.length) return null;
  const minX = Math.min(...valid.map((b) => b.x));
  const minY = Math.min(...valid.map((b) => b.y));
  const maxX = Math.max(...valid.map((b) => b.x + b.width));
  const maxY = Math.max(...valid.map((b) => b.y + b.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
