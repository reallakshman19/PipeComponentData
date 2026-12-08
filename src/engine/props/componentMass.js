const finite=Number.isFinite;
const value=x=>typeof x==='object'&&x!==null?x.value:x;
const sourced=(row,key,leaf)=>typeof leaf==='object'&&leaf!==null?leaf.basis==='SOURCE_VALUE':row.valueBasis?.[key]==='SOURCE_VALUE';
const catalogFamilies=new Set(['PIPE','FITTING','REDUCER','FLANGE','VALVE','OLET','GASKET','SUPPORT']);
const familyForType=type=>{const t=String(type??'').toUpperCase();return ['ELBOW','BEND','TEE'].includes(t)?'FITTING':catalogFamilies.has(t)?t:null;};
export function resolveComponentMass(seg={},rows=[]){
 const meta=seg.meta??{},id=meta.catalogRowId;
 const expected=familyForType(seg.type),claimed=String(id??'').split('|')[0].toUpperCase();
 const sourceOwned=['ENRICHED_SOURCE','SOURCE_VALUE'].includes(meta.massBasis);
 const mismatch=family=>expected&&catalogFamilies.has(family)&&family!==expected;
 const unavailable=message=>({massKg:null,basis:'UNAVAILABLE',source:null,catalogRowId:id??null,warnings:[message]});
 if(mismatch(claimed)&&(meta.massKg==null||sourceOwned))return unavailable('Catalog component family incompatible with '+seg.id+': '+claimed+' for '+expected);
 if(meta.massKg!=null){
   if(!finite(meta.massKg)||meta.massKg<0)throw Error('Invalid explicit component mass on '+seg.id);
   return {massKg:meta.massKg,basis:sourceOwned&&meta.massSource?meta.massBasis:'USER_OVERRIDE',source:sourceOwned?meta.massSource??null:null,sourceRow:sourceOwned?meta.massSourceRow??null:null,weightKey:sourceOwned?meta.massWeightKey??null:null,catalogRowId:id??null,warnings:mismatch(claimed)?['Catalog identity incompatible with '+seg.id+'; explicit user mass retained without catalog attribution.']:[]};
 }
 if(!id)return {massKg:null,basis:'GEOMETRIC_ESTIMATE',source:null,catalogRowId:null,warnings:[]};
 const matches=rows.filter(r=>r.id===id);
 if(matches.length!==1)return {massKg:null,basis:'UNAVAILABLE',catalogRowId:id,warnings:['Exact component mass row missing or ambiguous: '+id]};
 const row=matches[0],rowFamily=String(row.componentType??row.componentFamily??row.family??claimed).toUpperCase();
 if(mismatch(rowFamily))return unavailable('Catalog source row family incompatible with '+seg.id+': '+rowFamily+' for '+expected);
 if(catalogFamilies.has(claimed)&&catalogFamilies.has(rowFamily)&&claimed!==rowFamily)return unavailable('Catalog ID and source row family disagree: '+id);
 const entries=Object.entries({...row.weights,...(row.weightKg!=null?{weightKg:row.weightKg}:{})})
   .filter(([key,leaf])=>/Kg$/.test(key)&&finite(value(leaf))&&value(leaf)>0&&sourced(row,key,leaf));
 const selected=meta.catalogWeightKey?entries.find(([k])=>k===meta.catalogWeightKey):entries.length===1?entries[0]:null;
 if(!selected)return {massKg:null,basis:'UNAVAILABLE',catalogRowId:id,availableWeightKeys:entries.map(([k])=>k),warnings:['Component weight missing or multiple variants; select an exact source weight field: '+id]};
 const [weightKey,leaf]=selected;
 return {massKg:value(leaf),basis:'SOURCE_VALUE',catalogRowId:id,weightKey,source:row.source??row.provenance?.source??null,sourceRow:row.sourceRow??row.sourceRowNumber??row.provenance?.sourceRow??null,warnings:row.catalogIdentityConflict?['Catalog identity has conflicting source fields; documented later-pack row retained: '+id]:[]};
}
