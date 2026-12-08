const finite=Number.isFinite;
const value=x=>typeof x==='object'&&x!==null?x.value:x;
const sourced=(row,key,leaf)=>typeof leaf==='object'&&leaf!==null?leaf.basis==='SOURCE_VALUE':row.valueBasis?.[key]==='SOURCE_VALUE';
export function resolveComponentMass(seg={},rows=[]){
 const meta=seg.meta??{},id=meta.catalogRowId;
 if(meta.massKg!=null){
   if(!finite(meta.massKg)||meta.massKg<0)throw Error('Invalid explicit component mass on '+seg.id);
   return {massKg:meta.massKg,basis:meta.massBasis==='ENRICHED_SOURCE'&&meta.massSource?'ENRICHED_SOURCE':'USER_OVERRIDE',source:meta.massSource??null,catalogRowId:id??null,warnings:[]};
 }
 if(!id)return {massKg:null,basis:'GEOMETRIC_ESTIMATE',source:null,catalogRowId:null,warnings:[]};
 const matches=rows.filter(r=>r.id===id);
 if(matches.length!==1)return {massKg:null,basis:'UNAVAILABLE',catalogRowId:id,warnings:['Exact component mass row missing or ambiguous: '+id]};
 const row=matches[0],entries=Object.entries({...row.weights,...(row.weightKg!=null?{weightKg:row.weightKg}:{})})
   .filter(([key,leaf])=>/Kg$/.test(key)&&finite(value(leaf))&&value(leaf)>0&&sourced(row,key,leaf));
 const selected=meta.catalogWeightKey?entries.find(([k])=>k===meta.catalogWeightKey):entries.length===1?entries[0]:null;
 if(!selected)return {massKg:null,basis:'UNAVAILABLE',catalogRowId:id,availableWeightKeys:entries.map(([k])=>k),warnings:['Component weight missing or multiple variants; select an exact source weight field: '+id]};
 const [weightKey,leaf]=selected;
 return {massKg:value(leaf),basis:'SOURCE_VALUE',catalogRowId:id,weightKey,source:row.source??row.provenance?.source??null,sourceRow:row.sourceRow??row.sourceRowNumber??row.provenance?.sourceRow??null,warnings:[]};
}
