import { resolveNodeContacts, solveContactSystem } from './contact3d.js';
import { expandFittingGeometry } from '../adapters/fittingGeometry.js';
import { GRAVITY_MM_S2, UNIT_CONTRACTS } from '../units.js';
import { addSparse, solveDenseScaled, solveSparseSystem, sparseMatrix, sparseMultiply } from './sparseLdl.js';
import { axesTransform3d, cross, dot, localConsistentLoads, localStiffness3d, matMul, matrix, mv, resolveSegmentMechanics, transpose, zeros } from './stiffness3d.js';
import { recoverMemberSections } from './memberRecovery.js';
import { resolvePressureThrusts } from './pressureThrust.js';

const DOF_KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
const restraintOf = n=>({...((n.restraint==='ANCHOR')?Object.fromEntries(DOF_KEYS.map(k=>[k,true])):{}),...n.meta?.sketcherSupport?.restraint});
function normalizeMomentKeys(nodeLoads = {}, caseLoads = {}) {
  const norm = (src) => {
    const out = { ...(src || {}) };
    for (const [m, r] of [['mx', 'rx'], ['my', 'ry'], ['mz', 'rz']]) {
      if (Object.hasOwn(out, m)) { out[r] = out[r] ?? out[m]; delete out[m]; }
    }
    return out;
  };
  return { ...norm(nodeLoads), ...norm(caseLoads) };
}

export function solveSpatialFrameKernel(geometry, settings = {}) {
  geometry=expandFittingGeometry(geometry,settings);
  const warnings = [...(geometry.diagnostics??[]).map(d=>d.message),'Small-displacement 3D Euler-Bernoulli frame; nominal stress, not a piping-code stress check.'];
  const nodes = geometry.nodes || [];
  const segments = geometry.segments || [];
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const thermalOnly=settings.loadCase==='THERMAL_ONLY';
  const g = thermalOnly?[0,0,0]:(settings.accelerationMmS2 ?? [0, 0, -GRAVITY_MM_S2]);
  const nd = 6 * nodes.length;
  const useSparse = settings.linearSolver === 'sparse' || (settings.linearSolver !== 'dense' && nd >= (settings.sparseThresholdDof ?? 180));
  const K = useSparse ? sparseMatrix(nd) : matrix(nd);
  const rhs = zeros(nd);
  const mechanical = zeros(nd);
  const fixed = new Map();
  const spring = zeros(nd);
  const els = [];
  let massKg = 0;

  const thrust = thermalOnly?{warnings:[],loads:new Map(),records:[]}:resolvePressureThrusts(settings, index, 3);
  warnings.push(...thrust.warnings);

  for (const s of segments) {
    const ia = index.get(s.startNodeId);
    const ib = index.get(s.endNodeId);
    const a = nodes[ia];
    const b = nodes[ib];
    const delta = [b.x - a.x, b.y - a.y, b.z - a.z];
    const L = Math.hypot(...delta);
    const mech = resolveSegmentMechanics(s, L, settings);
    const { R, T } = axesTransform3d(delta);
    const TT = transpose(T);
    const kl = localStiffness3d(L, mech.EA, mech.EI, mech.GJ);
    const kg = matMul(matMul(TT, kl), T);
    massKg += mech.mass.totalKg;

    const q = mv(R, g.map((v) => (v * mech.mass.totalKg) / (1000 * L)));
    const pl = localConsistentLoads(L, q, mech.EA, mech.strain);
    const pg = mv(TT, pl);
    const pm = mv(TT, localConsistentLoads(L, q, 0, 0));
    const ix = [...Array.from({ length: 6 }, (_, i) => 6 * ia + i), ...Array.from({ length: 6 }, (_, i) => 6 * ib + i)];
    for (let i = 0; i < 12; i += 1) {
      rhs[ix[i]] += pg[i];
      mechanical[ix[i]] += pm[i];
      for (let j = 0; j < 12; j += 1) {
        if (useSparse) addSparse(K, ix[i], ix[j], kg[i][j]);
        else K[ix[i]][ix[j]] += kg[i][j];
      }
    }
    els.push({ s, ix, T, kl, pl, L, sec: mech.sec, mass: mech.mass, E: mech.E, G: mech.G, strain: mech.strain, flex: mech.flex, EA: mech.EA, thermalBasis: mech.thermalBasis, distributed: q });
  }

  nodes.forEach((n, i) => {
    const meta = n.meta || {};
    const o = settings.nodeOverrides?.[n.id] || {};
    const r = restraintOf(n);
    const loads = thermalOnly?{}:normalizeMomentKeys(meta.loads, o.loads);
    const springs = { ...(meta.springs || {}), ...(o.springs || {}) };
    const movement = { ...(meta.movement || {}), ...(o.movement || {}) };
    const nodeMass = o.massKg ?? meta.massKg ?? 0;
    massKg += nodeMass;

    DOF_KEYS.forEach((key, j) => {
      const d = 6 * i + j;
      const f = (loads[key] ?? 0) + (j < 3 ? (nodeMass * g[j]) / 1000 + (thrust.loads.get(n.id)?.[j] ?? 0) : 0);
      rhs[d] += f;
      mechanical[d] += f;
      spring[d] = springs[key] ?? 0;
      if ((o.restraint?.[key] ?? r[key]) === true || movement[key] !== undefined) {
        fixed.set(d, movement[key] ?? 0);
      }
    });
  });

  const tol=settings.pivotTolerance??1e-13;
  const freeOf=f=>Array.from({length:nd},(_,i)=>i).filter(i=>!f.has(i));
  const solve=(r,f,sp)=>useSparse?solveSparseSystem(K,r,freeOf(f),f,sp,{pivotTolerance:tol}):solveDenseScaled(K,r,freeOf(f),f,sp,tol);
  const multiply=u=>useSparse?sparseMultiply(K,u):mv(K,u);
  const contacts=resolveNodeContacts(nodes,settings,fixed);
  const contact=contacts.length?solveContactSystem({rhs,mechanical,fixed,spring,contacts,solve,multiply},settings):null;
  const solved=contact?.solved??solve(rhs,fixed,spring),u=solved.u;
  const actualFixed=contact?.constraints??fixed,free=freeOf(actualFixed);
  const factors=contact?.target??{m:1,t:1};
  const applied=contact?.applied??rhs;
  const physicalProduct=multiply(u),reaction=physicalProduct.map((v,i)=>v-applied[i]);
  const supportReaction=contact?.reactions??reaction.map((v,i)=>fixed.has(i)?v:-spring[i]*u[i]);
  const freeResidualMax=contact?.residual??free.reduce((m,i)=>Math.max(m,Math.abs(reaction[i]+spring[i]*u[i])),0);
  const workDone=.5*dot(free.map(i=>u[i]),free.map(i=>applied[i]));
  if(contact){warnings.push('Axis-aligned unilateral contact and incremental Coulomb friction; load sequence affects stick/slip. Small displacement only.');
    if(!contact.converged)warnings.push('Contact solve incomplete: last converged load stage retained; '+contact.contactHistory.warning);}

  const nodeResults = Object.fromEntries(nodes.map((n, i) => [n.id, {
    displacement: u.slice(6 * i, 6 * i + 6),
    reaction: supportReaction.slice(6 * i, 6 * i + 6),
    fixed: DOF_KEYS.filter((_, j) => actualFixed.has(6 * i + j)),
    contact:contact?.records.find(c=>c.nodeId===n.id)??null,
    springs: spring.slice(6 * i, 6 * i + 6),
  }]));

  let strainEnergyNmm=0;
  const elementResults = Object.fromEntries(els.map((e) => {
    const localU=mv(e.T,e.ix.map(i=>u[i]));
    const distributed=e.distributed.map(v=>v*factors.m),strain=e.strain*factors.t;
    const appliedElement=localConsistentLoads(e.L,distributed,e.EA,strain);
    const q=mv(e.kl,localU).map((v,i)=>v-appliedElement[i]);
    const bendingTorsionU=[...localU];bendingTorsionU[0]=bendingTorsionU[6]=0;
    const axialEnergy=0.5*e.EA*e.L*((localU[6]-localU[0])/e.L-strain)**2;
    const bendingTorsionEnergy=0.5*dot(bendingTorsionU,mv(e.kl,bendingTorsionU));
    const elementStrainEnergyNmm=axialEnergy+bendingTorsionEnergy;
    strainEnergyNmm+=elementStrainEnergyNmm;
    const sectionRecovery = recoverMemberSections({
      lengthMm: e.L, endForces: q, distributedLoad: distributed, section: e.sec,
      bendingStressFactor: e.s.meta?.bendingStressFactor ?? settings.bendingStressFactors?.[e.s.type] ?? 1,
    });
    return [e.s.id, {
      sectionRecovery, strainEnergyNmm:elementStrainEnergyNmm,thermalBasis:e.thermalBasis,
      nominalMaxEquivalentStressMPa: sectionRecovery.governing.nominalEquivalentStressMPa,
      governingPositionMm: sectionRecovery.governing.positionMm,
      type: e.s.type, sourceMemberId:e.s.meta?.sourceMemberId??e.s.id, lengthMm: e.L, localEndForces: q,
      areaMm2: e.sec.A, inertiaMm4: e.sec.I, mass: e.mass, E_MPa: e.E, G_MPa: e.G, strain,
    }];
  }));

  const springEnergyNmm=0.5*spring.reduce((v,k,i)=>v+k*u[i]**2,0);
  strainEnergyNmm+=springEnergyNmm+(contact?.springEnergy??0);
  const balance = [0, 0, 0, 0, 0, 0];
  nodes.forEach((n, i) => {
    const f = mechanical.slice(6 * i, 6 * i + 3).map((v, j) => factors.m*v + supportReaction[6 * i + j]);
    const mom = cross([n.x, n.y, n.z], f);
    for (let j = 0; j < 3; j += 1) {
      balance[j] += f[j];
      balance[j + 3] += mom[j] + factors.m*mechanical[6 * i + j + 3] + supportReaction[6 * i + j + 3];
    }
  });

  const maxLoad = rhs.reduce((m, v) => Math.max(m, Math.abs(v)), 1);
  return {
    methodId: contact?'SPATIAL_CONTACT_FRICTION_FRAME':'SPATIAL_LINEAR_ELASTIC_FRAME',
    engineeringLevel: contact?'NONLINEAR_SUPPORT_FRAME':'LINEAR_ELASTIC_FRAME',
    unitSystem: UNIT_CONTRACTS.METRIC_FRAME,
    status: thrust.warnings.length||contact&&!contact.converged?'PARTIAL':'CALCULATED',
    workDone, strainEnergyNmm,
    loadScale: Math.max(maxLoad, massKg * 9.81, 1),
    residualMetrics: { freeResidualMax, globalEquilibrium: balance,contact:contact?.residuals??null },
    warnings: [...new Set(warnings)],
    formulaIds: ['EULER_BERNOULLI_3D_12X12', 'SCALED_MIN_DEGREE_LDL', 'VON_MISES_SECTION_RECOVERY'],
    results: {
      nodeResults, elementResults, totalMassKg: massKg,loadCase:settings.loadCase??'OPERATING', strainEnergyNmm,springEnergyNmm,externalNodalWorkNmm:workDone,contactResults:contact?Object.fromEntries(contact.records.map(c=>[c.nodeId,c])):{},contactHistory:contact?.contactHistory??null,contactConverged:contact?.converged??null,contactSpringEnergyNmm:contact?.springEnergy??0,
      freeResidualMax, globalEquilibrium: balance,
      pressureThrusts: thrust.records,
      freeDof: free.length, totalDof: nd, solverStatistics: solved.statistics,
    },
  };
}
