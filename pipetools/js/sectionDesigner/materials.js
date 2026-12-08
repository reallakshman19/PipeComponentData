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
  return normalizeMaterialKey(material) || '';
}

export function resolveRackMaterialProps(line = {}) {
  const expOv = line.expansionInPer100ft ?? line.materialProps?.expansionInPer100ft;
  const modOv = line.modulusPsi ?? line.materialProps?.modulusPsi;
  if (expOv != null && modOv != null && Number.isFinite(Number(expOv)) && Number.isFinite(Number(modOv)) && Number(modOv) > 0) {
    return {
      material: String(line.material || 'explicit'), expansionInPer100ft: Number(expOv),
      expansionInPerFt: Number(expOv) / 100, modulusPsi: Number(modOv), warnings: [], missing: false, dataSource: 'explicit',
    };
  }
  const key = normalizeMaterialName(line.material);
  if (!key) {
    return { material: String(line.material || ''), expansionInPer100ft: null, expansionInPerFt: null, modulusPsi: null, warnings: [`Material '${line.material}' missing from ASME B31.3 table.`], missing: true, dataSource: 'missing' };
  }
  const res = resolveMaterialThermalProps(key, line.tOperate ?? 70, line.tInstall ?? 70);
  if (!res) return { material: key, missing: true, warnings: ['Invalid temperature.'], dataSource: 'missing' };
  return {
    material: res.materialKey, expansionInPer100ft: res.expansionInPer100ft,
    expansionInPerFt: res.expansionInPer100ft / 100, modulusPsi: res.E_psi, warnings: [], missing: false, dataSource: res.basis, modulusTableKey: res.modulusTableKey, expansionTableKey: res.expansionTableKey,
  };
}

export { interpolateCurve, normalizeMaterialKey };
