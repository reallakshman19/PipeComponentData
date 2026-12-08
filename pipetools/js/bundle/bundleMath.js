import { resolveCatalogPipe, parseNps, normalizeSchedule } from '../../../src/engine/props/catalogBridge.js';
import { solveSpatialFrameKernel } from '../../../src/engine/frame/solveSpatialFrame.js';
import { interpolateMaterialTable, resolveExpansionTableKey, resolveMaterialThermalProps } from '../../../src/engine/props/materialProps.js';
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

export function sortedNpsList(rows=[]){
  const bySize=new Map(Object.keys(SPL2_DB.pipe_schedules).map(k=>[parseNps(k),k]));
  for(const r of rows){const n=parseNps(r.nps);if(n>0&&!bySize.has(n))bySize.set(n,String(r.nps));}
  return [...bySize.entries()].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
}

export function scheduleListForNps(nps,rows=[]){
  const keys=Object.keys(SPL2_DB.pipe_schedules[nps]?.schedules||{}),map=new Map(keys.map(k=>[normalizeSchedule(k),k]));
  for(const r of rows)if(parseNps(r.nps)===parseNps(nps)&&r.schedule&&!map.has(normalizeSchedule(r.schedule)))map.set(normalizeSchedule(r.schedule),String(r.schedule));
  return [...map.values()];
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
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  let next = num;
  if (type === 'temp') next = toSI ? ((num - 32) * 5) / 9 : (num * 9) / 5 + 32;
  else if (type === 'stress') next = toSI ? num / 145.038 : num * 145.038;
  else if (type === 'lenLg') next = toSI ? num / (1 / 0.3048) : num * (1 / 0.3048);
  else if (type === 'lenSm') next = toSI ? num * 25.4 : num / 25.4;
  else if (type === 'dens') next = toSI ? num * 16.0185 : num / 16.0185;
  else if (type === 'wind') next = toSI ? num * 4.88243 : num / 4.88243;
  return next;
}

export function convertInp(val, type, isSI) {
  const num = Number(val);
  if (!isSI || !Number.isFinite(num)) return num;
  if (type === 'temp') return (num * 9) / 5 + 32;
  if (type === 'lenLg') return num * (1 / 0.3048);
  if (type === 'lenSm') return num / 25.4;
  if (type === 'stress') return num * 145.038;
  if (type === 'dens') return num / 16.0185;
  if (type === 'wind') return num / 4.88243;
  return num;
}

export function convertOut(val, type, isSI) {
  const num = Number(val);
  if (!Number.isFinite(num)) return num;
  if (type === 'mod') return isSI ? num * 6894.757 : num * 1000;
  if (!isSI) return num;
  if (type === 'temp') return ((num - 32) * 5) / 9;
  if (type === 'lenLg') return num / (1 / 0.3048);
  if (type === 'lenSm') return num * 25.4;
  if (type === 'stress') return num / 145.038;
  if (type === 'force') return num * 4.44822;
  if (type === 'moment') return num * 1.35582;
  if (type === 'weight') return num * 1.48816394357;
  if (type === 'exp') return num * 0.833333;
  if (type === 'inertia') return num * 416231.42;
  return num;
}

export function interpolateValue(table,matKey,targetTemp){return interpolateMaterialTable(table,matKey,targetTemp);}
export function resolveExpansionKey(mat){return resolveExpansionTableKey(mat);}
function resolveBundleSection(state, row) {
  const source = state.handoffSource;
  if (source && source.nps === row.nps && source.schedule === row.sch) {
    return { dIn: source.odMm / 25.4, tIn: source.wallMm / 25.4,sourceId:source.id,basis:'SELECTED_DB_RECORD' };
  }
  const db=resolveCatalogPipe(row.nps,row.sch,{pipeRows:state.pipeCatalogRows});
  if(!db.missing)return {dIn:db.OD,tIn:db.wallIn,sourceId:db.sourceId,source:db.source,basis:'NORMALIZED_DB'};
  if(db.dataSource==='INVALID_SECTION'||db.dataSource==='CONFLICTING_EXACT_RECORDS')return {dIn:0,tIn:0,basis:db.dataSource};
  return { dIn: (SPL2_DB.pipe_schedules[row.nps]?.od_in || 0) / 25.4,
    tIn: (SPL2_DB.pipe_schedules[row.nps]?.schedules?.[row.sch] || 0) / 25.4,basis:'LEGACY_SPL2_CATALOG' };
}

export function solveLoop(state) {
  const isSI = state.units === 'SI';
  const lp = state.loop;
  const tempF = convertInp(lp.temp, 'temp', isSI);
  const sa = convertInp(lp.stress, 'stress', isSI);
  const installF=convertInp(lp.installTemp??state.globals.ambientTemp,'temp',isSI);
  const mat=resolveMaterialThermalProps(lp.mat,tempF,installF),ec=mat?.E_psi/1e6,ecInstall=mat?.referenceE_psi/1e6,expRate=mat?.expansionInPer100ft;
  const { dIn, tIn, basis,sourceId } = resolveBundleSection(state, lp);
  const S = convertInp(lp.s, 'lenLg', isSI);
  const G = convertInp(lp.g, 'lenLg', isSI);
  const H = convertInp(lp.h, 'lenLg', isSI);
  const W = convertInp(lp.w, 'lenLg', isSI);

  if (!(ec > 0) || !(ecInstall > 0) || !Number.isFinite(expRate) || dIn <= 0 || tIn <= 0 || 2 * tIn >= dIn || S <= 0 || G <= 0 || H <= 0 || W <= 0 || sa <= 0) {
    return { valid: false, error: 'Positive geometry, temperature, stress, and loop spans are required.' };
  }
  const radiusFt = 1.5 * dIn / 12;
  if (H < 2 * radiusFt || W < 2 * radiusFt) return { valid: false, error: 'Loop dimensions do not accommodate the assumed bend radius.' };
  const res = calcLoopFromSpreadsheet(S, G, H, W, dIn, tIn, ecInstall, expRate, sa);
  const governing = Math.max(Math.abs(res.Sa), Math.abs(res.Sb));
  return {
    valid: true,
    isSI, sectionBasis:basis,sourceId,materialBasis:mat,
    warnings:basis==='LEGACY_SPL2_CATALOG'?['Legacy SPL2 pipe dimensions used; exact normalized DB row unavailable.']:[],
    ecDisplay: convertOut(ecInstall, 'mod', isSI), hotModulusDisplay: convertOut(ec, 'mod', isSI),
    expDisplay: convertOut(expRate, 'exp', isSI),
    odDisplay: convertOut(dIn, 'lenSm', isSI),
    wallDisplay: convertOut(tIn, 'lenSm', isSI),
    inertiaDisplay: convertOut(res.I, 'inertia', isSI),
    beta: res.beta,
    totalLengthDisplay: convertOut(res.L_total, 'lenLg', isSI),
    netExpDisplay: convertOut(res.delta_Lx, 'lenSm', isSI),
    fxDisplay: convertOut(res.Fx, 'force', isSI),
    fhotDisplay: convertOut(res.Fx * ec / ecInstall, 'force', isSI),
    fzDisplay: convertOut(res.Fz, 'force', isSI),
    saDisplay: convertOut(res.Sa, 'stress', isSI),
    sbDisplay: convertOut(res.Sb, 'stress', isSI),
    governingStressDisplay: convertOut(governing, 'stress', isSI), utilization: governing / sa,
    status: governing <= sa ? 'PASS' : 'FAIL',
    canvasDims: { s: S, g: G, h: H, w: W, specs: { nps: lp.nps, sch: lp.sch, tempF: Math.round(tempF), mat: lp.mat } },
  };
}

export function solveRack(state) {
  const isSI = state.units === 'SI';
  const cfgFric = Number(state.globals.frictionFactor ?? 0.3);
  const cfgWind = convertInp(state.globals.windForce, 'wind', isSI);
  const cfgFreqC = Number(state.globals.freqFactorC);
  const insDensLbFt3 = convertInp(state.globals.insulationDensity, 'dens', isSI);
  const allowStress=Number(state.globals.rackAllowableStressPsi??20000),minFrequency=Number(state.globals.rackMinFrequencyHz??4);
  let hasFailures = false;
  const pipesForCanvas = [];

  const rows = state.rackRows.map((row, idx) => {
    const tempF=convertInp(row.temp,'temp',isSI);
    const mat = resolveMaterialThermalProps(row.mat,tempF,convertInp(state.globals.ambientTemp,'temp',isSI));
    const ec=mat?.E_psi/1e6;
    const expRate=mat?.expansionInPer100ft;
    const { dIn, tIn } = resolveBundleSection(idx === 0 ? state : { ...state, handoffSource: null }, row);
    const insulIn = convertInp(Number(row.insul) || 0, 'lenSm', isSI);
    const startAnch = convertInp(Number(row.startAnch) || 0, 'lenLg', isSI);
    const endAnch=convertInp(row.endAnch,'lenLg',isSI);
    const spacing=convertInp(row.spacing,'lenLg',isSI);
    const guideDist=convertInp(row.guideDist,'lenLg',isSI);
    const loopWidth=convertInp(row.loopWidth,'lenLg',isSI);
    const loopDepth=convertInp(row.loopDepth,'lenLg',isSI);
    if (!mat || dIn <= 0 || tIn <= 0 || 2*tIn>=dIn || !(spacing>0&&endAnch>startAnch&&loopWidth>0&&loopDepth>0&&allowStress>0&&minFrequency>=0) || ![insulIn,cfgWind,cfgFric,cfgFreqC,insDensLbFt3,Number(row.sg)].every(v=>Number.isFinite(v)&&v>=0)) return { id: row.id, valid: false, status: 'INVALID' };

    const rOut = dIn / 2;
    const rIn = rOut - tIn;
    const wPipe = (Math.PI * (rOut ** 2 - rIn ** 2) / 144) * 490;
    const wCont = (Math.PI * rIn ** 2 / 144) * 62.4 * Number(row.sg ?? 1);
    const wIns = (Math.PI * ((rOut + insulIn) ** 2 - rOut ** 2) / 144) * insDensLbFt3;
    const wHydro = (Math.PI * rIn ** 2 / 144) * 62.4;
    const wOp = wPipe + wIns + wCont;
    const noBents = Math.max(1, Math.ceil(Math.abs(endAnch - startAnch) / spacing));
    const deadBent = (wPipe + wIns) * spacing;
    const opBent = wOp * spacing;
    const hydroBent = (wPipe + wIns + wHydro) * spacing;
    const fricBent = opBent * cfgFric;
    const fricAnch = fricBent * noBents;
    const windBent = ((dIn + 2 * insulIn) / 12) * spacing * cfgWind;
    const thermalDisp = (Math.abs(endAnch - startAnch) / 100) * expRate;

    const gDist = guideDist > 0 ? guideDist : Math.abs(endAnch - startAnch) / 2;
    const res = calcLoopFromSpreadsheet(gDist * 2, gDist, loopDepth, loopWidth, dIn, tIn, ec, expRate, allowStress);
    const stress = Math.max(Math.abs(res.Sa), Math.abs(res.Sb));
    const iIn4 = (Math.PI / 64) * (dIn ** 4 - (dIn - 2 * tIn) ** 4);
    const lIn = spacing * 12;
    const freq = lIn > 0 ? (cfgFreqC * Math.PI / 2) * Math.sqrt((ec * 1e6 * iIn4 * 386.4) / ((wOp / 12) * lIn ** 4)) : 0;
    const status = freq >= minFrequency && stress <= allowStress ? 'PASS' : 'FAIL';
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

  return { valid: rows.some((r) => r.valid), rows, globalStatus: rows.length === 0 ? '-' : hasFailures || rows.some((r) => !r.valid) ? 'FAIL' : 'PASS', pipesForCanvas };
}

export function solveSimplified(state){
  const isSI=state.units==='SI',hdr=state.simpHeader,tempF=convertInp(hdr.temp,'temp',isSI),installF=convertInp(state.globals.ambientTemp,'temp',isSI),sa=convertInp(hdr.sa,'stress',isSI);
  const mat=resolveMaterialThermalProps(hdr.mat,tempF,installF),{dIn,tIn}=resolveBundleSection(state,hdr);
  if(!mat||!(dIn>2*tIn&&tIn>0&&sa>0)||!state.simpSegments.length)return {valid:false,error:'Physical section, material, allowable and routing are required.'};
  const restraint=v=>v==='FREE'?'FREE':'ANCHOR';
  const nodes=[{id:'N0',x:0,y:0,z:0,restraint:restraint(hdr.startRestraint)}],segments=[],canvasSegments=[];
  let p=[0,0,0],totalLengthFt=0;
  for(const [i,seg] of state.simpSegments.entries()){
    const len=convertInp(seg.len,'lenLg',isSI),axis=String(seg.axis),k='XYZ'.indexOf(axis.replace(/^-/,'')),sign=axis.startsWith('-')?-1:1;
    if(!(Number.isFinite(len)&&len>0&&k>=0&&/^-?[XYZ]$/.test(axis)))return {valid:false,error:'Every routing leg needs a signed Cartesian axis and positive length.'};
    const next=[...p];next[k]+=sign*len*304.8;totalLengthFt+=len;
    nodes.push({id:'N'+(i+1),x:next[0],y:next[1],z:next[2],restraint:i===state.simpSegments.length-1?restraint(hdr.endRestraint):'FREE'});
    segments.push({id:String(seg.id),type:'PIPE',startNodeId:'N'+i,endNodeId:'N'+(i+1),diameter:dIn*25.4,thickness:tIn*25.4,material:hdr.mat,meta:{modulusMPa:mat.E_MPa,thermalStrain:mat.thermalStrain}});
    canvasSegments.push({axis:axis.replace('-',''),len:sign*len});p=next;
  }
  let result;
  try{result=solveSpatialFrameKernel({unit:'mm',nodes,segments},{loadCase:'THERMAL_ONLY'});}catch(e){return {valid:false,error:e.message,canvasSegments};}
  const els=result.results.elementResults,nodesOut=result.results.nodeResults,ratioMPa=sa*0.006894757293168;
  const rows=state.simpSegments.map(seg=>{
    const e=els[String(seg.id)],peak=e.sectionRecovery.governing,stress=peak.nominalEquivalentStressMPa;
    return {id:seg.id,expDisplay:convertOut(convertInp(seg.len,'lenLg',isSI)*mat.expansionInPer100ft/100,'lenSm',isSI),
      momentDisplay:isSI?peak.bendingResultantNmm/1000:peak.bendingResultantNmm/(4.4482216152605*304.8),
      stressDisplay:isSI?stress:stress/0.006894757293168,status:stress<=ratioMPa?'WITHIN SCREEN':'EXCEEDS SCREEN'};
  });
  const maxStress=Math.max(...Object.values(els).map(e=>e.nominalMaxEquivalentStressMPa)),maxForce=Math.max(...Object.values(nodesOut).map(n=>Math.hypot(...n.reaction.slice(0,3))));
  const [dx,dy,dz]=p.map(v=>v*mat.thermalStrain/25.4),actualEnd=nodesOut[nodes.at(-1).id].displacement.slice(0,3);
  const pass=maxStress<=ratioMPa;
  return {valid:true,isSI,odDisplay:convertOut(dIn,'lenSm',isSI),wallDisplay:convertOut(tIn,'lenSm',isSI),ecDisplay:convertOut(mat.E_psi/1e6,'mod',isSI),expDisplay:convertOut(mat.expansionInPer100ft,'exp',isSI),
    inertiaDisplay:convertOut(Math.PI/64*(dIn**4-(dIn-2*tIn)**4),'inertia',isSI),
    dxDisplay:convertOut(dx,'lenSm',isSI),dyDisplay:convertOut(dy,'lenSm',isSI),dzDisplay:convertOut(dz,'lenSm',isSI),
    actualEndDisplacement:actualEnd.map(v=>isSI?v:v/25.4),flexU:null,sysFactor:maxStress/ratioMPa,utilization:maxStress/ratioMPa,
    maxStressDisplay:isSI?maxStress:maxStress/0.006894757293168,maxForceDisplay:isSI?maxForce:maxForce/4.4482216152605,
    rows,status:pass?'WITHIN NOMINAL STRESS SCREEN':'EXCEEDS NOMINAL STRESS SCREEN',pass,canvasSegments,rawDx:dx,rawDy:dy,rawDz:dz,
    structuralResult:result.results,source:'CONNECTED_THERMAL_FRAME',warnings:['Linear elastic, straight centreline segments; nominal thermal stress comparison, not ASME B31.3 displacement stress range.']};
}

function npsFloat(v) {
  const fracMap = { '½': 0.5, '¾': 0.75, '1¼': 1.25, '1½': 1.5, '2½': 2.5, '3½': 3.5 };
  if (fracMap[v] != null) return fracMap[v];
  return parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
}
