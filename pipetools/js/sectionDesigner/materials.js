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
  const s = String(material ?? '').toLowerCase();
  if (s.includes('stainless') || s.includes('austenitic') || s === 'ss') return 'Austenitic Stainless Steel 18 Cr 8 Ni';
  if (s.includes('carbon') || s === 'cs' || s.includes('a106') || s.includes('a53')) return 'Carbon Steel';
  return '';
}

export function resolveRackMaterialProps(line = {}) {
  const expOv = line.expansionInPer100ft ?? line.materialProps?.expansionInPer100ft;
  const modOv = line.modulusPsi ?? line.materialProps?.modulusPsi;
  if (Number.isFinite(Number(expOv)) && Number.isFinite(Number(modOv)) && Number(modOv) > 0) {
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
    expansionInPerFt: res.expansionInPer100ft / 100, modulusPsi: res.E_psi, warnings: [], missing: false, dataSource: 'asme-b31.3-table',
  };
}

export { interpolateCurve, normalizeMaterialKey };
