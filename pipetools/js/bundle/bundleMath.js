import { SPL2_DB } from '../../../spl2-bundle/js/spl2/spl2_database.js';
import { calcLoopFromSpreadsheet } from '../../../spl2-bundle/js/spl2/spl2_loop_algo.js';

export const UNIT_MAP = Object.freeze({
  Imperial: Object.freeze({
    temp: '°F', lenSm: 'in', lenLg: 'ft', stress: 'psi', force: 'lbs',
    moment: 'ft-lb', dens: 'lb/ft³', exp: 'in/100ft', mod: 'ksi',
    wind: 'lb/ft²', weight: 'lb/ft', inertia: 'in⁴',
  }),
  SI: Object.freeze({
    temp: '°C', lenSm: 'mm', lenLg: 'm', stress: 'MPa', force: 'N',
    moment: 'N-m', dens: 'kg/m³', exp: 'mm/m', mod: 'MPa',
    wind: 'kg/m²', weight: 'kg/m', inertia: 'mm⁴',
  }),
});

export function sortedNpsList() {
  return Object.keys(SPL2_DB.pipe_schedules)
    .sort((a, b) => npsFloat(a) - npsFloat(b));
}

export function scheduleListForNps(nps) {
  return Object.keys(SPL2_DB.pipe_schedules[nps]?.schedules || {});
}

export function bundlePipeSection(row={}) {
  const ref=row.sectionRef;
  const active=ref&&String(ref.nps)===String(row.nps)&&String(ref.schedule)===String(row.sch);
  const odMm=active?ref.odMm:SPL2_DB.pipe_schedules[row.nps]?.od_in;
  const wallMm=active?ref.wallMm:SPL2_DB.pipe_schedules[row.nps]?.schedules?.[row.sch];
  return {odMm,wallMm,sourceId:active?ref.id:null};
}

export function materialList() {
  return Object.keys(SPL2_DB.modulus.values);
}

export function defaultMaterialKey() {
  return materialList().find((m) => m.includes('Carbon steels, C')) ?? materialList()[0];
}

export function unitLabels(units = 'SI') {
  return UNIT_MAP[units === 'Imperial' ? 'Imperial' : 'SI'];
}

export function convertValue(val, type, toSI, digits = 2) {
  if(val==null||val==='')return val;
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  let next = num;
  if (type === 'temp') next = toSI ? ((num - 32) * 5) / 9 : (num * 9) / 5 + 32;
  else if (type === 'stress') next = toSI ? num / 145.038 : num * 145.038;
  else if (type === 'lenLg') next = toSI ? num / 3.28084 : num * 3.28084;
  else if (type === 'lenSm') next = toSI ? num * 25.4 : num / 25.4;
  else if (type === 'dens') next = toSI ? num * 16.0185 : num / 16.0185;
  else if (type === 'wind') next = toSI ? num * 4.88243 : num / 4.88243;
  return next; // retain precision; rendering owns rounding
}

export function convertInp(val, type, isSI) {
  const num = Number(val);
  if (!isSI || !Number.isFinite(num)) return num;
  if (type === 'temp') return (num * 9) / 5 + 32;
  if (type === 'lenLg') return num * 3.28084;
  if (type === 'lenSm') return num / 25.4;
  if (type === 'stress') return num * 145.038;
  if (type === 'dens') return num * 0.062428;
  if (type === 'wind') return num * 0.204816;
  return num;
}

export function convertOut(val, type, isSI) {
  const num = Number(val);
  if (!Number.isFinite(num)) return num;
  if (type === 'mod') return isSI ? num * 6894.757 : num * 1000;
  if (!isSI) return num;
  if (type === 'temp') return ((num - 32) * 5) / 9;
  if (type === 'lenLg') return num / 3.28084;
  if (type === 'lenSm') return num * 25.4;
  if (type === 'stress') return num / 145.038;
  if (type === 'force') return num * 4.44822;
  if (type === 'moment') return num * 1.35582;
  if (type === 'weight') return num / 1.48816;
  if (type === 'exp') return num * 0.833333;
  if (type === 'inertia') return num * 416231.42;
  return num;
}

export function interpolateValue(table, matKey, targetTemp) {
  if (!table?.values?.[matKey]) return null;
  const temps = table.temperatures;
  const vals = table.values[matKey];
  for (let i = 0; i < temps.length - 1; i += 1) {
    if (temps[i] <= targetTemp && temps[i + 1] >= targetTemp) {
      const [t1, t2, v1, v2] = [temps[i], temps[i + 1], vals[i], vals[i + 1]];
      if (v1 == null || v2 == null) break;
      return t2 === t1 ? v1 : v1 + ((targetTemp - t1) / (t2 - t1)) * (v2 - v1);
    }
  }
  return targetTemp <= temps[0] ? vals[0] : vals[vals.length - 1];
}

export function resolveExpansionKey(mat) {
  const prefix = String(mat ?? '').substring(0, 10).toLowerCase();
  return Object.keys(SPL2_DB.expansion.values).find((k) => k.toLowerCase().includes(prefix))
    || null;
}

export function solveLoop(state) {
  const isSI = state.units === 'SI';
  const lp = state.loop;
  const tempF = convertInp(lp.temp, 'temp', isSI);
  const sa = convertInp(lp.stress, 'stress', isSI);
  const ec = lp.materialProps?.E_psi!=null?lp.materialProps.E_psi/1e6:interpolateValue(SPL2_DB.modulus, lp.mat, tempF);
  const expRate = lp.materialProps?.expansionInPer100ft??interpolateValue(SPL2_DB.expansion, resolveExpansionKey(lp.mat), tempF);
  const section=bundlePipeSection(lp);
  const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
  const S = convertInp(lp.s, 'lenLg', isSI);
  const G = convertInp(lp.g, 'lenLg', isSI);
  const H = convertInp(lp.h, 'lenLg', isSI);
  const W = convertInp(lp.w, 'lenLg', isSI);

  if (!ec || !Number.isFinite(expRate) || !(dIn>2*tIn&&tIn>0) || S <= 0 || G <= 0 || H <= 0 || W <= 0 || sa <= 0) {
    return { valid: false, error: 'Positive geometry, temperature, stress, and loop spans are required.' };
  }
  const res = calcLoopFromSpreadsheet(S, G, H, W, dIn, tIn, ec, expRate, sa);
  return {
    valid: true,
    isSI,
    ecDisplay: convertOut(ec, 'mod', isSI),
    expDisplay: convertOut(expRate, 'exp', isSI),
    odDisplay: convertOut(dIn, 'lenSm', isSI),
    wallDisplay: convertOut(tIn, 'lenSm', isSI),
    inertiaDisplay: convertOut(res.I, 'inertia', isSI),
    beta: res.beta,
    totalLengthDisplay: convertOut(res.L_total, 'lenLg', isSI),
    netExpDisplay: convertOut(res.delta_Lx, 'lenSm', isSI),
    fxDisplay: convertOut(res.Fx, 'force', isSI),
    fhotDisplay: convertOut(res.Fhot, 'force', isSI),
    fzDisplay: convertOut(res.Fz, 'force', isSI),
    saDisplay: convertOut(res.Sa, 'stress', isSI),
    sbDisplay: convertOut(res.Sb, 'stress', isSI),
    status: res.status,
    canvasDims: { s: S, g: G, h: H, w: W, specs: { nps: lp.nps, sch: lp.sch, tempF: Math.round(tempF), mat: lp.mat } },
  };
}

export function solveRack(state) {
  const isSI = state.units === 'SI';
  const cfgFric = Number(state.globals.frictionFactor) || 0.3;
  const cfgWind = convertInp(Number(state.globals.windForce) || 30, 'wind', isSI);
  const cfgFreqC = Number(state.globals.freqFactorC) || 2.45;
  const insDensLbFt3 = convertInp(Number(state.globals.insulationDensity) || 8.112, 'dens', isSI);
  const allowStress = 20000;
  let hasFailures = false;
  const pipesForCanvas = [];

  const rows = state.rackRows.map((row, idx) => {
    const tempF = convertInp(Number(row.temp) || 70, 'temp', isSI);
    const ec = interpolateValue(SPL2_DB.modulus, row.mat, tempF);
    const expRate = interpolateValue(SPL2_DB.expansion, resolveExpansionKey(row.mat), tempF);
    const section=bundlePipeSection(row);
    const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
    const insulIn = convertInp(Number(row.insul) || 0, 'lenSm', isSI);
    const startAnch = convertInp(Number(row.startAnch) || 0, 'lenLg', isSI);
    const endAnch = convertInp(Number(row.endAnch) || 100, 'lenLg', isSI);
    const spacing = convertInp(Number(row.spacing) || 20, 'lenLg', isSI);
    const guideDist = convertInp(Number(row.guideDist) || 40, 'lenLg', isSI);
    const loopWidth = convertInp(Number(row.loopWidth) || 10, 'lenLg', isSI);
    const loopDepth = convertInp(Number(row.loopDepth) || 15, 'lenLg', isSI);
    if (!(dIn>2*tIn&&tIn>0) || spacing <= 0 || !(ec>0)||!Number.isFinite(expRate)) {hasFailures=true;return { id: row.id, valid: false, status: 'INVALID' };}

    const rOut = dIn / 2;
    const rIn = rOut - tIn;
    const wPipe = (Math.PI * (rOut ** 2 - rIn ** 2) / 144) * 490;
    const wCont = (Math.PI * rIn ** 2 / 144) * 62.4 * (Number(row.sg) || 1);
    const wIns = (Math.PI * ((rOut + insulIn) ** 2 - rOut ** 2) / 144) * (insDensLbFt3 > 0 ? insDensLbFt3 : 12);
    const wHydro = (Math.PI * rIn ** 2 / 144) * 62.4;
    const wOp = wPipe + wIns + wCont;
    const noBents = Math.max(1, Math.ceil(Math.abs(endAnch - startAnch) / spacing));
    const deadBent = (wPipe + wIns) * spacing;
    const opBent = wOp * spacing;
    const hydroBent = (wPipe + wIns + wHydro) * spacing;
    const fricBent = opBent * cfgFric;
    const fricAnch = fricBent * noBents;
    const windBent = (dIn / 12) * spacing * cfgWind;
    const thermalDisp = (Math.abs(endAnch - startAnch) / 100) * expRate;

    const gDist = guideDist > 0 ? guideDist : Math.abs(endAnch - startAnch) / 2;
    const res = calcLoopFromSpreadsheet(gDist * 2, gDist, loopDepth, loopWidth, dIn, tIn, ec, expRate, allowStress);
    const stress = Math.max(res.Sa, res.Sb);
    const iIn4 = (Math.PI / 64) * (dIn ** 4 - (dIn - 2 * tIn) ** 4);
    const lIn = spacing * 12;
    const freq = lIn > 0 ? (cfgFreqC * Math.PI / 2) * Math.sqrt((ec * 1e6 * iIn4 * 386.4) / ((wOp / 12) * lIn ** 4)) : 0;
    const status = freq >= 4 && stress < allowStress ? 'PASS' : 'FAIL';
    if (status === 'FAIL') hasFailures = true;

    pipesForCanvas.push({
      nps: row.nps, lineNo: idx + 1, od_in: dIn, insul_in: insulIn,
      spacing_ft: spacing, loopWidth, loopDepth, guideDist, startAnch, endAnch, w_op: wOp, spanFreq: freq,
    });

    return {
      id: row.id, valid: true, allowStress: convertOut(allowStress, 'stress', isSI),
      od: convertOut(dIn, 'lenSm', isSI), thk: convertOut(tIn, 'lenSm', isSI),
      pipeWt: convertOut(wPipe, 'weight', isSI), contWt: convertOut(wCont, 'weight', isSI),
      insWt: convertOut(wIns, 'weight', isSI), hydroWt: convertOut(wHydro, 'weight', isSI),
      noBents, expRate: convertOut(expRate, 'exp', isSI), deadBent: convertOut(deadBent, 'force', isSI),
      opBent: convertOut(opBent, 'force', isSI), hydroBent: convertOut(hydroBent, 'force', isSI),
      fricBent: convertOut(fricBent, 'force', isSI), fricAnch: convertOut(fricAnch, 'force', isSI),
      windBent: convertOut(windBent, 'force', isSI), thermalDisp: convertOut(thermalDisp, 'lenSm', isSI),
      force: convertOut(res.Fx, 'force', isSI), stress: convertOut(stress, 'stress', isSI), freq, status,
    };
  });

  return { valid: rows.some((r) => r.valid), rows, globalStatus: rows.length === 0 ? '-' : hasFailures ? 'FAIL' : 'PASS', pipesForCanvas };
}

export function solveSimplified(state) {
  const isSI = state.units === 'SI';
  const hdr = state.simpHeader;
  const tempF = convertInp(hdr.temp, 'temp', isSI);
  const sa = convertInp(hdr.sa, 'stress', isSI);
  const ec = interpolateValue(SPL2_DB.modulus, hdr.mat, tempF);
  const exp100 = interpolateValue(SPL2_DB.expansion, resolveExpansionKey(hdr.mat), tempF);
  const section=bundlePipeSection(hdr);
  const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;

  if (!ec || !Number.isFinite(exp100) || !(dIn>2*tIn&&tIn>0) || sa <= 0 || !state.simpSegments.length) {
    return { valid: false, error: 'Valid pipe schedule, temperature, allowable stress, and routing legs are required.' };
  }

  const iIn4 = (Math.PI / 64) * (dIn ** 4 - (dIn - 2 * tIn) ** 4);
  const zIn3 = iIn4 / (dIn / 2);
  const alpha = exp100 / 100;
  let lx = 0; let ly = 0; let lz = 0;
  const canvasSegments = [];
  const legPrep = state.simpSegments.map((seg) => {
    const len = convertInp(Number(seg.len) || 0, 'lenLg', isSI);
    if (seg.axis.includes('X')) lx += len;
    if (seg.axis.includes('Y')) ly += len;
    if (seg.axis.includes('Z')) lz += len;
    canvasSegments.push({ axis: seg.axis.replace('-', ''), len: seg.axis.includes('-') ? -len : len });
    return { id: seg.id, axis: seg.axis, len, expContrib: len * alpha };
  });

  const L = lx + ly + lz;
  if (L <= 0) return { valid: false, error: 'Total routing length must be greater than zero.' };
  const [dx, dy, dz] = [lx * alpha, ly * alpha, lz * alpha];
  const dTotal = Math.hypot(dx, dy, dz);
  const flexU = dTotal > 0 ? L / dTotal : 0;
  const sysFactor = (0.016 * dIn * dTotal) / (L ** 2);
  const maxStress = ec * 1e6 * sysFactor;
  const maxMomentInLb = maxStress * zIn3;
  const maxForceLb = maxMomentInLb / ((L / legPrep.length) * 12);

  let anyFail = false;
  const rows = legPrep.map((leg) => {
    const ratio = leg.len > 0 ? (L / legPrep.length) / leg.len : 1;
    const rowStress = Math.min(maxStress * ratio, maxStress * 1.5);
    const rowMoment = (rowStress * zIn3) / 12;
    const status = rowStress <= sa ? 'PASS' : 'FAIL';
    if (status === 'FAIL') anyFail = true;
    return {
      id: leg.id, expDisplay: convertOut(leg.expContrib, 'lenSm', isSI),
      momentDisplay: convertOut(rowMoment, 'moment', isSI),
      stressDisplay: convertOut(rowStress, 'stress', isSI), status,
    };
  });

  const pass = !anyFail && sysFactor <= 0.03 && maxStress <= sa;
  return {
    valid: true, isSI, odDisplay: convertOut(dIn, 'lenSm', isSI), wallDisplay: convertOut(tIn, 'lenSm', isSI),
    ecDisplay: convertOut(ec, 'mod', isSI), expDisplay: convertOut(exp100, 'exp', isSI),
    inertiaDisplay: convertOut(iIn4, 'inertia', isSI),
    dxDisplay: convertOut(dx, 'lenSm', isSI), dyDisplay: convertOut(dy, 'lenSm', isSI), dzDisplay: convertOut(dz, 'lenSm', isSI),
    flexU, sysFactor, maxStressDisplay: convertOut(maxStress, 'stress', isSI),
    maxForceDisplay: convertOut(maxForceLb, 'force', isSI),
    rows, status: pass ? 'SYSTEM PASS - FLEXIBLE' : 'SYSTEM FAIL - EXCEEDS LIMITS', pass,
    canvasSegments, rawDx: dx, rawDy: dy, rawDz: dz,
  };
}

function npsFloat(v) {
  const fracMap = { '½': 0.5, '¾': 0.75, '1¼': 1.25, '1½': 1.5, '2½': 2.5, '3½': 3.5 };
  if (fracMap[v] != null) return fracMap[v];
  return parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
}
