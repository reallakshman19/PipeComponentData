// An auditable calculation snapshot, not certification or editable project import.
export function calculationRecord({workspace,sourceId,projectRevision,selectedCaseId,geometry,inputs,result,outputs,warnings=[]}){
 const invalid=[],memo=new WeakMap(),snapshot=(value,path)=>{
  if(typeof value==='number'&&!Number.isFinite(value)){invalid.push(path);return null;}
  if(value===undefined)return null;
  if(value&&typeof value==='object'){
   if(memo.has(value))return memo.get(value);
   const before=invalid.length,out=Array.isArray(value)?value.map((v,i)=>snapshot(v,path+'['+i+']')):value instanceof Map?{type:'Map',entries:[...value].map(([k,v],i)=>[snapshot(k,path+'.key'+i),snapshot(v,path+'.value'+i)])}:Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).map(([k,v])=>[k,snapshot(v,path+'.'+k)]));
   // Nonfinite path warnings remain occurrence-specific; do not reuse those subtrees.
   if(invalid.length===before)memo.set(value,out);return out;
  }
  return value;
 };
 const record=snapshot({schema:'piping-calculation-record/v1',workspace,sourceId:sourceId??null,projectRevision:projectRevision??null,selectedCaseId:selectedCaseId??null,units:{length:'mm',force:'N',moment:'Nmm',stress:'MPa',angle:'rad',temperatureInput:'F'},signConvention:{frameReaction:'SUPPORT_ON_PIPE',exportedWrench:'PIPE_ON_SUPPORT_OR_EQUIPMENT'},geometry,inputs,result,outputs,warnings},'$');
 if(invalid.length)record.warnings=[...record.warnings,'Nonfinite results recorded as null: '+invalid.join(', ')];
 return record;
}
