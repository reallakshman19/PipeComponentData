import { NMM_PER_INLBF, N_PER_LBF, PSI_TO_MPA, UNIT_CONTRACTS } from '../units.js';
import { resolveFlangePressureBasis } from '../props/catalogBridge.js';
import { solveSpatialFrameKernel } from '../frame/solveSpatialFrame.js';
import { combineWrenches, fromFrameReaction, fromFrameMemberEnd, toNozzleLoads } from './wrench3d.js';
import { flangeScreen, mistShell, vendorInteraction } from './nozzleEval.js';

export function solveEquipmentProjectKernel({ geometry, project = {}, assets = {}, solvedFrames = {} } = {}) {
  const frames = Object.assign(Object.create(null),solvedFrames);
  const connections = Object.create(null);
  const warnings = [];
  const baseSettings = { ...(project.frameSettings || {}) };

  for (const c of (project.frameCases || [])) {
    if (!c?.id || Object.hasOwn(frames, c.id)) {
      warnings.push('Duplicate or missing frame case ID.');
      continue;
    }
    try{frames[c.id]=solveSpatialFrameKernel(geometry,{...baseSettings,...c.settings});}catch(e){frames[c.id]={status:'UNDEFINED',warnings:[e.message]};warnings.push(c.id+': '+e.message);}
  }

  for (const conn of (project.connections || [])) {
    if (!conn?.id || Object.hasOwn(connections, conn.id)) {
      warnings.push('Duplicate or missing equipment connection ID.');
      continue;
    }
    const records = Object.create(null);
    connections[conn.id] = { id: conn.id, nodeId: conn.nodeId,memberId:conn.memberId??null,memberEnd:conn.memberEnd??null,records };
    for (const combo of (conn.combinations || [])) {
      try {
        if (!combo?.id || Object.hasOwn(records, combo.id)) throw new Error('Duplicate or missing combination ID.');
        const point = conn.pointMm;
        const terms = (combo.terms || []).map((t) => ({
          factor: t.factor ?? 1,
          wrench:t.frameCase?(conn.memberId?fromFrameMemberEnd(frames[t.frameCase],geometry,conn.memberId,conn.memberEnd):fromFrameReaction(frames[t.frameCase],geometry,conn.nodeId)):t.wrench,
        }));
        const referenced=(combo.terms??[]).filter(t=>t.frameCase);
        const nonlinear=referenced.some(t=>frames[t.frameCase]?.results?.contactHistory);
        if(nonlinear&&(referenced.length>1||referenced.some(t=>(t.factor??1)!==1))&&combo.purpose!=='SIGNED_RANGE')throw Error('Nonlinear operating loads must come from a solved combined case, not reaction superposition. Use SIGNED_RANGE only for differences.');
        const wrench = combineWrenches(terms, point);
        const local = toNozzleLoads(wrench, point, conn.orientation);
        const vendor = vendorInteraction(local, combo.allowables??conn.allowables, combo.interactionMethod ?? conn.interactionMethod ?? 'max');
        const imp = { F_r: local.F_r / N_PER_LBF, M_l: local.M_l / NMM_PER_INLBF, M_c: local.M_c / NMM_PER_INLBF };
        const sh = conn.shell;
        const mist = sh ? mistShell({
          R: sh.radiusMm / 25.4, T: sh.wallMm / 25.4, r: sh.nozzleRadiusMm / 25.4,
          f: sh.designStressMPa / PSI_TO_MPA, ...imp, coefficients: sh.coefficients,
        }) : null;
        const fs = conn.flange;
        const basis = fs ? resolveFlangePressureBasis({ ...fs, ...combo.flange }, assets) : null;
        const flange = fs ? flangeScreen({
          ...imp,
          G: basis.gasketGIn,
          P_R: basis.ratingPsi,
          P_D: (combo.flange?.designPressureMPa ?? fs.designPressureMPa ?? 0) / PSI_TO_MPA,
          F_M: combo.flange?.F_M ?? fs.F_M ?? 1,
          axialCoefficient: fs.axialCoefficient ?? 4,
          momentCoefficient: fs.momentCoefficient ?? 16,
        }) : null;
        const checks = {
          vendor: { status: vendor.status, missing: vendor.missing },
          shell: { status: mist?.status ?? 'NOT_APPLICABLE' },
          flange: { status: flange?.legacyStatus ?? 'NOT_APPLICABLE', ratingSource: basis?.ratingSource, gasketSource: basis?.gasketSource },
          equivalentPressure: { status: flange?.equivalentPressureStatus ?? 'NOT_APPLICABLE' },
        };
        const incomplete = Object.entries(checks)
          .filter(([, ck]) => ['UNDEFINED', 'PARTIAL'].includes(ck.status) || (ck.missing?.length ?? 0) > 0)
          .map(([k]) => k);
        if(project.requireAllowableSource&&!String(combo.allowableSource??conn.allowableSource??'').trim())incomplete.push('vendorAllowableSource');
        const anyExceed = vendor.status === 'EXCEEDS' || mist?.status === 'EXCEEDS' || flange?.legacyStatus === 'EXCEEDS' || flange?.equivalentPressureStatus === 'EXCEEDS';
        records[combo.id] = {
          id: combo.id,loadBasis:'STRUCTURAL_WRENCH_ONLY; PRESSURE MEMBRANE TRACTION NOT ADDED',allowableSource:combo.allowableSource??conn.allowableSource??null,combinationPurpose:combo.purpose??'PHYSICAL_LOAD',
          status: anyExceed ? 'FAILED' : incomplete.length ? 'PARTIAL' : 'CALCULATED',
          checks, incomplete, wrench, local, vendor, mist, flange, flangeBasis: basis,
        };
      } catch (err) {
        if (combo?.id && !Object.hasOwn(records, combo.id)) {
          records[combo.id] = { id: combo.id, status: 'UNDEFINED', diagnostic: err.message };
        }
        warnings.push(`${conn.id}/${combo?.id ?? '?'}: ${err.message}`);
      }
    }
  }

  const all = Object.values(connections).flatMap((c) => Object.values(c.records));
  const status = !all.length ? 'UNDEFINED'
    : all.some((r) => r.status === 'FAILED') ? 'FAILED'
      : all.every((r) => r.status === 'CALCULATED') ? 'CALCULATED'
        : all.some((r) => r.status === 'CALCULATED' || r.status === 'PARTIAL') ? 'PARTIAL' : 'UNDEFINED';

  return {
    methodId: 'EQUIPMENT_LOAD_SCREENING',
    engineeringLevel: 'SCREENING',
    unitSystem: UNIT_CONTRACTS.METRIC_FRAME,
    status,
    formulaIds: ['WRENCH_TRANSFER_3D', 'NOZZLE_BASIS_ROTATION', 'MIST_SHELL_SHAKEDOWN', 'KOVES_EQUIVALENT_PRESSURE'],
    warnings,
    results: { frames, connections },
  };
}
