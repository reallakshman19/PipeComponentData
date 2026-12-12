import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildRackProjectGeometry } from '../src/engine/rack/rackProject.js';
import { renderBottomSplit } from '../pipetools/js/sectionDesigner/bottomHtml.js';
import { bindLoopSummary } from '../pipetools/js/sectionDesigner/loopSummary.js';
import { createInitialSectionDesignerState, reduceSectionDesignerState } from '../pipetools/js/sectionDesigner/state.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const invalid = read('../fixtures/negative/pipetools-section-loop-summary.json');

class NumberField extends EventTarget {
  constructor(id, dim) {
    super();
    this.dataset = { sdSummaryLine: id, sdSummaryDim: dim };
    this.validity = { badInput: false };
  }
  setCustomValidity(message) { this.message = message; }
  reportValidity() { this.reported = true; }
  change(value, badInput = false) {
    this.value = value;
    this.validity.badInput = badInput;
    this.dispatchEvent(new Event('change'));
  }
}

function bind(state, inputs, buttons, onOpen = () => {}) {
  const root = { querySelectorAll: selector => selector === '[data-sd-summary-dim]' ? inputs : buttons };
  return bindLoopSummary(root, state, action => { state.lines = reduceSectionDesignerState(state, action).lines; }, onOpen);
}

test('Loop Nesting Summary offers owner inputs even when no thermal result is ready', () => {
  const state = createInitialSectionDesignerState('mixed3Tier', 'auto');
  state.ui.bottomTab = 'loops';
  state.globalSettings.unitSystem = 'metric';
  state.lines[0].loopOverrides = { H_ft: 0 };
  state.lines[1].physicalRoute = { geometry: { nodes: [], segments: [] } };
  const html = renderBottomSplit(state);
  assert.match(html, /sd-bottom-full-summary/);
  assert.match(html, /Loop width \(X\), m/);
  assert.match(html, /Loop leg \(Y\), m/);
  assert.match(html, /Rise \(Z\), m/);
  assert.match(html, /data-sd-summary-line="L1" data-sd-summary-dim="W_ft" value="" placeholder="Unavailable"/);
  assert.match(html, /data-sd-summary-line="L1" data-sd-summary-dim="H_ft" value="0"/);
  assert.match(html, /data-sd-summary-line="L3" data-sd-summary-dim="loopRiseFt" value="1.829"/);
  assert.match(html, /data-sd-summary-components="L2"/);
  assert.doesNotMatch(html, /data-sd-summary-line="L2"/);
  const componentLink = new EventTarget();
  componentLink.dataset = { sdSummaryComponents: 'L2' };
  let opened;
  bind(state, [], [componentLink], id => { opened = id; });
  componentLink.dispatchEvent(new Event('click'));
  assert.equal(opened, 'L2');
  state.loopResults = { lines: [{ id: 'L1', dimensions: { W_ft: 10 } }] };
  assert.match(renderBottomSplit(state), /data-sd-summary-line="L1" data-sd-summary-dim="W_ft" value="" placeholder="3.048"/);
});

test('Summary edits convert display lengths to owner units and feed the same rack geometry', () => {
  const state = createInitialSectionDesignerState('mixed3Tier', 'auto');
  state.globalSettings.unitSystem = 'metric';
  const width = new NumberField('L1', 'W_ft');
  const depth = new NumberField('L2', 'H_ft');
  const rise = new NumberField('L3', 'loopRiseFt');
  bind(state, [width, depth, rise], []);
  width.change('3.048');
  depth.change('0');
  rise.change('2.4384');
  assert.equal(state.lines[0].loopOverrides.W_ft, 10);
  assert.equal(state.lines[1].loopOverrides.H_ft, 0);
  assert.equal(state.lines[2].loopRiseFt, 8);
  const assets = { pipeRows: read('../data/normalized/pipes.json').rows };
  const project = buildRackProjectGeometry(state, assets);
  const byId = Object.fromEntries(project.bayResults[0].lines.map(line => [line.id, line]));
  assert.equal(byId.L1.widthMm, 3048);
  assert.equal(byId.L2.heightMm, 0);
  const elevations = project.geometries.L3.nodes.map(node => node.z);
  assert.ok(Math.abs(Math.max(...elevations) - Math.min(...elevations) - 2438.4) < 1e-8);
});

test('Invalid geometry remains uncommitted and clearing a default preserves bay-specific values', () => {
  const state = createInitialSectionDesignerState('mixed3Tier', 'auto');
  state.globalSettings.unitSystem = 'imperial';
  state.lines[0].loopOverrides = { W_ft: 12, bayDimensions: { B2: { H_ft: 0 } }, bayCenterFractions: { B2: 0.4 } };
  const width = new NumberField('L1', 'W_ft');
  const depth = new NumberField('L1', 'H_ft');
  const rise = new NumberField('L3', 'loopRiseFt');
  bind(state, [width, depth, rise], []);
  width.change(invalid.zeroWidth);
  depth.change(invalid.negativeDepth);
  rise.change(invalid.negativeRise);
  assert.ok([width, depth, rise].every(input => input.reported && input.message));
  assert.equal(state.lines[0].loopOverrides.W_ft, 12);
  assert.equal(state.lines[0].loopOverrides.H_ft, undefined);
  assert.equal(state.lines[2].loopRiseFt, 6);
  width.change(invalid.browserRejectedNumber, true);
  assert.equal(state.lines[0].loopOverrides.W_ft, 12);
  width.change('');
  assert.deepEqual(state.lines[0].loopOverrides, { bayDimensions: { B2: { H_ft: 0 } }, bayCenterFractions: { B2: 0.4 } });
  rise.change('0');
  assert.equal(state.lines[2].loopRiseFt, 0);
  rise.change('');
  assert.equal(state.lines[2].loopRiseFt, null);
});
