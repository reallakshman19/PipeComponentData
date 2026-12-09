// Preserve numerical results while identifying omitted distributed actions.
export function distributedLoadCoverage(model){
 const warnings=[...(model?.distributedLoadWarnings??[])];
 return {status:warnings.length?'PARTIAL':'COMPLETE',warnings};
}
export function withLoadCoverage(status,model){
 return status==='CALCULATED'&&distributedLoadCoverage(model).status==='PARTIAL'?'PARTIAL':status;
}
export const GRAVITY_DEPENDENT_RESPONSES=['positiveMoment','negativeMoment','downwardDisplacement','upwardDisplacement','compressionReaction','tensionReaction','rotationReaction','bendingUtilization','combinedStress','bearingUtilization'];
