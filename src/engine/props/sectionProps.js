import { readFinite } from '../../validation/preSolveChecks.js';

export function circularSection({ od, wall, corrosion = 0, millTolerance = 0 } = {}) {
  const dOut = readFinite(od);
  const tNom = readFinite(wall);
  const ca = readFinite(corrosion ?? 0);
  const mill = readFinite(millTolerance ?? 0);
  if (!(dOut > 0) || !(tNom > 0) || ca === null || ca < 0 || mill === null || mill < 0 || mill >= 100) return null;
  const tEff = tNom * (1 - mill / 100) - ca;
  if (2*tNom>=dOut || !(tEff > 0) || 2 * tEff >= dOut) return null;
  const id = dOut - 2 * tEff;
  const area = (Math.PI / 4) * (dOut ** 2 - id ** 2);
  const inertia = (Math.PI / 64) * (dOut ** 4 - id ** 4);
  const sectionModulus = inertia / (dOut / 2);
  const meanRadius = (dOut - tEff) / 2;
  return { od: dOut, nominalWall: tNom, effectiveWall: tEff, id, area, inertia, polarInertia: 2 * inertia, sectionModulus, meanRadius };
}

export function sectionForSegment(seg = {}, settings = {}) {
  const meta = seg.meta || {};
  const pipe = meta.pipe || {};
  const od = pipe.od_mm ?? meta.od_mm ?? seg.diameter;
  const wall = pipe.wall_mm ?? meta.wall_mm ?? seg.thickness;
  const corrosion = meta.corrosionMm ?? settings.corrosionMm ?? 0;
  const millTolerance = meta.millTolerance ?? settings.millTolerance ?? 0;
  const a = circularSection({ od, wall, corrosion, millTolerance });
  if (!a) throw new Error(`Invalid or missing pipe section for segment ${seg.id || '?'}`);

  let A = a.area;
  let I = a.inertia;
  let Z = a.sectionModulus;
  if (seg.type === 'REDUCER') {
    const b = circularSection({ od: meta.outletOdMm, wall: meta.outletWallMm, corrosion, millTolerance });
    if (!b) throw new Error(`Reducer outlet section missing for segment ${seg.id || '?'}`);
    A = 2 / (1 / A + 1 / b.area);
    I = 2 / (1 / I + 1 / b.inertia);
    Z = Math.min(Z, b.sectionModulus);
  }
  const factor = meta.stiffnessFactor ?? settings.componentFactors?.[seg.type] ?? 1;
  if (!(typeof factor === 'number' && Number.isFinite(factor) && factor > 0)) {
    throw new Error(`Invalid component stiffness factor on ${seg.id || '?'}`);
  }
  return {
    A, I, Z, J: 2 * I, factor,
    nominalOD: od, nominalWall: wall, effectiveWall: a.effectiveWall,
    nominalSection: circularSection({ od, wall }),
    effectiveSection: a,
  };
}

export function massForSegment(seg = {}, lengthMm, settings = {}) {
  const meta = seg.meta || {};
  const pipe = meta.pipe || {};
  const od = pipe.od_mm ?? meta.od_mm ?? seg.diameter;
  const wall = pipe.wall_mm ?? meta.wall_mm ?? seg.thickness;
  const nom = circularSection({ od, wall });
  if (!nom) throw new Error(`Missing nominal section for mass on ${seg.id || '?'}`);

  let area = nom.area;
  let bore = (Math.PI / 4) * (nom.id ** 2);
  if (seg.type === 'REDUCER') {
    const end = circularSection({ od: meta.outletOdMm, wall: meta.outletWallMm });
    if (!end) throw new Error(`Missing reducer outlet mass section on ${seg.id || '?'}`);
    area = (area + end.area) / 2;
    bore = (bore + (Math.PI / 4) * (end.id ** 2)) / 2;
  }

  const density = meta.densityKgM3 ?? settings.densityKgM3 ?? 7850;
  const fluidDensity = meta.fluidDensityKgM3 ?? settings.fluidDensityKgM3 ?? 0;
  const insMm = meta.insulationMm ?? settings.insulationMm ?? 0;
  const insDensity = meta.insulationDensityKgM3 ?? settings.insulationDensityKgM3 ?? 0;
  const explicit = meta.massKg;
  if(![density,fluidDensity,insMm,insDensity].every(v=>Number.isFinite(v)&&v>=0)|| (explicit!=null&&!(Number.isFinite(explicit)&&explicit>=0)))throw Error('Invalid component mass or density.');
  const lenM = (meta.massLengthMm ?? lengthMm) / 1000;
  area=meta.exactMassAreaMm2??area;
  bore=meta.exactFluidAreaMm2??bore;
  const steelKg = explicit ?? area * 1e-6 * lenM * density;
  const fluidKg = bore * 1e-6 * lenM * fluidDensity;
  const insArea = Math.PI * ((od / 2 + insMm) ** 2 - (od / 2) ** 2);
  const insKg = insMm > 0 ? insArea * 1e-6 * lenM * insDensity : 0;
  return { steelKg, fluidKg, insKg, totalKg: steelKg + fluidKg + insKg };
}
