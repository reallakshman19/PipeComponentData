// Keep actual case/member assessment coverage distinct from frame equilibrium.
export function caseAssessmentCoverage(calculation,lineId,caseId){
 const members=Object.entries(calculation?.members??{}),issues=[];
 for(const [id,m] of members){
  if(m.status==='CALCULATED')continue;
  const reasons=[...(m.warnings??[]),...(m.codeStress?.warnings??[])];
  if(!Number.isFinite(m.ratio)&&!Number.isFinite(m.codeStress?.ratio)&&m.allowableMPa==null)reasons.push('No recorded applicable stress ratio / allowable.');
  if(!reasons.length)reasons.push('Recorded member assessment '+(m.status??'UNKNOWN')+'.');
  issues.push({lineId,caseId,id,status:m.status??'UNKNOWN',sourceKind:'CODE',reasons:[...new Set(reasons)]});
 }
 if(!issues.length&&calculation?.status!=='CALCULATED'&&calculation?.frame?.status==='CALCULATED')issues.push({lineId,caseId,id:null,status:calculation.status??'UNKNOWN',sourceKind:'CASE',reasons:['Recorded case assessment incomplete; inspect authored case basis.']});
 return {lineId,caseId,equilibrium:calculation?.frame?.status??'UNDEFINED',assessment:calculation?.status??'UNDEFINED',members:members.length,issues};
}
