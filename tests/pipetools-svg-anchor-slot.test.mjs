import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateSvgSlotBinding } from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import { populateSvgSlots } from '../pipetools/js/svg/svgSlotPopulator.js';
import { suppressSvgSlotArtifacts } from '../pipetools/js/svg/svgSlotArtifactCleanup.js';
import { buildSvgTextInventory } from '../pipetools/js/svg/svgTextInventory.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

class SvgNode {
  constructor(tagName, attributes = {}, children = []) {
    this.nodeType = 1;
    this.tagName = String(tagName || '').toLowerCase();
    this.nodeName = this.tagName;
    this.attributes = { ...attributes };
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.textContent = '';
    this._style = new Map();
    const self = this;
    this.style = {
      setProperty(k, v) { self._style.set(String(k), String(v)); self.attributes.style = [...self._style].map(([a, b]) => `${a}:${b}`).join(';'); },
      getPropertyValue(k) { return self._style.get(String(k)) || ''; },
      removeProperty(k) { self._style.delete(String(k)); },
    };
    this.dataset = new Proxy({}, {
      get(_, prop) { return self.getAttribute(`data-${String(prop).replace(/([A-Z])/g, '-$1').toLowerCase()}`) ?? undefined; },
    });
    for (const child of children) this.appendChild(child);
  }
  getAttribute(name) { return Object.hasOwn(this.attributes, name) ? this.attributes[name] : null; }
  setAttribute(name, value) { this.attributes[String(name)] = String(value); }
  appendChild(child) { child.parentNode = this; child.parentElement = this; this.children.push(child); return child; }
  append(...nodes) { nodes.forEach((n) => this.appendChild(n)); }
  querySelectorAll(selector) {
    const wanted = new Set(String(selector).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean));
    const out = [];
    const walk = (n) => {
      for (const c of n.children || []) {
        if (wanted.has(c.tagName)) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
}

function parseRealSvg(svgSource) {
  const svgTag = svgSource.match(/<svg\b([^>]*)>/i);
  const root = new SvgNode('svg', parseAttrs(svgTag?.[1] || ''));
  const stack = [root];
  const tokenRe = /<(g|line|rect|circle|ellipse|polyline|polygon|path|text|tspan)\b([^>]*?)(\/?)>|<\/(g|text|tspan)>/gi;
  let match;
  while ((match = tokenRe.exec(svgSource))) {
    if (match[4]) {
      const closing = match[4].toLowerCase();
      while (stack.length > 1 && stack[stack.length - 1].tagName !== closing) stack.pop();
      if (stack.length > 1) stack.pop();
      continue;
    }
    const tag = match[1].toLowerCase();
    const attrs = parseAttrs(match[2] || '');
    const selfClosing = match[3] === '/';
    const node = new SvgNode(tag, attrs);
    stack[stack.length - 1].appendChild(node);
    if (!selfClosing && (tag === 'g' || tag === 'text' || tag === 'tspan')) stack.push(node);
  }
  return root;
}

function parseAttrs(raw) {
  const attrs = {};
  const attrRe = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = attrRe.exec(raw))) attrs[m[1]] = m[2];
  return attrs;
}

function makeVlfl1AnchorBinding() {
  return {
    version: 'PipeToolsSvgSlotBinding.v2',
    sourceCode: 'Vlfl1',
    strategy: 'populate-native-svg-text',
    coordinateSpace: 'source-svg-viewBox',
    confidenceThreshold: 0.85,
    slots: {
      'Face to Face': {
        semanticLabel: 'Face to Face',
        displayLabel: 'Face to Face',
        labelText: ['Face to Face', 'F2F'],
        preferredValueKeys: ['F2F RF', 'faceToFaceRfMm', 'Face to Face'],
        format: 'mm',
        suppressOverlayLabels: ['Face to Face', 'F2F RF'],
        target: {
          targetBox: [8500, 19100, 9800, 19900],
          geometryBox: [7500, 19350, 10800, 19950],
          valueAnchor: { x: 9115, y: 19515, textAnchor: 'middle', dominantBaseline: 'central' },
          staticLabel: { x: 9115, y: 19190, text: 'F2F', textAnchor: 'middle', dominantBaseline: 'central' },
          hideGeometryWhenMissing: true,
          artifactBoxes: [
            { box: [9050, 19450, 9200, 19570], when: 'always', tags: ['line'], strokeColors: ['rgb(0,0,255)'], maxWidth: 150, reason: 'hide F2F blue dash placeholder' },
            { box: [7500, 9700, 13650, 17600], when: 'always', tags: ['line'], strokeColors: ['rgb(0,255,0)', 'rgb(0,0,255)'], reason: 'suppress unrequested height/handwheel scaffolds on valve canvas' },
          ],
        },
      },
    },
  };
}

test('anchored native slot engine materializes F2F text directly on zero-text real vlfl1.svg', async () => {
  const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols/vlfl1.svg'), 'utf8');
  const svgRoot = parseRealSvg(rawSvg);
  assert.equal(buildSvgTextInventory(svgRoot).length, 0, 'original vlfl1.svg starts with 0 <text> nodes');

  const validation = validateSvgSlotBinding(makeVlfl1AnchorBinding(), { expectedSourceCode: 'Vlfl1' });
  assert.equal(validation.ok, true, validation.errors.join('; '));

  const row = { componentType: 'VALVE', subtype: 'GATE', endType: 'FLANGED', facing: 'RF', dimensions: { faceToFaceRfMm: 203, heightMm: 450 } };
  const result = populateSvgSlots(svgRoot, 'Vlfl1', validation.binding, row);
  const cleanup = suppressSvgSlotArtifacts(svgRoot, validation.binding, result);

  assert.equal(result.populatedCount, 1);
  assert.deepEqual(result.populatedLabels, ['Face to Face']);
  assert.equal(result.slots[0].status, 'populated');
  assert.equal(result.slots[0].displayValue, '203 mm');
  assert.ok(result.slots[0].confidence >= 0.95);
  assert.ok(cleanup.hiddenArtifactCount >= 3, 'expected blue dash and height/handwheel artifacts hidden');

  const valueNode = svgRoot.querySelectorAll('text').find((n) => n.getAttribute('data-pipetools-slot-key') === 'Face to Face');
  assert.ok(valueNode, 'expected materialized native value <text> node');
  assert.equal(valueNode.textContent, '203 mm');
  assert.equal(valueNode.getAttribute('data-pipetools-native-anchored'), 'true');
  assert.ok(Number(valueNode.getAttribute('font-size')) >= 200, `expected scale-aware font-size >= 200, got ${valueNode.getAttribute('font-size')}`);
  assert.match(valueNode.style.getPropertyValue('--pipetools-native-font-size'), /^\d+px$/);

  const staticNode = svgRoot.querySelectorAll('text').find((n) => n.getAttribute('data-pipetools-native-static-label') === 'true');
  assert.ok(staticNode, 'expected optional staticLabel node when DB fact is present');
  assert.equal(staticNode.textContent, 'F2F');
});

test('falsifier: zero-text DXF SVG with missing DB fact creates no text and still hides missing geometry', async () => {
  const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols/vlfl1.svg'), 'utf8');
  const svgRoot = parseRealSvg(rawSvg);
  const validation = validateSvgSlotBinding(makeVlfl1AnchorBinding(), { expectedSourceCode: 'Vlfl1' });
  const emptyRow = { componentType: 'VALVE', subtype: 'GATE', endType: 'FLANGED', facing: 'RF', dimensions: { faceToFaceRfMm: null } };

  const result = populateSvgSlots(svgRoot, 'Vlfl1', validation.binding, emptyRow);
  suppressSvgSlotArtifacts(svgRoot, validation.binding, result);

  assert.equal(result.populatedCount, 0);
  assert.deepEqual(result.missingLabels, ['Face to Face']);
  assert.deepEqual(result.suppressedOverlayLabels, []);
  assert.equal(svgRoot.querySelectorAll('text').length, 0, 'must not fabricate empty text nodes when DB fact is missing');
  assert.ok(result.hiddenGeometryCount >= 1, 'hideMissingSlotGeometry must still run when SVG starts with zero text nodes');
});

test('falsifier: re-populating a reused SVG with a missing-fact row clears previously materialized anchored text', async () => {
  const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols/vlfl1.svg'), 'utf8');
  const svgRoot = parseRealSvg(rawSvg);
  const binding = validateSvgSlotBinding(makeVlfl1AnchorBinding(), { expectedSourceCode: 'Vlfl1' }).binding;

  populateSvgSlots(svgRoot, 'Vlfl1', binding, { dimensions: { faceToFaceRfMm: 254 } });
  const populated = svgRoot.querySelectorAll('text').find((n) => n.getAttribute('data-pipetools-slot-key') === 'Face to Face');
  assert.equal(populated.textContent, '254 mm');

  populateSvgSlots(svgRoot, 'Vlfl1', binding, { dimensions: { faceToFaceRfMm: null } });
  assert.equal(populated.textContent, '');
  assert.equal(populated.getAttribute('display'), 'none');
});

test('falsifier: validateSvgSlotBinding rejects valueAnchor placed outside targetBox or invalid textAnchor', () => {
  const bad = makeVlfl1AnchorBinding();
  bad.slots['Face to Face'].target.valueAnchor = { x: 100, y: 100, textAnchor: 'diagonal' };
  const result = validateSvgSlotBinding(bad, { expectedSourceCode: 'Vlfl1' });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.includes('must lie inside target box')));
  assert.ok(result.errors.some((e) => e.includes('textAnchor must be start, middle, or end')));
});
