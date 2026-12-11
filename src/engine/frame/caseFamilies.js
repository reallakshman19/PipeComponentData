// Explicit authoring recipes for the existing native case contract; no generated allowables or load factors.
export const caseFamilies=['OPERATING','SUSTAINED','EMPTY','FILLED','HYDROTEST','OCCASIONAL_PAIR'];
const present=v=>v!=null&&String(v).trim()!=='';
function numeric(v,label,{required=false,nonnegative=false}={}){
 if(!present(v)){if(required)throw Error(label+' must be entered.');return undefined;}
 const n=Number(v);if(!Number.isFinite(n)||nonnegative&&n<0)throw Error(label+' is invalid.');return n;
}
function vector(v,label){
 const a=Array.isArray(v)?v:String(v??'').trim().split(/[,\s]+/);
 if(a.length!==3||a.some(x=>!present(x)))throw Error(label+' needs three explicit total acceleration components in mm/s².');
 return a.map(x=>numeric(x,label,{required:true}));
}
export function appendCaseFamily(existing=[],values={}){
 const family=values.family,prefix=String(values.id??'').trim();
 if(!caseFamilies.includes(family)||!prefix)throw Error('Choose a family and enter a unique case ID / prefix.');
 const pressureMPa=numeric(values.pressureMPa,'Internal pressure MPa',{required:['EMPTY','FILLED','HYDROTEST'].includes(family),nonnegative:true});
 const density=numeric(values.fluidDensityOverrideKgM3,'Fluid density kg/m³',{required:['FILLED','HYDROTEST'].includes(family),nonnegative:true});
 const pressureAxialBasis=String(values.pressureAxialBasis??'').trim();
 if(pressureAxialBasis&&!['MEMBRANE','MEMBRANE_ONLY','ALREADY_IN_FRAME','AXIAL_INCLUDED_IN_FRAME','CLOSED_END_EXTENSION','OPEN_END','UNSPECIFIED'].includes(pressureAxialBasis))throw Error('Unknown axial pressure basis.');
 if(pressureMPa>0&&!pressureAxialBasis)throw Error('Select the actual axial pressure ownership or explicitly select UNSPECIFIED.');
 if(family==='EMPTY'&&density!=null&&density!==0)throw Error('Empty family cannot carry nonzero fluid density.');
 if(['FILLED','HYDROTEST'].includes(family)&&density<=0)throw Error('Filled/hydrotest density must be positive.');
 const settings={thermalEnabled:family==='OPERATING'||family==='FILLED',...(density!==undefined?{fluidDensityOverrideKgM3:density}:{}),...(family==='EMPTY'?{fluidDensityOverrideKgM3:0}:{})};
 const base={...(pressureMPa!==undefined?{pressureMPa}:{}),...(pressureAxialBasis?{pressureAxialBasis}:{}),settings};
 const category=family==='EMPTY'?'SUSTAINED':family==='FILLED'?'OPERATING':family==='OCCASIONAL_PAIR'?'OCCASIONAL':family;
 const additions=family==='OCCASIONAL_PAIR'?[['+',values.accelerationPlus],['-',values.accelerationMinus]].map(([suffix,v])=>({...base,id:prefix+suffix,category,settings:{...settings,accelerationMmS2:vector(v,'Total acceleration '+suffix)}})):[{...base,id:prefix,category}];
 const ids=new Set(existing.map(c=>c.id));if(additions.some(c=>ids.has(c.id)||c.id==='BASE'))throw Error('Case ID already exists or is reserved; existing cases retained.');
 return [...existing,...additions];
}


// These are arithmetic wrench combinations, not new physical equilibria or code stress categories.
export const combinationFamilies=['SINGLE','SUM','DIFFERENCE','WEIGHTED'];
export function appendNozzleCombination(definitions=[],caseIds=[],values={}){
 if(!Array.isArray(definitions))throw Error('Existing nozzle definitions must be an array.');
 const target=String(values.nozzleId??'').trim(),id=String(values.id??'').trim(),family=values.family;
 const matches=definitions.filter(d=>d?.id===target);
 if(matches.length!==1||!id||!combinationFamilies.includes(family))throw Error('Select one exact nozzle, a unique combination ID and combination family.');
 const a=String(values.from??'').trim(),b=String(values.to??'').trim(),ids=[...new Set(caseIds)];
 if(!ids.includes(a)||family!=='SINGLE'&&(!ids.includes(b)||a===b))throw Error('Select actual existing case IDs; two-case combinations need distinct endpoints.');
 const terms=family==='SINGLE'?[{caseId:a,factor:1}]:[{caseId:a,factor:family==='WEIGHTED'?numeric(values.factorA,'Factor A',{required:true}):1},{caseId:b,factor:family==='WEIGHTED'?numeric(values.factorB,'Factor B',{required:true}):family==='DIFFERENCE'?-1:1}];
 if(terms.every(t=>t.factor===0))throw Error('At least one arithmetic factor must be nonzero.');
 const old=matches[0],prior=old.combinations??ids.map(caseId=>({id:caseId,terms:[{caseId,factor:1}]}));
 if(!Array.isArray(prior)||prior.some(c=>c?.id===id))throw Error('Combination ID already exists or the existing list is invalid.');
 return definitions.map(d=>d!==old?d:{...d,combinations:[...prior,{id,terms}]});
}

export function appendSignedRange(existing=[],caseIds=[],values={}){
 const id=String(values.id??'').trim(),from=String(values.from??'').trim(),to=String(values.to??'').trim();
 if(!id||existing.some(r=>r.id===id)||!caseIds.includes(from)||!caseIds.includes(to)||from===to)throw Error('Enter a new range ID and distinct existing endpoint cases.');
 const allowableMPa=numeric(values.allowableMPa,'Range allowable MPa',{nonnegative:true});
 if(allowableMPa===0)throw Error('A supplied range allowable must be positive.');
 return [...existing,{id,from,to,displacementOnly:values.displacementOnly===true||values.displacementOnly==='true',...(allowableMPa!==undefined?{allowableMPa}:{})}];
}


// Retain dependent definitions for owner repair; do not silently remap a removed case.
export function caseReferenceWarnings(ids,ranges=[],nozzles=[]){
 const valid=new Set(ids),out=[];
 if(!Array.isArray(ranges)||!Array.isArray(nozzles))return ['Malformed range or nozzle definitions; review source inputs.'];
 for(const r of ranges.filter(Boolean))for(const key of ['from','to'])if(!valid.has(r[key]))out.push('Range '+r.id+' '+key+': case '+(r[key]||'(blank)')+' unavailable.');
 for(const d of nozzles.filter(Boolean)){if(d.combinations!=null&&!Array.isArray(d.combinations)){out.push('Nozzle '+d.id+': malformed combinations.');continue;}for(const c of (d.combinations??[]).filter(Boolean)){if(!Array.isArray(c.terms)){out.push('Nozzle '+d.id+' / '+c.id+': malformed terms.');continue;}for(const t of c.terms){const label='Nozzle '+d.id+' / '+c.id;if(!t||typeof t!=='object'||!Number.isFinite(t.factor)){out.push(label+': malformed arithmetic term; review factor and case.');continue;}if(t.factor!==0&&!valid.has(t.caseId))out.push(label+': case '+(t.caseId||'(blank)')+' unavailable.');}if(!c.terms.length||c.terms.every(t=>t?.factor===0))out.push('Nozzle '+d.id+' / '+c.id+': no nonzero arithmetic terms.');}}
 return [...new Set(out)];
}

// Only explicit authored combinations can be removed; implicit per-case results are not materialized or silently restored.
export function removeNozzleCombination(definitions,nozzleId,combinationId){
 if(!Array.isArray(definitions))throw Error('Existing nozzle definitions must be an array.');
 const matches=definitions.filter(d=>d?.id===nozzleId);
 if(matches.length!==1)throw Error('Select one exact nozzle definition.');
 const target=matches[0],list=target.combinations;
 if(!Array.isArray(list)||list.filter(c=>c?.id===combinationId).length!==1)throw Error('Select one exact authored combination.');
 return definitions.map(d=>d===target?{...d,combinations:list.filter(c=>c?.id!==combinationId)}:d);
}

export function editNozzleCombination(definitions,caseIds,values){
 if(values.operation!=='REPLACE')return appendNozzleCombination(definitions,caseIds,values);
 const target=String(values.nozzleId??'').trim(),id=String(values.id??'').trim();
 const removed=removeNozzleCombination(definitions,target,id),validated=appendNozzleCombination(removed,caseIds,values),next=validated.find(d=>d.id===target).combinations.at(-1);
 return definitions.map(d=>d.id===target?{...d,combinations:d.combinations.map(c=>c.id===id?{...c,terms:next.terms}:c)}:d);
}
