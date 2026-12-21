/** Zero-link isolation gate, <200 line-limit gate, and fail-closed negative fixtures for 3D Iso Draw. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createEmptyIsoDoc, extricateRouteFromNode, splitSegmentAtFraction } from '../src/iso3d/isoRouteModel.js';
import { applyManualSectionToSegment, assignCatalogRowToSegment } from '../src/iso3d/isoCatalogBinding.js';
import { applyNodeSupport, applySegmentProcessProperties } from '../src/iso3d/isoProcessAndSupportModel.js';
import { evaluateIsoReadiness } from '../src/iso3d/isoSolverReadiness.js';
import { projectIsoSolveResult } from '../src/iso3d/isoResultProjection.js';
import { computeAutoDispScale, resolveEffectiveDispScale, sampleHermiteSegmentPoints } from '../src/iso3d/isoDeflectedShape.js';
import { computeNtsLegMm, computeNtsNodePositions } from '../src/iso3d/isoNtsLayout.js';
import { runIsoSolver } from '../src/iso3d/isoSolverCompiler.js';
import { ISO3D_UI_SOLVER_MODES } from '../pipetools/js/iso3d/isoUiModes.js';
import { createIso3dEngine } from '../src/iso3d/solvers/isoSolverRegistry.js';
import { parseTypedXYZ, extricateRouteToPoint } from '../src/iso3d/isoDraftingCoords.js';
import { moveIsoNodeRigid, resizeIsoSegment, previewOffsetReroute, commitOffsetReroute } from '../src/iso3d/isoGeometryActions.js';
import { validateIsoTopology, autoConnectIsoNodes, classifyTeeMainBranch } from '../src/iso3d/isoTopology.js';
import { fitIsoElbowAtNode, fitIsoTeeAtNode, fitIsoTerminalAtNode } from '../src/iso3d/isoFittingFitters.js';
import { isoInlineHardwareLabel, resolveSegmentOverlayInfo } from '../src/iso3d/isoOverlayModes.js';
import { isoNodeLabel } from '../pipetools/js/iso3d/isoLabelOptions.js';
import { isoSupportPresentation } from '../src/iso3d/isoSupportPresentation.js';

function walkJs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkJs(p));
    else if (p.endsWith('.js')) out.push(p.replace(/\\/g, '/'));
  }
  return out;
}

test('unfitted turns warn in Check, straight support stations and modeled elbows do not', () => {
  const first = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 1000, type: 'PIPE' });
  const corner = extricateRouteFromNode(first, { axis: '+Y', lengthMm: 1000, type: 'PIPE' });
  const issues = doc => validateIsoTopology(doc).issues.filter(i => i.code === 'MISSING_ELBOW');
  assert.deepEqual(issues(corner).map(i => i.nodeId), ['N2']);
  assert.match(evaluateIsoReadiness(corner).warnings.join('\n'), /Missing elbow at N2: 90°/);
  const straight = extricateRouteFromNode(first, { axis: '+X', lengthMm: 1000, type: 'PIPE' });
  assert.equal(issues(applyNodeSupport(straight, 'N2', { preset:'VERTICAL' }).doc).length, 0);
  const fitted = { ...corner, nodes: corner.nodes.map(n => n.id === 'N2' ? { ...n, meta: { fittingKind: 'ELBOW' } } : n) };
  assert.equal(issues(fitted).length, 0);
});

test('context overlays distinguish unset inputs from observed zero and unknown fitting weight', () => {
  const seg = { type:'VALVE', meta:{ tOperate:32, internalMPa:0, massKg:27.5, massKgPerM:15 } };
  assert.equal(resolveSegmentOverlayInfo(seg, {}, null, 'temp', null, {tempUnit:'C'}).readout, '0 °C');
  assert.equal(resolveSegmentOverlayInfo(seg, {}, null, 'pressure', null, {pressureUnit:'bar'}).readout, '0 bar');
  assert.equal(resolveSegmentOverlayInfo({...seg,meta:{internalMPa:''}}, {}, null, 'pressure').assigned, false);
  assert.equal(isoInlineHardwareLabel(seg,400), 'L 400 mm · 27.5 kg');
  assert.equal(isoInlineHardwareLabel({type:'FLANGE',meta:{weightKg:12.25}},82), 'L 82 mm · 12.25 kg');
  assert.equal(isoInlineHardwareLabel({...seg,meta:{massKgPerM:15}},400), 'L 400 mm · Weight unset');
  const nodes=[{restraint:'FREE'}, {restraint:'GUIDE_Y'}, {meta:{unresolvedSourceSpring:{id:'S-06'}}}];
  assert.deepEqual(nodes.map(node=>isoNodeLabel(node,isoSupportPresentation(node),new Set(['support']))), ['', 'Guide', 'Spring']);
});

test('GATE: zero imports between 3D Iso Draw and main workspace solvers / Three.js / DOM in core', () => {
  const coreFiles = walkJs('src/iso3d');
  const uiFiles = walkJs('pipetools/js/iso3d');
  assert.ok(coreFiles.length >= 130);
  assert.ok(uiFiles.length >= 10);

  const forbiddenSpecifiers = [
    /src\/engine/,
    /src\/validation/,
    /\bthree\b/i,
    /network3d\//,
    /pipeSpan\//,
    /sectionDesigner\//,
    /bundle\//,
    /workspaceExecution/,
  ];

  const checkImports = (file, txt, insideSolvers) => {
    const impRe = /(?:from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\))/g;
    let m;
    while ((m = impRe.exec(txt))) {
      const spec = m[1] || m[2];
      for (const re of forbiddenSpecifiers) {
        assert.doesNotMatch(spec, re, `Forbidden import in ${file}: ${spec}`);
      }
      if (insideSolvers && spec.startsWith('.')) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
        assert.ok(target.startsWith('src/iso3d/solvers/'), `Solver copy escapes sandbox: ${file} -> ${spec}`);
      }
      if (!insideSolvers && spec.startsWith('.')) {
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), spec));
        assert.ok(!target.startsWith('src/engine') && !target.startsWith('src/validation'), `Escapes to main engine: ${file} -> ${spec}`);
      }
    }
  };

  for (const f of coreFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    const lines = txt.split(/\r?\n/).length;
    assert.ok(lines < 200, `AGENTS.md Rule 3 violation: ${f} has ${lines} lines (>= 200)`);
    checkImports(f, txt, f.includes('/solvers/'));
    assert.doesNotMatch(txt, /\bwindow\.|\bdocument\.|\blocalStorage\b|\bzustand\b/, `Purity leak in ${f}`);
  }

  for (const f of uiFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    const lines = txt.split(/\r?\n/).length;
    assert.ok(lines < 200, `AGENTS.md Rule 3 violation: ${f} has ${lines} lines (>= 200)`);
    checkImports(f, txt, false);
  }

  const engine = createIso3dEngine();
  assert.equal(engine.registry.listSolvers().length, 13);
});

test('manual sections stop inheritance of catalogue provenance from another size', () => {
  const route = (doc, type) => extricateRouteFromNode(doc, { axis: '+X', lengthMm: 1000, type });
  const first = route(createEmptyIsoDoc(), 'PIPE');
  const row = { id: 'PIPE|NPS0+1/8|SCHSTD', componentType: 'PIPE', odMm: 10.3, wallMm: 1.73, schedule: 'STD' };
  const catalogued = assignCatalogRowToSegment(first, 'S1', row).doc;
  const manual = applyManualSectionToSegment(route(catalogued, 'PIPE'), 'S2', { odMm: 219.08, wallMm: 8.18, schedule: '40' }).doc;
  assert.equal(manual.activeDefaults.catalogRowId, null);
  assert.equal(manual.segments[0].meta.catalogRowId, row.id);
  const afterValve = route(route(manual, 'VALVE'), 'PIPE').segments.at(-1);
  assert.equal(afterValve.diameter, 219.08);
  assert.equal(afterValve.thickness, 8.18);
  assert.equal(afterValve.meta.catalogRowId, undefined);
});

test('GATE NEGATIVE FIXTURES: fail closed on invalid routing, mismatches, negative props, missing pressure args, unrestrained & 2D disqualification', () => {
  let doc = createEmptyIsoDoc();

  // 1. Zero / negative / NaN range length rejected
  assert.throws(() => extricateRouteFromNode(doc, { axis: '+X', lengthMm: 0 }), /Positive finite/);
  assert.throws(() => extricateRouteFromNode(doc, { axis: '+X', lengthMm: -500 }), /Positive finite/);
  assert.throws(() => extricateRouteFromNode(doc, { axis: '+X', lengthMm: NaN }), /Positive finite/);

  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 2000, type: 'PIPE' });

  // 2. Invalid mid-span split fraction rejected
  assert.throws(() => splitSegmentAtFraction(doc, 'S1', 0.0), /Split fraction/);
  assert.throws(() => splitSegmentAtFraction(doc, 'S1', 1.0), /Split fraction/);

  // 3. Cross-family catalog mismatch rejected cleanly
  const badValveOnPipe = assignCatalogRowToSegment(doc, 'S1', { id: 'V1', componentType: 'VALVE', nps: '8' });
  assert.equal(badValveOnPipe.ok, false);
  assert.match(badValveOnPipe.error, /Family mismatch/);

  // 4. Invalid wall thickness (>= OD/2) rejected cleanly
  const thickWall = applyManualSectionToSegment(doc, 'S1', { odMm: 100, wallMm: 50 });
  assert.equal(thickWall.ok, false);
  assert.match(thickWall.error, /OD > 2/);

  // 5. Negative pressure / fluid density / corrosion / invalid mill tolerance rejected
  doc = applyManualSectionToSegment(doc, 'S1', { odMm: 219.08, wallMm: 8.18 }).doc;
  assert.equal(applySegmentProcessProperties(doc, 'S1', { internalMPa: -0.5 }).ok, false);
  assert.equal(applySegmentProcessProperties(doc, 'S1', { fluidDensityKgM3: -10 }).ok, false);
  assert.equal(applySegmentProcessProperties(doc, 'S1', { corrosionMm: 10 }).ok, false); // exceeds wall 8.18!
  assert.equal(applySegmentProcessProperties(doc, 'S1', { millTolerance: 105 }).ok, false);

  // 6. Blank process fields must NOT coerce to 0
  const blankProc = applySegmentProcessProperties(doc, 'S1', { tOperate: '', internalMPa: '' });
  assert.equal(blankProc.ok, true);
  assert.equal(blankProc.doc.segments[0].meta.tOperate, undefined);
  assert.equal(blankProc.doc.segments[0].meta.internalMPa, undefined);

  // 7. Invalid Spring / Friction Shoe support rejected
  assert.equal(applyNodeSupport(doc, 'N1', { preset: 'SPRING', stiffnessNPerMm: 0 }).ok, false);
  assert.equal(applyNodeSupport(doc, 'N1', { preset: 'FRICTION_SHOE', frictionCoefficient: -0.2 }).ok, false);

  // 8. Unrestrained free mechanism fails closed for static FEA
  const unrestrained = runIsoSolver(doc, 'spatial-frame-3d');
  assert.equal(unrestrained.ok, false);
  assert.equal(unrestrained.status, 'MISSING_DATA');

  // 9. straight-pipe-pressure-design omitted required factor returns MISSING_DATA cleanly
  const anchored = applyNodeSupport(doc, 'N1', { preset: 'ANCHOR' }).doc;
  const pressMissing = runIsoSolver(anchored, 'straight-pipe-pressure-design', { pressureMPa: 1.5, allowableMPa: 137.9 });
  assert.equal(pressMissing.raw.status, 'MISSING_DATA');
  assert.ok(pressMissing.raw.results.missing.includes('qualityFactor'));

  // 10. Non-planar 3D iso disqualifies simplified-2d cleanly
  let loop3d = extricateRouteFromNode(anchored, { axis: '+Y', lengthMm: 1500, type: 'PIPE' });
  loop3d = extricateRouteFromNode(loop3d, { axis: '+Z', lengthMm: 1200, type: 'PIPE' });
  const twoD = runIsoSolver(loop3d, 'simplified-2d');
  assert.equal(twoD.raw.status, 'NOT_QUALIFIED');
});

test('GATE NEGATIVE FIXTURES (Tier 1 Adoption): fail closed on invalid XYZ, rigid/loop resize, parallel/oversized reroute, bad topology & short fitting C2E', () => {
  assert.equal(parseTypedXYZ('100, abc, 0'), null);
  let doc = createEmptyIsoDoc();
  doc = extricateRouteFromNode(doc, { axis: '+X', lengthMm: 3000, type: 'PIPE' });
  assert.throws(() => extricateRouteToPoint(doc, [3000, 0, 0]), /Zero-length/);

  // Parallel axis & excessive lead+tail & rigid valve reroute rejected
  assert.equal(previewOffsetReroute(doc, { segmentId: 'S1', axis: 'X', offsetMm: 500, leadMm: 400, tailMm: 400 }).ok, false);
  assert.equal(previewOffsetReroute(doc, { segmentId: 'S1', axis: 'Z', offsetMm: 500, leadMm: 1600, tailMm: 1600 }).ok, false);
  const withValve = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 300, type: 'VALVE' });
  assert.equal(resizeIsoSegment(withValve, 'S2', { lengthMm: 600 }).ok, false);
  assert.equal(previewOffsetReroute(withValve, { segmentId: 'S2', axis: 'Z', offsetMm: 400, leadMm: 50, tailMm: 50 }).ok, false);

  // Move non-finite & cyclic rigid loop resize rejected
  assert.equal(moveIsoNodeRigid(doc, 'N2', [NaN, 0, 0]).ok, false);
  let cyc = extricateRouteFromNode(doc, { axis: '+Y', lengthMm: 1000, type: 'PIPE' });
  cyc = extricateRouteFromNode(cyc, { axis: '+X', lengthMm: 0, connectToNodeId: 'N1', type: 'PIPE' });
  assert.equal(resizeIsoSegment(cyc, 'S1', { lengthMm: 4000 }).ok, false);

  // Topology invalid autoConnect & insufficient fitting tangent C2E rejected
  assert.equal(autoConnectIsoNodes(doc, -1).ok, false);
  assert.equal(classifyTeeMainBranch(doc, 'N1').ok, false);
  const shortCorner = extricateRouteFromNode(extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 100, type: 'PIPE' }), { axis: '+Y', lengthMm: 100, type: 'PIPE' });
  const bigElbow = { id: 'ELB', componentType: 'FITTING', subtype: 'ELBOW_90', dimensions: { centerToEndMm: { value: 200 }, odMm: { value: 219.08 }, wallMm: { value: 8.18 } } };
  assert.equal(fitIsoElbowAtNode(shortCorner, 'N2', bigElbow).ok, false);
  assert.equal(fitIsoTeeAtNode(shortCorner, 'N2', bigElbow).ok, false);
  assert.equal(fitIsoTerminalAtNode(shortCorner, 'N1', { ...bigElbow, dimensions: { ...bigElbow.dimensions, overCapMm: { value: 200 } } }).ok, false);
  assert.equal(commitOffsetReroute(doc, { ok: false, error: 'bad' }).ok, false);
  assert.equal(validateIsoTopology(doc).ok, true);

  // Fitting OD / NPS mismatch on sized 8" pipe must fail closed; invalid Ej / W must fail closed
  let pipe8 = extricateRouteFromNode(createEmptyIsoDoc(), { axis: '+X', lengthMm: 2000, type: 'PIPE' });
  pipe8 = extricateRouteFromNode(pipe8, { axis: '+Y', lengthMm: 2000, type: 'PIPE' });
  pipe8.segments.forEach((s) => { s.diameter = 219.08; s.thickness = 8.18; });
  const tinyElbow = { id: 'ELB_HALF', componentType: 'FITTING', subtype: 'ELBOW_90', nps: '0+1/2', dimensions: { centerToEndMm: { value: 38 }, odMm: { value: 21.3 }, wallMm: { value: 2.77 } } };
  const mismatch = fitIsoElbowAtNode(pipe8, 'N2', tinyElbow);
  assert.equal(mismatch.ok, false);
  assert.match(mismatch.error, /does not match connected pipe/);
  assert.equal(applySegmentProcessProperties(pipe8, 'S1', { qualityFactor: 1.5 }).ok, false);
  assert.equal(applySegmentProcessProperties(pipe8, 'S1', { weldStrengthFactor: 0 }).ok, false);

  // Solver ranking, inapplicable mode disabling & partial AUTO companion fail-closed checks
  assert.deepEqual(ISO3D_UI_SOLVER_MODES.map((m) => m.id), ['AUTO', 'ISO_CASES', 'spatial-frame-3d', 'gc3d-cantilever']);
  const ready2d = evaluateIsoReadiness(pipe8);
  assert.equal(ready2d.modeAvailability['simplified-2d'].enabled, true);
  let pipe3d = extricateRouteFromNode(pipe8, { axis: '+Z', lengthMm: 1500, type: 'PIPE' });
  pipe3d = assignCatalogRowToSegment(pipe3d, 'S3', { id: 'P8', componentType: 'PIPE', odMm: 219.08, wallMm: 8.18 }).doc;
  pipe3d = applySegmentProcessProperties(pipe3d, 'S1', { tOperate: 350, tInstall: 70, internalMPa: 1.5, allowableMPa: 137.9 }, { cascade: true }).doc;
  pipe3d = applyNodeSupport(pipe3d, 'N1', { preset: 'ANCHOR' }).doc;
  pipe3d = applyNodeSupport(pipe3d, 'N4', { preset: 'ANCHOR' }).doc;
  const ready3d = evaluateIsoReadiness(pipe3d);
  assert.equal(ready3d.modeAvailability['simplified-2d'].enabled, false);
  assert.equal(ready3d.modeAvailability['equipment-loads'].enabled, false);
  assert.equal(ready3d.modeAvailability['response-spectrum-3d'].enabled, false);
  const autoNoFactors = projectIsoSolveResult(runIsoSolver(pipe3d, 'AUTO'));
  assert.equal(autoNoFactors.ok, true);
  assert.equal(autoNoFactors.pressureDesign.status, 'MISSING_DATA');
  assert.ok(autoNoFactors.pressureDesign.missing.includes('qualityFactor'));

  // Negative fixtures for Hermite deflected shape & scale clamps (degenerate length, NaN rotations, 0 disp)
  const zeroLenPts = sampleHermiteSegmentPoints([100, 0, 0], [100, 0, 0], [NaN, 5, 0], [0, 0, 0], [NaN, NaN, NaN], [0, 0, 0], 10, 8);
  assert.equal(zeroLenPts.length, 1);
  assert.ok(zeroLenPts[0].every(Number.isFinite));
  assert.equal(computeAutoDispScale(0, 0.1), 1);
  assert.equal(computeAutoDispScale(NaN, 0.1), 1);
  assert.equal(resolveEffectiveDispScale({ dispScaleMode: 'auto', dispPhase: -2 }, 15, 0.08).effScale, 0);

  // Negative fixtures for NTS layout & mid-span split boundary
  assert.deepEqual(computeNtsNodePositions({ nodes: [], segments: [] }), []);
  assert.equal(computeNtsLegMm(0), 0);
  assert.equal(computeNtsLegMm(-500), 0);
  const cycZero = computeNtsNodePositions({ nodes: [{ id: 'A', x: 0, y: 0, z: 0 }, { id: 'B', x: 0, y: 0, z: 0 }], segments: [{ id: 'S1', startNodeId: 'A', endNodeId: 'B' }] });
  assert.ok(cycZero.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.z)));
  assert.throws(() => splitSegmentAtFraction(pipe3d, 'S1', 1.2), /Split fraction/);
  const redMissing = runIsoSolver(extricateRouteFromNode(pipe3d, { axis: '+X', lengthMm: 400, type: 'REDUCER' }), 'spatial-frame-3d');
  assert.equal(redMissing.ok, false);
  assert.equal(redMissing.status, 'MISSING_DATA');
  assert.match(redMissing.warnings.join(' '), /Reducer outlet size missing/);
});
