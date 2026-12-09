import {sectionGravityLoads} from './sectionProperties.js';
import {rackLineSource} from './rackSpanExchange.js';
import {resolveDistributedLoads} from './distributedLoads.js';
import {resolveMaterialTableKey} from '../../../src/engine/props/materialProps.js';
import {normalizeIdentities,identityNotice} from './physicalIdentity.js';
import {buildDeclaredSpanGeometry,declaredUnknownPoints} from './declaredGeometry.js';
import {buildVariableSections,buildComponentLoads} from './variableSections.js';
import { resolveRackPipeProps,parseNpsValue } from '../sectionDesigner/dbAdapter.js';

const numeric=v=>v==null||v===''||typeof v==='boolean'?null:Number.isFinite(Number(v))?Number(v):null;

// Rack anchor/expansion bays do not identify actual gravity supports.
// Transfer only line identity, actual insulation and exact source geometry.
export function mapSectionLineToSpanPatch(line={},globalSettings={},assets={}){
  const nps=parseNpsValue(line.sizeNps);
  const schedule=String(line.schedule??'');
  const od=numeric(line.odMm),wall=numeric(line.wallMm);
  const explicit=od!==null||wall!==null;
  const db=explicit?null:resolveRackPipeProps(nps,schedule,assets);
  const odMm=explicit?od:db?.missing?null:db?.odMm??null;
  const thicknessMm=explicit?wall:db?.missing?null:db?.wallMm??null;
  const insulationMm=numeric(line.insulationThk);
  const fluidName=String(line.service??'').trim();
  const density=numeric(line.fluidDensityKgM3);
  const service=/^(water|fresh water)$/i.test(fluidName)&&density===null?'WATER':'CUSTOM';
  const curveKey=resolveMaterialTableKey(line.material??'');
  const rackSource=rackLineSource(line,globalSettings),temp=x=>x==null?null:(x-32)*5/9;
  return {nps,schedule,material:/stainless|austenitic|18\s*cr/i.test(line.material||'')?'SS':'CS',
    service,fluidName,materialGrade:String(line.material??''),materialCurveKey:curveKey??'FAMILY',materialFamilyApproximate:!curveKey,materialPropertySource:'',customFluidDensityKgM3:service==='CUSTOM'?density:null,insulation:insulationMm>0?'INSULATED':'BARE',
    linkedSectionLineId:line.id,rackLineSource:rackSource,temperatureC:temp(rackSource.operatingF),installationTemperatureC:temp(rackSource.installationF),handoffSource:null,insulationThicknessMm:insulationMm,
    customRow:{nps,schedule,odMm,thicknessMm,insulationMm,sourceId:db?.sourceId??null}};
}

export function buildContinuousSpanModel(input={},result={},assets={}){
  const spansCsv=String(input.continuousSpansCsv??'6,8,4');
  const overhangM=Object.hasOwn(input,'overhangM')?numeric(input.overhangM):2.2;
  const tokens=spansCsv.trim().split(/[,\s]+/).filter(Boolean);
  const spans=tokens.map(numeric),warnings=[];
  const geometryValid=spans.length>0&&spans.every(v=>v!==null&&v>0)&&overhangM!==null&&overhangM>=0&&Number.isFinite((spans.reduce((n,x)=>n+x,0)+overhangM)*1000);
  if(!geometryValid)warnings.push('Enter positive span lengths and a nonnegative overhang; invalid entries are retained.');
  let supports=[{siteId:'S1 (Anchor)',chainageMm:0,twoWay:true}];
  const bays=[],loads=[],notices=[];
  const exact=result.engineering;
  const EI_Nmm2=exact?result.constants.youngsModulusNmm2*exact.momentOfInertiaMm4:null;
  if(!(EI_Nmm2>0)||!Number.isFinite(exact?.totalWeightNPerM))warnings.push('Physical beam requires usable section, load and elastic modulus.');
  let chain=0;
  if(geometryValid){
    for(let i=0;i<spans.length;i++){
      const end=chain+spans[i]*1000;
      const factor=Object.hasOwn(input.spanEIOverrides??{},i)?numeric(input.spanEIOverrides[i]):1;
      if(!(factor>0))warnings.push('Span '+(i+1)+' requires positive EI multiplier.');
      bays.push({startMm:chain,endMm:end,factor});
      chain=end;
      supports.push({siteId:'S'+(i+2),chainageMm:chain,twoWay:false});
    }
    if(overhangM>0){const factor=Object.hasOwn(input.spanEIOverrides??{},spans.length)?numeric(input.spanEIOverrides[spans.length]):1;if(!(factor>0))warnings.push('Overhang requires positive EI multiplier.');bays.push({startMm:chain,endMm:chain+overhangM*1000,factor});}
  }
  const endMm=chain+(overhangM??0)*1000;
  const supportPositionsCsv=String(input.supportPositionsCsv??'');
  if(supportPositionsCsv.trim()||input.supportLayoutMode==='EXPLICIT'){
    const positions=supportPositionsCsv.trim()?supportPositionsCsv.trim().split(/[,\s]+/).map(numeric):[];
    if(positions.some((x,i)=>x===null||x<0||x*1000>endMm||(i>0&&x<=positions[i-1])))warnings.push('Support chainages must be strictly increasing and inside declared pipe length.');
    supports=positions.map((x,i)=>({siteId:i?'S'+(i+1):'S1 (Anchor)',chainageMm:x===null?null:x*1000,twoWay:i===0})).filter(s=>Number.isFinite(s.chainageMm)&&s.chainageMm>=0&&s.chainageMm<=endMm);
  }
  if(input.supportIdentityNotice)notices.push(input.supportIdentityNotice);
  if(input.sectionEditNotice)notices.push(input.sectionEditNotice);
  const supportIds=normalizeIdentities(supports.map((support,i)=>{
    const identity=input.supportIdentityRecords?.find(q=>q.siteId===support.siteId&&Math.abs(q.chainageMm-support.chainageMm)<1e-6);
    return {uid:identity?.uid??(input.supportIdentityRecords?.length?null:'support-'+(i+1))};
  }),'support','uid',input.supportIdentitySequence);
  if(supportIds.repairs.length)notices.push(identityNotice(supportIds.repairs));
  supports.forEach((support,i)=>{support.supportUid=supportIds.rows[i].uid;});
  const variable=geometryValid?buildVariableSections(input,result,bays,endMm,assets):{sections:[],errors:[],notices:[]};
  const sections=variable.sections;
  warnings.push(...variable.errors);notices.push(...variable.notices);
  const gravityCase=input.gravityCase??'OPERATING';
  const records=normalizeIdentities(Array.isArray(input.componentLoads)?input.componentLoads:[],'component').rows.map(c=>c.massMode==='REPLACE'&&gravityCase!=='OPERATING'?{...c,massKg:c[gravityCase==='HYDROTEST'?'hydrotestMassKg':'emptyMassKg']??null}:c);
  const component=buildComponentLoads(records,sections,endMm,assets);
  loads.push(...sectionGravityLoads(sections,component.loads));
  loads.push(...component.loads);warnings.push(...component.errors);notices.push(...component.notices);
  const distributed=resolveDistributedLoads(input.distributedLoads??[],endMm,gravityCase);
  loads.push(...distributed.loads);notices.push(...distributed.warnings);
  for(const support of supports){
    const override=input.supportOverrides?.[support.siteId]??{};
    // Do not let a stale override change node identity or chainage.
    for(const key of ['twoWay','fixedRotation','gapMm','settlementMm','stiffnessNPerMm','axialFixed','lateralRestraint','bearingLengthMm','bearingWidthMm','bearingAllowableMPa'])if(Object.hasOwn(override,key))support[key]=override[key];
    if((Object.hasOwn(support,'gapMm')&&!(Number.isFinite(support.gapMm)&&support.gapMm>=0))||
      (Object.hasOwn(support,'settlementMm')&&!Number.isFinite(support.settlementMm))||
      (support.stiffnessNPerMm!=null&&!(Number.isFinite(support.stiffnessNPerMm)&&support.stiffnessNPerMm>0)))warnings.push('Invalid restraint input at '+support.siteId+'.');
  }
  const pointLoads=Array.isArray(input.pointLoads)?input.pointLoads:[];
  for(const [i,p] of pointLoads.entries()){
    const x=numeric(p.chainageM),f=numeric(p.forceN),m=numeric(p.momentNmm);
    const invalid=v=>v!=null&&v!==''&&numeric(v)===null;
    if(x===null||(f===null&&m===null)||invalid(p.forceN)||invalid(p.momentNmm)||x<0||x*1000>endMm){warnings.push('Point load '+(i+1)+' requires a finite force or moment at a valid chainage.');continue;}
    loads.push({chainageMm:x*1000,forceN:f??0,...(m!==null?{momentNmm:m}:{}),pointIndex:i});
  }
  const drawingSections=geometryValid?(warnings.length?buildDeclaredSpanGeometry(input,result,bays,endMm,assets):sections):[];
  const distributedKnown=geometryValid&&sections.length>0&&Math.abs(sections.reduce((n,s)=>n+s.endMm-s.startMm,0)-endMm)<1e-6&&component.errors.length===0;
  const drawingLoads=loads.filter(l=>Number.isFinite(l.forceN)&&(l.chainageMm!=null||distributedKnown));
  const unknownPoints=declaredUnknownPoints(input,drawingLoads,endMm);
  const displayWarning=result.warnings?.find(w=>/Enter (operating|hydrotest) fluid density/.test(w))??result.warnings?.[0]??warnings[0];
  return {spansCsv,overhangM,supportPositionsCsv,supports,bays,sections,drawingSections,drawingLoads,unknownPoints,distributedKnown,geometryValid,displayWarning,pointLoads,distributedLoads:distributed.rows,distributedLoadWarnings:distributed.warnings,components:component.components,warnings,notices,endMm,
    solverInput:warnings.length?null:{supports,loads,liftOff:true,EI_Nmm2,sections:sections.map(s=>({startMm:s.startMm,endMm:s.endMm,EI_Nmm2:s.EI_Nmm2,...(s.kind==='REDUCER'&&s.stiffnessBasis!=='COMPONENT_USER_EI'?{EIProfile:{od0Mm:s.startCalculation.row.odMm,od1Mm:s.endCalculation.row.odMm,wall0Mm:s.startCalculation.engineering.effectiveWallMm,wall1Mm:s.endCalculation.engineering.effectiveWallMm,modulusNmm2:s.calculation.engineering.E*s.factor}}:{})}))}};
}
