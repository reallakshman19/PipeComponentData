/** Pre-flight solver readiness & geometry compiler for 3D Iso Draw (isolated solvers). */
import { classifyGeometryApplicability } from './solvers/validation/qualificationRouter.js';
import { checkSpatialModelPrereqs, checkEffectiveWall } from './solvers/validation/preSolveChecks.js';
import { validateIsoTopology } from './isoTopology.js';
import { isoVerticalSupport } from './isoVerticalSupport.js';
import { isoSupportIssues } from './isoSupportIssues.js';
import { isoSupportStability } from './isoSupportStability.js';
import { ISO_PROCESS_DEFAULTS } from './isoProcessDefaults.js';
import { isoContactEngineSettings, isoModelContacts, validateIsoContactControls } from './isoContactControls.js';
import { applyIsoMemberFrameSettings, validateIsoFrameSettings } from './isoFrameSettings.js';
import { describeIsoOutletAttachment } from './isoOutletFitting.js';
import { isoFittingRows } from './isoFittingRows.js';
import { resolveIsoSourceRigids } from './isoSourceRigid.js';
import { mergeIsoMaterialRegistry } from './isoMaterialLibrary.js';
import { applyIsoUndefinedSupportGapDefault } from './isoSupportGapDefaults.js';
function geometryNodeMeta(node,doc,config) {
  const {isoCornerDecision,sourceBranchCatalog,assumedZeroSupportGaps,...physical}=node.meta??{};
  const meta = structuredClone(physical);
  if (meta.branchFitting?.massKg!=null && describeIsoOutletAttachment(doc,node)) {
    meta.massKg=(meta.massKg??0)+meta.branchFitting.massKg;
  }
  if (isoVerticalSupport(meta.isoSupport?.preset)?.liftOff) {
    // Older saved sketches used a down-facing solver normal for a rest.
    for (const c of meta.contacts ?? []) if (c.id === `${node.id}:rest` && c.axis === 'z') c.sign = 1;
  }
  return config.assumeUndefinedSupportGaps === true ? applyIsoUndefinedSupportGapDefault(node.id,meta) : meta;
}
/** Compile state.iso3d sketch into canonical unit='mm' geometry & baseSettings cleanly. */
export function compileIsoToGeometry(doc, solverConfig = {}) {
  const nodes = (doc?.nodes ?? []).map((n) => ({
    id: n.id,
    x: n.x,
    y: n.y,
    z: n.z,
    ...(n.restraint && n.restraint !== 'FREE' ? { restraint: n.restraint } : {}),
    meta: geometryNodeMeta(n,doc,solverConfig),
  }));
  const segments = resolveIsoSourceRigids(doc).map((s) => {
    const m = structuredClone(s.meta ?? {});
    if (!Number.isFinite(m.tInstall)) {
      m.tInstall = Number.isFinite(solverConfig.tInstall) ? solverConfig.tInstall : ISO_PROCESS_DEFAULTS.tInstall;
      m.tInstallBasis = Number.isFinite(solverConfig.tInstall) ? 'SOLVER_INPUT' : 'PROJECT_DEFAULT';
    }
    const od = m.pipe?.od_mm ?? m.od_mm ?? s.diameter ?? null;
    const wt = m.pipe?.wall_mm ?? m.wall_mm ?? s.thickness ?? null;
    if (Number.isFinite(od) && Number.isFinite(wt)) m.pipe = { od_mm: od, wall_mm: wt };
    const mapped=solverConfig.bundledMaterialAssignments?.[s.id];
    if(mapped) { m.originalMaterial=s.material??null; m.bundledMaterialId=mapped; }
    else if(solverConfig.bundledMaterialIssues?.[s.id])m.bundledMaterialUnavailable=true;
    applyIsoMemberFrameSettings(m, solverConfig, s.type);
    return {
      id: s.id,
      startNodeId: s.startNodeId,
      endNodeId: s.endNodeId,
      type: s.type || 'PIPE',
      ...(Number.isFinite(od) ? { diameter: od } : {}),
      ...(Number.isFinite(wt) ? { thickness: wt } : {}),
      ...((mapped??s.material) ? { material: mapped??s.material } : {}),
      meta: m,
    };
  });
  const baseSettings = {...isoContactEngineSettings(solverConfig),isoMaterialMassScreening:true};
  const contacts = isoModelContacts(nodes,baseSettings);
  if (solverConfig.structuralWallBasis === 'NOMINAL') baseSettings.structuralWallBasis = 'NOMINAL';
  const registry=mergeIsoMaterialRegistry(doc?.caseInputs?.registry,solverConfig.bundledMaterialRegistry);
  if(registry)baseSettings.engineeringData=registry;
  for (const k of ['tOperate', 'tInstall', 'densityKgM3', 'fluidDensityKgM3', 'insulationMm', 'insulationDensityKgM3', 'corrosionMm', 'millTolerance', 'allowableMPa']) {
    if (Number.isFinite(solverConfig[k])) baseSettings[k] = solverConfig[k];
  }
  if (contacts.length) baseSettings.contacts = contacts;
  if (solverConfig.accelerationMmS2) baseSettings.accelerationMmS2 = solverConfig.accelerationMmS2;

  return { geometry: { unit: 'mm', nodes, segments }, baseSettings };
}

/** Check pre-flight readiness for every solver in the isolated mobile suite. */
export function evaluateIsoReadiness(doc, requestedMode = 'AUTO', solverConfig = {}) {
  const { geometry, baseSettings } = compileIsoToGeometry(doc, solverConfig);
  const topo = classifyGeometryApplicability(geometry);
  const geomDiags = checkSpatialModelPrereqs(geometry, baseSettings);

  const missingSpecs = geometry.segments
    .filter((s) => s.meta?.rigid !== true && checkEffectiveWall({
      odMm: s.meta?.pipe?.od_mm ?? s.diameter,
      wallMm: s.meta?.pipe?.wall_mm ?? s.thickness,
      corrosionMm: s.meta?.corrosionMm ?? 0,
      millTolerancePct: s.meta?.millTolerance ?? 0,
      entityId: s.id,
    }).length > 0)
    .map((s) => s.id);

  const missingThermal = geometry.segments.filter(s => !s.meta?.rigid && !['VALVE','FLANGE','RIGID','OLET'].includes(s.type) &&
    (!Number.isFinite(s.meta?.tOperate ?? baseSettings.tOperate) || !Number.isFinite(s.meta?.tInstall ?? baseSettings.tInstall)))
    .map(s => s.id);
  const hasPressure = geometry.segments.some((s) => Number(s.meta?.internalMPa) > 0);
  const hasAllowable = geometry.segments.some((s) => Number(s.meta?.allowableMPa) > 0) || Number(solverConfig.allowableMPa) > 0;
  const hasMass = geometry.segments.some((s) => (s.diameter > 0 && s.thickness > 0) || Number(s.meta?.densityKgM3) > 0);

  const hasEquipmentLoads = geometry.nodes.some((n) => Array.isArray(n.meta?.equipmentLoads) && n.meta.equipmentLoads.length > 0)
    || Boolean(solverConfig.equipmentLoads?.length);
  const unrestrainedOnly = geomDiags.some((d) => d.code === 'UNRESTRAINED_MECHANISM');

  let resolvedSolverId = requestedMode === 'ISO_CASES' ? 'piping-load-cases' : requestedMode;
  if (requestedMode === 'AUTO') {
    if (unrestrainedOnly && missingSpecs.length === 0) {
      resolvedSolverId = topo.hasBranches ? 'branch-screening' : 'gc3d-cantilever';
    } else {
      resolvedSolverId = 'piping-load-cases';
    }
  } else if (requestedMode === 'gc3d-cantilever' && topo.hasBranches) {
    resolvedSolverId = 'branch-screening';
  }

  const modeAvailability = {
    AUTO: { enabled: true, tag: null },
    'piping-load-cases': { enabled: true, tag: unrestrainedOnly ? 'Needs Support' : null },
    'spatial-frame-3d': { enabled: true, tag: unrestrainedOnly ? 'Needs Support' : null },
    'gc3d-cantilever': { enabled: true, tag: topo.hasBranches ? 'Branch Route' : null },
    'physical-flexibility-cases': { enabled: true, tag: unrestrainedOnly ? 'Needs Support' : null },
    'contact-history': { enabled: true, tag: unrestrainedOnly ? 'Needs Support' : null },
    'modal-frame-3d': { enabled: true, tag: !hasMass ? 'Needs OD/Wall' : unrestrainedOnly ? 'Needs Support' : null },
    'straight-pipe-pressure-design': { enabled: true, tag: !hasPressure && !(solverConfig.pressureMPa > 0) ? 'Needs Pressure' : null },
    'piping-stress-project': { enabled: true, tag: unrestrainedOnly ? 'Needs Support' : null },
    'response-spectrum-3d': solverConfig.responseSpectrum?.points?.length >= 2
      ? { enabled: true, tag: null }
      : { enabled: false, tag: 'Needs >=2 [T, Sa] Pts' },
    'equipment-loads': hasEquipmentLoads
      ? { enabled: true, tag: null }
      : { enabled: false, tag: 'Needs Nozzle Loads' },
    'simplified-2d': topo.isPlanar && !topo.hasBranches && topo.cycleCount === 0
      ? { enabled: true, tag: null }
      : { enabled: false, tag: topo.hasBranches ? 'No Branches' : '2D Planar Only' },
  };

  const badReducers = geometry.segments
    .filter((s) => s.type === 'REDUCER' && !(s.meta?.outletOdMm > 0 && (s.meta?.outletWallMm > 0 || s.thickness > 0)))
    .map((s) => s.id);
  const blockers = [...validateIsoContactControls(solverConfig), ...validateIsoFrameSettings(solverConfig)];
  if (!geometry.segments.length) blockers.push('Draw at least one pipe segment.');
  if (missingSpecs.length) blockers.push(`Missing OD/Wall on: ${missingSpecs.join(', ')} (tap element -> PipeSpec DB).`);
  if (badReducers.length) blockers.push(`Reducer outlet size missing on: ${badReducers.join(', ')} (tap element -> Spec to pick Reducer).`);
  const needsSupport = !['gc3d-cantilever', 'branch-screening', 'straight-pipe-pressure-design'].includes(resolvedSolverId);
  const checkSourceSupports = needsSupport || requestedMode === 'AUTO';
  const issues = isoSupportIssues(geometry.nodes, doc.importWarnings ?? [], checkSourceSupports);
  blockers.push(...issues.blockers);
  if (checkSourceSupports) blockers.push(...(doc.exchangeRestraintIssues ?? []));
  for (const d of geomDiags) {
    if (d.code !== 'EMPTY_FRAME_MODEL' && (needsSupport || d.code !== 'UNRESTRAINED_MECHANISM')) blockers.push(d.message);
  }
  const supportProblems = (requestedMode === 'AUTO' || requestedMode === 'contact-history') && needsSupport && !unrestrainedOnly
    ? isoSupportStability(geometry, baseSettings) : [];
  blockers.push(...supportProblems);
  if (resolvedSolverId === 'modal-frame-3d' && !hasMass) blockers.push('Modal analysis requires non-zero pipe/fluid mass.');
  if (resolvedSolverId === 'response-spectrum-3d' && !(solverConfig.responseSpectrum?.points?.length >= 2)) {
    blockers.push('Response spectrum requires at least 2 [T, Sa] spectrum points.');
  }

  const audit=validateIsoTopology(doc);
  const warnings = [...Object.values(solverConfig.bundledMaterialIssues??{}), ...(doc?.importWarnings ?? []).filter(message=>!issues.resolved.has(message)), ...issues.notices,
    ...(baseSettings.structuralWallBasis === 'NOMINAL' ? ['Nominal wall used for frame stiffness, frame stress and pressure strain. Code wall checks retain the specified allowances.'] : []),
    ...geometry.segments.filter(s=>s.meta?.sourceRigidReview).map(s=>`${s.id}: ${s.meta.sourceRigidReview}`),
    ...audit.issues.filter(issue=>issue.code==='MISSING_ELBOW').map(issue=>issue.message),
    ...audit.keptCorners.map(({nodeId,note})=>`${nodeId}: Corner kept as drawn. Local fitting stress is unassessed.${note?' '+note:''}`)];
  if (doc.branchReviews?.length) warnings.push(...isoFittingRows(doc).filter(row=>row.branchReview?.skipped)
    .map(row=>`${row.id}: Branch fitting review skipped. Local fitting stress is unassessed.`));
  const assumedAllowable = geometry.segments.filter(s=>s.meta.allowableBasis==='preliminary' && s.meta.allowableMPa > 0);
  if (assumedAllowable.length) {
    const values = [...new Set(assumedAllowable.map(s=>s.meta.allowableMPa))];
    warnings.push(`Preliminary allowable stress (${values.join(', ')} MPa) on ${assumedAllowable.length} member(s). Verify the allowable before using any calculated ratio.`);
  }
  if (missingThermal.length) warnings.push(`Operating or installation temperature missing on ${missingThermal.join(', ')}. Operating case results require both temperatures.`);
  if (hasPressure && !hasAllowable && requestedMode!=='ISO_CASES') warnings.push('Enter a sourced pressure design allowable to assess straight pipe walls.');
  const distinctTemps = new Set(geometry.segments.map((s) => s.meta?.tOperate).filter((v) => v != null));
  if (distinctTemps.size > 1) warnings.push(`Multiple operating temperatures across route (${[...distinctTemps].join(', ')}°).`);

  return {
    ready: blockers.length === 0,
    resolvedSolverId,
    topology: topo,
    modeAvailability,
    blockers,
    supportLinks:issues.links,
    warnings,
    checklist: {
      geometryOk: geometry.segments.length > 0,
      specsOk: geometry.segments.length > 0 && missingSpecs.length === 0,
      supportsOk: !unrestrainedOnly && !supportProblems.length,
      thermalOk: missingThermal.length === 0,
      pressureOk: hasPressure,
      allowableOk: requestedMode==='ISO_CASES'?geometry.segments.some(s=>s.meta?.hotAllowableMPa>0||s.meta?.coldAllowableMPa>0)||Boolean(baseSettings.engineeringData):hasAllowable,
      massOk: hasMass,
      contactsCount: baseSettings.contacts?.length ?? 0,
    },
    geometry,
    baseSettings,
  };
}
