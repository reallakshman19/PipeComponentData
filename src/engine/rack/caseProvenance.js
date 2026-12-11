// Preserve computed arithmetic but distinguish the physical state that produced it.
export function rackEndpointBasis(records,ids){
 const endpoints=[...new Set(ids)].map(caseId=>({caseId,status:records?records[caseId]?.status??'UNAVAILABLE':'INDEPENDENT',basis:records?records[caseId]?.basis??'INDEPENDENT_SCREEN_ONLY':'INDEPENDENT_SUPPORTS'}));
 const complete=!records||endpoints.length>0&&endpoints.every(e=>e.status==='CALCULATED'&&e.basis==='COUPLED_LINEAR_TRANSLATION');
 return {endpoints,complete,basis:!records?'INDEPENDENT_SUPPORTS':complete?'COUPLED_LINEAR_TRANSLATION':'PROVISIONAL_ENDPOINT_ARITHMETIC'};
}
export function rackDerivedAssessments(calculations,specs,records){
 const ranges=[],equipment=[],equipmentWarnings=[],states=[];
 for(const [lineId,calculation] of Object.entries(calculations)){
  const result=calculation.results??{};
  for(const c of Object.values(result.cases??{}))for(const row of Object.values(c.stateScreens?.rows??{})){const coupling=rackEndpointBasis(records,[c.id]);states.push({...row,lineId,caseId:c.id,coupling,status:coupling.complete?row.status:'PARTIAL'});}
  for(const r of Object.values(result.ranges??{})){
   const def=specs[lineId]?.ranges?.find(x=>x.id===r.id),coupling=rackEndpointBasis(records,[def?.from,def?.to].filter(x=>x!=null));
   const members=Object.fromEntries(Object.entries(r.members??{}).map(([id,m])=>[id,coupling.complete?m:{...m,independentArithmeticStatus:m.status,status:'PARTIAL',screenRatio:m.ratio??null,ratio:null,...(m.codeStress?{codeStress:{...m.codeStress,screenRatio:m.codeStress.ratio??null,ratio:null,status:'PARTIAL'}}:{}),warnings:[...(m.warnings??[]),'Requested coupled endpoint not fully established; arithmetic only.']}]));
   ranges.push({...r,lineId,coupling,members,status:coupling.complete?r.status:'PARTIAL'});
  }
  for(const w of [...(result.equipment?.warnings??[]),...(specs[lineId]?.warnings??[]).filter(w=>/equipment/i.test(w))])equipmentWarnings.push(lineId+': '+w);
  for(const r of result.equipment?.rows??[]){
   const d=specs[lineId]?.baseSettings?.nozzleDefinitions?.find(x=>x.id===r.id),def=d?.combinations?.find(x=>x.id===r.combinationId);
   const ids=(def?.terms??r.terms??[{caseId:r.combinationId}]).filter(x=>x.factor!==0).map(x=>x.caseId);
   const coupling=rackEndpointBasis(records,ids);
   equipment.push({...r,lineId,coupling,status:coupling.complete?r.status:'PARTIAL',...(coupling.complete?{}:{independentArithmeticStatus:r.status,warnings:[...(r.warnings??[]),'Requested coupled endpoint not fully established; wrench arithmetic only.']})});
  }
 }
 return {states,ranges,equipment,equipmentWarnings};
}
