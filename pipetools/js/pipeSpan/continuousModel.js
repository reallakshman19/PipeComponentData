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
  const service=/water|liquid|condensate/i.test(line.service||'')?'WATER':'VAPOUR';
  return {nps,schedule,material:/stainless|austenitic|18\s*cr/i.test(line.material||'')?'SS':'CS',
    service,insulation:insulationMm>0?'INSULATED':'BARE',
    linkedSectionLineId:line.id,handoffSource:null,insulationThicknessMm:insulationMm,
    customRow:{nps,schedule,odMm,thicknessMm,insulationMm,sourceId:db?.sourceId??null}};
}

export function buildContinuousSpanModel(input={},result={}){
  const spansCsv=String(input.continuousSpansCsv??'6,8,4');
  const overhangM=Object.hasOwn(input,'overhangM')?numeric(input.overhangM):2.2;
  const tokens=spansCsv.trim().split(/[,\s]+/).filter(Boolean);
  const spans=tokens.map(numeric),warnings=[];
  const geometryValid=spans.length>0&&spans.every(v=>v!==null&&v>0)&&overhangM!==null&&overhangM>=0;
  if(!geometryValid)warnings.push('Enter positive span lengths and a nonnegative overhang; invalid entries are retained.');
  const supports=[{siteId:'S1 (Anchor)',chainageMm:0,twoWay:true}];
  const sections=[],loads=[];
  const exact=result.engineering;
  const EI_Nmm2=exact?result.constants.youngsModulusNmm2*exact.momentOfInertiaMm4:null;
  if(!(EI_Nmm2>0)||!Number.isFinite(exact?.totalWeightNPerM))warnings.push('Physical beam requires usable section, load and elastic modulus.');
  let chain=0;
  if(geometryValid){
    for(let i=0;i<spans.length;i++){
      const end=chain+spans[i]*1000;
      const factor=Object.hasOwn(input.spanEIOverrides??{},i)?numeric(input.spanEIOverrides[i]):1;
      if(!(factor>0))warnings.push('Span '+(i+1)+' requires positive EI multiplier.');
      sections.push({startMm:chain,endMm:end,factor,EI_Nmm2:EI_Nmm2*factor});
      loads.push({startMm:chain,endMm:end,forceN:exact?.totalWeightNPerM*spans[i]});
      chain=end;
      supports.push({siteId:'S'+(i+2),chainageMm:chain,twoWay:false});
    }
    if(overhangM>0)loads.push({startMm:chain,endMm:chain+overhangM*1000,forceN:exact?.totalWeightNPerM*overhangM});
  }
  const endMm=chain+(overhangM??0)*1000;
  for(const support of supports){
    const override=input.supportOverrides?.[support.siteId]??{};
    // Do not let a stale override change node identity or chainage.
    for(const key of ['twoWay','fixedRotation','gapMm','settlementMm','stiffnessNPerMm'])if(Object.hasOwn(override,key))support[key]=override[key];
    if((Object.hasOwn(support,'gapMm')&&!(Number.isFinite(support.gapMm)&&support.gapMm>=0))||
      (Object.hasOwn(support,'settlementMm')&&!Number.isFinite(support.settlementMm))||
      (support.stiffnessNPerMm!=null&&!(Number.isFinite(support.stiffnessNPerMm)&&support.stiffnessNPerMm>0)))warnings.push('Invalid restraint input at '+support.siteId+'.');
  }
  const pointLoads=Array.isArray(input.pointLoads)?input.pointLoads:[];
  for(const [i,p] of pointLoads.entries()){
    const x=numeric(p.chainageM),f=numeric(p.forceN);
    if(x===null||f===null||x<0||x*1000>endMm){warnings.push('Point load '+(i+1)+' must have a finite force and lie within the declared pipe length.');continue;}
    loads.push({chainageMm:x*1000,forceN:f});
  }
  return {spansCsv,overhangM,supports,sections,pointLoads,warnings,endMm,
    solverInput:warnings.length?null:{supports,loads,liftOff:true,EI_Nmm2,sections:sections.map(({startMm,endMm,EI_Nmm2})=>({startMm,endMm,EI_Nmm2}))}};
}
