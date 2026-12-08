import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { normalizeBoxObject } from '../pipetools/js/svg/svgBoxMath.js';
import { computeVisibleSvgBBox } from '../pipetools/js/svg/svgGeometryInventory.js';
import { measureElementBox } from '../pipetools/js/svg/svgDomHelpers.js';
import { populateSvgSlots } from '../pipetools/js/svg/svgSlotPopulator.js';
import { suppressSvgSlotArtifacts } from '../pipetools/js/svg/svgSlotArtifactCleanup.js';

class DetachedZeroBBoxElement {
  constructor(tag, attrs = {}, text = '') {
    this.nodeType = 1;
    this.isConnected = false;
    this.tagName = tag;
    this.nodeName = tag;
    this.attributes = { ...attrs };
    this.children = [];
    this.parentNode = null;
    this.parentElement = null;
    this.textContent = text;
    this.style = { setProperty() {}, getPropertyValue() { return ''; }, removeProperty() {} };
    this.dataset = {};
  }
  getAttribute(k) { return Object.hasOwn(this.attributes, k) ? this.attributes[k] : null; }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  appendChild(c) { c.parentNode = this; c.parentElement = this; this.children.push(c); return c; }
  append(...ns) { ns.forEach((n) => this.appendChild(n)); }
  getBBox() { return { x: 0, y: 0, width: 0, height: 0 }; }
  querySelectorAll(sel) {
    const set = new Set(String(sel).split(',').map((s) => s.trim().toLowerCase()));
    const out = [];
    const walk = (n) => { for (const c of n.children || []) { if (set.has(c.tagName)) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
}

test('normalizeBoxObject rejects Chromium detached 0x0 bbox while allowing 1D axis-aligned lines', () => {
  assert.equal(normalizeBoxObject({ x: 0, y: 0, width: 0, height: 0 }), null);
  assert.deepEqual(normalizeBoxObject({ x: 10, y: 20, width: 100, height: 0 }), { x: 10, y: 20, width: 100, height: 0 });
});

test('Pipe1 Outside Radius text and Flan1 anchored values fallback to staticNodeBox when detached getBBox() returns zeros', async () => {
  const root = new DetachedZeroBBoxElement('svg', { viewBox: '0 0 21000 29700' });
  const outsideRadiusText = new DetachedZeroBBoxElement('text', { x: '8500', y: '15010', 'font-size': '73' }, 'Outside Radius');
  const ringCircle = new DetachedZeroBBoxElement('circle', { cx: '7200', cy: '14600', r: '1000', stroke: 'rgb(15,15,15)' });
  root.append(outsideRadiusText, ringCircle);

  const box = measureElementBox(outsideRadiusText, root, null);
  assert.ok(box && box.x > 8000 && box.y > 14800, 'Expected static fallback bbox instead of (0,0,0,0)');

  const pipe1Binding = JSON.parse(await fs.readFile('pipetools/symbols/dxf/slots/Pipe1.json', 'utf8'));
  const pop = populateSvgSlots(root, 'Pipe1', pipe1Binding, { odMm: 10.3, idMm: 6.84, wallThicknessMm: 1.73 });
  suppressSvgSlotArtifacts(root, pipe1Binding, pop);
  assert.equal(outsideRadiusText.getAttribute('display'), 'none');

  const flanRoot = new DetachedZeroBBoxElement('svg', { viewBox: '0 0 21000 29700' });
  flanRoot.append(new DetachedZeroBBoxElement('line', { x1: '6000', y1: '11221', x2: '15000', y2: '18558', stroke: 'rgb(15,15,15)' }));
  const flan1 = JSON.parse(await fs.readFile('pipetools/symbols/dxf/slots/Flan1.json', 'utf8'));
  populateSvgSlots(flanRoot, 'Flan1', flan1, {
    flangeOdMm: 180, flangeThicknessMm: 22.3, wnLengthMm: 60, boltCount: 4, isoBoltSizeMm: 20, weightKg: 5.9,
  });
  const bbox = computeVisibleSvgBBox(flanRoot);
  assert.ok(bbox.x + bbox.width >= 15220, `Tight viewBox must encompass WN length label at 15220, got maxX=${bbox.x + bbox.width}`);
});

test('Flan1 and Gflt1 slot semantics match correct geometric regions (negative falsifier for misbound Bolts)', async () => {
  const flan1 = JSON.parse(await fs.readFile('pipetools/symbols/dxf/slots/Flan1.json', 'utf8'));
  assert.ok(flan1.slots.Thickness.target.valueAnchor.x < 14000, 'Thickness sits on inner ring arrow (x=13580)');
  assert.ok(flan1.slots['WN length'].target.valueAnchor.x > 15000, 'WN length sits on full length arrow (x=15220)');
  assert.ok(flan1.slots.Bolts.target.valueAnchor.x < 7000, 'Bolts sits on upper-left bolt hole leader, NOT on right thickness arrow');
  assert.notEqual(flan1.slots.Bolts.target.valueAnchor.y, flan1.slots['Bolt size'].target.valueAnchor.y);

  const gflt1 = JSON.parse(await fs.readFile('pipetools/symbols/dxf/slots/Gflt1.json', 'utf8'));
  assert.ok(gflt1.slots['Inner Dia'] && gflt1.slots['Outer Dia'] && gflt1.slots.Thickness);
});
