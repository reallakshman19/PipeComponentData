import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateSvgSlotBinding } from '../pipetools/js/svg/svgSlotBindingNormalize.js';
import { populateSvgSlots } from '../pipetools/js/svg/svgSlotPopulator.js';
import { suppressSvgSlotArtifacts } from '../pipetools/js/svg/svgSlotArtifactCleanup.js';
import { dimensionFacts, weightFacts, formatFact } from '../pipetools/js/dimensionDisplay.js';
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

const SYMBOLS_AND_ROWS = [
  ['Flan1', 'Flan1.svg', { componentType: 'FLANGE', subtype: 'WN', flangeOdMm: 90, flangeThicknessMm: 9.6, rfDiaMm: 34.9, pcdMm: 60.3, boltCount: 4, weightKg: 0.6 }, 6],
  ['Flan2', 'flan2.svg', { componentType: 'FLANGE', subtype: 'SO', flangeOdMm: 90, flangeThicknessMm: 9.6, rfDiaMm: 34.9, pcdMm: 60.3 }, 4],
  ['Flan3', 'flan3.svg', { componentType: 'FLANGE', subtype: 'BLIND', flangeOdMm: 90, flangeThicknessMm: 9.6, rfDiaMm: 34.9, pcdMm: 60.3, boltCount: 4, weightKg: 0.9 }, 5],
  ['FLAP1', 'FLAP1.svg', { componentType: 'FLANGE', subtype: 'WN', flangeOdMm: 785, flangeThicknessMm: 74, rfDiaMm: 710, pcdMm: 735, boltCount: 28 }, 5],
  ['Ftbw1', 'ftbw1.svg', { componentType: 'FITTING', subtype: 'ELBOW_45', dimensions: { odMm: { value: 60.3 }, centerToEndMm: { value: 35 } } }, 2],
  ['Ftbw2', 'ftbw2.svg', { componentType: 'FITTING', subtype: 'ELBOW_90', dimensions: { odMm: { value: 60.3 }, centerToEndMm: { value: 76 } } }, 2],
  ['Ftbw6', 'ftbw6.svg', { componentType: 'FITTING', subtype: 'TEE_STRAIGHT', dimensions: { odMm: { value: 60 }, centerToEndMm: { value: 64 }, branchCenterToEndMm: { value: 64 } } }, 3],
  ['Ftbw7', 'ftbw7.svg', { componentType: 'FITTING', subtype: 'TEE_REDUCING', dimensions: { odMm: { value: 114.3 }, centerToEndMm: { value: 105 }, branchCenterToEndMm: { value: 98 } } }, 3],
  ['Ftbw8', 'ftbw8.svg', { componentType: 'FITTING', subtype: 'CAP', dimensions: { overCapMm: { value: 38 } } }, 1],
  ['Ftbw9', 'ftbw9.svg', { componentType: 'REDUCER', reducerType: 'CONCENTRIC', dimensions: { overallLengthMm: { value: 89 } } }, 1],
  ['Ftbw10', 'ftbw10.svg', { componentType: 'REDUCER', reducerType: 'ECCENTRIC', dimensions: { overallLengthMm: { value: 102 }, largeEndOdMm: { value: 114.3 } } }, 2],
  ['Ftsc3', 'Ftsc3.svg', { componentType: 'FITTING', subtype: 'CROSS', dimensions: { odMm: { value: 48.3 }, centerToEndMm: { value: 44 } } }, 2],
  ['Wbol1', 'wbol1.svg', { componentType: 'OLET', oletType: 'WELDOLET', dimensions: { odMm: { value: 25.4 }, heightAMm: { value: 14.3 }, holeMm: { value: 15.9 } } }, 3],
  ['Wbol2', 'wbol2.svg', { componentType: 'OLET', oletType: 'ELBOLET', dimensions: { heightAMm: { value: 41.3 } } }, 1],
  ['Wbol4', 'wbol4.svg', { componentType: 'OLET', oletType: 'THREDOLET', dimensions: { odMm: { value: 25.4 }, heightAMm: { value: 17.5 }, holeMm: { value: 15.9 } } }, 3],
  ['Wbol7', 'wbol7.svg', { componentType: 'OLET', oletType: 'SOCKOLET', dimensions: { socketOdMm: { value: 22.23 }, heightAMm: { value: 17.46 }, holeMm: { value: 15.88 } } }, 3],
  ['Gflt1', 'Gflt1.svg', { componentType: 'GASKET', subtype: 'FLAT_RING', dimensions: { outerDiaMm: { value: null } } }, 0],
  ['Gspr1', 'Gspr1.svg', { componentType: 'GASKET', subtype: 'SPIRAL_WOUND', dimensions: { innerDiaMm: { value: null }, outerDiaMm: { value: null }, thicknessMm: { value: null } } }, 0],
  ['Grtj1', 'Grtj1.svg', { componentType: 'GASKET', subtype: 'RTJ', dimensions: { pitchDiaMm: { value: null }, thicknessMm: { value: null } } }, 0],
  ['Blnu1', 'Blnu1.svg', { componentType: 'LINE_BLANK', subtype: 'FIGURE_8_BLANK', dimensions: { centerToCenterMm: 152, outerDiaMm: 168, innerDiaMm: 60.3, thicknessMm: 16 } }, 4],
];

for (const [code, svgFile, row, minPop] of SYMBOLS_AND_ROWS) {
  test(`${code} (${svgFile}) populates >=${minPop} native slots and hides ALL blue CAD dash placeholders`, async () => {
    const rawSvg = await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/symbols', svgFile), 'utf8');
    const json = JSON.parse(await readFile(path.join(repoRoot, 'pipetools/symbols/dxf/slots', `${code}.json`), 'utf8'));
    const validation = validateSvgSlotBinding(json, { expectedSourceCode: code });
    assert.equal(validation.ok, true, validation.errors.join('; '));

    const svgRoot = parseSvg(rawSvg);
    const pop = populateSvgSlots(svgRoot, code, validation.binding, row);
    suppressSvgSlotArtifacts(svgRoot, validation.binding, pop);

    assert.ok(pop.populatedCount >= minPop, `${code} populatedCount=${pop.populatedCount} < ${minPop}`);
    const leftoverBlue = svgRoot.querySelectorAll('line').filter((l) => isVisible(l) && /0,\s*0,\s*255/i.test(l.getAttribute('stroke') || ''));
    assert.equal(leftoverBlue.length, 0, `${code} left ${leftoverBlue.length} visible blue dashes: ${leftoverBlue.map((l) => `${l.getAttribute('x1')},${l.getAttribute('y1')}..${l.getAttribute('x2')},${l.getAttribute('y2')}`).join('; ')}`);
  });
}

test('Flan1 vs FLAP1 standard disambiguation selects Flan1 for B16.5 and FLAP1 for B16.47 Series B', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const filePath = fileURLToPath(url);
    return { ok: true, async json() { return JSON.parse(await readFile(filePath, 'utf8')); }, async text() { return readFile(filePath, 'utf8'); } };
  };
  try {
    const b165 = await resolveDxfSymbolForComponent({ componentType: 'FLANGE', subtype: 'WN', standard: 'ASME B16.5' });
    assert.equal(b165.sourceCode, 'Flan1');
    const b1647 = await resolveDxfSymbolForComponent({ componentType: 'FLANGE', subtype: 'WN', standard: 'ASME B16.47 Series B' });
    assert.equal(b1647.sourceCode, 'FLAP1');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('dimensionDisplay maps newly exposed REDUCER/OLET/FITTING/VALVE fields and falsifier rejects null GASKET', () => {
  const red = { dimensions: { largeEndOdMm: { value: 114.3 }, overallLengthMm: { value: 102 } }, weights: { weightKg: { value: 2.3 } } };
  assert.deepEqual(dimensionFacts(red).map((f) => [f.label, formatFact(f)]), [['Large OD', '114.3 mm'], ['Overall length', '102 mm']]);

  const olet = { dimensions: { heightAMm: { value: 17.5 }, holeMm: { value: 15.9 }, socketBoreMm: { value: 9.25 }, socketDepthMm: { value: 14.1 }, socketOdMm: { value: 22.23 }, innerBoreMm: { value: 7.14 }, threadLengthMm: { value: 11 }, threadPitchMm: { value: 1.8 } } };
  const labels = new Set(dimensionFacts(olet).map((f) => f.label));
  for (const req of ['Height A', 'Hole', 'Socket bore', 'Socket depth', 'Socket OD', 'Inner bore', 'Thread length', 'Thread pitch']) {
    assert.ok(labels.has(req), `expected ${req}`);
  }

  const wafer = { dimensions: { faceToFaceRfMm: 52, diaphragmDiaMm: 310, sideHandwheelDiaMm: 200, sideHandwheelStandoutMm: 145, buttWeldShortMm: 95, overallHeightMm: 420, boltPcdMm: 160, matingFlangeBoreMm: 78 }, weights: { waferKg: 4.5 } };
  const wLabels = new Set(dimensionFacts(wafer).map((f) => f.label));
  for (const req of ['Diaphragm dia', 'Side HW standout', 'Side HW dia', 'BW short', 'Overall height', 'Bolt PCD', 'Mating bore']) assert.ok(wLabels.has(req));
  assert.deepEqual(weightFacts(wafer).map((f) => [f.label, formatFact(f)]), [['Wafer wt', '4.5 kg']]);

  const elbow45 = { dimensions: { angleDeg: { value: 45 }, radiusMm: { value: 57 } } };
  assert.deepEqual(dimensionFacts(elbow45).map((f) => [f.label, formatFact(f)]), [['Angle', '45 deg'], ['Radius', '57 mm']]);

  // Falsifier: locked GASKET row with all null values emits ZERO dimensions/weights
  const nullGasket = { componentType: 'GASKET', dimensions: { innerDiaMm: { value: null }, outerDiaMm: { value: null }, thicknessMm: { value: null } } };
  assert.deepEqual(dimensionFacts(nullGasket), []);
  assert.deepEqual(weightFacts(nullGasket), []);
});
