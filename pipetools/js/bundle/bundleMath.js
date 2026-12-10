import {resolveCatalogPipe,parseNps,normalizeSchedule} from '../../../src/engine/props/catalogBridge.js';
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

export function sortedNpsList(rows=[]){
 const sizes=new Map(Object.keys(SPL2_DB.pipe_schedules).map(k=>[parseNps(k),k]));
 for(const r of rows){const n=parseNps(r.nps);if(n>0&&!sizes.has(n))sizes.set(n,String(r.nps));}
 return [...sizes].sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
}
export function scheduleListForNps(nps,rows=[]){
 const sizes=Object.keys(SPL2_DB.pipe_schedules).find(k=>parseNps(k)===parseNps(nps)),map=new Map(Object.keys(SPL2_DB.pipe_schedules[sizes]?.schedules??{}).map(k=>[normalizeSchedule(k),k]));
 for(const r of rows)if(parseNps(r.nps)===parseNps(nps)&&r.schedule&&!map.has(normalizeSchedule(r.schedule)))map.set(normalizeSchedule(r.schedule),String(r.schedule));
 return [...map.values()];
}
export function bundlePipeSection(row={},rows=[]){
 const ref=row.sectionRef,active=ref&&parseNps(ref.nps)===parseNps(row.nps)&&normalizeSchedule(ref.schedule)===normalizeSchedule(row.sch);
 if(active)return {odMm:ref.odMm,wallMm:ref.wallMm,sourceId:ref.id??null,basis:ref.sectionBasis??'SELECTED_DB_RECORD',weightKgPerM:ref.dryWeightKgPerM??null,warnings:row.handoffMaterialWarning?[row.handoffMaterialWarning]:[]};
 const db=resolveCatalogPipe(row.nps,row.sch,{pipeRows:rows});
 if(!db.missing)return {odMm:db.odMm,wallMm:db.wallMm,sourceId:db.sourceId,weightKgPerM:db.weightKgPerM,basis:'NORMALIZED_DB',warnings:db.warnings??[]};
 if(db.dataSource!=='MISSING_DATA')return {odMm:null,wallMm:null,sourceId:null,basis:db.dataSource,warnings:['Exact catalog dimensions conflict or are invalid.']};
 const size=Object.keys(SPL2_DB.pipe_schedules).find(k=>parseNps(k)===parseNps(row.nps)),entry=SPL2_DB.pipe_schedules[size],sch=Object.keys(entry?.schedules??{}).find(k=>normalizeSchedule(k)===normalizeSchedule(row.sch));
 return {odMm:entry?.od_in,wallMm:entry?.schedules?.[sch],sourceId:null,basis:'LEGACY_SPL2_CATALOG',warnings:['Legacy workbook dimensions used; exact normalized DB record unavailable.']};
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
  else if (type === 'stress') next = toSI ? num * 0.006894757293168 : num / 0.006894757293168;
  else if (type === 'lenLg') next = toSI ? num * 0.3048 : num / 0.3048;
  else if (type === 'lenSm') next = toSI ? num * 25.4 : num / 25.4;
  else if (type === 'dens') next = toSI ? num * 16.0185 : num / 16.0185;
  else if (type === 'wind') next = toSI ? num * 4.88243 : num / 4.88243;
  return next; // retain precision; rendering owns rounding
}

export function convertInp(val, type, isSI) {
  if(val==null||val==='')return null;
  const num = Number(val);
  if (!isSI || !Number.isFinite(num)) return num;
  if (type === 'temp') return (num * 9) / 5 + 32;
  if (type === 'lenLg') return num / 0.3048;
  if (type === 'lenSm') return num / 25.4;
  if (type === 'stress') return num / 0.006894757293168;
  if (type === 'dens') return num / 16.0185;
  if (type === 'wind') return num / 4.88243;
  return num;
}

export function convertOut(val, type, isSI) {
  if(val==null||val==='')return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return num;
  if (type === 'mod') return isSI ? num * 6894.757 : num * 1000;
  if (!isSI) return num;
  if (type === 'temp') return ((num - 32) * 5) / 9;
  if (type === 'lenLg') return num * 0.3048;
  if (type === 'lenSm') return num * 25.4;
  if (type === 'stress') return num * 0.006894757293168;
  if (type === 'force') return num * 4.44822;
  if (type === 'moment') return num * 1.35582;
  if (type === 'weight') return num * 1.48816394357;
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
  return null;
}

export function resolveExpansionKey(mat) {
  const prefix = String(mat ?? '').substring(0, 10).toLowerCase();
  return Object.keys(SPL2_DB.expansion.values).find((k) => k.toLowerCase().includes(prefix))
    || null;
}

// Linked engineering properties are evaluated at the current temperature, rather than
// silently replacing unavailable exact-grade properties with a workbook family.
export function resolveBundleMaterial(row,tempF,installF){
 const link=row.materialLink;
 if(link){const options={...link.options},tInstall=installF??link.tInstallF,changed=Math.abs(tempF-link.tOperateF)>1e-6||Math.abs(tInstall-link.tInstallF)>1e-6;
  if(changed){if(options.modulusPsi!=null)options.modulusPsi=options.materialCurves?.modulusPsi?undefined:0;if(options.expansionInPer100ft!=null){if(options.materialCurves?.expansion)delete options.expansionInPer100ft;else options.expansionInPer100ft='unavailable';}}
  const p=resolveMaterialProperties(link.material,tempF,tInstall,options);return {ec:p.E_psi===null?null:p.E_psi/1e6,referenceEc:p.referenceE_psi==null?null:p.referenceE_psi/1e6,exp:p.expansionInPer100ft,warnings:[...p.warnings,...(changed?['Linked temperature changed; constant supplied properties require a matching temperature or sourced curve.']:[])]};}
 if(row.materialProps)return {ec:row.materialProps.E_psi==null?null:row.materialProps.E_psi/1e6,referenceEc:row.materialProps.referenceE_psi==null?null:row.materialProps.referenceE_psi/1e6,exp:row.materialProps.expansionInPer100ft,warnings:row.materialProps.warnings??[]};
 const p=resolveMaterialProperties(row.mat,tempF,installF,{rangePolicy:'unavailable'});return {ec:p.E_psi===null?null:p.E_psi/1e6,referenceEc:p.referenceE_psi==null?null:p.referenceE_psi/1e6,exp:p.expansionInPer100ft,warnings:p.warnings,materialBasis:p};
}
export function solveLoop(state) {
  const isSI = state.units === 'SI';
  const lp = state.loop;
  const tempF = convertInp(lp.temp, 'temp', isSI);
  const sa = convertInp(lp.stress, 'stress', isSI);
  const props=resolveBundleMaterial(lp,tempF,convertInp(lp.installTemp??state.globals.ambientTemp,'temp',isSI)),ec=props.ec,expRate=props.exp;
  const section=bundlePipeSection(lp,state.pipeCatalogRows);
  const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
  const S = convertInp(lp.s, 'lenLg', isSI);
  const G = convertInp(lp.g, 'lenLg', isSI);
  const H = convertInp(lp.h, 'lenLg', isSI);
  const W = convertInp(lp.w, 'lenLg', isSI);

  if (!ec || !Number.isFinite(expRate) || ![S,H,W,sa].every(Number.isFinite) || !(dIn>2*tIn&&tIn>0) || S <= 0 || (lp.model==='LEGACY_WORKBOOK'&&(!Number.isFinite(G)||G<=0)) || H < 0 || W <= 0 || sa <= 0) {
    return { valid: false, error: ['Positive geometry, material properties, stress, and loop spans are required.',...props.warnings].join(' ') };
  }
  const physical=lp.model!=='LEGACY_WORKBOOK';
  if(physical){
    const frame=evaluateLoopGeometry({anchorFt:S,widthFt:W,heightFt:H,odIn:dIn,wallIn:tIn,modulusPsi:ec*1e6,expansionInPer100ft:expRate,allowablePsi:sa,staticAnalysisMethod:lp.staticAnalysisMethod,installTempF:convertInp(lp.installTemp??state.globals.ambientTemp,'temp',isSI),operateTempF:tempF,endRestraint:lp.endRestraint??'ANCHOR',leftRunFt:convertInp(lp.leftRun,'lenLg',isSI),elbowRadiusFt:convertInp(lp.elbowRadius,'lenSm',isSI)==null?null:convertInp(lp.elbowRadius,'lenSm',isSI)/12,guideLeftFt:convertInp(lp.guideLeft,'lenLg',isSI),guideRightFt:convertInp(lp.guideRight,'lenLg',isSI),bendFactorMethod:lp.bendFactorMethod});
    if(frame.stressPsi==null)return {valid:false,error:frame.warnings?.join('; ')??'Invalid geometry.'};
    const I=Math.PI/64*(dIn**4-(dIn-2*tIn)**4),forces=frame.anchorReactions.map(n=>n.reaction?.[0]).filter(Number.isFinite),force=forces.length?Math.max(...forces.map(Math.abs))/N_PER_LBF:null;
    return {valid:true,isSI,physical:true,methodId:frame.methodId,stressBasis:frame.stressBasis,elbowCount:frame.elbowCount,bendFactors:frame.bendFactors,nominalStressDisplay:convertOut(frame.nominalStressPsi,'stress',isSI),anchorReactions:[...frame.anchorReactions,...frame.guideReactions].map(n=>({nodeId:n.nodeId,force:n.reaction?.slice(0,3).map(v=>isSI?v:v/N_PER_LBF)??null,moment:n.reaction?.slice(3,6).map(v=>isSI?v/1000:v/(N_PER_LBF*304.8))??null})),endDisplacement:frame.endDisplacementMm?.map(v=>isSI?v:v/25.4)??null,ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(expRate,'exp',isSI),odDisplay:convertOut(dIn,'lenSm',isSI),wallDisplay:convertOut(tIn,'lenSm',isSI),inertiaDisplay:convertOut(I,'inertia',isSI),beta:null,totalLengthDisplay:convertOut(frame.centerlineLengthFt,'lenLg',isSI),netExpDisplay:convertOut(expRate*S/100,'lenSm',isSI),fxDisplay:convertOut(force,'force',isSI),fhotDisplay:null,fzDisplay:null,saDisplay:convertOut(frame.stressPsi,'stress',isSI),sbDisplay:null,governingStressDisplay:convertOut(frame.stressPsi,'stress',isSI),utilization:frame.stressPsi/sa,status:frame.status==='PASSED'?'PASS':frame.status==='FAILED'?'FAIL':'PARTIAL',sectionBasis:section.basis,sourceId:section.sourceId,warnings:[...props.warnings,...section.warnings,...frame.warnings,'Legacy G is not applied to physical geometry; use the explicit guide locations.'],canvasDims:{s:S,g:G,h:H,w:W,route:frame.route,specs:{nps:lp.nps,sch:lp.sch,tempF:Math.round(tempF),mat:lp.mat}}};
  }
  const cold=props.referenceEc;
  if(!(cold>0))return {valid:false,error:'Legacy loop requires a reference modulus at installation temperature.',wallDisplay:convertOut(tIn,'lenSm',isSI),warnings:[...props.warnings,...section.warnings]};
  const res = calcLoopFromSpreadsheet(S, G, H, W, dIn, tIn, cold, expRate, sa,ec);
  return {
    valid: true,
    isSI,
    ecDisplay: convertOut(cold, 'mod', isSI),
    hotModulusDisplay:convertOut(ec,'mod',isSI),
    governingStressDisplay:convertOut(res.max_stress,'stress',isSI),utilization:res.max_stress/sa,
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
    status: res.status,sectionBasis:section.basis,sourceId:section.sourceId,warnings:[...props.warnings,...section.warnings],
    canvasDims: { s: S, g: G, h: H, w: W, specs: { nps: lp.nps, sch: lp.sch, tempF: Math.round(tempF), mat: lp.mat } },
  };
}

export function solveRack(state) {
  const isSI = state.units === 'SI';
  const cfgFric = Number(state.globals.frictionFactor ?? 0.3);
  const cfgWind = convertInp(state.globals.windForce, 'wind', isSI);
  const cfgFreqC = convertInp(state.globals.freqFactorC,'',false);
  const insDensLbFt3 = convertInp(state.globals.insulationDensity, 'dens', isSI);
  const allowStress=Number(state.globals.rackAllowableStressPsi??20000),minFreq=Number(state.globals.rackMinFrequencyHz??4);
  let hasFailures = false;
  const pipesForCanvas = [];

  const rows = state.rackRows.map((row, idx) => {
    const tempF = convertInp(row.temp??70, 'temp', isSI);
    const props=resolveBundleMaterial(row,tempF,convertInp(row.installTemp??state.globals.ambientTemp,'temp',isSI)),ec=props.ec,expRate=props.exp;
    const section=bundlePipeSection(row,state.pipeCatalogRows);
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
    const wPipe = Number.isFinite(section.weightKgPerM)&&section.weightKgPerM>=0?section.weightKgPerM/1.48816394357:(Math.PI * (rOut ** 2 - rIn ** 2) / 144) * 490;
    const wCont = (Math.PI * rIn ** 2 / 144) * 62.4 * (row.sg??1);
    const wIns = insulIn===0?0:Number.isFinite(insDensLbFt3)?(Math.PI*((rOut+insulIn)**2-rOut**2)/144)*insDensLbFt3:null;
    const wHydro = (Math.PI * rIn ** 2 / 144) * 62.4;
    if(wIns===null){hasFailures=true;return {id:row.id,valid:false,status:'PARTIAL',warnings:['Insulation density unavailable; insulated operating weight not fabricated.']};}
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
    const freq = lIn>0&&wOp>0&&Number.isFinite(cfgFreqC)?(cfgFreqC*Math.PI/2)*Math.sqrt((ec*1e6*iIn4*386.4)/((wOp/12)*lIn**4)):null;
    const status = stress==null?'INVALID':freq==null?'PARTIAL':freq>=minFreq&&stress<=allowStress?'PASS':'FAIL';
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
      windBent: Number.isFinite(cfgWind)?convertOut(windBent, 'force', isSI):null, thermalDisp: convertOut(thermalDisp, 'lenSm', isSI),
      force:force==null?null:convertOut(force,'force',isSI),stress:stress==null?null:convertOut(stress,'stress',isSI),freq,status,sectionBasis:section.basis,sourceId:section.sourceId,warnings:[...props.warnings,...section.warnings],
    };
  });

  return { valid: rows.some((r) => r.valid), rows, globalStatus: rows.length === 0 ? '-' : hasFailures ? 'FAIL' : 'PASS', pipesForCanvas };
}

export function solveSimplified(state){
 const isSI=state.units==='SI',h=state.simpHeader,tempF=convertInp(h.temp,'temp',isSI),sa=convertInp(h.sa,'stress',isSI);
 const props=resolveBundleMaterial(h,tempF,convertInp(h.installTemp??state.globals.ambientTemp,'temp',isSI)),ec=props.ec,exp100=props.exp;
 const section=bundlePipeSection(h,state.pipeCatalogRows),d=section.odMm/25.4,t=section.wallMm/25.4;
 if(!(ec>0&&d>2*t&&t>0&&sa>0)||!Number.isFinite(exp100)||!state.simpSegments.length)return {valid:false,error:['Valid material, pipe section, allowable and route required.',...props.warnings].join(' ')};
 const nodes=[{id:'N0',pos:[0,0,0],type:String(h.startRestraint??'ANCHOR').toLowerCase()}],segments=[],canvasSegments=[],expVector=[0,0,0];let total=0;
 for(const [i,seg] of state.simpSegments.entries()){
  const len=convertInp(seg.len,'lenLg',isSI),axis='XYZ'.indexOf(seg.axis.replace('-','')),sign=seg.axis.startsWith('-')?-1:1;
  if(!(len>0)||axis<0)return {valid:false,error:'Each segment needs a valid signed axis and positive length.'};
  const pos=[...nodes.at(-1).pos];pos[axis]+=sign*len;expVector[axis]+=sign*len*exp100/100;total+=len;
  nodes.push({id:'N'+(i+1),pos,type:i===state.simpSegments.length-1?String(h.endRestraint??'ANCHOR').toLowerCase():'free'});
  segments.push({id:String(seg.id),startNode:'N'+i,endNode:'N'+(i+1)});canvasSegments.push({axis:'XYZ'[axis],len:sign*len});
 }
 const frame=solveGc3dKernel({unit:'ft',nodes,segments,includeSIF:false,settings:{staticAnalysisMethod:h.staticAnalysisMethod},params:{od_in:d,wt_in:t,E_psi:ec*1e6,expansionInPer100ft:exp100,Sa_psi:sa,tOperate:tempF,tInstall:convertInp(h.installTemp??state.globals.ambientTemp,'temp',isSI)}});
 if(!frame.results?.legResults?.length)return {valid:false,error:frame.warnings?.join('; ')??'Frame unavailable.'};
 const rows=frame.results.legResults.map(l=>({id:l.segmentId,expDisplay:convertOut(l.deltaIn,'lenSm',isSI),momentDisplay:convertOut(l.momentInLbf/12,'moment',isSI),stressDisplay:convertOut(l.SE_psi,'stress',isSI),status:!Number.isFinite(l.ratio)?'UNAVAILABLE':l.ratio<=1?'PASS':'FAIL'}));
 const [dx,dy,dz]=expVector,mag=Math.hypot(...expVector),maxStress=Math.max(...frame.results.legResults.map(l=>l.SE_psi)),force=Math.max(...frame.results.legResults.map(l=>l.forceLbf)),pass=frame.status==='PASSED';
 return {valid:true,isSI,odDisplay:convertOut(d,'lenSm',isSI),wallDisplay:convertOut(t,'lenSm',isSI),ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(exp100,'exp',isSI),inertiaDisplay:convertOut(Math.PI/64*(d**4-(d-2*t)**4),'inertia',isSI),dxDisplay:convertOut(dx,'lenSm',isSI),dyDisplay:convertOut(dy,'lenSm',isSI),dzDisplay:convertOut(dz,'lenSm',isSI),flexU:mag>0?total/mag:null,maxStressDisplay:convertOut(maxStress,'stress',isSI),maxForceDisplay:convertOut(force,'force',isSI),rows,status:frame.status==='PARTIAL'?'PARTIAL — NOMINAL SCREEN':pass?'NOMINAL FRAME PASS':'NOMINAL FRAME EXCEEDS LIMIT',pass,canvasSegments,rawDx:dx,rawDy:dy,rawDz:dz,actualEndDisplacement:(frame.results.nodeResults.at(-1)?.displacementMm??[]).slice(0,3).map(v=>isSI?v:v/25.4),sectionBasis:section.basis,sourceId:section.sourceId,frame:frame.results.frame,geometry:frame.results.geometry,frameSettings:frame.results.frameSettings,datumIds:frame.results.datumIds,screeningStatus:frame.status,signedReactions:frame.results.nodeResults.filter(n=>n.reaction!=null).map(n=>({nodeId:n.nodeId,reaction:n.reaction})),warnings:[...props.warnings,...section.warnings,...frame.warnings]};
}

function npsFloat(v) {
  const fracMap = { '½': 0.5, '¾': 0.75, '1¼': 1.25, '1½': 1.5, '2½': 2.5, '3½': 3.5 };
  if (fracMap[v] != null) return fracMap[v];
  return parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
}
