import { circularSection } from '../../../src/engine/props/sectionProps.js';
const pi = Math.PI;
const pow = Math.pow;

export function pipeInsideDiameterMm(row) {
  return circularSection({od:row.odMm,wall:row.thicknessMm})?.id??NaN;
}

export function pipeWeightNPerM(row, constants) {
  const areaMm2=circularSection({od:row.odMm,wall:row.thicknessMm})?.area??NaN;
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
  return (circularSection({od:row.odMm,wall:row.thicknessMm})?.inertia??NaN)/10000;
}

export function activeWeightBreakdown(row, input, constants) {
  const src=input.handoffSource,requested=input.pipeWeightBasis==='CATALOG';
  const valid=src&&Number.isFinite(src.dryWeightKgPerM)&&src.dryWeightKgPerM>0&&Number(src.nps)===Number(row.nps)&&src.odMm===row.odMm&&src.wallMm===row.thicknessMm;
  const sourceMass=requested&&valid;
  const pipe=sourceMass?src.dryWeightKgPerM*9.81:pipeWeightNPerM(row,constants);
  const insulation = insulationWeightNPerM(row, constants);
  const water = waterWeightNPerM(row, constants);
  return {
    pipeWeightNPerM: pipe,pipeWeightBasis:sourceMass?'CATALOG_DRY_WEIGHT':'GEOMETRIC_DENSITY',pipeWeightSource:sourceMass?src.id:null,pipeWeightRateKgPerM:sourceMass?src.dryWeightKgPerM:null,pipeWeightWarning:requested&&!sourceMass?'Exact source dry weight unavailable for this section; geometric weight retained.':null,
    insulationWeightNPerM: insulation,
    waterWeightNPerM: water,
    totalWeightNPerM: pipe +
      (input.insulation === 'INSULATED' ? insulation : 0) +
      (input.service === 'WATER' ? water : 0),
  };
}