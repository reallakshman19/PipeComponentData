import { PSI_TO_MPA } from '../units.js';
import { readFinite } from '../../validation/preSolveChecks.js';
import { circularSection } from './sectionProps.js';

export const B165_RATINGS_PSI = Object.freeze({
  '150#': [[-20, 285], [100, 285], [200, 260], [300, 230], [400, 200], [500, 170], [600, 140], [700, 110], [800, 80]],
  '300#': [[-20, 740], [100, 740], [200, 680], [300, 655], [400, 635], [500, 605], [600, 570], [700, 530], [800, 410]],
  '600#': [[-20, 1480], [100, 1480], [200, 1360], [300, 1310], [400, 1265], [500, 1205], [600, 1135], [700, 1060], [800, 825]],
});

const FLANGE_RATIO = Object.freeze({ 150: 1.5, 300: 1.75, 400: 1.85, 600: 2.0, 900: 2.0, 1500: 2.0, 2500: 2.25 });
const SCH_ALIAS = new Map([['STANDARD', 'STD'], ['XH', 'XS']]);
const readTag = (node) => (node && typeof node === 'object' && 'value' in node ? node.value : node);

export function parseNps(raw) {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const clean = String(raw ?? '').replace(/([½¼¾⅛⅜⅝⅞])/g, (_,f)=>' '+({'½':'1/2','¼':'1/4','¾':'3/4','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'}[f])).replace(/["'\s]+/g, ' ').replace(/^0\+/, '').trim();
  if (!clean) return null;
  const direct = Number(clean);
  if (Number.isFinite(direct)) return direct;
  const plus = /^(\d+)\+(\d+)\/(\d+)$/.exec(clean);
  if (plus && Number(plus[3])) return Number(plus[1]) + Number(plus[2]) / Number(plus[3]);
  const space = /^(\d+)\s+(\d+)\/(\d+)$/.exec(clean);
  if (space && Number(space[3])) return Number(space[1]) + Number(space[2]) / Number(space[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(clean);
  if (frac && Number(frac[2])) return Number(frac[1]) / Number(frac[2]);
  return null;
}

export function normalizeSchedule(sch = '40') {
  const s = String(sch ?? '40').trim().toUpperCase().replace(/^SCH(?:EDULE)?[\s.-]*/i, '');
  return SCH_ALIAS.get(s) || (/^\d+\.0+$/.test(s)?String(Number(s)):s);
}

export function normalizeClass(cls = '150#') {
  const m = /(\d+)/.exec(String(cls ?? ''));
  return m ? m[1] : '';
}

export function resolveCatalogPipe(sizeNps, schedule = '40', assets = {}) {
  const nps = parseNps(sizeNps);
  const sch = normalizeSchedule(schedule);
  const rows = Array.isArray(assets.pipeRows) ? assets.pipeRows : [];
  if (nps === null || !sch) return { missing: true, dataSource: 'MISSING_DATA', odMm: null, wallMm: null, OD: null, wallIn: null };
  const candidates = rows.filter((r) => {
    const rn = parseNps(r.nps);
    return rn !== null && Math.abs(rn - nps) < 1e-6 && normalizeSchedule(r.schedule) === sch;
  });
  const exact=candidates[0];
  if (!exact) return { missing: true, dataSource: 'MISSING_DATA', odMm: null, wallMm: null, OD: null, wallIn: null };
  const odMm = readFinite(readTag(exact.odMm ?? exact.dimensions?.odMm));
  const wallMm = readFinite(readTag(exact.wallMm ?? exact.dimensions?.wallMm));
  const OD = odMm / 25.4;
  const wallIn = wallMm / 25.4;
  const sec = circularSection({ od: OD, wall: wallIn });
  const conflicting=candidates.some(r=>{const d=readFinite(readTag(r.odMm??r.dimensions?.odMm)),t=readFinite(readTag(r.wallMm??r.dimensions?.wallMm));return d!==odMm||t!==wallMm;});
  if(conflicting)return {missing:true,dataSource:'CONFLICTING_EXACT_RECORDS',sourceIds:candidates.map(r=>r.id),odMm:null,wallMm:null,OD:null,wallIn:null};
  if (!sec) return { missing: true, dataSource: 'INVALID_SECTION', odMm, wallMm, OD, wallIn, sourceId: exact.id ?? null, source: exact.source??exact.provenance?.source??null, schedule:exact.schedule, nps, weightKgPerM:readFinite(readTag(exact.weightKgPerM)), provenance:exact.provenance??null };
  return { missing: false, dataSource: 'pipedata-db', odMm, wallMm, OD, wallIn, I: sec.inertia, Z: sec.sectionModulus, A: sec.area, r2: sec.meanRadius, sourceId: exact.id ?? null, source:exact.source??exact.provenance?.source??null,schedule:exact.schedule,nps,weightKgPerM:readFinite(readTag(exact.weightKgPerM)),provenance:exact.provenance??null };
}

export function resolveCatalogFlange(line = {}, assets = {}) {
  if (line.hasFlange === false) return { missing: false, applicable: false, flangeOdMm: 0, flgRadIn: 0, dataSource: 'none' };
  const overrideMm = readFinite(line.flangeOdMm);
  if (overrideMm !== null && overrideMm > 0) {
    return { missing: false, applicable: true, flangeOdMm: overrideMm, flgRadIn: overrideMm / 50.8, dataSource: 'explicit' };
  }
  const nps = parseNps(line.sizeNps);
  const cls = normalizeClass(line.flange || '150#');
  const rows = Array.isArray(assets.flangeRows) ? assets.flangeRows : [];
  const matches = nps === null || !cls ? [] : rows.filter((r) => {
    const rn = parseNps(r.nps);
    const od = readFinite(readTag(r.flangeOdMm ?? r.dimensions?.outerDiaMm));
    return rn !== null && Math.abs(rn - nps) < 1e-6 && normalizeClass(r.classRating) === cls && od > 0;
  });
  const pref = matches.find((r) => String(r.subtype || '').toUpperCase() === 'WN') ?? matches[0] ?? null;
  if (pref) {
    const odMm = readFinite(readTag(pref.flangeOdMm ?? pref.dimensions?.outerDiaMm));
    return { missing: false, applicable: true, flangeOdMm: odMm, flgRadIn: odMm / 50.8, dataSource: 'pipedata-db', sourceId: pref.id ?? null, source:pref.source??pref.provenance?.source??null,provenance:pref.provenance??null };
  }
  if (line.allowFlangeRatioEstimate && nps > 0) {
    const radIn = (nps * (FLANGE_RATIO[Number(cls)] ?? 1.5)) / 2;
    return { missing: false, applicable: true, flangeOdMm: radIn * 50.8, flgRadIn: radIn, dataSource: 'ESTIMATE_B16_5_RATIO' };
  }
  return { missing: true, applicable: true, flangeOdMm: null, flgRadIn: null, dataSource: 'MISSING_DATA' };
}

export function resolveFlangePressureBasis(spec = {}, assets = {}) {
  const userPsi = readFinite(spec.ratingPsi);
  const userGasketMm = readFinite(spec.gasketDiameterMm);
  const cls = `${normalizeClass(spec.class || '150') || '150'}#`;
  const table = B165_RATINGS_PSI[cls];
  let ratingPsi = userPsi > 0 ? userPsi : null;
  let ratingSource = ratingPsi !== null ? 'USER_OVERRIDE' : 'UNAVAILABLE';
  if (ratingPsi === null && spec.allowScreeningTable === true && table) {
    const temp = readFinite(spec.temperatureF) ?? 100;
    ratingPsi = interpCurve(table, temp);
    ratingSource = ratingPsi > 0 ? 'ASME_B16_5_SCREENING_TABLE' : 'UNAVAILABLE';
  }
  const gasketGIn = userGasketMm > 0 ? userGasketMm / 25.4 : readFinite(spec.gasketGIn);
  const gasketSource = gasketGIn > 0 ? (userGasketMm > 0 ? 'USER_OVERRIDE' : 'SPEC_INPUT') : 'UNAVAILABLE';
  return { ratingPsi, gasketGIn, ratingSource, gasketSource, ratingMPa: ratingPsi ? ratingPsi * PSI_TO_MPA : null };
}

function interpCurve(curve, t) {
  if(!Number.isFinite(t)||t<curve[0][0]||t>curve.at(-1)[0])return null;
  for (let i = 0; i < curve.length - 1; i += 1) {
    if (t >= curve[i][0] && t <= curve[i + 1][0]) {
      const [x1, y1] = curve[i];
      const [x2, y2] = curve[i + 1];
      return x2 === x1 ? y1 : y1 + ((t - x1) / (x2 - x1)) * (y2 - y1);
    }
  }
  return null;
}
