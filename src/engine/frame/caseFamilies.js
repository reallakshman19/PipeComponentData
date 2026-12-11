// Explicit authoring recipes for the existing native case contract; no generated allowables or load factors.
export const caseFamilies=['OPERATING','SUSTAINED','EMPTY','FILLED','HYDROTEST','OCCASIONAL_PAIR'];
const present=v=>v!=null&&String(v).trim()!=='';
function numeric(v,label,{required=false,nonnegative=false}={}){
 if(!present(v)){if(required)throw Error(label+' must be entered.');return undefined;}
 const n=Number(v);if(!Number.isFinite(n)||nonnegative&&n<0)throw Error(label+' is invalid.');return n;
}
function vector(v,label){
 const a=Array.isArray(v)?v:String(v??'').trim().split(/[,\\s]+/);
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
