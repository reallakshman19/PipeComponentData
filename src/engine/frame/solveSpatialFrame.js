import { contactRestartSignature, readContactRestart, writeContactRestart } from './contactRestart.js';
import { groupNodeContacts } from './contactResults.js';
import { prepareRigidLinks } from './rigidLinks.js';
import { createReusableFrameSolver } from './reusableFactor.js';
import { prepareContactBasis } from './contactBasis.js';
import { buildContactPath } from './contactPath.js';
import { pressureAtLoadFactor, recoverPressureCombined } from './pressureStress.js';
import { resolveNodeContacts, solveContactSystem } from './contact3d.js';
import { expandFittingGeometry } from '../adapters/fittingGeometry.js';
import { GRAVITY_MM_S2, UNIT_CONTRACTS } from '../units.js';
import { addSparse, sparseMatrix, sparseMultiply } from './sparseLdl.js';
import { cross, dot, matMul, matrix, mv, zeros } from './stiffness3d.js';
import { createMemberModel, memberLoads, recoverElement } from './memberAssembly.js';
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
  geometry={...geometry,segments:(geometry.segments??[]).map(s=>{
    const sourceId=s.meta?.sourceMemberId??s.id,o={...settings.memberCaseOverrides?.[sourceId],...settings.memberCaseOverrides?.[s.id]};
    const meta={...s.meta};
    for(const k of ['tOperateF','tInstallF','modulusMPa','thermalStrain'])if(Object.hasOwn(o,k))meta[k]=o[k];
    if(settings.caseThermalStrain!=null)meta.thermalStrain=settings.caseThermalStrain;
    if(settings.caseOperateF!=null){meta.tOperateF=settings.caseOperateF;delete meta.thermalStrain;delete meta.modulusMPa;}
    if(settings.caseInstallF!=null)meta.tInstallF=settings.caseInstallF;
    return {...s,meta};
  })};
  if(geometry.unit!=='mm'||!geometry.nodes?.length||!geometry.segments?.length||geometry.nodes.some(n=>![n.x,n.y,n.z].every(Number.isFinite))||new Set(geometry.nodes.map(n=>n.id)).size!==geometry.nodes.length||new Set(geometry.segments.map(s=>s.id)).size!==geometry.segments.length)throw Error('Canonical frame requires unique nodes/members, finite coordinates and mm units.');
  geometry=expandFittingGeometry(geometry,settings);
  const warnings = [...(geometry.diagnostics??[]).map(d=>d.message),'Small-displacement 3D Euler-Bernoulli frame; nominal stress, not a piping-code stress check.'];
  const nodes = geometry.nodes || [];
  const segments = geometry.segments || [];
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const thermalOnly=settings.loadCase==='THERMAL_ONLY';
  for(const term of settings.nodeLoadTerms??[])if(!index.has(term.nodeId))throw Error('Case nodal load target not found: '+term.nodeId);
  const g = thermalOnly?[0,0,0]:(settings.accelerationMmS2 ?? [0, 0, -GRAVITY_MM_S2]);
  const nd = 6 * nodes.length;
  const useSparse = settings.linearSolver === 'sparse' || (settings.linearSolver !== 'dense' && nd >= (settings.sparseThresholdDof ?? 180));
  const K = useSparse ? sparseMatrix(nd) : matrix(nd);
  const rhs = zeros(nd);
  const mechanical = zeros(nd);
  const externalMechanical=zeros(nd);
  const fixed = new Map();
  const spring = zeros(nd);
  const els = [];
  let massKg = 0;
  const thrust = thermalOnly?{warnings:[],loads:new Map(),records:[]}:resolvePressureThrusts(settings, index, 3);
  warnings.push(...thrust.warnings);
  for (const s of segments) {
    const ia = index.get(s.startNodeId);
    const ib = index.get(s.endNodeId);
    if(ia===undefined||ib===undefined||ia===ib)throw Error('Invalid physical member endpoints: '+s.id);
    const a = nodes[ia];
    const b = nodes[ib];
    const delta = [b.x - a.x, b.y - a.y, b.z - a.z];
    const model=createMemberModel(s,delta,settings),{kl,T,TT}=model;
    const kg=matMul(matMul(TT,kl),T);massKg+=model.mass.totalKg;warnings.push(...model.warnings);
    const pStrain=thermalOnly?0:(model.pressure?.extensionStrain??0);
    warnings.push(...(model.pressure?.warnings??[]).map(w=>s.id+': '+w));
    const load=memberLoads(model,g,model.strain+pStrain),pg=mv(TT,load.local),pm=mv(TT,memberLoads(model,g,pStrain).local),pe=mv(TT,memberLoads(model,g,0).local);
    // Pressure extension is a self-equilibrated initial strain, not an external force in global balance.
    const ix = [...Array.from({ length: 6 }, (_, i) => 6 * ia + i), ...Array.from({ length: 6 }, (_, i) => 6 * ib + i)];
    for (let i = 0; i < 12; i += 1) {
      rhs[ix[i]] += pg[i];
      mechanical[ix[i]] += pm[i];externalMechanical[ix[i]]+=pe[i];
      for (let j = 0; j < 12; j += 1) {
        if (useSparse) addSparse(K, ix[i], ix[j], kg[i][j]);
        else K[ix[i]][ix[j]] += kg[i][j];
      }
    }
    els.push({s,ix,T,model,pStrain});
  }
  nodes.forEach((n, i) => {
    const meta = n.meta || {};
    const o = settings.nodeOverrides?.[n.id] || {};
    const r = restraintOf(n);
    const loads = thermalOnly?{}:normalizeMomentKeys(meta.loads, o.loads);
    if(!thermalOnly)for(const term of settings.nodeLoadTerms??[]){
      if(term.nodeId!==n.id)continue;
      const key=({mx:'rx',my:'ry',mz:'rz'})[term.dof]??term.dof;
      if(!DOF_KEYS.includes(key)||!Number.isFinite(term.value)||!['ADD','REPLACE'].includes(term.mode??'ADD'))throw Error('Invalid case nodal load term at '+n.id);
      loads[key]=(term.mode??'ADD')==='REPLACE'?term.value:(loads[key]??0)+term.value;
    }
    const springs = { ...(meta.springs || {}), ...(o.springs || {}) };
    const movement = { ...(meta.movement || {}), ...(o.movement || {}) };
    const nodeMass = o.massKg ?? meta.massKg ?? 0;
    if(!Number.isFinite(nodeMass)||nodeMass<0)throw Error('Invalid nodal mass at '+n.id);
    massKg += nodeMass;

    DOF_KEYS.forEach((key, j) => {
      const d = 6 * i + j;
      const f = (loads[key] ?? 0) + (j < 3 ? (nodeMass * g[j]) / 1000 + (thrust.loads.get(n.id)?.[j] ?? 0) : 0);
      rhs[d] += f;
      mechanical[d] += f;externalMechanical[d]+=f;
      spring[d] = springs[key] ?? 0;
      if(!Number.isFinite(f)||!Number.isFinite(spring[d])||spring[d]<0||(movement[key]!=null&&!Number.isFinite(movement[key])))throw Error('Invalid load, spring or displacement at '+n.id+' '+key);
      if ((o.restraint?.[key] ?? r[key]) === true || movement[key] != null) {
        fixed.set(d,settings.includeMovements===false?0:movement[key]??0);
      }
    });
  });
  const rigid=prepareRigidLinks(nodes,settings.rigidLinks??geometry.rigidLinks,fixed,spring,settings);
  const basis=prepareContactBasis(nodes,settings,fixed,spring),localK=basis.transform(rigid.transform(K,useSparse),useSparse);
  const localRhs=basis.toLocal(rigid.reduce(rhs)),localMechanical=basis.toLocal(rigid.reduce(mechanical));
  const tol=settings.pivotTolerance??1e-13,freeOf=f=>Array.from({length:nd},(_,i)=>i).filter(i=>!f.has(i));
  const linear=createReusableFrameSolver(localK,{sparse:useSparse,pivotTolerance:tol,cacheSize:settings.factorizationCacheSize??16}),solve=linear.solve;
  const multiply=u=>useSparse?sparseMultiply(localK,u):mv(localK,u);
  const contacts=resolveNodeContacts(nodes,basis.settings,fixed);
  const restartSignature=contacts.length?contactRestartSignature(nodes,segments,settings.rigidLinks??geometry.rigidLinks,contacts,fixed,spring,basis.bases):null;
  const seed=readContactRestart(settings.contactRestart,restartSignature,contacts,nd);
  const contact=contacts.length?solveContactSystem({rhs:localRhs,mechanical:localMechanical,fixed,spring,contacts,solve,multiply},{...settings,contactRestartSeed:seed}):null;
  const finalStage=settings.contactLoadStages?buildContactPath(settings,{steps:1,path:'PROPORTIONAL'}).at(-1):{m:1,t:1};
  const factors=contact?.target??finalStage,applied=contact?.applied??localRhs.map((v,i)=>factors.m*localMechanical[i]+factors.t*(v-localMechanical[i]));
  const actualFixed=contact?.constraints??new Map([...fixed].map(([d,v])=>[d,v*factors.t])),free=freeOf(actualFixed);
  const solved=contact?.solved??solve(applied,actualFixed,spring),localU=solved.u,u=rigid.expand(basis.toGlobal(localU));
  const reaction=multiply(localU).map((v,i)=>v-applied[i]),localReaction=contact?.reactions??reaction.map((v,i)=>actualFixed.has(i)?v:-spring[i]*localU[i]);
  const supportReaction=basis.toGlobal(localReaction);
  const rigidLinkResults=rigid.roots.size?rigid.records(u,(useSparse?sparseMultiply(K,u):mv(K,u)).map((v,i)=>v-factors.m*mechanical[i]-factors.t*(rhs[i]-mechanical[i]))):[];
  const freeResidualMax=contact?.residual??free.reduce((m,i)=>Math.max(m,Math.abs(reaction[i]+spring[i]*localU[i])),0);
  const workDone=.5*dot(free.map(i=>localU[i]),free.map(i=>applied[i]));
  const restartCheckpoint=writeContactRestart(contact,restartSignature,localU);
  if(contact){contact.records=contact.records.map(basis.globalRecord);
    if(contact.contactHistory.checkpoints)contact.contactHistory.checkpoints=contact.contactHistory.checkpoints.map(c=>({...c,displacement:rigid.expand(basis.toGlobal(c.displacement)),reaction:basis.toGlobal(c.reaction)}));
    warnings.push(settings.frozenContactStates?'Operating tangent support configuration: bilateral incremental normal/stick constraints; no residual friction carried.':'Unilateral contact and incremental Coulomb friction; load sequence affects stick/slip. Small displacement only.');
    if(!contact.converged)warnings.push('Contact solve incomplete: last converged load stage retained; '+contact.contactHistory.warning);}
  const contactById=groupNodeContacts(contact?.records);
  const nodeResults = Object.fromEntries(nodes.map((n, i) => [n.id, {
    displacement: u.slice(6 * i, 6 * i + 6),
    reaction: supportReaction.slice(6 * i, 6 * i + 6),
    fixed: DOF_KEYS.filter((_,j)=>actualFixed.has(6*i+j)&&!rigid.dummy.has(6*i+j)&&(!basis.bases.has(i)||j>=3)),
    contact:contactById.get(n.id)??null,
    springs: spring.slice(6 * i, 6 * i + 6),
  }]));

  let strainEnergyNmm=0;
  const elementResults = Object.fromEntries(els.map((e) => {
    const m=e.model,localU=mv(e.T,e.ix.map(i=>u[i])),strain=m.strain*factors.t,pressureStrain=e.pStrain*factors.m;
    const load=memberLoads(m,g.map(v=>v*factors.m),strain+pressureStrain);
    const recovery=recoverElement(m,localU,load);
    const pressure=pressureAtLoadFactor(m.pressure,thermalOnly?0:factors.m);
    const recoveryInput={lengthMm:m.Lc,offsetMm:m.a,endForces:recovery.coreForces,distributedLoad:load.q,pointLoads:load.points};
    const pressurePeak=recoverPressureCombined(recoveryInput,m.sec,pressure);
    strainEnergyNmm+=recovery.energy;
    const sectionRecovery=recovery.sectionRecovery;
    return [e.s.id,{
      sectionRecovery,strainEnergyNmm:recovery.energy,thermalBasis:m.thermalBasis,
      nominalMaxEquivalentStressMPa:sectionRecovery.governing.nominalEquivalentStressMPa,
      intensifiedMaxEquivalentStressMPa:sectionRecovery.intensifiedGoverning.intensifiedEquivalentStressMPa,
      governingPositionMm:sectionRecovery.governing.positionMm,type:e.s.meta?.originalFittingType??e.s.type,sourceMemberId:e.s.meta?.sourceMemberId??e.s.id,lengthMm:m.L,startNodeId:e.s.startNodeId,endNodeId:e.s.endNodeId,
      flexibleLengthMm:m.Lc,localEndForces:recovery.endForces,coreEndForces:recovery.coreForces,localAxes:m.R,
      rigidEndOffsetsMm:[m.a,m.b],fittingProperties:m.fitting,bodyStiffnessBasis:m.bodyStiffnessBasis,componentBasis:{sourceComponentId:e.s.meta?.sourceComponentId??null,sourcePipeId:e.s.meta?.sourcePipeId??null,catalogMassKg:e.s.meta?.catalogMassKg??null,dimensionProvenance:e.s.meta?.dimensionProvenance??null,usedBodyMassKg:m.mass.steelKg},
      areaMm2:m.sec.A,inertiaMm4:m.sec.I,sectionModulusMm3:m.sec.Z,section:m.sec,mass:m.mass,E_MPa:m.E,G_MPa:m.G,strain,pressureStrain,pressure,pressureCombinedPeak:pressurePeak,pressureCombinedPeakSample:pressurePeak,
      recoveryInput,
    }];
  }));

  const springEnergyNmm=0.5*spring.reduce((v,k,i)=>v+k*u[i]**2,0);
  strainEnergyNmm+=springEnergyNmm+(contact?.springEnergy??0);
  const balance = [0, 0, 0, 0, 0, 0];
  nodes.forEach((n, i) => {
    const f = externalMechanical.slice(6 * i, 6 * i + 3).map((v, j) => factors.m*v + supportReaction[6 * i + j]);
    const mom = cross([n.x, n.y, n.z], f);
    for (let j = 0; j < 3; j += 1) {
      balance[j] += f[j];
      balance[j + 3] += mom[j] + factors.m*externalMechanical[6 * i + j + 3] + supportReaction[6 * i + j + 3];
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
      nodeResults, elementResults, rigidLinkResults,restartCheckpoint,totalMassKg: massKg,loadCase:settings.loadCase??'OPERATING', strainEnergyNmm,springEnergyNmm,externalNodalWorkNmm:workDone,contactResults:contact?Object.fromEntries(contact.records.map(c=>[c.contactId??c.nodeId,c])):{},contactHistory:contact?.contactHistory??null,contactConverged:contact?.converged??null,appliedLoadFactors:{mechanicalFactor:factors.m,thermalFactor:factors.t},contactSpringEnergyNmm:contact?.springEnergy??0,
      freeResidualMax, globalEquilibrium: balance,
      pressureThrusts: thrust.records.map(t=>({...t,forceN:t.forceN.map(v=>v*factors.m),loadFactor:factors.m})),
      freeDof: free.length, totalDof: nd, solverStatistics:{...solved.statistics,...linear.metrics},
    },
  };
}
