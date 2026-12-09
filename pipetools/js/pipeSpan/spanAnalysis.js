import {inspectMaterialSnapshot} from './materialSnapshot.js';
import {analyzeCompressionStability} from './stabilityScreen.js';
import {geometryAt} from './sectionRecovery.js';
import {analyzeSpanVibration} from './spanVibration.js';
import {caseResponse,caseResponseCoverage} from './caseEnvelope.js';
import {analyzeAxialThermal} from './axialThermal.js';
import {calculatePipeSpan} from './calculate.js';
import {buildContinuousSpanModel} from './continuousModel.js';
import {recoverSectionStress,recoverSupportBearing} from './variableSections.js';
import {solvePhysicalBeam} from '../../../src/engine/screening/physicalBeam.js';
export const GRAVITY_CASES=['OPERATING','HYDROTEST','EMPTY'];
export function analyzeSpan(input,assets={},base=null){
  const audited={...assets,materialSnapshotAudit:inspectMaterialSnapshot(assets.materialCurves)};
  const basis=base??calculatePipeSpan(input,undefined,audited);
  const model=buildContinuousSpanModel(input,basis,audited);
  const result=model.solverInput?solvePhysicalBeam(model.solverInput):{status:'UNDEFINED',warnings:[],reactionsBySiteId:{}};
  const stress=recoverSectionStress(model,result);
  const thermal=analyzeAxialThermal(input,model,result,stress);
  const stability=analyzeCompressionStability(model,result,thermal);
  const supports=model.supports.map(s=>({...s,reactionN:result.reactionsBySiteId?.[s.siteId]??null,
    rotationReactionNmm:result.status==='CALCULATED'?(result.rotationReactionsNmm?.[s.siteId]??0):null,
    axialReactionN:thermal.status==='CALCULATED'?(thermal.reactions.find(x=>x.siteId===s.siteId)?.axialReactionN??0):null,
    displacementMm:result.supportDisplacementsMm?.[s.siteId]??null,released:result.releasedSiteIds?.includes(s.siteId)??null,
    bearing:recoverSupportBearing(model,s,result.reactionsBySiteId?.[s.siteId])}));
  return {basis,model,result,stress,supports,thermal,stability,warnings:[...new Set([...(basis.warnings??[]),...model.warnings,...model.notices,...(result.warnings??[]),...thermal.warnings,...stability.warnings,...supports.flatMap(s=>s.bearing?.warning?[s.siteId+': '+s.bearing.warning]:[])])]};
}
export function compareGravityCases(input,assets={},current=null,includeVibration=false){
  const currentCase=input.gravityCase??'OPERATING';
  return GRAVITY_CASES.map(name=>{
    const a=name===currentCase&&current?current:analyzeSpan({...input,gravityCase:name},assets);
    const {result:r,stress,supports}=a;
    const maxReaction=supports.filter(s=>Number.isFinite(s.reactionN)).reduce((m,s)=>Math.max(m,Math.abs(s.reactionN)),0);
    const governingSection=a.model.sections.find(s=>s.id===stress.peakUtilization?.sectionId);
    return {name,status:r.status,...(includeVibration?{vibration:analyzeSpanVibration({...input,gravityCase:name},a)}:{}),stability:a.stability,distributedLoadWarnings:a.model.distributedLoadWarnings,response:caseResponse(a),responseCoverage:caseResponseCoverage(a),supports:supports.map(({siteId,supportUid,chainageMm,reactionN,rotationReactionNmm,axialReactionN,released})=>({siteId,supportUid,chainageMm,reactionN,rotationReactionNmm,axialReactionN,released})),governingSection:governingSection?{id:governingSection.id,E_MPa:governingSection.calculation.engineering.E,allowableStressMPa:governingSection.allowableStressMPa,material:governingSection.material,sourceId:governingSection.sourceId}:null,temperatureC:a.basis.engineering?.temperatureC??null,E_MPa:a.basis.engineering?.E??null,fluidDensityKgM3:a.basis.engineering?.fluidDensityKgM3??null,allowableStressMPa:a.basis.engineering?.allowableStressNmm2??null,allowableSource:a.basis.engineering?.allowableSource??null,totalForceN:r.totalForceN??null,maxReactionN:r.status==='CALCULATED'?maxReaction:null,
      maxMomentNmm:r.maxMoment?.momentNmm??null,maxDisplacementMm:r.maxDisplacement?.displacementMm??null,
      peakStressMPa:stress.peakStress?.stressMPa??null,utilization:stress.peakUtilization?.utilization??null,
      releasedSiteIds:r.releasedSiteIds??[],thermalStatus:a.thermal.status,thermalAxialStressMPa:a.thermal.peakAxialStressMPa??null,combinedNormalStressMPa:a.thermal.peakCombined?.absoluteMPa??null,warnings:a.warnings};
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
      shearN:e.EI_Nmm2*poly([6*c[3],24*c[4]],x),momentNmm,displacementMm:poly(c,x),stressMPa:s?.sectionModulusMm3>0?momentNmm/(s.kind==='REDUCER'?geometryAt(s,chainageMm).Z_mm3:s.sectionModulusMm3):null};
  });
}
