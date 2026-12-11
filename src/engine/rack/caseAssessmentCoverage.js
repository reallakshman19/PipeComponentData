// Keep actual case/member assessment coverage distinct from frame equilibrium.
export function caseAssessmentCoverage(calculation,lineId,caseId,definition={},sources=[]){
 const members=Object.entries(calculation?.members??{}),issues=[],settings=calculation?.effectiveSettings??{},category=definition.category??calculation?.category??'OPERATING';
 const explicitAllowable=definition.allowableMPa!=null||sources.some(s=>s.meta?.allowablesMPa?.[category]!=null),requested=explicitAllowable||!!definition.pressureDesign||!!settings.codeEdition&&settings.codeEdition!=='SCREENING';
 const mesh=calculation?.frame?.results?.componentMesh??{};
 const missing=sources.filter(s=>(definition.allowableMPa!=null||s.meta?.allowablesMPa?.[category]!=null||(['SUSTAINED','OCCASIONAL'].includes(category)&&!!settings.codeEdition&&settings.codeEdition!=='SCREENING'))&&!Object.hasOwn(calculation?.members??{},s.id)&&!mesh[s.id]?.children?.some(id=>Object.hasOwn(calculation?.members??{},id))&&!Object.hasOwn(calculation?.members??{},'junction:'+s.id));
 const assessmentBasis=members.length?'RECORDED_MEMBER_ASSESSMENT':requested?'REQUESTED_NOT_EVALUATED':'NO_MEMBER_ASSESSMENT_RECORDED';
 for(const [id,m] of members){
  if(m.status==='CALCULATED')continue;
  const reasons=[...(m.warnings??[]),...(m.codeStress?.warnings??[])];
  if(!Number.isFinite(m.ratio)&&!Number.isFinite(m.codeStress?.ratio)&&m.allowableMPa==null)reasons.push('No recorded applicable stress ratio / allowable.');
  if(!reasons.length)reasons.push('Recorded member assessment '+(m.status??'UNKNOWN')+'.');
  issues.push({lineId,caseId,id,status:m.status??'UNKNOWN',sourceKind:'CODE',assessmentKind:m.basis==='NUMERICAL_CONTINUOUS_NOMINAL_SCREEN'?'NOMINAL_SCREEN':m.codeStress?'CODE_EQUATION':'RECORDED_ASSESSMENT',nominalRatio:Number.isFinite(m.ratio)?m.ratio:null,codeRatio:Number.isFinite(m.codeStress?.ratio)?m.codeStress.ratio:null,allowableSource:m.allowableSource??null,pressureFailed:m.pressureDesign?.status==='FAILED',reasons:[...new Set(reasons)]});
 }
 for(const s of missing)issues.push({lineId,caseId,id:s.id,status:'PARTIAL',sourceKind:'CODE',reasons:['Requested member assessment missing for exact authored source.']});
 if(requested&&!members.length)issues.push({lineId,caseId,id:null,status:'PARTIAL',sourceKind:'CASE',reasons:['Requested stress or pressure assessment has no member records for this method; use applicable assessment inputs or the existing reference method.']});
 if(!issues.length&&calculation?.status!=='CALCULATED'&&calculation?.frame?.status==='CALCULATED')issues.push({lineId,caseId,id:null,status:calculation.status??'UNKNOWN',sourceKind:'CASE',reasons:['Recorded case assessment incomplete; inspect authored case basis.']});
 return {lineId,caseId,equilibrium:calculation?.frame?.status??'UNDEFINED',assessment:calculation?.status==='FAILED'?'FAILED':requested&&!members.length||missing.length?'PARTIAL':calculation?.status??'UNDEFINED',assessmentBasis,members:members.length,issues};
}
