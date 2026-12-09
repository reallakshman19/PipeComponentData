// An auditable calculation snapshot, not certification or editable project import.
export function calculationRecord({workspace,sourceId,projectRevision,selectedCaseId,geometry,inputs,result,outputs,warnings=[]}){
 const invalid=[],snapshot=(value,path)=>{
  if(typeof value==='number'&&!Number.isFinite(value)){invalid.push(path);return null;}
  if(value===undefined)return null;
  if(Array.isArray(value))return value.map((v,i)=>snapshot(v,path+'['+i+']'));
  if(value instanceof Map)return {type:'Map',entries:[...value].map(([k,v],i)=>[snapshot(k,path+'.key'+i),snapshot(v,path+'.value'+i)])};
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).map(([k,v])=>[k,snapshot(v,path+'.'+k)]));
  return value;
 };
 const record=snapshot({schema:'piping-calculation-record/v1',workspace,sourceId:sourceId??null,projectRevision:projectRevision??null,selectedCaseId:selectedCaseId??null,units:{length:'mm',force:'N',moment:'Nmm',stress:'MPa',angle:'rad',temperatureInput:'F'},signConvention:{frameReaction:'SUPPORT_ON_PIPE',exportedWrench:'PIPE_ON_SUPPORT_OR_EQUIPMENT'},geometry,inputs,result,outputs,warnings},'$');
 if(invalid.length)record.warnings=[...record.warnings,'Nonfinite results recorded as null: '+invalid.join(', ')];
 return record;
}
