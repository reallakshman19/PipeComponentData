import { factForSlot, isRenderable, normalizedKey } from './svgSlotMatcher.js';
import { formatFact } from '../dimensionDisplay.js';
import { pointInsideBox } from './svgBoxMath.js';
import { computeVisibleSvgBBox } from './svgGeometryInventory.js';
import { safeQueryAll, stringAttr, tagName } from './svgDomHelpers.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const NATIVE_GROUP_ATTR = 'data-pipetools-native-slots';

export function computeScaleNativeFontSize(svgRoot, slot = null, slotBinding = null, cachedBBox = null) {
  const explicitAnchor = Number(slot?.target?.valueAnchor?.fontSize);
  if (Number.isFinite(explicitAnchor) && explicitAnchor > 0) return Math.round(explicitAnchor);
  const explicitSlot = Number(slot?.nativeTextStyle?.fontSize ?? slotBinding?.nativeTextStyle?.fontSize);
  if (Number.isFinite(explicitSlot) && explicitSlot > 0) return Math.round(explicitSlot);
  const box = cachedBBox || computeVisibleSvgBBox(svgRoot) || parseViewBoxRect(svgRoot);
  const span = Math.max(Number(box?.width || 0), Number(box?.height || 0));
  if (span > 0) return Math.round(Math.min(420, Math.max(112, span * 0.032)));
  return 220;
}

export function materializeAnchoredSlotNodes(svgRoot, slotBinding, slotEntries, facts, existingInventory = [], options = {}, row = null) {
  if (!svgRoot || options.inventory) return { materializedCount: 0, defaultScaleFontSize: null };
  const hasAnchoredSlot = slotEntries.some(([, slot]) => Boolean(slot?.target?.valueAnchor));
  if (!hasAnchoredSlot) return { materializedCount: 0, defaultScaleFontSize: null };

  const visibleBBox = computeVisibleSvgBBox(svgRoot) || parseViewBoxRect(svgRoot);
  const defaultScaleFontSize = computeScaleNativeFontSize(svgRoot, null, slotBinding, visibleBBox);
  let nativeGroup = null;
  let materializedCount = 0;

  for (const [slotLabel, slot] of slotEntries) {
    const anchor = slot?.target?.valueAnchor;
    if (!anchor) continue;
    const keyName = slot.semanticLabel || slotLabel;
    const fact = factForSlot(facts, slotLabel, slot, row);
    const value = fact ? formatFact(fact) : '';
    const renderable = Boolean(fact && isRenderable(value));

    if (!renderable) {
      cleanupPreviousAnchoredNodes(svgRoot, keyName);
      continue;
    }

    const fontSize = computeScaleNativeFontSize(svgRoot, slot, slotBinding, visibleBBox);
    if (!hasSlotTextCandidate(existingInventory, slotLabel, slot)) {
      nativeGroup ||= ensureNativeGroup(svgRoot, options);
      const node = createSvgNode(svgRoot, 'text', options);
      if (node) {
        setAnchoredTextAttributes(node, {
          'data-pipetools-slot-key': keyName,
          'data-pipetools-native-anchored': 'true',
          x: anchor.x,
          y: anchor.y,
          'text-anchor': anchor.textAnchor || 'middle',
          'dominant-baseline': anchor.dominantBaseline || 'central',
          'font-size': fontSize,
        }, '-');
        appendSvgChild(nativeGroup || svgRoot, node);
        materializedCount += 1;
      }
    }

    const staticSpec = slot?.target?.staticLabel;
    if (staticSpec && !hasStaticLabelCandidate(svgRoot, existingInventory, slot, keyName)) {
      nativeGroup ||= ensureNativeGroup(svgRoot, options);
      const labelNode = createSvgNode(svgRoot, 'text', options);
      if (labelNode) {
        const labelFont = Number(staticSpec.fontSize) > 0 ? Math.round(staticSpec.fontSize) : Math.max(96, Math.round(fontSize * 0.78));
        const halo = Math.max(2, Math.round(labelFont * 0.04));
        setAnchoredTextAttributes(labelNode, {
          'data-pipetools-native-static-label': 'true',
          'data-pipetools-native-static-label-for': keyName,
          x: staticSpec.x,
          y: staticSpec.y,
          'text-anchor': staticSpec.textAnchor || 'middle',
          'dominant-baseline': staticSpec.dominantBaseline || 'central',
          'font-size': labelFont,
          'font-family': 'Inter, Arial, sans-serif',
          'font-weight': '600',
          fill: '#334155',
          stroke: '#ffffff',
          'stroke-width': halo,
          'paint-order': 'stroke fill',
        }, staticSpec.text);
        labelNode.style?.setProperty?.('--pipetools-native-label-font-size', `${labelFont}px`);
        labelNode.style?.setProperty?.('--pipetools-native-stroke-width', `${halo}px`);
        appendSvgChild(nativeGroup || svgRoot, labelNode);
        materializedCount += 1;
      }
    }
  }
  return { materializedCount, defaultScaleFontSize };
}

function cleanupPreviousAnchoredNodes(svgRoot, keyName) {
  const targetKey = normalizedKey(keyName);
  for (const node of safeQueryAll(svgRoot, 'text, tspan')) {
    const slotKey = stringAttr(node, 'data-pipetools-slot-key');
    const labelFor = stringAttr(node, 'data-pipetools-native-static-label-for');
    if (stringAttr(node, 'data-pipetools-native-anchored') === 'true' && normalizedKey(slotKey) === targetKey) {
      node.textContent = '';
      node.setAttribute?.('display', 'none');
      node.setAttribute?.('aria-hidden', 'true');
    } else if (labelFor && normalizedKey(labelFor) === targetKey) {
      node.textContent = '';
      node.setAttribute?.('display', 'none');
      node.setAttribute?.('aria-hidden', 'true');
    }
  }
}

function hasSlotTextCandidate(inventory, slotLabel, slot) {
  const wanted = new Set([slotLabel, slot.semanticLabel, slot.displayLabel, ...(slot.labelText || [])].map(normalizedKey).filter(Boolean));
  return inventory.some((entry) => {
    const slotKey = stringAttr(entry?.node, 'data-pipetools-slot-key') || entry?.node?.dataset?.pipetoolsSlotKey;
    if (slotKey && wanted.has(normalizedKey(slotKey))) return true;
    return entry?.center && slot?.target?.targetBox && pointInsideBox(entry.center, slot.target.targetBox, 0);
  });
}

function hasStaticLabelCandidate(svgRoot, inventory, slot, keyName) {
  const targetKey = normalizedKey(keyName);
  if (safeQueryAll(svgRoot, 'text, tspan').some((n) => normalizedKey(stringAttr(n, 'data-pipetools-native-static-label-for')) === targetKey)) {
    return true;
  }
  const searchBox = slot?.target?.labelBox || slot?.target?.targetBox;
  const labelTexts = new Set((slot?.labelText || []).map(normalizedKey).filter(Boolean));
  return Boolean(searchBox && inventory.some((entry) => entry?.center && pointInsideBox(entry.center, searchBox, 40) && labelTexts.has(normalizedKey(entry.normalizedText))));
}

function ensureNativeGroup(svgRoot, options) {
  const existing = safeQueryAll(svgRoot, 'g').find((node) => stringAttr(node, NATIVE_GROUP_ATTR) === 'true');
  if (existing) return existing;
  const group = createSvgNode(svgRoot, 'g', options);
  if (!group) return null;
  group.setAttribute?.(NATIVE_GROUP_ATTR, 'true');
  appendSvgChild(svgRoot, group);
  return group;
}

function setAnchoredTextAttributes(node, attrs, text) {
  for (const [k, v] of Object.entries(attrs)) node.setAttribute?.(k, String(v));
  node.textContent = text;
}

function parseViewBoxRect(svgRoot) {
  const parts = String(stringAttr(svgRoot, 'viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (parts.length === 4 && parts.every(Number.isFinite) && parts[2] > 0 && parts[3] > 0) {
    return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
  }
  return null;
}

function createSvgNode(svgRoot, tag, options = {}) {
  const doc = svgRoot?.ownerDocument || globalThis.document;
  if (typeof doc?.createElementNS === 'function') return doc.createElementNS(SVG_NS, tag);
  if (typeof doc?.createElement === 'function') return doc.createElement(tag);
  if (typeof options.createSvgElement === 'function') return options.createSvgElement(tag, svgRoot);
  return new SimpleSvgElement(tag);
}

function appendSvgChild(parent, child) {
  if (!parent || !child) return;
  if (typeof parent.appendChild === 'function') { parent.appendChild(child); return; }
  if (typeof parent.append === 'function') { parent.append(child); return; }
  if (!Array.isArray(parent.children)) parent.children = [];
  parent.children.push(child);
  child.parentNode = parent;
  child.parentElement = parent;
}

class SimpleSvgElement {
  constructor(tag) {
    this.nodeType = 1;
    this.tagName = String(tag).toLowerCase();
    this.nodeName = this.tagName;
    this.attributes = {};
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.textContent = '';
    this._styleMap = new Map();
    const self = this;
    this.style = {
      setProperty(k, v) { self._styleMap.set(String(k), String(v)); self._syncStyleAttr(); },
      getPropertyValue(k) { return self._styleMap.get(String(k)) || ''; },
      removeProperty(k) { self._styleMap.delete(String(k)); self._syncStyleAttr(); },
    };
    this.dataset = new Proxy({}, {
      get(_, prop) { return self.getAttribute(`data-${toKebab(String(prop))}`) ?? undefined; },
      set(_, prop, val) { self.setAttribute(`data-${toKebab(String(prop))}`, String(val)); return true; },
    });
  }
  setAttribute(name, value) { this.attributes[String(name)] = String(value); }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  removeAttribute(name) { delete this.attributes[name]; }
  appendChild(child) {
    if (!child) return child;
    this.children.push(child);
    child.parentNode = this;
    child.parentElement = this;
    return child;
  }
  append(...nodes) { nodes.forEach((n) => this.appendChild(n)); }
  remove() {
    if (Array.isArray(this.parentNode?.children)) {
      this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
    }
    this.parentNode = null;
    this.parentElement = null;
  }
  querySelectorAll(selector) {
    const wanted = new Set(String(selector || '').split(',').map((s) => tagName({ tagName: s.trim() })).filter(Boolean));
    const matches = [];
    const walk = (node) => {
      for (const child of node.children || []) {
        if (wanted.has(tagName(child))) matches.push(child);
        walk(child);
      }
    };
    walk(this);
    return matches;
  }
  _syncStyleAttr() {
    const serialized = [...this._styleMap.entries()].map(([k, v]) => `${k}:${v}`).join(';');
    if (serialized) this.attributes.style = serialized;
  }
}

function toKebab(key) {
  return key.replace(/([A-Z])/g, '-$1').toLowerCase();
}
