// Stable physical identity is independent of mesh/display order.
export function normalizeIdentities(records=[],prefix='section',key='physicalUid',sequence=0){
 const reserved=new Set(records.map(r=>r[key]).filter(x=>typeof x==='string'&&x.trim()));
 const seen=new Set(),repairs=[];
 let seq=Math.max(Number(sequence)||0,...records.map(r=>Number(new RegExp('^'+prefix+'-(\\d+)$').exec(r[key]??'')?.[1])||0));
 const rows=records.map((r,i)=>{
   let uid=r[key];
   if(typeof uid!=='string'||!uid.trim()||seen.has(uid)){
     const previous=uid;
     do{uid=prefix+'-'+(++seq);}while(reserved.has(uid)||seen.has(uid));
     if(previous!=null)repairs.push({index:i,previous,replacement:uid});
   }
   seen.add(uid);return {...r,[key]:uid};
 });
 return {rows,repairs,sequence:seq};
}
export const newPhysicalUid=prefix=>prefix+'-'+globalThis.crypto.randomUUID();
export const identityNotice=repairs=>repairs.length?'Duplicate or invalid physical identities repaired; verify external references to renamed records.':'';
export function normalizeProjectIdentities(input){
 const out={...input},notices=[];
 for(const [field,prefix] of [['sectionOverrides','section'],['componentLoads','component'],['distributedLoads','distributed']]){
   if(!Array.isArray(out[field]))continue;
   const result=normalizeIdentities(out[field],prefix);
   out[field]=result.rows;if(result.repairs.length)notices.push(identityNotice(result.repairs));
 }
 if(Array.isArray(out.supportIdentityRecords)){
   const result=normalizeIdentities(out.supportIdentityRecords,'support','uid',out.supportIdentitySequence);
   out.supportIdentityRecords=result.rows;out.supportIdentitySequence=result.sequence;
   if(result.repairs.length)out.supportIdentityNotice=[out.supportIdentityNotice,identityNotice(result.repairs)].filter(Boolean).join(' ');
 }
 if(notices.length)out.sectionEditNotice=[out.sectionEditNotice,...new Set(notices)].filter(Boolean).join(' ');
 return out;
}
