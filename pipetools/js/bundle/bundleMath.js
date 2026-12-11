import {buildSimpleRoute} from './simpleRoute.js';
import {assessBasicRoute,assessLoopCode,bundleOperatingCases} from './basicCodeCases.js';
import {developedLoopGravity} from './developedLoopGravity.js';
import {bundleLineMass,straightSpanLoads,commonStationLoads,bundleClearance,signedThermalLoads} from './bundleRackLoads.js';
import {circularSection} from '../../../src/engine/props/sectionProps.js';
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
 const ref=row.sectionRef,nps=parseNps(row.nps),schKey=normalizeSchedule(row.sch),active=ref&&nps!==null&&parseNps(ref.nps)===nps&&normalizeSchedule(ref.schedule)===schKey;
 if(active)return {odMm:ref.odMm,wallMm:ref.wallMm,sourceId:ref.id??null,basis:ref.sectionBasis??'SELECTED_DB_RECORD',weightKgPerM:ref.dryWeightKgPerM??null,warnings:row.handoffMaterialWarning?[row.handoffMaterialWarning]:[]};
 const db=resolveCatalogPipe(row.nps,row.sch,{pipeRows:rows});
 if(!db.missing)return {odMm:db.odMm,wallMm:db.wallMm,sourceId:db.sourceId,weightKgPerM:db.weightKgPerM,basis:'NORMALIZED_DB',warnings:db.warnings??[]};
 if(db.dataSource!=='MISSING_DATA')return {odMm:null,wallMm:null,sourceId:null,basis:db.dataSource,warnings:['Exact catalog dimensions conflict or are invalid.']};
 if(!schKey)return {odMm:null,wallMm:null,sourceId:null,basis:'UNAVAILABLE',warnings:['Pipe schedule not supplied; select an explicit catalog schedule or retain an explicit physical section.']};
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
// Snapshot temperatures are source data, not the destination workspace's ambient default.
export function bundleInstallF(row,ambient,isSI){
 if(row.linkedLineId!=null||row.materialLink){
   if(Object.hasOwn(row,'installTemp'))return convertInp(row.installTemp,'temp',isSI);
   return Number.isFinite(row.materialLink?.tInstallF)?row.materialLink.tInstallF:null;
 }
 return convertInp(row.installTemp??ambient,'temp',isSI);
}
export function resolveBundleMaterial(row,tempF,installF){
 const link=row.materialLink,tInstall=installF===undefined?link?.tInstallF:installF;
 if((link||row.linkedLineId!=null)&&(!Number.isFinite(tempF)||!Number.isFinite(tInstall)||link&&!link.material))return {ec:null,referenceEc:null,exp:null,warnings:['Linked material or temperature unavailable; no substitute assumed.']};
 if(link){const options={...link.options},changed=!Number.isFinite(link.tOperateF)||!Number.isFinite(link.tInstallF)||Math.abs(tempF-link.tOperateF)>1e-6||Math.abs(tInstall-link.tInstallF)>1e-6;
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
  const props=resolveBundleMaterial(lp,tempF,bundleInstallF(lp,state.globals.ambientTemp,isSI)),ec=props.ec,expRate=props.exp;
  const section=bundlePipeSection(lp,state.pipeCatalogRows);
  const dIn=section.odMm/25.4,tIn=section.wallMm/25.4;
  const S = convertInp(lp.s, 'lenLg', isSI);
  const G = convertInp(lp.g, 'lenLg', isSI);
  const H = convertInp(lp.h, 'lenLg', isSI);
  const W = convertInp(lp.w, 'lenLg', isSI);

  const shape=lp.shape??'U',legacySelected=lp.model==='LEGACY_WORKBOOK',straightFallback=legacySelected&&H===0,shapeFallback=legacySelected&&shape!=='U';
  if (!ec || !Number.isFinite(expRate) || ![S,H].every(Number.isFinite) || !(dIn>2*tIn&&tIn>0) || S <= 0 || H<0 || (shape==='U'&&H>0&&!(W>0)) || (legacySelected&&!straightFallback&&!shapeFallback&&!(sa>0)) || (legacySelected&&!straightFallback&&!shapeFallback&&!(G>0))) {
    return { valid: false, error: ['Valid geometry, material properties and loop spans are required; legacy sizing also needs an allowable and guide distance.',...props.warnings].join(' ') };
  }
  // A collapsed loop is a straight physical route, not a four-elbow worksheet.
  const physical=!legacySelected||straightFallback||shapeFallback;
  const worksheet=shape!=='U'?{status:'NOT_APPLICABLE',max_stress:null,Fx:null,warnings:['Four-elbow legacy workbook applies only to U loops.']}:props.referenceEc>0&&sa>0?calcLoopFromSpreadsheet(S,G,H,W,dIn,tIn,props.referenceEc,expRate,sa,ec):null;
  const empiricalComparison=worksheet?{methodId:'LEGACY_WORKBOOK',status:worksheet.status,stressDisplay:convertOut(worksheet.max_stress,'stress',isSI),forceDisplay:convertOut(worksheet.Fx,'force',isSI),warnings:worksheet.warnings}:null;
  if(physical){
    const frame=evaluateLoopGeometry({shape,anchorFt:S,widthFt:W,heightFt:H,odIn:dIn,wallIn:tIn,modulusPsi:ec*1e6,expansionInPer100ft:expRate,allowablePsi:sa,staticAnalysisMethod:lp.staticAnalysisMethod,installTempF:bundleInstallF(lp,state.globals.ambientTemp,isSI),operateTempF:tempF,endRestraint:lp.endRestraint??'ANCHOR',leftRunFt:convertInp(lp.leftRun,'lenLg',isSI),elbowRadiusFt:convertInp(lp.elbowRadius,'lenSm',isSI)==null?null:convertInp(lp.elbowRadius,'lenSm',isSI)/12,guideLeftFt:convertInp(lp.guideLeft,'lenLg',isSI),guideRightFt:convertInp(lp.guideRight,'lenLg',isSI),bendFactorMethod:lp.bendFactorMethod,material:lp.mat,includeCodeBasis:!!lp.codeCaseSpecText?.trim()});
    if(frame.stressPsi==null)return {valid:false,error:frame.warnings?.join('; ')??'Invalid geometry.'};
    const I=Math.PI/64*(dIn**4-(dIn-2*tIn)**4),forces=frame.anchorReactions.map(n=>n.reaction?.[0]).filter(Number.isFinite),force=forces.length?Math.max(...forces.map(Math.abs))/N_PER_LBF:null;
    return {valid:true,isSI,physical:true,requestedModel:lp.model,shape:frame.route.shape,empiricalComparison,codeAssessment:assessLoopCode({text:lp.codeCaseSpecText,basis:frame.codeBasis,dryKgM:section.weightKgPerM}),methodId:frame.methodId,governingSegmentId:frame.governingSegmentId,stressBasis:frame.stressBasis,elbowCount:frame.elbowCount,bendFactors:frame.bendFactors,nominalStressDisplay:convertOut(frame.nominalStressPsi,'stress',isSI),anchorReactions:[...frame.anchorReactions,...frame.guideReactions].map(n=>({nodeId:n.nodeId,force:n.reaction?.slice(0,3).map(v=>isSI?v:v/N_PER_LBF)??null,moment:n.reaction?.slice(3,6).map(v=>isSI?v/1000:v/(N_PER_LBF*304.8))??null})),endDisplacement:frame.endDisplacementMm?.map(v=>isSI?v:v/25.4)??null,ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(expRate,'exp',isSI),odDisplay:convertOut(dIn,'lenSm',isSI),wallDisplay:convertOut(tIn,'lenSm',isSI),inertiaDisplay:convertOut(I,'inertia',isSI),beta:null,totalLengthDisplay:convertOut(frame.centerlineLengthFt,'lenLg',isSI),netExpDisplay:convertOut(expRate*S/100,'lenSm',isSI),fxDisplay:convertOut(force,'force',isSI),fhotDisplay:null,fzDisplay:null,saDisplay:convertOut(frame.stressPsi,'stress',isSI),sbDisplay:null,governingStressDisplay:convertOut(frame.stressPsi,'stress',isSI),utilization:sa>0?frame.stressPsi/sa:null,status:frame.status==='PASSED'?'PASS':frame.status==='FAILED'?'FAIL':'PARTIAL',sectionBasis:section.basis,sourceId:section.sourceId,warnings:[...props.warnings,...section.warnings,...frame.warnings,...(straightFallback?['Collapsed legacy loop is not applicable; straight physical response calculated using the selected end restraint.']:[]),...(shapeFallback?['Legacy workbook is U-loop only; selected L/Z route calculated by physical method.']:[]),'Legacy G is not applied to physical geometry; use the explicit guide locations.'],canvasDims:{s:S,g:G,h:H,w:W,route:frame.route,specs:{nps:lp.nps,sch:lp.sch,tempF:Math.round(tempF),mat:lp.mat}}};
  }
  const cold=props.referenceEc;
  if(!(cold>0))return {valid:false,error:'Legacy loop requires a reference modulus at installation temperature.',wallDisplay:convertOut(tIn,'lenSm',isSI),warnings:[...props.warnings,...section.warnings]};
  const res = worksheet;
  if(res.status==='NOT_APPLICABLE')return {valid:true,isSI,physical:false,status:res.status,empiricalComparison,warnings:[...props.warnings,...section.warnings,...res.warnings],canvasDims:{s:S,g:G,h:H,w:W,specs:{nps:lp.nps,sch:lp.sch,tempF:Math.round(tempF),mat:lp.mat}}};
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
    status: res.status,codeAssessment:assessLoopCode({text:lp.codeCaseSpecText}),sectionBasis:section.basis,sourceId:section.sourceId,warnings:[...props.warnings,...section.warnings,...res.warnings],
    canvasDims: { s: S, g: G, h: H, w: W, specs: { nps: lp.nps, sch: lp.sch, tempF: Math.round(tempF), mat: lp.mat } },
  };
}

export function solveRack(state) {
 const isSI=state.units==='SI',g=state.globals??{},u=(v,t)=>convertInp(v,t,isSI),out=(v,t)=>convertOut(v,t,isSI),finite=Number.isFinite,pipesForCanvas=[];
 const minFreq=g.rackMinFrequencyHz,clearanceMm=g.rackClearanceMm,density=g.rackPipeDensityKgM3;
 const rows=state.rackRows.map((row,idx)=>{
  const allowStress=Object.hasOwn(row,'allowablePsi')?row.allowablePsi:g.rackAllowableStressPsi;
  const tempF=u(row.temp,'temp'),installF=bundleInstallF(row,g.ambientTemp,isSI),props=resolveBundleMaterial(row,tempF,installF),section=bundlePipeSection(row,state.pipeCatalogRows),dIn=section.odMm/25.4,tIn=section.wallMm/25.4,insulIn=u(row.insul,'lenSm'),startAnch=u(row.startAnch,'lenLg'),endAnch=u(row.endAnch,'lenLg'),spacing=u(row.spacing,'lenLg'),loopWidth=u(row.loopWidth,'lenLg'),loopDepth=u(row.loopDepth,'lenLg'),guideDist=u(row.guideDist,'lenLg'),length=Math.abs(endAnch-startAnch);
  const warnings=[...props.warnings,...section.warnings],fail=msg=>({id:row.id,valid:false,status:'PARTIAL',warnings:[...warnings,msg],supportLoads:[],thermalLoads:[]});
  if(![tempF,startAnch,endAnch,spacing,insulIn,row.sg].every(finite)||spacing<=0||length<=0||!(dIn>2*tIn&&tIn>0)||insulIn<0||row.sg<0)return fail('Missing or invalid pipe dimensions, span, temperature, insulation or fluid SG.');
  const mass=bundleLineMass({odMm:section.odMm,wallMm:section.wallMm,insulationMm:insulIn*25.4,sg:row.sg,dryKgM:section.weightKgPerM,densityKgM3:density,insulationDensityKgM3:finite(g.insulationDensity)?u(g.insulationDensity,'dens')*16.0185:null});
  if(!mass)return fail('Mass basis unavailable: supply catalog dry mass or configured metal density, fluid SG and insulation density.');
  if(mass.dryBasis==='USER_CONFIGURED_DENSITY')warnings.push('Dry mass estimated from nominal annulus and configured density.');
  const supportLoads=straightSpanLoads({id:row.id,startFt:startAnch,endFt:endAnch,spacingFt:spacing,mass}),peak=k=>Math.max(...supportLoads.map(x=>Math.abs(x[k]))),forceDisplay=n=>isSI?n:n/N_PER_LBF,rateDisplay=n=>isSI?n:n/1.48816394357;
  const corrosion=u(row.corrosion??0,'lenSm'),millTolerance=row.millTolerance??0,sec=circularSection({od:dIn,wall:tIn,corrosion,millTolerance});
  const geometryReady=[loopWidth,loopDepth,props.ec,props.exp].every(finite)&&props.ec>0&&sec;
  const radius=u(row.elbowRadius,'lenSm'),frame=geometryReady?evaluateLoopGeometry({anchorFt:length,widthFt:loopWidth,heightFt:loopDepth,odIn:dIn,wallIn:tIn,modulusPsi:props.ec*1e6,expansionInPer100ft:props.exp,allowablePsi:allowStress,staticAnalysisMethod:row.staticAnalysisMethod??g.staticAnalysisMethod,installTempF:installF,operateTempF:tempF,corrosionIn:corrosion,millTolerance,leftRunFt:u(row.leftRun,'lenLg'),elbowRadiusFt:radius==null?null:radius/12,guideLeftFt:u(row.guideLeft,'lenLg'),guideRightFt:u(row.guideRight,'lenLg'),bendFactorMethod:row.bendFactorMethod,endRestraint:row.endRestraint??'ANCHOR',material:row.mat,includeCodeBasis:row.loadCaseMode==='COMBINED'||!!row.codeCaseSpecText?.trim()}):{stressPsi:null,warnings:['Thermal material, geometry or effective section unavailable.']};
  const codeAssessment=assessLoopCode({text:row.codeCaseSpecText,basis:frame.codeBasis,dryKgM:mass.dry,startFt:startAnch,endFt:endAnch,fluidDensityKgM3:row.sg*1000,insulationMm:insulIn*25.4,insulationDensityKgM3:finite(g.insulationDensity)?u(g.insulationDensity,'dens')*16.0185:undefined,pressureMPa:row.pressureMPa,pressureAxialBasis:row.pressureAxialBasis,bundle:true});
  const combined=row.loadCaseMode==='COMBINED'?bundleOperatingCases({basis:frame.codeBasis,dryKgM:mass.dry,startFt:startAnch,endFt:endAnch,fluidDensityKgM3:row.sg*1000,insulationMm:insulIn*25.4,insulationDensityKgM3:finite(g.insulationDensity)?u(g.insulationDensity,'dens')*16.0185:undefined,pressureMPa:row.pressureMPa,pressureAxialBasis:row.pressureAxialBasis}):null;
  const gravity=developedLoopGravity({id:row.id,startFt:startAnch,endFt:endAnch,mass,physicalRoute:frame.route,geometryInput:{anchorFt:length,widthFt:loopWidth,heightFt:loopDepth,leftRunFt:u(row.leftRun,'lenLg'),elbowRadiusFt:radius==null?null:radius/12,guideLeftFt:u(row.guideLeft,'lenLg'),guideRightFt:u(row.guideRight,'lenLg'),endRestraint:row.endRestraint??'ANCHOR'},odMm:section.odMm,wallMm:section.wallMm,modulusPsi:props.ec==null?null:props.ec*1e6,staticAnalysisMethod:row.staticAnalysisMethod??g.staticAnalysisMethod,corrosionMm:corrosion*25.4,millTolerance});
  warnings.push(...(frame.warnings??[]),...gravity.warnings,...(combined?.warnings??[]));const thermalLoads=signedThermalLoads(row.id,frame,startAnch,endAnch),anchorForces=(frame.anchorReactions??[]).map(n=>n.reaction?.[0]).filter(finite),stress=frame.stressPsi,force=anchorForces.length?Math.max(...anchorForces.map(Math.abs)):null;
  const maxSpan=Math.min(spacing,length),lIn=maxSpan*12,wOp=mass.operating/1.48816394357,freq=sec&&props.ec>0&&wOp>0&&finite(g.freqFactorC)?(g.freqFactorC*Math.PI/2)*Math.sqrt((props.ec*1e6*sec.inertia*386.4)/((wOp/12)*lIn**4)):null;
  const friction=finite(g.frictionFactor)&&g.frictionFactor>=0?peak('operatingN')*g.frictionFactor:null,wind=u(g.windForce,'wind'),windBent=finite(wind)?out((dIn+2*insulIn)/12*maxSpan*wind,'force'):null;
  const status=stress==null||freq==null||!finite(minFreq)||!(allowStress>0)||frame.status==='PARTIAL'?'PARTIAL':stress>allowStress||freq<minFreq||frame.status==='FAILED'?'FAIL':frame.status==='PASSED'?'PASS':'PARTIAL';
  pipesForCanvas.push({lineId:row.id,nps:row.nps,lineNo:idx+1,od_in:dIn,insul_in:insulIn,wall_in:tIn,spacing_ft:spacing,loopWidth,loopDepth,guideDist,startAnch,endAnch,w_op:wOp,spanFreq:freq,route:frame.route});
  return {id:row.id,valid:true,status,allowStress:out(allowStress,'stress'),od:out(dIn,'lenSm'),thk:out(tIn,'lenSm'),effectiveWall:sec?out(sec.effectiveWall,'lenSm'):null,pipeWt:rateDisplay(mass.dry),contWt:rateDisplay(mass.fluid),insWt:rateDisplay(mass.ins),hydroWt:rateDisplay(mass.water),noBents:supportLoads.length,expRate:out(props.exp,'exp'),deadBent:forceDisplay(peak('deadN')),opBent:forceDisplay(peak('operatingN')),hydroBent:forceDisplay(peak('hydroN')),fricBent:friction==null?null:forceDisplay(friction),fricAnch:friction==null?null:forceDisplay(supportLoads.reduce((sum,x)=>sum-Math.min(0,x.operatingN)*g.frictionFactor,0)),windBent,thermalDisp:out(finite(props.exp)?length*props.exp/100:null,'lenSm'),force:force==null?null:forceDisplay(force),stress:out(stress,'stress'),freq,sectionBasis:section.basis,sourceId:section.sourceId,massBasis:mass.dryBasis,mass,supportLoads,thermalLoads,gravity,combined,codeAssessment,methodId:frame.methodId,stressBasis:frame.stressBasis,warnings};
 });
 const clearance=pipesForCanvas.length===rows.length?bundleClearance(pipesForCanvas,clearanceMm):null;
 if(clearance)for(const p of pipesForCanvas){const x=clearance.positions.find(q=>q.lineId===p.lineId);p.centerMm=x.centerMm;p.envelopeMm=x.envelopeMm;}
 return {valid:rows.some(r=>r.valid),rows,globalStatus:!rows.length?'-':rows.some(r=>r.status==='FAIL')?'FAIL':rows.some(r=>r.status!=='PASS')||!clearance?'PARTIAL':'PASS',pipesForCanvas,clearance,stationLoads:commonStationLoads(rows),stationCoverageComplete:rows.every(r=>r.valid),developedGravityComplete:rows.every(r=>r.gravity?.status==='CALCULATED'),thermalLoads:rows.flatMap(r=>r.thermalLoads??[])};
}

export function solveSimplified(state){
 const isSI=state.units==='SI',h=state.simpHeader,tempF=convertInp(h.temp,'temp',isSI),sa=convertInp(h.sa,'stress',isSI);
 const props=resolveBundleMaterial(h,tempF,bundleInstallF(h,state.globals.ambientTemp,isSI)),ec=props.ec,mechanicalOnly=h.thermalMode==='MECHANICAL_ONLY',exp100=mechanicalOnly?0:props.exp;
 const section=bundlePipeSection(h,state.pipeCatalogRows),d=section.odMm/25.4,t=section.wallMm/25.4;
 if(!(ec>0&&d>2*t&&t>0)||!Number.isFinite(exp100)||!state.simpSegments.length)return {valid:false,error:['Valid material, pipe section and route required.',...props.warnings].join(' ')};
 let route;try{route=buildSimpleRoute(state,{convertInp,sectionFor:row=>bundlePipeSection(row,state.pipeCatalogRows),defaultSection:section});}catch(e){return {valid:false,error:e.message};}
 const {nodes,segments,canvasSegments,total,settings}=route,expVector=(route.thermalEnd??route.end).map(v=>v*exp100/100);
 const frame=solveGc3dKernel({unit:'ft',nodes,segments,includeSIF:route.includeSIF,settings,params:{material:h.mat,od_in:d,wt_in:t,E_psi:ec*1e6,expansionInPer100ft:exp100,Sa_psi:sa,tOperate:tempF,tInstall:bundleInstallF(h,state.globals.ambientTemp,isSI)}});
 if(!frame.results?.legResults?.length)return {valid:false,error:frame.warnings?.join('; ')??'Frame unavailable.'};
 const peak=(a,k)=>{const x=a.map(l=>l[k]).filter(Number.isFinite);return x.length?Math.max(...x):null;},rows=route.rowIds.map(id=>{const a=frame.results.legResults.filter(l=>l.segmentId===id||l.segmentId===id+':ELBOW'),stress=peak(a,'SE_psi'),ratio=peak(a,'ratio'),moment=peak(a,'momentInLbf');return {id,expDisplay:convertOut(a.every(l=>Number.isFinite(l.deltaIn))?a.reduce((v,l)=>v+l.deltaIn,0):null,'lenSm',isSI),momentDisplay:convertOut(moment==null?null:moment/12,'moment',isSI),stressDisplay:convertOut(stress,'stress',isSI),status:ratio==null||a.some(l=>!Number.isFinite(l.ratio))?'PARTIAL':ratio<=1?'PASS':'FAIL'};});
 const codeAssessment=assessBasicRoute({text:h.codeCaseSpecText,geometry:frame.results.geometry,frameSettings:frame.results.frameSettings,datumIds:frame.results.datumIds});
 const [dx,dy,dz]=expVector,mag=Math.hypot(...expVector),maxStress=peak(frame.results.legResults,'SE_psi'),force=peak(frame.results.legResults,'forceLbf'),pass=frame.status==='PASSED';
 return {valid:true,isSI,odDisplay:convertOut(d,'lenSm',isSI),wallDisplay:convertOut(t,'lenSm',isSI),ecDisplay:convertOut(ec,'mod',isSI),expDisplay:convertOut(exp100,'exp',isSI),inertiaDisplay:convertOut(Math.PI/64*(d**4-(d-2*t)**4),'inertia',isSI),dxDisplay:convertOut(dx,'lenSm',isSI),dyDisplay:convertOut(dy,'lenSm',isSI),dzDisplay:convertOut(dz,'lenSm',isSI),flexU:mag>0?total/mag:null,maxStressDisplay:convertOut(maxStress,'stress',isSI),maxForceDisplay:convertOut(force,'force',isSI),rows,status:frame.status==='FAILED'?'SCREEN EXCEEDS LIMIT':pass?'STATIC SCREEN PASS':'PARTIAL — STATIC SCREEN',pass,canvasSegments,caseId:route.caseId,methodId:frame.results.frame?.analysisMethod?.actual,rawDx:dx,rawDy:dy,rawDz:dz,actualEndDisplacement:(frame.results.nodeResults.at(-1)?.displacementMm??[]).slice(0,3).map(v=>isSI?v:v/25.4),sectionBasis:section.basis,sourceId:section.sourceId,frame:frame.results.frame,geometry:frame.results.geometry,frameSettings:frame.results.frameSettings,datumIds:frame.results.datumIds,screeningStatus:frame.status,codeAssessment,signedReactions:frame.results.nodeResults.filter(n=>n.reaction!=null).map(n=>({nodeId:n.nodeId,reaction:n.reaction})),warnings:[...props.warnings,...section.warnings,...route.warnings,...frame.warnings]};
}

function npsFloat(v) {
  const fracMap = { '½': 0.5, '¾': 0.75, '1¼': 1.25, '1½': 1.5, '2½': 2.5, '3½': 3.5 };
  if (fracMap[v] != null) return fracMap[v];
  return parseFloat(String(v).replace(/[^0-9.]/g, '')) || 0;
}
