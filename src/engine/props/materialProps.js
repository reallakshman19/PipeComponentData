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

const finite = v => typeof v === 'number' ? (Number.isFinite(v) ? v : null) : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null;

export function normalizeMaterialKey(name = '') {
  const s = String(name ?? '').trim();
  if (/^(?:cs|carbon steel(?:s.*)?|(?:astm\s*)?a(?:106|53)(?:\b.*)?|(?:astm\s*)?a333(?:\b.*)?)$/i.test(s)) return 'Carbon Steel';
  if (/^(?:ss|stainless steel|austenitic stainless steel(?:.*)?|(?:tp)?(?:304|316)L?|(?:astm\s*)?a312\s*(?:tp)?(?:304|316)L?|18\s*cr[- ]?8\s*ni)$/i.test(s)) return 'Austenitic Stainless Steel 18 Cr 8 Ni';
  return null;
}

export function validCurve(curve) {
  return Array.isArray(curve) && curve.length >= 2 && curve.every((row, i) =>
    Array.isArray(row) && row.length === 2 && row.every(Number.isFinite) && (i === 0 || row[0] > curve[i - 1][0]));
}

export function interpolateCurve(curve, tempF, rangePolicy = 'endpoint') {
  const t = finite(tempF);
  if (!validCurve(curve) || t === null) return null;
  if (t < curve[0][0] || t > curve.at(-1)[0]) {
    if (rangePolicy !== 'endpoint') return null;
    return t < curve[0][0] ? curve[0][1] : curve.at(-1)[1];
  }
  for (let i = 0; i < curve.length - 1; i += 1) {
    const [t1, v1] = curve[i], [t2, v2] = curve[i + 1];
    if (t >= t1 && t <= t2) return v1 + ((t - t1) / (t2 - t1)) * (v2 - v1);
  }
  return null;
}

// Direct differential expansion and operating modulus overrides take precedence.
// User curves are accepted only as paired, ordered data with a stated source.
export function resolveMaterialThermalProps(material = 'Carbon Steel', tOperateF = 70, tInstallF = 70, options = {}) {
  const requestedMaterial = String(material ?? '');
  const key = normalizeMaterialKey(material);
  const op = finite(tOperateF), inst = finite(tInstallF);
  if (op === null || inst === null) return null;
  const custom = options.materialCurves;
  const customValid = validCurve(custom?.expansion) && validCurve(custom?.modulusPsi)
    && custom.modulusPsi.every(([, e]) => e > 0) && typeof custom.source === 'string' && custom.source.trim();
  const familyAllowed=options.allowFamilyScreening!==false;
  const expansionCurve = customValid ? custom.expansion : familyAllowed ? B313_EXPANSION_IN_PER_100FT[key] : null;
  const modulusCurve = customValid ? custom.modulusPsi : familyAllowed ? B313_MODULUS_PSI[key] : null;
  const policy = options.rangePolicy ?? 'endpoint';
  const warnings = [];
  const interpolate = (curve, t, label) => {
    if (!validCurve(curve)) return null;
    const outside = t < curve[0][0] || t > curve.at(-1)[0];
    if (outside) warnings.push(`${requestedMaterial}: ${label} at ${t}°F outside ${curve[0][0]}…${curve.at(-1)[0]}°F; ${policy === 'endpoint' ? 'endpoint screening approximation' : 'property unavailable'}.`);
    return interpolateCurve(curve, t, policy);
  };
  const directE = finite(options.modulusPsi);
  const directExp = finite(options.expansionInPer100ft);
  const supplied=v=>v!==null&&v!==undefined&&v!=='';
  if((supplied(options.modulusPsi)&&!(directE>0))||(supplied(options.expansionInPer100ft)&&directExp===null))return null;
  const eOp = directE > 0 ? directE : interpolate(modulusCurve, op, 'operating modulus');
  const expOp = directExp === null ? interpolate(expansionCurve, op, 'operating expansion') : null;
  const expInst = directExp === null ? interpolate(expansionCurve, inst, 'installation expansion') : null;
  const expansionInPer100ft = directExp ?? (expOp === null || expInst === null ? null : expOp - expInst);
  if (!(eOp > 0) || expansionInPer100ft === null) return null;
  if (!customValid && (directE <= 0 || directExp === null)) warnings.push(`Material ${requestedMaterial}: existing family screening table; exact grade/edition not independently established.`);
  if (custom && !customValid) warnings.push('Invalid user curve pair or missing source; supplied curves not used.');
  const referenceE = finite(options.referenceModulusPsi) ?? interpolateCurve(modulusCurve, 70, 'unavailable');
  return {
    materialKey: key ?? requestedMaterial, requestedMaterial,
    E_psi: eOp, E_MPa: eOp * PSI_TO_MPA,
    referenceE_psi: referenceE > 0 ? referenceE : null,
    expansionInPer100ft, thermalStrain: expansionInPer100ft / 1200,
    basis: directE > 0 && directExp !== null ? 'USER_OVERRIDE' : customValid ? 'USER_CURVES' : 'ASME_B31_3_TABLE_C1_C6_SCREENING',
    source: customValid ? custom.source : null,
    warnings,
  };
}
