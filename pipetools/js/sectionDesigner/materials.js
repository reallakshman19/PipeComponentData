import {
  B313_EXPANSION_IN_PER_100FT,
  B313_MODULUS_PSI,
  interpolateCurve,
  normalizeMaterialKey,
  resolveMaterialThermalProps,
} from '../../../src/engine/props/materialProps.js';

export const RACK_EXPANSION_TABLES = Object.freeze(
  Object.fromEntries(Object.entries(B313_EXPANSION_IN_PER_100FT).map(([k, rows]) => [k, rows.map(([temp_F, value]) => ({ temp_F, value }))])),
);

export const RACK_MODULUS_TABLES = Object.freeze(
  Object.fromEntries(Object.entries(B313_MODULUS_PSI).map(([k, rows]) => [k, rows.map(([temp_F, value]) => ({ temp_F, value: value / 1e6 }))])),
);

export function normalizeMaterialName(material = '') {
  return normalizeMaterialKey(material) ?? '';
}

export function resolveRackMaterialProps(line = {}) {
  const res = resolveMaterialThermalProps(line.material, line.tOperate ?? 70, line.tInstall ?? 70, {
    rangePolicy: line.materialRangePolicy, materialCurves: line.materialCurves,allowFamilyScreening:line.allowFamilyScreening,referenceModulusPsi:line.referenceModulusPsi,
    modulusPsi: line.modulusPsi ?? line.materialProps?.modulusPsi,
    expansionInPer100ft: line.expansionInPer100ft ?? line.materialProps?.expansionInPer100ft,
  });
  if (!res) return { material: String(line.material ?? ''), missing: true, warnings: ['Material properties unavailable. Enter explicit data.'], dataSource: 'missing' };
  return { material: res.requestedMaterial, expansionInPer100ft: res.expansionInPer100ft,
    expansionInPerFt: res.expansionInPer100ft / 100, modulusPsi: res.E_psi,
    warnings: res.warnings, missing: false, modulusTableKey:res.modulusTableKey,expansionTableKey:res.expansionTableKey,dataSource: res.basis === 'USER_OVERRIDE' ? 'explicit' : res.basis === 'USER_CURVES' ? 'user-curves' : res.basis };
}

export { interpolateCurve, normalizeMaterialKey };
