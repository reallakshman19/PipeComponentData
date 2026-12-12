export const PIPE_RACK_STATE_SCHEMA_VERSION = 'piperack-state-v1';

export const LINE_COLORS = Object.freeze([
  '#38bdf8', '#f87171', '#fb923c', '#fbbf24', '#a3e635', '#4ade80', '#34d399',
  '#2dd4bf', '#818cf8', '#a78bfa', '#c084fc', '#e879f9', '#f472b6', '#fb7185',
]);

export const SERVICE_OPTIONS = Object.freeze([
  'Process', 'Process-Liquid', 'Process-Gas', 'Utilities', 'Flare',
]);

export const MATERIAL_OPTIONS = Object.freeze([
  { value: 'Carbon Steel', label: 'Carbon Steel (CS)' },
  { value: 'Austenitic Stainless Steel 18 Cr 8 Ni', label: 'Austenitic SS (18Cr-8Ni)' },
]);

export const FLANGE_CLASS_OPTIONS = Object.freeze([
  '150#', '300#', '400#', '600#', '900#', '1500#', '2500#',
]);

export const DEFAULT_GLOBAL_SETTINGS = Object.freeze({
  anchorDistanceFt: 200,
  defaultSpacingFt: 2.5,
  allowableStressPsi: 20000,
  tInstall: 70,
  frictionFactor: 0.3,
  expansionLengthFactor: 0.5,
  methodology: 'GUIDED_CANTILEVER',
  orderBy: 'flexuralDemand',
  unitSystem: 'metric',
  allowFlangeRatioEstimate: false,
});

export const DEFAULT_STRUCTURAL_SETTINGS = Object.freeze({
  rackSpacingMargin: 75,
  bowingMultiplier: 0.15,
  beamWidth_mm: 300,
  gussetGap_mm: 100,
  futureSpacePct: 20,
  numTiers: 4,
  tierDiff_mm: 3000,
  spacingMethod: 'standard',
  tierElevations_mm: { 1: 4600, 2: 7600, 3: 10600, 4: 13600 },
});

export function createDefaultLine(overrides = {}, index = 0) {
  return {
    id: overrides.id ?? `L${index + 1}`,
    sizeNps: 8,
    schedule: '40',
    service: 'Process-Gas',
    material: 'Carbon Steel',
    tOperate: 300,
    tInstall: 70,
    insulationThk: 0,
    guide_mm: 50,
    flange: '150#',
    flangeOdMm: null,
    hasFlange: true,
    stagger: true,
    hasVessel: false,
    tier: 1,
    slotIndex: 0,
    loop_order: null,
    spacing_override: null,
    userOrderIndex: null,
    color: LINE_COLORS[index % LINE_COLORS.length],
    is3DLoop: false,
    loopDir: 'North',
    ...overrides,
  };
}

function mixedRackPreset(revised) {
  return {
    label: revised ? '3-tier rack · supported loop bay' : '3-tier rack · original benchmark',
    globalSettings: { ...DEFAULT_GLOBAL_SETTINGS, anchorDistanceFt: 100, startPreset: 'ANCHOR', endPreset: 'ANCHOR',
      supportStationsFt: revised ? [10, 25, 40, 60, 75, 90] : [10, 90], ...(revised ? { supportPreset: 'VERTICAL' } : {}) },
    structuralSettings: { ...structuredClone(DEFAULT_STRUCTURAL_SETTINGS), numTiers: 3, futureSpacePct: 0, emptyTierReserveMm: { 2: 2200 },
      ...(revised ? { loopBay: { startFt: 40, endFt: 60, widthMm: 6600, topElevationMm: 12900 } } : {}) },
    lines: [
      createDefaultLine({ id: 'L1', sizeNps: 10, flangeOdMm: 406.4, tier: 1, spacing_override: -450, loopOverrides: { W_ft: 12, H_ft: 8 }, densityKgM3: 7850, fluidDensityKgM3: 0 }, 0),
      createDefaultLine({ id: 'L2', sizeNps: 8, flangeOdMm: 342.9, tier: 1, spacing_override: 450, loopDir: 'South', loopOverrides: { W_ft: 8, H_ft: revised ? 7 : 6 }, densityKgM3: 7850, fluidDensityKgM3: 0 }, 1),
      createDefaultLine({ id: 'L3', sizeNps: 6, flangeOdMm: 279.4, tier: 3, spacing_override: 0, is3DLoop: true, loopRiseFt: 6, loopOverrides: { W_ft: 10, H_ft: 7 }, densityKgM3: 7850, fluidDensityKgM3: 0 }, 2),
    ],
  };
}

export const RACK_PRESETS = Object.freeze({
  default: {
    label: 'Default (1 Line)',
    globalSettings: { ...DEFAULT_GLOBAL_SETTINGS },
    structuralSettings: structuredClone(DEFAULT_STRUCTURAL_SETTINGS),
    lines: [
      createDefaultLine({
        id: 'L1', sizeNps: 16, schedule: '40', service: 'Process-Liquid',
        material: 'Carbon Steel', tOperate: 150, insulationThk: 50,
        flange: '300#', color: '#38bdf8',
      }, 0),
    ],
  },
  sixLine: {
    label: '6-Line Rack (GM)',
    globalSettings: { ...DEFAULT_GLOBAL_SETTINGS, anchorDistanceFt: 200, defaultSpacingFt: 2.5, allowableStressPsi: 20000 },
    structuralSettings: { ...structuredClone(DEFAULT_STRUCTURAL_SETTINGS), numTiers: 3 },
    lines: [
      createDefaultLine({ id: 'L1', sizeNps: 16, schedule: '40', service: 'Process-Liquid', material: 'Carbon Steel', tOperate: 150, insulationThk: 50, flange: '300#', tier: 1, color: '#38bdf8' }, 0),
      createDefaultLine({ id: 'L2', sizeNps: 10, schedule: '40', service: 'Process-Liquid', material: 'Carbon Steel', tOperate: 300, insulationThk: 40, flange: '300#', tier: 1, color: '#fb923c' }, 1),
      createDefaultLine({ id: 'L3', sizeNps: 8, schedule: '40', service: 'Process-Gas', material: 'Carbon Steel', tOperate: 500, insulationThk: 50, flange: '300#', tier: 2, is3DLoop: true, loopDir: 'North', color: '#a78bfa' }, 2),
      createDefaultLine({ id: 'L4', sizeNps: 6, schedule: '40', service: 'Utilities', material: 'Carbon Steel', tOperate: 300, insulationThk: 25, flange: '150#', tier: 2, color: '#4ade80' }, 3),
      createDefaultLine({ id: 'L5', sizeNps: 4, schedule: '40', service: 'Flare', material: 'Austenitic Stainless Steel 18 Cr 8 Ni', tOperate: 500, insulationThk: 0, flange: '150#', tier: 3, is3DLoop: true, loopDir: 'South', color: '#f87171' }, 4),
      createDefaultLine({ id: 'L6', sizeNps: 2, schedule: '40', service: 'Flare', material: 'Carbon Steel', tOperate: 500, insulationThk: 0, flange: '150#', tier: 3, color: '#fbbf24' }, 5),
    ],
  },
  mixed3TierSupported: mixedRackPreset(true),
  mixed3Tier: mixedRackPreset(false),
  bm03: {
    label: 'BM-03 (3-Tier Ref)',
    globalSettings: { ...DEFAULT_GLOBAL_SETTINGS, anchorDistanceFt: 120, defaultSpacingFt: 2.5, allowableStressPsi: 20000 },
    structuralSettings: {
      ...structuredClone(DEFAULT_STRUCTURAL_SETTINGS),
      numTiers: 3, rackSpacingMargin: 100, futureSpacePct: 0, spacingMethod: 'envelope',
      tierElevations_mm: { 1: 4600, 2: 7600, 3: 10600 },
    },
    lines: [
      createDefaultLine({ id: 'L16', sizeNps: 16, schedule: 'STD', service: 'Process', material: 'Carbon Steel', tInstall: 100, tOperate: 500, insulationThk: 60, flange: '300#', flangeOdMm: 560, tier: 1, userOrderIndex: 0, color: '#38bdf8' }, 0),
      createDefaultLine({ id: 'L10', sizeNps: 10, schedule: '40', service: 'Process', material: 'Carbon Steel', tInstall: 70, tOperate: 300, insulationThk: 50, flange: '300#', flangeOdMm: 400, tier: 1, userOrderIndex: 1, color: '#fb923c' }, 1),
      createDefaultLine({ id: 'L8', sizeNps: 8, schedule: '40', service: 'Process', material: 'Austenitic Stainless Steel 18 Cr 8 Ni', tInstall: 70, tOperate: -100, insulationThk: 70, flange: '300#', flangeOdMm: 340, tier: 2, userOrderIndex: 0, color: '#a78bfa' }, 2),
      createDefaultLine({ id: 'L6', sizeNps: 6, schedule: '80', service: 'Process', material: 'Carbon Steel', tInstall: 100, tOperate: 400, insulationThk: 40, flange: '300#', flangeOdMm: 280, tier: 2, userOrderIndex: 1, color: '#4ade80' }, 3),
      createDefaultLine({ id: 'L4', sizeNps: 4, schedule: '40', service: 'Process', material: 'Austenitic Stainless Steel 18 Cr 8 Ni', tInstall: 100, tOperate: 300, insulationThk: 30, flange: '300#', flangeOdMm: 230, tier: 3, userOrderIndex: 0, color: '#f87171' }, 4),
      createDefaultLine({ id: 'L2', sizeNps: 2, schedule: '80', service: 'Process', material: 'Carbon Steel', tInstall: 70, tOperate: 200, insulationThk: 25, flange: '300#', flangeOdMm: 160, tier: 3, userOrderIndex: 1, color: '#fbbf24' }, 5),
    ],
  },
});
