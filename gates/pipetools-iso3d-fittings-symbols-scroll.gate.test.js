/** Gate + unit + negative fixture proof for Auto-1.5D Elbows, Tee/Weldolet, CAD Symbols & Wheel Dials. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { assertUniversalInvariants, fromUxmlXml, toUxmlXml } from '../src/index.js';
import { applyAutoFittingsAtNode, autoCarveCornerElbow, autoClassifyAndFitBranch, toggleBranchFittingKind } from '../src/iso3d/isoAutoFitting.js';
import { assignCatalogRowToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { createEmptyIsoDoc, extricateRouteFromNode, undoIsoDoc } from '../src/iso3d/isoRouteModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { fromIsoUxmlXml, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { buildSampleZLoopDoc } from '../pipetools/js/iso3d/state.js';
import { dbFamilyForIsoType } from '../pipetools/js/iso3d/isoCatalogLoader.js';
import { junctionSymbolSvg, segmentBodyAndGlyphSvg, supportGlyphSvg } from '../pipetools/js/iso3d/isoSymbols.js';
import { mountCurvedDial } from '../pipetools/js/mobileDialControl.js';

const FORBIDDEN = /(from\s+['"][^'"]*(\.\.\/engine|\.\.\/validation|three|zustand)|localStorage|\bwindow\.|\bdocument\.)/;

function makeMockDialHost() {
  const listeners = new Map();
  return {
    dataset: {},
    style: {},
    _html: '',
    set innerHTML(v) { this._html = String(v); },
    get innerHTML() { return this._html; },
    setAttribute() {},
    querySelector() { return null; },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) ?? []), fn]); },
    dispatch(type, evt) { for (const fn of listeners.get(type) ?? []) fn(evt); },
  };
}

test('GATE: 200-line budget, zero DOM/Three in isoAutoFitting & Sample Loop carves real 1.5D Elbows across solvers + UXML', () => {
  const checkFiles = [
    'src/iso3d/isoAutoFitting.js', 'src/iso3d/isoPropertyPropagation.js',
    'pipetools/js/iso3d/isoSymbols.js', 'pipetools/js/iso3d/isoCanvasRenderer.js',
    'pipetools/js/iso3d/isoOverlaySvg.js', 'pipetools/js/iso3d/isoStepperBar.js',
    'pipetools/js/iso3d/isoThumbControls.js', 'pipetools/js/iso3d/isoSpecPickerDrawer.js',
    'pipetools/js/iso3d/isoEditDrawer.js', 'pipetools/js/mobileDialControl.js',
  ];
  for (const rel of checkFiles) {
    const src = fs.readFileSync(rel, 'utf8');
    assert.ok(src.split(/\r?\n/).length < 200, `${rel} must be < 200 lines`);
    if (rel.startsWith('src/iso3d/')) assert.ok(!FORBIDDEN.test(src), `${rel} contains forbidden browser/workspace import`);
  }

  const { doc } = buildSampleZLoopDoc();
  const elbows = doc.segments.filter((s) => s.type === 'ELBOW');
  assert.equal(doc.segments.length, 5);
  assert.equal(elbows.length, 2);
  for (const e of elbows) {
    assert.ok(Math.abs(e.meta.bendRadiusMm - 304.8) < 1e-6);
    assert.ok(e.meta.arc?.centerMm?.length === 3 && e.meta.arc.normal?.length === 3);
    assert.equal(e.meta.bendFactorMethod, 'B31J2017_UNFLANGED_90');
    assert.equal(e.meta.bendPressureCorrection, undefined);
  }

  for (const solverId of ['spatial-frame-3d', 'piping-load-cases', 'physical-flexibility-cases', 'modal-frame-3d']) {
    const raw = runIsoSolver(doc, solverId);
    const out = projectIsoSolveResult(raw);
    assert.equal(out.ok, true, `${solverId} should solve curved 1.5D Z-loop`);
    for (const e of raw.readiness.geometry.segments.filter(seg => seg.type === 'ELBOW')) {
      assert.equal(e.meta.bendPressureCorrection, 'YES');
      assert.equal(e.meta.bendPressureCorrectionSource, 'PROJECT_DEFAULT');
    }
    assert.ok(!out.warnings.some((w) => /requires actual circular elbow|Automatic bend factors unavailable|arc endpoints.*disagree/i.test(w)), `${solverId} B31J factor failed: ${out.warnings.join('; ')}`);
  }

  // UXML round-trip preserves curved arc geometry & solver displacement identically
  const xml = toIsoUxmlXml(doc);
  const pub = fromUxmlXml(xml);
  assertUniversalInvariants(pub);
  const restored = fromIsoUxmlXml(toUxmlXml(pub));
  assert.deepEqual(restored.segments, doc.segments);
  const before = projectIsoSolveResult(runIsoSolver(doc, 'piping-load-cases'));
  const after = projectIsoSolveResult(runIsoSolver(restored, 'piping-load-cases'));
  assert.ok(Math.abs(before.maxDispMm - after.maxDispMm) < 1e-10);
  const uncorrected = runIsoSolver(restored, 'spatial-frame-3d', {bendPressureCorrection:'NO'});
  const factors = Object.values(uncorrected.raw.results.elementResults).find(el => el.sourceType === 'ELBOW').bendFactors;
  assert.equal(factors.pressureCorrection, 'NO');
  assert.ok(factors.flexibilityInPlane > 1 && factors.sifInPlane > 1);
});

test('Auto Tee vs Weldolet heuristic, OLET catalog family, CAD symbols & wheel dial scrolling', async () => {
  assert.equal(dbFamilyForIsoType('OLET'), 'OLET');
  const dbIdx = JSON.parse(fs.readFileSync('pipetools/data/db-index.json', 'utf8'));
  assert.ok(dbIdx.families.some((f) => f.family === 'OLET'), 'Expected OLET catalog family in DB');

  let base = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 3000, type: 'PIPE' });
  base = extricateRouteFromNode(base, { axis: '+X', lengthMm: 3000, type: 'PIPE' }); // N2 is straight interior
  base = assignCatalogRowToSegment(base, 'S1', { id: 'P8', componentType: 'PIPE', nps: '8', odMm: 219.08, wallMm: 8.18 }, { cascade: true }).doc;

  // 8" x 8" equal branch -> WELDING_TEE
  let equal = extricateRouteFromNode(base, { fromNodeId: 'N2', axis: '+Y', lengthMm: 2000, type: 'PIPE' });
  equal = applyAutoFittingsAtNode(equal, 'N2', { drawType: 'PIPE' }).doc;
  assert.equal(equal.nodes.find((n) => n.id === 'N2').meta.fittingKind, 'TEE');

  // Toggle Tee <-> Weldolet atomically & undoably
  const toggled = toggleBranchFittingKind(equal, 'N2');
  assert.equal(toggled.ok, true);
  assert.equal(toggled.doc.nodes.find((n) => n.id === 'N2').meta.fittingKind, 'OLET');
  assert.equal(undoIsoDoc(toggled.doc).nodes.find((n) => n.id === 'N2').meta.fittingKind, 'TEE');

  // 8" x 2" reducing branch (PIPE tool) -> heuristic auto-selects WELDOLET (2 / 8 <= 0.5)
  let small = extricateRouteFromNode(base, { fromNodeId: 'N2', axis: '+Y', lengthMm: 2000, type: 'PIPE' });
  small = assignCatalogRowToSegment(small, small.segments[2].id, { id: 'P2', componentType: 'PIPE', nps: '2', odMm: 60.3, wallMm: 3.91 }, { cascade: false }).doc;
  small = autoClassifyAndFitBranch(small, 'N2', { drawType: 'PIPE' }).doc;
  assert.equal(small.nodes.find((n) => n.id === 'N2').meta.fittingKind, 'OLET');
  assert.equal(small.segments[2].meta.branchType, 'WELDOLET');

  // CAD Symbols sanity checks (no NaN across Elbow arc, Valve, Flange, Tee, Olet, Guide, Stop, Friction Shoe)
  const { doc: sample } = buildSampleZLoopDoc();
  const sampleElbow = sample.segments.find((s) => s.type === 'ELBOW');
  const elbowSvg = segmentBodyAndGlyphSvg(sampleElbow, { x: 100, y: 100 }, { x: 140, y: 120 }, 10, '#38bdf8', {
    isSelected: false, hasSpecs: true, isNts: false, rn1: sample.nodes.find((n) => n.id === sampleElbow.startNodeId),
    rn2: sample.nodes.find((n) => n.id === sampleElbow.endNodeId), projectPt: ([x, y, z]) => ({ x: x * 0.05, y: (y + z) * 0.05 }),
  });
  assert.ok(elbowSvg.includes('iso-elbow-arc') && !elbowSvg.includes('NaN'));
  assert.ok(segmentBodyAndGlyphSvg({ type: 'VALVE' }, { x: 0, y: 0 }, { x: 60, y: 0 }, 10, '#38bdf8', { hasSpecs: true }).includes('iso-cad-valve'));
  assert.ok(segmentBodyAndGlyphSvg({ type: 'FLANGE' }, { x: 0, y: 0 }, { x: 30, y: 0 }, 10, '#38bdf8', { hasSpecs: true }).includes('iso-cad-flange'));
  const guide = supportGlyphSvg({ id:'N2',restraint:'GUIDE_X' },{ x:50,y:50 });
  assert.match(guide,/data-iso-restraint-role="guide" data-iso-restraint-axis="Y"/);
  assert.match(guide,/data-iso-side="−Y"[^>]*><g transform="rotate\([^)]+\)"><path/);
  assert.match(guide,/data-iso-side="\+Y"[^>]*><g transform="rotate\([^)]+\)"><path/);
  const stop = supportGlyphSvg({ id:'N3',restraint:'STOP_Y' },{ x:50,y:50 });
  assert.match(stop,/data-iso-restraint-role="stop" data-iso-restraint-axis="Y"/);
  assert.match(stop,/data-iso-side="−Y"[^>]*><g transform="rotate\([^)]+\)"><path/);
  assert.match(stop,/data-iso-side="\+Y"[^>]*><g transform="rotate\([^)]+\)"><path/);
  assert.ok(junctionSymbolSvg(small.nodes[1], { x: 50, y: 50 }, small.segments, new Map([['N1', { x: 0, y: 50 }], ['N2', { x: 50, y: 50 }], ['N3', { x: 100, y: 50 }], ['N4', { x: 50, y: 10 }]]), true).includes('WOL'));

  // Wheel scroll across 5-row vertical dial + commit + clamping bounds
  const picked = [];
  const host = makeMockDialHost();
  const items = ['ALL', '5', '10', '40', '80', '160'].map((v) => ({ value: v, label: `SCH ${v}`, count: 5, available: true }));
  mountCurvedDial(host, { axis: 'vertical', side: 'left', label: 'Schedule', visibleCount: 5, items, activeValue: '10', onSelect: (v) => picked.push(v) });
  assert.equal((host.innerHTML.match(/role="option"/g) ?? []).length, 5);
  assert.ok(host.innerHTML.includes('data-dial-dist="2"'));

  host.dispatch('wheel', { deltaY: 120, deltaX: 0, preventDefault() {} }); // '10' -> '40'
  assert.equal(host.dataset.activeValue, '40');
  await new Promise((r) => setTimeout(r, 110));
  assert.deepEqual(picked, ['40']);

  // Clamping at boundaries (no wrap-around) + negative fixture (zero/NaN deltaY ignored)
  for (let i = 0; i < 10; i++) host.dispatch('wheel', { deltaY: 100, deltaX: 0, preventDefault() {} });
  assert.equal(host.dataset.activeValue, '160');
  host.dispatch('wheel', { deltaY: 0, deltaX: 0, preventDefault() {} });
  host.dispatch('wheel', { deltaY: Number.NaN, deltaX: 0, preventDefault() {} });
  assert.equal(host.dataset.activeValue, '160');
  for (let i = 0; i < 10; i++) host.dispatch('wheel', { deltaY: -100, deltaX: 0, preventDefault() {} });
  assert.equal(host.dataset.activeValue, 'ALL');
});

test('GATE NEGATIVE FIXTURES: short legs (< 1.5D) skip auto-elbow safely without corrupting sketch', () => {
  let shortDoc = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2000, type: 'PIPE' });
  shortDoc = assignCatalogRowToSegment(shortDoc, 'S1', { id: 'P8', componentType: 'PIPE', nps: '8', odMm: 219.08, wallMm: 8.18 }, { cascade: true }).doc;
  shortDoc = extricateRouteFromNode(shortDoc, { axis: '+Z', lengthMm: 250, type: 'PIPE' }); // < 304.8 mm!
  const res = autoCarveCornerElbow(shortDoc, 'N2', { ratioD: 1.5 });
  assert.equal(res.ok, false);
  assert.equal(res.skipped, true);
  assert.equal(res.doc.segments.length, 2);
});
