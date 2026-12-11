// Keep actual case/member assessment coverage distinct from frame equilibrium.
export function caseAssessmentCoverage(calculation,lineId,caseId,definition={},sources=[]){
 const members=Object.entries(calculation?.members??{}),issues=[],settings=calculation?.effectiveSettings??{},category=definition.category??calculation?.category??'OPERATING';
 const explicitAllowable=definition.allowableMPa!=null||sources.some(s=>s.meta?.allowablesMPa?.[category]!=null),codeRequested=['SUSTAINED','OCCASIONAL'].includes(category)&&!!settings.codeEdition&&settings.codeEdition!=='SCREENING',requested=explicitAllowable||!!definition.pressureDesign||codeRequested;
 const mesh=calculation?.frame?.results?.componentMesh??{};
 const present=id=>Object.hasOwn(calculation?.members??{},id),missing=[];
 for(const s of sources){const keys=[...(definition.allowableMPa!=null||s.meta?.allowablesMPa?.[category]!=null?['nominalUtilization']:[]),...(codeRequested?['codeUtilization']:[])];if(!keys.length)continue;
 const ids=present(s.id)?[s.id]:present('junction:'+s.id)?['junction:'+s.id]:mesh[s.id]?.children?.length?mesh[s.id].children:[s.id];
 for(const id of ids){const record=calculation?.members?.[id],absent=keys.filter(k=>!record||k==='codeUtilization'&&!record.codeStress);if(absent.length)missing.push({id,sourceId:s.id,utilizationKeys:absent});}}

 const assessmentBasis=members.length?'RECORDED_MEMBER_ASSESSMENT':requested?'REQUESTED_NOT_EVALUATED':'NO_MEMBER_ASSESSMENT_RECORDED';
 for(const [id,m] of members){
  if(m.status==='CALCULATED')continue;
  const reasons=[...(m.warnings??[]),...(m.codeStress?.warnings??[])];
  if(!Number.isFinite(m.ratio)&&!Number.isFinite(m.codeStress?.ratio)&&m.allowableMPa==null)reasons.push('No recorded applicable stress ratio / allowable.');
  if(!reasons.length)reasons.push('Recorded member assessment '+(m.status??'UNKNOWN')+'.');
  issues.push({lineId,caseId,id,status:m.status??'UNKNOWN',sourceKind:'CODE',assessmentKind:m.basis==='NUMERICAL_CONTINUOUS_NOMINAL_SCREEN'?'NOMINAL_SCREEN':m.codeStress?'CODE_EQUATION':'RECORDED_ASSESSMENT',nominalRatio:Number.isFinite(m.ratio)?m.ratio:null,codeRatio:Number.isFinite(m.codeStress?.ratio)?m.codeStress.ratio:null,allowableSource:m.allowableSource??null,pressureFailed:m.pressureDesign?.status==='FAILED',reasons:[...new Set(reasons)]});
 }
 for(const s of missing)issues.push({lineId,caseId,id:s.id,sourceId:s.sourceId,status:'PARTIAL',sourceKind:'CODE',utilizationKeys:s.utilizationKeys,reasons:['Requested member assessment missing for exact authored source.']});
 if(requested&&!members.length)issues.push({lineId,caseId,id:null,status:'PARTIAL',sourceKind:'CASE',utilizationKeys:[...(explicitAllowable?['nominalUtilization']:[]),...(codeRequested?['codeUtilization']:[])],reasons:['Requested stress or pressure assessment has no member records for this method; use applicable assessment inputs or the existing reference method.']});
 if(!issues.length&&calculation?.status!=='CALCULATED'&&calculation?.frame?.status==='CALCULATED')issues.push({lineId,caseId,id:null,status:calculation.status??'UNKNOWN',sourceKind:'CASE',reasons:['Recorded case assessment incomplete; inspect authored case basis.']});
 return {lineId,caseId,equilibrium:calculation?.frame?.status??'UNDEFINED',assessment:calculation?.status==='FAILED'?'FAILED':requested&&!members.length||missing.length?'PARTIAL':calculation?.status??'UNDEFINED',assessmentBasis,members:members.length,issues};
}

export function authoredRangeCoverage(calculations,specs){
 const coverage=[];
 for(const [lineId,spec] of Object.entries(specs??{}))for(const def of spec.ranges??[]){
  const calc=calculations?.[lineId]?.results?.ranges?.[def.id],members=calc?.members??{},settings=spec.baseSettings??{},nominal=def.allowableMPa!=null||(spec.geometry?.segments??[]).some(s=>s.meta?.allowablesMPa?.DISPLACEMENT_RANGE!=null),code=!!settings.codeEdition&&settings.codeEdition!=='SCREENING';
  const requestedKeys=[...(nominal?['nominalUtilization']:[]),...(code?['codeUtilization']:[])];if(!requestedKeys.length)continue;
  const issues=[];
  if(!calc||calc.status==='UNDEFINED'||!Object.keys(members).length||calc.from!==def.from||calc.to!==def.to)issues.push({lineId,caseId:def.id,id:null,status:'PARTIAL',sourceKind:'CASE',utilizationKeys:requestedKeys,reasons:['Requested member assessment missing for authored range or endpoint identity.']});
  else{const endpoint=calculations[lineId]?.results?.cases?.[def.to]?.frame,mesh=endpoint?.results?.componentMesh??{},present=id=>Object.hasOwn(members,id);for(const s of spec.geometry?.segments??[]){const keys=[...(def.allowableMPa!=null||s.meta?.allowablesMPa?.DISPLACEMENT_RANGE!=null?['nominalUtilization']:[]),...(code?['codeUtilization']:[])];if(!keys.length||present(s.id)||present('junction:'+s.id))continue;for(const id of mesh[s.id]?.children?.length?mesh[s.id].children.filter(id=>!present(id)):[s.id])issues.push({lineId,caseId:def.id,id,sourceId:s.id,status:'PARTIAL',sourceKind:'CODE',utilizationKeys:keys,reasons:['Requested member assessment missing for authored range source.']});}}
  if(issues.length)coverage.push({lineId,caseId:def.id,kind:'RANGE',assessment:'PARTIAL',issues});
 }
 return coverage;
}
