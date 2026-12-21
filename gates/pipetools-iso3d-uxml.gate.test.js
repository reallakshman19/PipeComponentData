/** Phase gate + negative fixtures for 3D Iso UXML serialization, import & round-trip parity. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { assertUniversalInvariants, fromUxmlXml, toUxmlXml } from '../src/index.js';
import { applyNodeSupport, applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { createEmptyIsoDoc, extricateRouteFromNode } from '../src/iso3d/isoRouteModel.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { fromIsoUxmlXml, isoDocToUxmlGraph, parseIsoUxmlGraph, toIsoUxmlXml } from '../src/iso3d/isoUxmlCodec.js';
import { buildIsoDocFromRackProject } from '../src/iso3d/isoRackImporter.js';
import { RACK_PRESETS } from '../pipetools/js/sectionDesigner/defaults.js';

const CORE_FILES = [
  'src/iso3d/isoUxmlCodec.js',
  'src/iso3d/isoUxmlParser.js',
  'src/iso3d/isoUxmlExternalAdapter.js',
  'src/iso3d/isoUxmlAttrHelper.js',
  'src/iso3d/isoUxmlAdapterWriter.js',
  'src/iso3d/isoRackImporter.js',
];
const UI_FILES = ['pipetools/js/iso3d/renderControls.js', 'pipetools/js/iso3d/isoSolverPanel.js', 'pipetools/js/iso3d/isoMockLoader.js'];
const FORBIDDEN_CORE = /(from\s+['"][^'"]*(\.\.\/engine|\.\.\/validation|three|zustand)|localStorage|\bwindow\.|\bdocument\.)/;

test('GATE: iso3d UXML modules obey <200 line rule, DOM-free core, and public UXML invariants', () => {
  for (const rel of [...CORE_FILES, ...UI_FILES]) {
    const src = fs.readFileSync(rel, 'utf8');
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines < 200, `${rel} must remain < 200 lines (got ${lines})`);
    if (rel.startsWith('src/iso3d/')) {
      assert.ok(!FORBIDDEN_CORE.test(src), `${rel} must not import workspace engine/validation/Three or touch DOM`);
    }
  }

  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 2500, type: 'PIPE' });
  doc = extricateRouteFromNode(doc, { axis: '+Z', lengthMm: 1800, type: 'PIPE' });
  doc.segments.forEach((s) => { s.diameter = 219.08; s.thickness = 8.18; s.meta.pipe = { od_mm: 219.08, wall_mm: 8.18 }; });
  doc = applySegmentProcessProperties(doc, 'S1', { tOperate: 320, tInstall: 70, internalMPa: 1.2, allowableMPa: 137.9 }, { cascade: true }).doc;
  doc = applyNodeSupport(doc, 'N1', { preset: 'ANCHOR' }).doc;
  doc = applyNodeSupport(doc, 'N3', { preset: 'GUIDE' }).doc;

  const xml = toIsoUxmlXml(doc);
  const pubGraph = fromUxmlXml(xml);
  assertUniversalInvariants(pubGraph);
  const restored = fromIsoUxmlXml(toUxmlXml(pubGraph));
  assert.deepEqual(restored.nodes, doc.nodes);
  assert.deepEqual(restored.segments, doc.segments);

  const a = projectIsoSolveResult(runIsoSolver(doc, 'piping-load-cases'));
  const b = projectIsoSolveResult(runIsoSolver(restored, 'piping-load-cases'));
  assert.equal(a.ok && b.ok, true);
  assert.ok(Math.abs(a.maxDispMm - b.maxDispMm) < 1e-10);
  assert.ok(Math.abs(a.maxStressMPa - b.maxStressMPa) < 1e-10);
});

test('GATE NEGATIVE FIXTURES (UXML): fail closed on garbage, broken JSON, empty coords, missing/zero endpoints & NaN', () => {
  assert.throws(() => parseIsoUxmlGraph('plain text without envelope'), /Invalid UXML/i);
  assert.throws(() => fromIsoUxmlXml('<UXML schemaVersion="uxml-topology-v1" />'), /Invalid UXML/i);
  assert.throws(() => fromIsoUxmlXml('<UXML><Segments><Item data="{broken"/></Segments></UXML>'), /Malformed UXML JSON/i);
  assert.throws(() => fromIsoUxmlXml(fs.readFileSync('fixtures/golden/minimal.uxml.xml', 'utf8')), /anchors|Legacy/i);
  assert.throws(() => fromIsoUxmlXml('<UXML><Segments><Item data="{&quot;id&quot;:&quot;S1&quot;,&quot;type&quot;:&quot;SUPPORT_ASSOCIATION&quot;}"/></Segments></UXML>'), /no valid 3D coordinate anchors/i);
  assert.throws(() => fromIsoUxmlXml('<UXML><Anchors><Item data="{&quot;id&quot;:&quot;N1&quot;,&quot;point&quot;:[0,0,0]}"/></Anchors><Segments><Item data="{&quot;id&quot;:&quot;S1&quot;,&quot;startAnchorId&quot;:&quot;N1&quot;,&quot;endAnchorId&quot;:&quot;N1&quot;}"/></Segments></UXML>'), /zero 3D length|missing endpoint/i);
  assert.throws(() => isoDocToUxmlGraph({ nodes: [{ id: 'N1', x: Infinity, y: 0, z: 0 }], segments: [] }), /Invalid coordinate/i);
});

test('GATE: WT01_C2 piping-adapter UXML loads completely, solves & round-trips', async () => {
  const { validateIsoTopology } = await import('../src/iso3d/isoTopology.js');
  const wtXml = fs.readFileSync('pipetools/data/samples/WT01_C2.uxml', 'utf8');
  const wtDoc = fromIsoUxmlXml(wtXml);
  assert.equal(wtDoc.nodes.length, 40);
  assert.equal(wtDoc.segments.length, 39);
  assert.equal(wtDoc.segments.filter((s) => s.type === 'ELBOW' && s.meta?.arc).length, 4);
  assert.equal(parseIsoUxmlGraph(wtXml).supports.length, 11);
  const restrained = wtDoc.nodes.filter(n=>n.restraint && n.restraint!=='FREE' || n.meta?.contacts?.length || n.meta?.springs || Object.values(n.meta?.sketcherSupport?.restraint ?? {}).some(Boolean));
  assert.equal(restrained.length, 10);
  assert.equal(restrained.filter(n=>n.meta?.contacts?.length).length,4,'lift-off rests remain in the model as contacts');
  assert.equal(wtDoc.nodes.filter(n=>n.meta?.unresolvedSourceSpring).length,1);
  assert.ok(wtDoc.importWarnings.some(w=>/spring.*stiffness/i.test(w)), 'Unspecified spring is preserved but not invented');
  assert.equal(wtDoc.segments[0].meta.tOperate, 482);
  assert.equal(wtDoc.segments[0].meta.internalMPa, 1.5);
  assert.equal(wtDoc.segments[0].material, 'Carbon Steel');
  const topo = validateIsoTopology(wtDoc);
  assert.equal(topo.summary.groupCount, 1);
  assert.equal(topo.summary.errorCount, 0);

  const blocked = runIsoSolver(wtDoc, 'AUTO');
  assert.equal(blocked.ok, false);
  assert.ok(blocked.warnings.some(w=>/S-06.*stiffness/.test(w)));
  const { applyNodeSupport } = await import('../src/iso3d/isoSupportModel.js');
  const withTestRestraints = doc => {
    const node = doc.nodes.find(n=>n.meta?.unresolvedSourceSpring?.id==='S-06:SUPPORT');
    assert.ok(node, 'Source spring still has an editor station');
    const assigned = applyNodeSupport(doc,node.id,{preset:'SPRING',stiffnessNPerMm:2000});
    assert.ok(assigned.ok);
    const gapHost = assigned.doc.nodes.find(n=>n.meta?.isoSupport?.unconfirmedGaps?.length);
    assert.ok(gapHost, 'Unknown clearance sides remain unset until specified');
    const partial = runIsoSolver(assigned.doc,'AUTO');
    assert.equal(partial.ok,false);
    assert.ok(partial.warnings.some(w=>/Support gap.*unresolved/.test(w)));
    const support = gapHost.meta.isoSupport;
    const guideGap = support.unconfirmedGaps.find(g=>g.role==='guide');
    assert.equal(guideGap.mm,3);
    const clearances = support.clearances.map(row=>row.role==='guide' ? {...row,neg:3,pos:3} : row);
    const resolved = applyNodeSupport(assigned.doc,gapHost.id,{...support,clearances,unconfirmedGaps:[]});
    assert.ok(resolved.ok);
    return resolved.doc;
  };
  const solved = projectIsoSolveResult(runIsoSolver(withTestRestraints(wtDoc), 'AUTO'));
  assert.equal(solved.ok, true);
  assert.ok(solved.maxDispMm > 0 && solved.maxStressMPa > 0);
  const rt = fromIsoUxmlXml(toIsoUxmlXml(wtDoc));
  assert.equal(rt.nodes.length, wtDoc.nodes.length);
  assert.equal(rt.segments.length, wtDoc.segments.length);
  assert.equal(rt.segments.filter((s) => s.type === 'ELBOW' && s.meta?.arc).length, 4);

  const paXml = toIsoUxmlXml(wtDoc, { format: 'piping-adapter/v1' });
  assert.match(paXml, /piping-adapter\/v1/);
  assert.match(paXml, /SUPPORT_ASSOCIATION/);
  assertUniversalInvariants(fromUxmlXml(paXml));
  const wtRt = fromIsoUxmlXml(paXml);
  const wtA = solved;
  const wtB = projectIsoSolveResult(runIsoSolver(withTestRestraints(wtRt), 'AUTO'));
  assert.ok(Math.abs(wtA.maxDispMm - wtB.maxDispMm) < 1e-4);
  assert.ok(Math.abs(wtA.maxStressMPa - wtB.maxStressMPa) < 1e-4);
});

test('GATE: Pipe Rack importer -> WT01 piping-adapter UXML export/round-trip + negative fixtures', () => {
  const l1 = buildIsoDocFromRackProject(RACK_PRESETS.default, 'L1');
  assert.ok(l1.segments.filter((s) => s.type === 'ELBOW' && s.meta?.arc).length === 4);
  assert.equal(l1.segments[0].meta.sourceRackLineId, 'L1');
  assert.equal(l1.segments[0].meta.tOperate, 150);

  const l3 = buildIsoDocFromRackProject(RACK_PRESETS.mixed3TierSupported, 'L3');
  assert.ok(l3.segments.filter((s) => s.type === 'ELBOW' && s.meta?.arc).length === 6);
  const all = buildIsoDocFromRackProject(RACK_PRESETS.mixed3TierSupported, '__ALL__');
  assert.ok(all.segments.length > l3.segments.length);

  const physDoc = buildIsoDocFromRackProject({
    globalSettings: { anchorDistanceFt: 40 },
    structuralSettings: {},
    lines: [{
      id: 'LP', sizeNps: 8, schedule: '40', material: 'Carbon Steel', tOperate: 280,
      physicalRoute: {
        lengthUnit: 'mm',
        nodes: [{ id: 'A', x: 0, y: 0, z: 4000, type: 'anchor' }, { id: 'B', x: 4000, y: 0, z: 4000 }, { id: 'C', x: 4000, y: 2000, z: 4000, type: 'anchor' }],
        segments: [{ startNodeId: 'A', endNodeId: 'B' }, { startNodeId: 'B', endNodeId: 'C' }],
      },
    }],
  }, 'LP');
  assert.equal(physDoc.segments[0].meta.tInstall,undefined,'An unset rack installation temperature uses the project default at solve time');
  assert.equal(physDoc.segments.length, 2);

  for (const doc of [l1, l3]) {
    const xml = toIsoUxmlXml(doc, { format: 'piping-adapter/v1' });
    assert.match(xml, /piping-adapter\/v1/);
    assertUniversalInvariants(fromUxmlXml(xml));
    const back = fromIsoUxmlXml(xml);
    const a = projectIsoSolveResult(runIsoSolver(doc, 'AUTO'));
    const b = projectIsoSolveResult(runIsoSolver(back, 'AUTO'));
    assert.ok(a.ok && b.ok);
    assert.ok(Math.abs(a.maxDispMm - b.maxDispMm) < 1e-4);
    assert.ok(Math.abs(a.maxStressMPa - b.maxStressMPa) < 1e-4);
  }

  assert.throws(() => buildIsoDocFromRackProject({ lines: [] }, 'L1'), /no Pipe Rack lines/i);
  assert.throws(() => buildIsoDocFromRackProject(RACK_PRESETS.default, 'NOPE'), /Unknown Pipe Rack line/i);
  assert.throws(() => buildIsoDocFromRackProject({ globalSettings: { anchorDistanceFt: 50 }, lines: [{ id: 'B1', sizeNps: 0 }] }, 'B1'), /invalid NPS/i);
  assert.throws(() => buildIsoDocFromRackProject({ globalSettings: { bays: [{ id: 'B1', spanFt: -10 }] }, lines: [{ id: 'L1', sizeNps: 8 }] }, 'L1'), /bay span/i);
  assert.throws(() => toIsoUxmlXml({ nodes: [], segments: [] }, { format: 'piping-adapter/v1' }), /Valid 3D Iso document/i);
});

test('GATE: all Formula Trace frames carry Preview-only 70% grey watermark and user-select:none lock', () => {
  for (const file of ['pipetools/js/pipeSpan/workstationLayout.js', 'pipetools/js/bundle/bundleEngineBridge.js', 'pipetools/js/pipeSpan/report.js']) {
    const src = fs.readFileSync(file, 'utf8');
    assert.match(src, /data-formula-trace-frame/, `${file} must wrap formula trace`);
    assert.match(src, /Preview only/, `${file} must render Preview only watermark`);
  }
  for (const css of ['pipetools/pipeSpanWorkstation.css', 'pipetools/bundleWorkbench.css', 'pipetools/js/pipeSpan/report.js']) {
    const src = fs.readFileSync(css, 'utf8');
    assert.match(src, /user-select:\s*none/, `${css} must disable text selection in formula trace`);
    assert.match(src, /opacity:\s*0\.7/, `${css} watermark must be 70% opaque`);
    assert.match(src, /#9ca3af/i, `${css} watermark must be grey`);
  }
});
