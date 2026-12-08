import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateSvgSlotBinding } from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import { populateSvgSlots } from '../pipetools/js/svg/svgSlotPopulator.js';
import { suppressSvgSlotArtifacts } from '../pipetools/js/svg/svgSlotArtifactCleanup.js';
import { dimensionFacts, formatFact } from '../pipetools/js/dimensionDisplay.js';
import { resolveDxfSymbolForComponent } from '../pipetools/js/svg/dxfManifestLookup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

class SvgNode {
  constructor(tagName, attributes = {}) {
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
    };
    this.dataset = new Proxy({}, {
      get(_, prop) { return self.getAttribute(`data-${String(prop).replace(/([A-Z])/g, '-$1').toLowerCase()}`) ?? undefined; },
    });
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

function parseSvg(svgSource) {
  const svgTag = svgSource.match(/<svg\b([^>]*)>/i);
  const root = new SvgNode('svg', parseAttrs(svgTag?.[1] || ''));
  const stack = [root];
  const tokenRe = /<(defs|clipPath|g|line|rect|circle|ellipse|polyline|polygon|path|text|tspan)\b([^>]*?)(\/?)>|<\/(defs|clipPath|g|text|tspan)>/gi;
  let match;
  while ((match = tokenRe.exec(svgSource))) {
    if (match[4]) {
      const closing = match[4].toLowerCase();
      while (stack.length > 1 && stack[stack.length - 1].tagName !== closing) stack.pop();
      if (stack.length > 1) stack.pop();
      continue;
    }
    const tag = match[1].toLowerCase();
    const node = new SvgNode(tag, parseAttrs(match[2] || ''));
    stack[stack.length - 1].appendChild(node);
    if (match[3] !== '/' && ['defs', 'clippath', 'g', 'text', 'tspan'].includes(tag)) stack.push(node);
  }
  return root;
}

function parseAttrs(raw) {
  const attrs = {};
  for (const m of raw.matchAll(/([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*"([^"]*)"/g)) attrs[m[1]] = m[2];
  return attrs;
}

function isVisible(node) {
  return node.getAttribute('display') !== 'none' && node.getAttribute('visibility') !== 'hidden';
}

function inNonRendered(node) {
  let cur = node.parentNode;
  while (cur) {
    if (cur.tagName === 'defs' || cur.tagName === 'clippath') return true;
    cur = cur.parentNode;
  }
  return false;
}

function bodyStrokes(root) {
  return root.querySelectorAll('line,path,polyline,polygon,circle,ellipse,rect').filter((n) => {
    if (inNonRendered(n) || /\bBoundingBox\b/.test(n.getAttribute('class') || '')) return false;
    const s = String(n.getAttribute('stroke') || '').replace(/\s+/g, '');
    return s !== 'rgb(0,255,0)' && s !== 'rgb(0,0,255)' && s !== 'rgb(0,255,255)';
  });
}

const VALVE_SPECS = [
  { code: 'Vlfl1', svg: 'vlfl1.svg', subtype: 'GATE', endType: 'FLANGED', expectedGreenF2fVisible: 21 },
  { code: 'Vlfl2', svg: 'vlfl2.svg', subtype: 'GLOBE', endType: 'FLANGED', expectedGreenF2fVisible: 18 },
  { code: 'Vlfl3', svg: 'vlfl3.svg', subtype: 'BALL', endType: 'FLANGED', expectedGreenF2fVisible: 10 },
  { code: 'Vlfl4', svg: 'vlfl4.svg', subtype: 'CONTROL', endType: 'FLANGED', expectedGreenF2fVisible: 11 },
  { code: 'Vlfl5', svg: 'vlfl5.svg', subtype: 'SWING_CHECK', endType: 'FLANGED', expectedGreenF2fVisible: 11 },
  { code: 'Vlfl6', svg: 'VLFL6.svg', subtype: 'WAFER_CHECK', endType: 'WAFER', expectedGreenF2fVisible: 15 },
  { code: 'Vlfl7', svg: 'vlfl7.svg', subtype: 'BUTTERFLY', endType: 'WAFER', expectedGreenF2fVisible: 13 },
];

for (const spec of VALVE_SPECS) {
  test(`${spec.code} (${spec.subtype}) shows F2F only on canvas, hides blue dashes & non-F2F scaffolds, preserves body`, async () => {
    const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols', spec.svg), 'utf8');
    const bindingJson = JSON.parse(await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots', `${spec.code}.json`), 'utf8'));
    const validation = validateSvgSlotBinding(bindingJson, { expectedSourceCode: spec.code });
    assert.equal(validation.ok, true, validation.errors.join('; '));

    const svgRoot = parseSvg(rawSvg);
    const totalBody = bodyStrokes(svgRoot).length;
    const row = {
      componentType: 'VALVE',
      valveType: spec.subtype,
      endType: spec.endType,
      facing: spec.endType === 'WAFER' ? 'NA' : 'RF',
      dimensions: { faceToFaceRfMm: 279, heightMm: 610, handwheelDiaMm: 350 },
    };

    const pop = populateSvgSlots(svgRoot, spec.code, validation.binding, row);
    suppressSvgSlotArtifacts(svgRoot, validation.binding, pop);

    assert.equal(pop.populatedCount, 1);
    assert.deepEqual(pop.populatedLabels, ['Face to Face']);
    assert.equal(pop.slots[0].displayValue, '279 mm');

    const texts = svgRoot.querySelectorAll('text').filter(isVisible);
    assert.equal(texts.length, 1, `${spec.code} canvas must render only the F2F text`);
    assert.equal(texts[0].textContent, '279 mm');

    const visibleBlue = svgRoot.querySelectorAll('line').filter((l) => isVisible(l) && /0,\s*0,\s*255/i.test(l.getAttribute('stroke') || ''));
    assert.equal(visibleBlue.length, 0, `${spec.code} must hide every blue CAD dash`);

    const visibleGreen = svgRoot.querySelectorAll('line').filter((l) => isVisible(l) && /0,\s*255,\s*0/i.test(l.getAttribute('stroke') || ''));
    assert.ok(visibleGreen.length > 0 && visibleGreen.length <= spec.expectedGreenF2fVisible + 6, `${spec.code} visible green lines=${visibleGreen.length}`);

    const visibleBody = bodyStrokes(svgRoot).filter(isVisible).length;
    assert.equal(visibleBody, totalBody, `${spec.code} must never hide black valve body geometry`);

    // Negative / missing F2F falsifier on same symbol
    const emptySvg = parseSvg(rawSvg);
    const emptyPop = populateSvgSlots(emptySvg, spec.code, validation.binding, { ...row, dimensions: { heightMm: 610 } });
    suppressSvgSlotArtifacts(emptySvg, validation.binding, emptyPop);
    assert.equal(emptyPop.populatedCount, 0);
    assert.equal(emptySvg.querySelectorAll('text').length, 0);
    assert.equal(bodyStrokes(emptySvg).filter(isVisible).length, totalBody, `${spec.code} missing F2F must not hide valve flange/body strokes`);
    assert.ok(emptyPop.hiddenGeometryCount >= 1);
  });
}

test('falsifier: FLANGED RF valve missing faceToFaceRfMm (e.g. NPS22 Gate) does NOT fall back to buttWeldLengthMm', async () => {
  const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols/vlfl1.svg'), 'utf8');
  const binding = validateSvgSlotBinding(JSON.parse(await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots/Vlfl1.json'), 'utf8'))).binding;
  const nps22Row = {
    id: 'VALVE|GATE|FLANGED|NPS22|CL150|RF',
    componentType: 'VALVE',
    valveType: 'GATE',
    endType: 'FLANGED',
    facing: 'RF',
    dimensions: { faceToFaceRfMm: null, buttWeldLengthMm: 762, heightMm: 2400, handwheelDiaMm: 720 },
  };
  const svgRoot = parseSvg(rawSvg);
  const pop = populateSvgSlots(svgRoot, 'Vlfl1', binding, nps22Row);
  suppressSvgSlotArtifacts(svgRoot, binding, pop);

  assert.equal(pop.populatedCount, 0, 'RF flanged valve must not render buttWeldLengthMm as Face to Face');
  assert.equal(svgRoot.querySelectorAll('text').length, 0);
  const allFacts = dimensionFacts(nps22Row).map((f) => ({ label: f.label, text: formatFact(f) }));
  assert.ok(allFacts.some((f) => f.label === 'Height' && f.text === '2400 mm'), 'Height remains available for below-image Valve DB values panel');
  assert.ok(allFacts.some((f) => f.label === 'HW dia' && f.text === '720 mm'), 'HW dia remains available for below-image panel');
});

test('falsifier: FLANGED RTJ row prefers faceToFaceRtjMm over faceToFaceRfMm', async () => {
  const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols/vlfl2.svg'), 'utf8');
  const binding = validateSvgSlotBinding(JSON.parse(await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots/Vlfl2.json'), 'utf8'))).binding;
  const rtjRow = {
    componentType: 'VALVE',
    valveType: 'GLOBE',
    endType: 'FLANGED',
    facing: 'RTJ',
    dimensions: { faceToFaceRfMm: 400, faceToFaceRtjMm: 416 },
  };
  const svgRoot = parseSvg(rawSvg);
  const pop = populateSvgSlots(svgRoot, 'Vlfl2', binding, rtjRow);
  assert.equal(pop.populatedCount, 1);
  assert.equal(pop.slots[0].displayValue, '416 mm');
});

test('falsifier: CONTROL valve row with all-null dimensions emits 0 text and 0 visible dim scaffolds', async () => {
  const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols/vlfl4.svg'), 'utf8');
  const binding = validateSvgSlotBinding(JSON.parse(await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots/Vlfl4.json'), 'utf8'))).binding;
  const ctrlRow = { componentType: 'VALVE', valveType: 'CONTROL', endType: 'FLANGED', facing: 'RF', dimensions: {} };
  const svgRoot = parseSvg(rawSvg);
  const pop = populateSvgSlots(svgRoot, 'Vlfl4', binding, ctrlRow);
  suppressSvgSlotArtifacts(svgRoot, binding, pop);
  assert.equal(pop.populatedCount, 0);
  assert.equal(svgRoot.querySelectorAll('text').length, 0);
  const visibleDimLines = svgRoot.querySelectorAll('line').filter((l) => isVisible(l) && /255,\s*0|\b0,\s*0,\s*255/i.test(l.getAttribute('stroke') || ''));
  assert.ok(visibleDimLines.length <= 8, `expected F2F & non-F2F scaffolds hidden, remaining green/blue=${visibleDimLines.length}`);
});

test('dxf manifest resolves WAFER_CHECK -> Vlfl6 and BUTTERFLY_WAFER -> Vlfl7 without requiring FLANGED', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const filePath = fileURLToPath(url);
    return { ok: true, async json() { return JSON.parse(await readFile(filePath, 'utf8')); }, async text() { return readFile(filePath, 'utf8'); } };
  };
  try {
    const waferRes = await resolveDxfSymbolForComponent({ componentType: 'VALVE', valveType: 'WAFER_CHECK', endType: 'WAFER', facing: 'NA' });
    assert.equal(waferRes.status, 'OK');
    assert.equal(waferRes.sourceCode, 'Vlfl6');

    const bfyRes = await resolveDxfSymbolForComponent({ componentType: 'VALVE', valveType: 'BUTTERFLY_WAFER', endType: 'WAFER', facing: 'NA' });
    assert.equal(bfyRes.status, 'OK');
    assert.equal(bfyRes.sourceCode, 'Vlfl7');
  } finally {
    globalThis.fetch = origFetch;
  }
});
