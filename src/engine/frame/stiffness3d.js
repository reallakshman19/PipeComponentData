import { resolvePressureState } from './pressureStress.js';
import { resolveFittingMechanics, resolveBodyStiffness } from './fittingMechanics.js';
import { massForSegment, sectionForSegment } from '../props/sectionProps.js';
import { cToF } from '../units.js';
import { resolveMaterialThermalProps } from '../props/materialProps.js';

export const zeros = (n) => Array(n).fill(0);
export const matrix = (n) => Array.from({ length: n }, () => zeros(n));
export const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const mv = (a, x) => a.map((row) => dot(row, x));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const transpose = (a) => a[0].map((_, i) => a.map((r) => r[i]));
export const matMul = (a, b) => {
  const bt = transpose(b);
  return a.map((r) => bt.map((c) => dot(r, c)));
};

const unitVec = (v) => {
  const n = Math.hypot(...v);
  if (!(n > 0)) throw new Error('Zero-length element axis.');
  return v.map((x) => x / n);
};

export function axesTransform3d(delta,localZDirection=null) {
  const x = unitVec(delta);
  const ref=localZDirection??(Math.abs(x[2])<0.95?[0,0,1]:[0,1,0]);
  if(!Array.isArray(ref)||ref.length!==3||!ref.every(Number.isFinite))throw Error('Invalid local member orientation.');
  const y = unitVec(cross(ref, x));
  const z = cross(x, y);
  const R = [x, y, z];
  const T = matrix(12);
  for (let k = 0; k < 4; k += 1) {
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) T[3 * k + i][3 * k + j] = R[i][j];
    }
  }
  return { R, T };
}

export function localStiffness3d(L,EA,EIy,GJ,EIz=EIy){
  const k=matrix(12);
  for(const [i,j,v] of [[0,6,EA/L],[3,9,GJ/L]]){
    k[i][i]+=v;k[j][j]+=v;k[i][j]-=v;k[j][i]-=v;
  }
  const planes=[[[1,5,7,11],[1,1,1,1],EIz],[[2,4,8,10],[1,-1,1,-1],EIy]];
  for(const [idx,sign,EI] of planes){
    const b=12*EI/L**3,c=6*EI/L**2,d=4*EI/L,e=2*EI/L;
    const kb=[[b,c,-b,c],[c,d,-c,e],[-b,-c,b,-c],[c,e,-c,d]];
    for(let i=0;i<4;i++)for(let j=0;j<4;j++)k[idx[i]][idx[j]]+=kb[i][j]*sign[i]*sign[j];
  }
  return k;
}

export function localConsistentLoads(L, q, EA, strain) {
  const [x, y, z] = q;
  const pl = zeros(12);
  pl[0] = -EA * strain + (x * L) / 2;
  pl[6] = EA * strain + (x * L) / 2;
  pl[1] = pl[7] = (y * L) / 2;
  pl[2] = pl[8] = (z * L) / 2;
  pl[5] = (y * L * L) / 12;
  pl[11] = -pl[5];
  pl[4] = -(z * L * L) / 12;
  pl[10] = -pl[4];
  return pl;
}

export function resolveSegmentMechanics(seg, L, settings = {}) {
  const sec = sectionForSegment(seg, settings);
  const mass = massForSegment(seg, L, settings);
  const meta = seg.meta || {};
  const tOp=meta.tOperateF??(meta.tOperateC!=null?cToF(meta.tOperateC):meta.tOperate)??settings.tOperateF??(settings.tOperateC!=null?cToF(settings.tOperateC):settings.tOperate)??70;
  const tInst=meta.tInstallF??(meta.tInstallC!=null?cToF(meta.tInstallC):meta.tInstall)??settings.tInstallF??(settings.tInstallC!=null?cToF(settings.tInstallC):settings.tInstall)??70;
  const th = resolveMaterialThermalProps(seg.material || settings.material || 'Carbon Steel', tOp, tInst);
  const referenceE=settings.comparisonModulusMPa;
  const E = referenceE ?? meta.modulusMPa ?? settings.modulusMPa ?? th?.E_MPa;
  const poisson = Number(meta.poisson ?? settings.poisson ?? 0.3);
  const G = Number(referenceE!=null?E/(2*(1+poisson)):meta.shearModulusMPa ?? settings.shearModulusMPa ?? (E / (2 * (1 + poisson))));
  const strain = settings.loadCase==='MECHANICAL_ONLY'?0:(meta.thermalStrain ?? settings.thermalStrain ?? th?.thermalStrain);
  const fitting=resolveFittingMechanics(seg,sec,settings);
  const flex=fitting.inPlaneFlexibility;
  if (!(E > 0) || !(G > 0) || !(flex > 0) || !Number.isFinite(strain)) {
    throw new Error(`Invalid mechanical properties on segment ${seg.id || '?'}`);
  }
  const pressure=resolvePressureState(seg,sec,E,poisson,settings);
  const body=resolveBodyStiffness(seg,settings,{EA:E*sec.A*sec.factor,EIy:E*sec.I*sec.factor/fitting.outOfPlaneFlexibility,EIz:E*sec.I*sec.factor/fitting.inPlaneFlexibility,GJ:G*sec.J*sec.factor/fitting.torsionalFlexibility});
  return { sec,E,G,strain,flex,EA:body.EA,EI:body.EIz,EIy:body.EIy,EIz:body.EIz,GJ:body.GJ,bodyStiffnessBasis:body.basis,fitting,mass,pressure, thermalBasis:{tOperateF:tOp,tInstallF:tInst,material:seg.material??settings.material??'Carbon Steel',modulusBasis:referenceE!=null?'EXPLICIT_REFERENCE_REANALYSIS':meta.modulusMPa!=null||settings.modulusMPa!=null?'EXPLICIT':th?.basis,expansionBasis:meta.thermalStrain!=null||settings.thermalStrain!=null?'EXPLICIT':th?.basis,modulusTableKey:th?.modulusTableKey,expansionTableKey:th?.expansionTableKey} };
}
