const pi = Math.PI;
const pow = Math.pow;

export function pipeInsideDiameterMm(row) {
  return row.odMm - 2 * row.thicknessMm;
}

export function pipeWeightNPerM(row, constants) {
  const idMm = pipeInsideDiameterMm(row);
  const areaMm2 = pi * (pow(row.odMm, 2) - pow(idMm, 2)) / 4;
  return areaMm2 * constants.steelDensityGcm3 * 9.81 / 1000;
}

export function insulationWeightNPerM(row, constants) {
  return pi * (row.odMm + row.insulationMm) * row.insulationMm *
    constants.insulationDensityKgM3 * 9.81 / 1000000;
}

export function waterWeightNPerM(row, constants) {
  const idMm = pipeInsideDiameterMm(row);
  return pi * pow(idMm, 2) * constants.waterDensityKgM3 * 9.81 / 4000000;
}

export function momentOfInertiaCm4(row) {
  const idMm = pipeInsideDiameterMm(row);
  return pi * (pow(row.odMm, 4) - pow(idMm, 4)) / 64 / 10000;
}

export function activeWeightBreakdown(row, input, constants,activeDensity=null) {
  const src=input.handoffSource,requested=input.pipeWeightBasis==='CATALOG';
  const matched=src&&Number(src.nps)===Number(row.nps)&&src.odMm===row.odMm&&src.wallMm===row.thicknessMm&&(!row.sourceId||row.sourceId===src.id)&&
    Number.isFinite(src.dryWeightKgPerM)&&src.dryWeightKgPerM>=0;
  const useSource=requested&&matched;
  const pipe = useSource?src.dryWeightKgPerM*9.81:pipeWeightNPerM(row, constants);
  const insulation = insulationWeightNPerM(row, constants);
  const water = waterWeightNPerM(row, constants);
  const density=activeDensity??(input.service==='CUSTOM'?input.customFluidDensityKgM3:input.service==='WATER'?constants.waterDensityKgM3:constants.vapourDensityKgM3);
  const fluid = pi * pipeInsideDiameterMm(row)**2 * density * 9.81 / 4000000;
  return {
    fluidWeightNPerM: fluid,
    pipeWeightNPerM: pipe,
    pipeWeightBasis:useSource?'CATALOG':'GEOMETRIC_DENSITY',
    pipeWeightSourceId:useSource?src.id:null,
    pipeWeightWarning:requested&&!useSource?'Exact source dry mass not applicable to the active section; configured geometric density used.':null,
    insulationWeightNPerM: insulation,
    activeInsulationWeightNPerM:input.insulation==='INSULATED'?insulation:0,
    waterWeightNPerM: water,
    totalWeightNPerM: pipe +
      (input.insulation === 'INSULATED' ? insulation : 0) +
      fluid,
  };
}