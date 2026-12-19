/** Isolated multi-solver runner for 3D Iso Draw (zero link to main workspace solvers). */

import { createIso3dEngine } from './solvers/isoSolverRegistry.js';
import { compileIsoToGeometry, evaluateIsoReadiness } from './isoSolverReadiness.js';
import { runIsoCaseSuite } from './isoCaseSolver.js';

export { compileIsoToGeometry, evaluateIsoReadiness };

function pickSegMeta(segments, key) {
  for (const s of segments) {
    const v = s?.meta?.[key];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}

function runSingleIsoEngine(engine, sid, geometry, baseSettings, solverConfig, allow, pipe0, componentRows) {
  if (sid === 'spatial-frame-3d' || sid === 'modal-frame-3d' || sid === 'response-spectrum-3d') {
    const s = sid === 'modal-frame-3d' ? { ...baseSettings, modalAnalysis: true }
      : sid === 'response-spectrum-3d' ? { ...baseSettings, modalAnalysis: true, responseSpectrum: solverConfig.responseSpectrum }
      : baseSettings;
    return engine.runSolver(sid, { geometry, settings: s }, { assets: { componentRows } });
  }
  if (sid === 'piping-load-cases' || sid === 'physical-flexibility-cases') {
    const cases = [
      { id: 'OPE', category: 'OPERATING', ...(allow != null ? { allowableMPa: allow } : {}) },
      { id: 'SUS', category: 'SUSTAINED', ...(allow != null ? { allowableMPa: allow } : {}) },
    ];
    const ranges = [{ id: 'EXP', from: 'SUS', to: 'OPE', ...(allow != null ? { allowableMPa: allow * 1.5 } : {}) }];
    return engine.runSolver(sid, { geometry, baseSettings, cases, ranges }, { assets: { componentRows } });
  }
  if (sid === 'contact-history') {
    const steps = [{ id: 'SUS', caseThermalFactor: 0, caseMechanicalFactor: 1 }, { id: 'OPE', caseThermalFactor: 1, caseMechanicalFactor: 1 }];
    return engine.runSolver(sid, { geometry, baseSettings, steps }, { assets: { componentRows } });
  }
  if (sid === 'gc3d-cantilever' || sid === 'branch-screening') {
    const saPsi = solverConfig.Sa_psi ?? (allow != null ? allow / 0.006894757293168361 : undefined);
    return engine.runSolver(sid, {
      geometry,
      params: {
        material: pipe0?.material,
        tOperate: pickSegMeta(geometry.segments, 'tOperate'),
        tInstall: pickSegMeta(geometry.segments, 'tInstall'),
        ...(saPsi != null ? { Sa_psi: saPsi } : {}),
        restraintPolicy: 'ASSUME_ENDPOINT_ANCHORS',
      },
      settings: baseSettings,
    }, { assets: { componentRows } });
  }
  if (sid === 'straight-pipe-pressure-design') {
    const runWallCheck = (s) => engine.runSolver(sid, {
      pressureMPa: solverConfig.pressureMPa ?? s?.meta?.internalMPa,
      odMm: s?.diameter,
      nominalWallMm: s?.thickness,
      allowableMPa: solverConfig.allowableMPa ?? s?.meta?.allowableMPa,
      qualityFactor: solverConfig.qualityFactor ?? s?.meta?.qualityFactor,
      weldStrengthFactor: solverConfig.weldStrengthFactor ?? s?.meta?.weldStrengthFactor,
      coefficientY: solverConfig.coefficientY ?? s?.meta?.coefficientY,
      corrosionMm: solverConfig.corrosionMm ?? s?.meta?.corrosionMm,
      millTolerancePct: solverConfig.millTolerancePct ?? s?.meta?.millTolerance,
      ...(solverConfig.source ?? s?.meta?.source ? { source: solverConfig.source ?? s?.meta?.source } : {}),
    }, { assets: { componentRows } });
    const pipes = geometry.segments.filter((s) => s.type === 'PIPE');
    const checks = (pipes.length ? pipes : [pipe0]).filter(Boolean).map((s) => ({ id: s.id, out: runWallCheck(s) }));
    const worst = checks.reduce((a, b) => ((b.out.results?.utilization ?? -1) > (a.out.results?.utilization ?? -1) ? b : a), checks[0]);
    const missMsg = worst.out.results?.missing?.length ? [`Missing wall-check fields: ${worst.out.results.missing.join(', ')} (set in Process sheet).`] : [];
    return { ...worst.out, warnings: [...(worst.out.warnings ?? []), ...missMsg], results: { ...worst.out.results, segmentId: worst.id, checkedCount: checks.length } };
  }
  if (sid === 'piping-stress-project') {
    const cases = [{ id: 'SUS', kind: 'SUSTAINED' }, { id: 'OPE', kind: 'OPERATING' }];
    const combinations = [
      { id: 'C_SUS', category: 'SUSTAINED', caseId: 'SUS' },
      { id: 'C_EXP', category: 'DISPLACEMENT', caseId: 'OPE', referenceCaseId: 'SUS' },
    ];
    const qf = solverConfig.qualityFactor ?? pickSegMeta(geometry.segments, 'qualityFactor');
    const wf = solverConfig.weldStrengthFactor ?? pickSegMeta(geometry.segments, 'weldStrengthFactor');
    const yf = solverConfig.coefficientY ?? pickSegMeta(geometry.segments, 'coefficientY');
    const stressBasis = {
      source: pickSegMeta(geometry.segments, 'source') ?? 'User Allowable Input',
      codeEdition: pickSegMeta(geometry.segments, 'codeEdition') ?? 'ASME B31.3 Screen',
      ...(allow != null ? { hotAllowableMPa: allow, coldAllowableMPa: allow, displacementAllowableMPa: allow * 1.5, stressRangeFactor: 1 } : {}),
      ...(qf != null ? { weldEfficiency: qf } : {}),
      ...(wf != null ? { weldReduction: wf } : {}),
      ...(yf != null ? { y: yf } : {}),
      corrosionMm: baseSettings.corrosionMm ?? 0,
      millTolerancePct: baseSettings.millTolerance ?? 0,
    };
    return engine.runSolver(sid, { geometry, project: { frameSettings: baseSettings, cases, combinations, stressBasis } }, { assets: { componentRows } });
  }
  return engine.runSolver(sid, { geometry, settings: baseSettings }, { assets: { componentRows } });
}

/** Run isolated 3D solver inside worker or tests without touching src/engine/. */
export function runIsoSolver(doc, mode = 'AUTO', solverConfig = {}, { componentRows = [] } = {}) {
  const readiness = evaluateIsoReadiness(doc, mode, solverConfig);
  if (!readiness.ready) {
    return {
      ok: false,
      solverId: readiness.resolvedSolverId,
      status: 'MISSING_DATA',
      warnings: readiness.blockers,
      readiness,
      results: null,
    };
  }

  const engine = createIso3dEngine();
  const { resolvedSolverId: sid, geometry, baseSettings, checklist } = readiness;
  const metaAllow = Number(pickSegMeta(geometry.segments, 'allowableMPa'));
  const allow = Number(solverConfig.allowableMPa) > 0 ? Number(solverConfig.allowableMPa)
    : Number.isFinite(metaAllow) && metaAllow > 0 ? metaAllow : undefined;
  const pipe0 = geometry.segments.find((s) => s.type === 'PIPE') ?? geometry.segments[0];

  const out = mode==='ISO_CASES' ? runIsoCaseSuite(engine,doc,geometry,baseSettings,componentRows)
    : runSingleIsoEngine(engine, sid, geometry, baseSettings, solverConfig, allow, pipe0, componentRows);
  const companionChecks = {};
  if (mode === 'AUTO') {
    if (sid !== 'straight-pipe-pressure-design' && (checklist.pressureOk || Number(solverConfig.pressureMPa) > 0)) {
      companionChecks.pressure = runSingleIsoEngine(engine, 'straight-pipe-pressure-design', geometry, baseSettings, solverConfig, allow, pipe0, componentRows);
    }
    if (!['modal-frame-3d', 'response-spectrum-3d', 'gc3d-cantilever', 'branch-screening'].includes(sid) && checklist.supportsOk && checklist.massOk) {
      companionChecks.modal = runSingleIsoEngine(engine, 'modal-frame-3d', geometry, baseSettings, solverConfig, allow, pipe0, componentRows);
    }
  }

  return {
    ok: true,
    solverId: sid,
    allowableMPa: allow ?? null,
    status: out.status,
    warnings: [...readiness.warnings, ...(out.warnings ?? [])],
    readiness,
    raw: out,
    ...(Object.keys(companionChecks).length ? { companionChecks } : {}),
  };
}
