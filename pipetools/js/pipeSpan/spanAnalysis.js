import {calculatePipeSpan} from './calculate.js';
import {buildContinuousSpanModel} from './continuousModel.js';
import {recoverSectionStress,recoverSupportBearing} from './variableSections.js';
import {solvePhysicalBeam} from '../../../src/engine/screening/physicalBeam.js';
export const GRAVITY_CASES=['OPERATING','HYDROTEST','EMPTY'];
export function analyzeSpan(input,assets={},base=null){
  const basis=base??calculatePipeSpan(input,undefined,assets);
  const model=buildContinuousSpanModel(input,basis,assets);
  const result=model.solverInput?solvePhysicalBeam(model.solverInput):{status:'UNDEFINED',warnings:[],reactionsBySiteId:{}};
  const stress=recoverSectionStress(model,result);
  const supports=model.supports.map(s=>({...s,reactionN:result.reactionsBySiteId?.[s.siteId]??null,
    displacementMm:result.supportDisplacementsMm?.[s.siteId]??null,released:result.releasedSiteIds?.includes(s.siteId)??null,
    bearing:recoverSupportBearing(model,s,result.reactionsBySiteId?.[s.siteId])}));
  return {basis,model,result,stress,supports,warnings:[...new Set([...(basis.warnings??[]),...model.warnings,...model.notices,...(result.warnings??[])])]};
}
export function compareGravityCases(input,assets={},current=null){
  const currentCase=input.gravityCase??'OPERATING';
  return GRAVITY_CASES.map(name=>{
    const records=(input.componentLoads??[]).map(c=>{
      if(c.massMode!=='REPLACE')return c;
      const key={OPERATING:'massKg',HYDROTEST:'hydrotestMassKg',EMPTY:'emptyMassKg'}[name];
      return {...c,massKg:c[key]??null};
    });
    // The current physical model also uses the case-specific gross mass.
    const a=name===currentCase&&current?current:analyzeSpan({...input,gravityCase:name,componentLoads:records,componentMassResolved:true},assets);
    const {result:r,stress,supports}=a;
    const maxReaction=supports.filter(s=>Number.isFinite(s.reactionN)).reduce((m,s)=>Math.max(m,Math.abs(s.reactionN)),0);
    return {name,status:r.status,totalForceN:r.totalForceN??null,maxReactionN:r.status==='CALCULATED'?maxReaction:null,
      maxMomentNmm:r.maxMoment?.momentNmm??null,maxDisplacementMm:r.maxDisplacement?.displacementMm??null,
      peakStressMPa:stress.peakStress?.stressMPa??null,utilization:stress.peakUtilization?.utilization??null,
      releasedSiteIds:r.releasedSiteIds??[],warnings:r.status==='CALCULATED'?[]:a.warnings};
  });
}
export function inspectSpanStation(analysis,chainageMm){
  if(analysis.result.status!=='CALCULATED'||!Number.isFinite(chainageMm)||chainageMm<0||chainageMm>analysis.model.endMm)return [];
  const poly=(c,x)=>c.reduceRight((v,k)=>v*x+k,0);
  return analysis.result.memberResults.filter(e=>chainageMm>=e.startMm&&chainageMm<=e.endMm).map(e=>{
    const c=e.displacementPolynomial,x=chainageMm-e.startMm,mid=(e.startMm+e.endMm)/2;
    const s=analysis.model.sections.find(s=>mid>=s.startMm&&mid<s.endMm);
    const momentNmm=e.EI_Nmm2*poly([2*c[2],6*c[3],12*c[4]],x);
    return {sectionId:s?.id??null,side:chainageMm===e.startMm?'RIGHT':chainageMm===e.endMm?'LEFT':'INTERIOR',chainageMm,
      shearN:e.EI_Nmm2*poly([6*c[3],24*c[4]],x),momentNmm,displacementMm:poly(c,x),stressMPa:s?.sectionModulusMm3>0?momentNmm/s.sectionModulusMm3:null};
  });
}
