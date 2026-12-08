import { PSI_TO_MPA } from '../units.js';

export const B313_EXPANSION_IN_PER_100FT = Object.freeze({
  'Carbon Steel': [[-20, -0.70], [70, 0.0], [100, 0.23], [150, 0.61], [200, 0.99], [250, 1.40], [300, 1.82], [350, 2.26], [400, 2.70], [450, 3.16], [500, 3.62], [550, 4.11], [600, 4.60], [650, 5.11], [700, 5.63], [750, 6.16], [800, 6.70]],
  'Austenitic Stainless Steel 18 Cr 8 Ni': [[-20, -0.98], [70, 0.0], [100, 0.34], [150, 0.90], [200, 1.46], [250, 2.03], [300, 2.61], [350, 3.20], [400, 3.80], [450, 4.41], [500, 5.01], [550, 5.62], [600, 6.24], [650, 6.87], [700, 7.50], [750, 8.15], [800, 8.80]],
});

export const B313_MODULUS_PSI = Object.freeze({
  'Carbon Steel': [[-20, 29.5e6], [70, 29.5e6], [200, 28.8e6], [300, 28.3e6], [400, 27.7e6], [500, 27.3e6], [600, 26.7e6], [700, 25.5e6], [800, 24.2e6]],
  'Austenitic Stainless Steel 18 Cr 8 Ni': [[-20, 28.3e6], [70, 28.3e6], [200, 27.6e6], [300, 27.0e6], [400, 26.5e6], [500, 25.8e6], [600, 25.3e6], [700, 24.8e6], [800, 24.1e6]],
});

export const B313_AMBIENT_EXPANSION_IN_PER_100FT = 0.00;
export const B313_AMBIENT_TEMP_F = 70;

export function normalizeMaterialKey(name = '') {
  const s = String(name || '');
  if (/stainless|austenitic|304|316|18\s*cr/i.test(s)) return 'Austenitic Stainless Steel 18 Cr 8 Ni';
  return 'Carbon Steel';
}

export function interpolateCurve(curve, tempF) {
  if (!Array.isArray(curve) || !curve.length || !Number.isFinite(Number(tempF))) return null;
  const t = Number(tempF);
  if (t <= curve[0][0]) return curve[0][1];
  for (let i = 0; i < curve.length - 1; i += 1) {
    const [t1, v1] = curve[i];
    const [t2, v2] = curve[i + 1];
    if (t >= t1 && t <= t2) return t2 === t1 ? v1 : v1 + ((t - t1) / (t2 - t1)) * (v2 - v1);
  }
  return curve[curve.length - 1][1];
}

export function resolveMaterialThermalProps(material = 'Carbon Steel', tOperateF = 70, tInstallF = 70) {
  const key = normalizeMaterialKey(material);
  const eOp = interpolateCurve(B313_MODULUS_PSI[key], tOperateF);
  const expOp = interpolateCurve(B313_EXPANSION_IN_PER_100FT[key], tOperateF);
  const expInst = interpolateCurve(B313_EXPANSION_IN_PER_100FT[key], tInstallF);
  if (eOp === null || expOp === null || expInst === null) return null;
  const expansionInPer100ft = expOp - expInst;
  return {
    materialKey: key,
    E_psi: eOp,
    E_MPa: eOp * PSI_TO_MPA,
    expansionInPer100ft,
    thermalStrain: expansionInPer100ft / 1200,
    basis: 'ASME_B31_3_TABLE_C1_C6',
  };
}
