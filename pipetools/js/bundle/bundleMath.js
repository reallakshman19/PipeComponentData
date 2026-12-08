import {resolveMaterialProperties} from '../../../src/engine/props/materialProps.js';
import { solveGc3dKernel } from '../../../src/engine/screening/gc3d.js';
import { evaluateLoopGeometry } from '../../../src/engine/rack/loopGeometry.js';
import { N_PER_LBF } from '../../../src/engine/units.js';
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

// Linked engineering properties are evaluated at the current temperature, rather than
// silently replacing unavailable exact-grade properties with a workbook family.
export function resolveBundleMaterial(row,tempF){
 const link=row.materialLink;
 if(link){const options={...link.options},changed=Math.abs(tempF-link.tOperateF)>1e-6;
  if(changed){if(options.modulusPsi!=null)options.modulusPsi=options.materialCurves?.modulusPsi?undefined:0;if(options.expansionInPer100ft!=null){if(options.materialCurves?.expansion)delete options.expansionInPer100ft;else options.expansionInPer100ft='unavailable';}}
  const p=resolveMaterialProperties(link.material,tempF,link.tInstallF,options);return {ec:p.E_psi===null?null:p.E_psi/1e6,exp:p.expansionInPer100ft,warnings:[...p.warnings,...(changed?['Linked temperature changed; constant supplied properties require a matching temperature or sourced curve.']:[])]};}
 if(row.materialProps)return {ec:row.materialProps.E_psi==null?null:row.materialProps.E_psi/1e6,exp:row.materialProps.expansionInPer100ft,warnings:row.materialProps.warnings??[]};
 return {ec:interpolateValue(SPL2_DB.modulus,row.mat,tempF),exp:interpolateValue(SPL2_DB.expansion,resolveExpansionKey(row.mat),tempF),warnings:[]};
}
export function solveLoop(state) {
  const isSI = state.units === 'SI';
  const lp = state.loop;
  const tempF = convertInp(lp.temp, 'temp', isSI);
  const sa = convertInp(lp.stress, 'stress', isSI);
  const props=resolveBundleMaterial(lp,tempF),ec=props.ec,expRate=props.exp;
  const section=bundlePipeSection(lp);
  const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
  const S = convertInp(lp.s, 'lenLg', isSI);
  const G = convertInp(lp.g, 'lenLg', isSI);
  const H = convertInp(lp.h, 'lenLg', isSI);
  const W = convertInp(lp.w, 'lenLg', isSI);

  if (!ec || !Number.isFinite(expRate) || !(dIn>2*tIn&&tIn>0) || S <= 0 || (lp.model==='LEGACY_WORKBOOK'&&G<=0) || H < 0 || W <= 0 || sa <= 0) {
    return { valid: false, error: ['Positive geometry, material properties, stress, and loop spans are required.',...props.warnings].join(' ') };
  }
  const physical=lp.model!=='LEGACY_WORKBOOK';
  if(physical){
    const frame=evaluateLoopGeometry({anchorFt:S,widthFt:W,heightFt:H,odIn:dIn,wallIn:tIn,modulusPsi:ec*1e6,expansionInPer100ft:expRate,allowablePsi:sa});
    if(frame.stressPsi==null)return {valid:false,error:frame.warnings?.join('; ')??'Invalid geometry.'};
    const I=Math.PI/64*(dIn**4-(dIn-2*tIn)**4),force=Math.max(...frame.anchorReactions.map(n=>Math.abs(n.reaction[0])))/N_PER_LBF;
    return {valid:true,isSI,physical:true,ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(expRate,'exp',isSI),odDisplay:convertOut(dIn,'lenSm',isSI),wallDisplay:convertOut(tIn,'lenSm',isSI),inertiaDisplay:convertOut(I,'inertia',isSI),beta:null,totalLengthDisplay:convertOut(S+2*H,'lenLg',isSI),netExpDisplay:convertOut(expRate*S/100,'lenSm',isSI),fxDisplay:convertOut(force,'force',isSI),fhotDisplay:null,fzDisplay:null,saDisplay:convertOut(frame.stressPsi,'stress',isSI),sbDisplay:null,status:frame.status==='PASSED'?'PASS':'FAIL',warnings:[...props.warnings,...frame.warnings,'Guide distance is not applied in fixed-anchor nominal frame mode.'],canvasDims:{s:S,g:G,h:H,w:W,specs:{nps:lp.nps,sch:lp.sch,tempF:Math.round(tempF),mat:lp.mat}}};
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
  const cfgFric = Number(state.globals.frictionFactor ?? 0.3);
  const cfgWind = convertInp(Number(state.globals.windForce) || 30, 'wind', isSI);
  const cfgFreqC = Number(state.globals.freqFactorC) || 2.45;
  const insDensLbFt3 = convertInp(Number(state.globals.insulationDensity) || 8.112, 'dens', isSI);
  const allowStress=Number(state.globals.rackAllowableStressPsi??20000),minFreq=Number(state.globals.rackMinFrequencyHz??4);
  let hasFailures = false;
  const pipesForCanvas = [];

  const rows = state.rackRows.map((row, idx) => {
    const tempF = convertInp(row.temp??70, 'temp', isSI);
    const ec = interpolateValue(SPL2_DB.modulus, row.mat, tempF);
    const expRate = interpolateValue(SPL2_DB.expansion, resolveExpansionKey(row.mat), tempF);
    const section=bundlePipeSection(row);
    const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
    const insulIn = convertInp(Number(row.insul) || 0, 'lenSm', isSI);
    const startAnch = convertInp(Number(row.startAnch) || 0, 'lenLg', isSI);
    const endAnch = convertInp(row.endAnch??100, 'lenLg', isSI);
    const spacing = convertInp(row.spacing??20, 'lenLg', isSI);
    const guideDist = convertInp(row.guideDist??40, 'lenLg', isSI);
    const loopWidth = convertInp(row.loopWidth??10, 'lenLg', isSI);
    const loopDepth = convertInp(row.loopDepth??15, 'lenLg', isSI);
    if (!(dIn>2*tIn&&tIn>0) || spacing <= 0 || !(ec>0)||!Number.isFinite(expRate)) {hasFailures=true;return { id: row.id, valid: false, status: 'INVALID' };}

    const rOut = dIn / 2;
    const rIn = rOut - tIn;
    const wPipe = (Math.PI * (rOut ** 2 - rIn ** 2) / 144) * 490;
    const wCont = (Math.PI * rIn ** 2 / 144) * 62.4 * (row.sg??1);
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
    const frame=evaluateLoopGeometry({anchorFt:Math.abs(endAnch-startAnch),widthFt:loopWidth,heightFt:loopDepth,odIn:dIn,wallIn:tIn,modulusPsi:ec*1e6,expansionInPer100ft:expRate,allowablePsi:allowStress});
    const stress=frame.stressPsi,force=stress==null?null:Math.max(...frame.anchorReactions.map(n=>Math.abs(n.reaction[0])))/N_PER_LBF;
    const iIn4 = (Math.PI / 64) * (dIn ** 4 - (dIn - 2 * tIn) ** 4);
    const lIn = spacing * 12;
    const freq = lIn > 0 ? (cfgFreqC * Math.PI / 2) * Math.sqrt((ec * 1e6 * iIn4 * 386.4) / ((wOp / 12) * lIn ** 4)) : 0;
    const status = stress==null?'INVALID':freq>=minFreq&&stress<=allowStress?'PASS':'FAIL';
    if (status !== 'PASS') hasFailures = true;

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
      force:force==null?null:convertOut(force,'force',isSI),stress:stress==null?null:convertOut(stress,'stress',isSI),freq,status,
    };
  });

  return { valid: rows.some((r) => r.valid), rows, globalStatus: rows.length === 0 ? '-' : hasFailures ? 'FAIL' : 'PASS', pipesForCanvas };
}

export function solveSimplified(state){
 const isSI=state.units==='SI',h=state.simpHeader,tempF=convertInp(h.temp,'temp',isSI),sa=convertInp(h.sa,'stress',isSI);
 const props=resolveBundleMaterial(h,tempF),ec=props.ec,exp100=props.exp;
 const section=bundlePipeSection(h),d=section.odMm/25.4,t=section.wallMm/25.4;
 if(!(ec>0&&d>2*t&&t>0&&sa>0)||!Number.isFinite(exp100)||!state.simpSegments.length)return {valid:false,error:['Valid material, pipe section, allowable and route required.',...props.warnings].join(' ')};
 const nodes=[{id:'N0',pos:[0,0,0],type:'anchor'}],segments=[],canvasSegments=[],expVector=[0,0,0];let total=0;
 for(const [i,seg] of state.simpSegments.entries()){
  const len=convertInp(seg.len,'lenLg',isSI),axis='XYZ'.indexOf(seg.axis.replace('-','')),sign=seg.axis.startsWith('-')?-1:1;
  if(!(len>0)||axis<0)return {valid:false,error:'Each segment needs a valid signed axis and positive length.'};
  const pos=[...nodes.at(-1).pos];pos[axis]+=sign*len;expVector[axis]+=sign*len*exp100/100;total+=len;
  nodes.push({id:'N'+(i+1),pos,type:i===state.simpSegments.length-1?'anchor':'free'});
  segments.push({id:String(seg.id),startNode:'N'+i,endNode:'N'+(i+1)});canvasSegments.push({axis:'XYZ'[axis],len:sign*len});
 }
 const frame=solveGc3dKernel({unit:'ft',nodes,segments,includeSIF:false,params:{od_in:d,wt_in:t,E_psi:ec*1e6,expansionInPer100ft:exp100,Sa_psi:sa}});
 if(!frame.results?.legResults?.length)return {valid:false,error:frame.warnings?.join('; ')??'Frame unavailable.'};
 const rows=frame.results.legResults.map(l=>({id:l.segmentId,expDisplay:convertOut(l.deltaIn,'lenSm',isSI),momentDisplay:convertOut(l.momentInLbf/12,'moment',isSI),stressDisplay:convertOut(l.SE_psi,'stress',isSI),status:l.ratio<=1?'PASS':'FAIL'}));
 const [dx,dy,dz]=expVector,mag=Math.hypot(...expVector),maxStress=Math.max(...frame.results.legResults.map(l=>l.SE_psi)),force=Math.max(...frame.results.legResults.map(l=>l.forceLbf)),pass=frame.status==='PASSED';
 return {valid:true,isSI,odDisplay:convertOut(d,'lenSm',isSI),wallDisplay:convertOut(t,'lenSm',isSI),ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(exp100,'exp',isSI),inertiaDisplay:convertOut(Math.PI/64*(d**4-(d-2*t)**4),'inertia',isSI),dxDisplay:convertOut(dx,'lenSm',isSI),dyDisplay:convertOut(dy,'lenSm',isSI),dzDisplay:convertOut(dz,'lenSm',isSI),flexU:mag>0?total/mag:null,maxStressDisplay:convertOut(maxStress,'stress',isSI),maxForceDisplay:convertOut(force,'force',isSI),rows,status:pass?'NOMINAL FRAME PASS':'NOMINAL FRAME EXCEEDS LIMIT',pass,canvasSegments,rawDx:dx,rawDy:dy,rawDz:dz,warnings:[...props.warnings,...frame.warnings]};
}

function npsFloat(v) {
  const fracMap = { '½': 0.5, '¾': 0.75, '1¼': 1.25, '1½': 1.5, '2½': 2.5, '3½': 3.5 };
  if (fracMap[v] != null) return fracMap[v];
  return parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
}
