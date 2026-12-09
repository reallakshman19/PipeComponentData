// Public manufacturer product guidance, not an ASTM/ASME code table or certificate.
// Deliberate opt-in: no substitution of these identities for generic material names.
// Metric source values; exact conversion of source °C to °F and mean alpha to reference strain.
import {ENGINEERING_DATA_SCHEMA} from '../../src/engine/props/engineeringData.js';
const base='https://www.alleima.com/en/technical-center/material-datasheets/tube-and-pipe-seamless/';
const temp=c=>c*1.8+32;
const rows=[
 // slug, trade designation, grade(s), source revision, density, E at 20/100/200/300°C, mean alpha from 30°C to 100/200/300°C, proof/tensile minimum at 20°C, maximum applicable wall
 ['alleima-3r12','3R12','TP304/TP304L','2025-05-09',7900,[200,194,186,179],[16.5,17,17.5],210,515,10],
 ['alleima-3r60','3R60','TP316/TP316L','2025-09-30',8000,[200,194,186,179],[16.5,17,17.5],220,515,10],
 ['alleima-6r35','6R35','TP321/TP321H','2025-05-09',7900,[200,194,186,179],[17.5,17.5,18],null,null,null],
 ['alleima-8r40','8R40','TP347/TP347H','2025-05-09',7900,[200,194,186,179],[17,17.5,17.5],220,515,10],
 ['saf-31803','SAF 31803','S31803','2026-02-17',7800,[200,194,186,180],[13,13.5,14],450,620,20],
 ['saf-2205','SAF 2205','S31803/S32205','2026-02-11',7800,[200,194,186,180],[13,13.5,14],485,680,20],
 ['saf-2507','SAF 2507','S32750','2026-02-16',7800,[200,194,186,180],[13.5,14,14],550,800,20]
];
const source=(slug,trade,edition)=>({id:'alleima:'+slug,title:'Alleima '+trade+' — seamless tube and pipe',edition,reference:base+slug,accessBasis:'PUBLIC_SOURCE',scope:'Manufacturer product guidance; not a certified generic ASTM grade or code allowable'});
const point=(sourceId,unit,locator,points,extra={})=>({sourceId,unit,locator,points,...extra});
function density(sourceId,value){return {sourceId,unit:'kg/m3',locator:'Physical properties — nominal density; g/cm3 × 1000',nominalDensityKgM3:value,valueBasis:'NOMINAL_REFERENCE_MASS_DENSITY'};}
function material(slug,trade,grade,edition,condition,properties){
 return {id:'ALLEIMA|'+trade+'|SEAMLESS|'+condition+'|'+edition,specification:'Alleima '+trade+' product datasheet',specificationEdition:edition,grade,productForm:'SEAMLESS TUBE AND PIPE',condition,manufacturer:'Alleima',applicability:{memberTypes:['PIPE'],...(slug.startsWith('alleima-')||slug.startsWith('saf-')?{maxOdMm:260}:{})},properties};
}
export function legacyManufacturerMaterialRegistry(){
 const sources=[],materials=[];
 for(const [slug,trade,grade,edition,rho,elastic,alpha,yieldMin,utsMin,wall] of rows){
  const s=source(slug,trade,edition);sources.push(s);
  const properties={density:density(s.id,rho),elasticModulus:point(s.id,'MPa','Physical properties — elastic modulus, metric values at 20/100/200/300°C',elastic.map((v,i)=>[temp([20,100,200,300][i]),v*1000])),expansion:point(s.id,'strain','Physical properties — mean linear coefficient from 30°C; converted to total strain alpha×(T−30°C)',[[86,0],...alpha.map((v,i)=>[temp([100,200,300][i]),v*1e-6*([100,200,300][i]-30)])],{referenceTemperatureF:86,valueBasis:'MEAN_COEFFICIENT_CONVERTED_TO_STRAIN'})};
  if(yieldMin!==null)properties.yieldStrength=point(s.id,'MPa','Mechanical properties — minimum 0.2% proof strength at 20°C',[[68,yieldMin]],{wallRangeMm:[0,wall],valueBasis:'MANUFACTURER_MINIMUM'});
  if(utsMin!==null)properties.ultimateStrength=point(s.id,'MPa','Mechanical properties — lower tensile-strength bound at 20°C',[[68,utsMin]],{wallRangeMm:[0,wall],valueBasis:'MANUFACTURER_MINIMUM'});
  materials.push(material(slug,trade,grade,edition,'SOLUTION_ANNEALED',properties));
 }
 const s625=source('sanicro-625','Sanicro 625','2025-05-09');sources.push(s625);
 for(const [condition,y,u] of [['GRADE_1_ANNEALED',415,827],['GRADE_2_SOLUTION_ANNEALED',276,690]]){
  materials.push(material('sanicro-625','Sanicro 625','N06625',s625.edition,condition,{density:density(s625.id,8360),yieldStrength:point(s625.id,'MPa','Mechanical properties — 20°C minimum 0.2% proof strength by condition',[[68,y]],{valueBasis:'MANUFACTURER_MINIMUM'}),ultimateStrength:point(s625.id,'MPa','Mechanical properties — 20°C minimum tensile strength by condition',[[68,u]],{valueBasis:'MANUFACTURER_MINIMUM'})}));
 }
 const s41=source('sanicro-41','Sanicro 41','2025-05-09');sources.push(s41);
 materials.push(material('sanicro-41','Sanicro 41','N08825',s41.edition,'DATASHEET_SUPPLY_CONDITION',{density:density(s41.id,8100),expansion:point(s41.id,'strain','Physical properties — mean linear coefficient from 30°C, converted to total strain',[[86,0],[212,14.2e-6*70],[392,14.6e-6*170],[572,14.9e-6*270]],{referenceTemperatureF:86,valueBasis:'MEAN_COEFFICIENT_CONVERTED_TO_STRAIN'})}));
 return {schema:ENGINEERING_DATA_SCHEMA,revision:'alleima-seamless-reference-2026-12-09-r1',sources,materials};
}
// R2 is additive: saved R1 identities and values are never overwritten.
const extensions=[
 [[172,165],[18,18.5,18.5,19],[190,165,150,140,130,125,120,115,110,105,100]],
 [[172,165],[18,18,18.5,18.5],[200,180,165,150,140,135,130,125,120,120,115,110]],
 [[172,165],[18,18.5,18.5,19],[195,180,170,160,150,140,135,130,130,125,125,120]],
 [[172,165],[18,18.5,18.5,19,19.5,19.5,20],[195,175,165,155,147,139,133,129,126,124,118,null]],
 [[],[14.5],[415,360,335,310,295,280]],
 [[],[14.5],[415,360,335,310,295,280]],
 [[],[14.5],[530,480,445,420,405,395]]
];
export function manufacturerMaterialRegistry(){
 const registry=legacyManufacturerMaterialRegistry();
 registry.revision='alleima-seamless-reference-2026-12-09-r2';
 for(const [i,m] of registry.materials.entries()){
  m.id+='|R2';m.dataRevision='R2';const p=m.properties;
  if(i<7){
   const [elastic,alpha,proof]=extensions[i];
   p.elasticModulus.points.push(...elastic.map((v,j)=>[temp(400+100*j),v*1000]));
   p.elasticModulus.locator='Physical properties — metric elastic modulus table';
   p.expansion.points.push(...alpha.map((v,j)=>{const t=400+100*j;return [temp(t),v*1e-6*(t-30)];}));
   p.expansion.locator='Physical properties — metric mean expansion from 30°C, converted to strain';
   if(i===2){
    p.yieldStrength=point(p.density.sourceId,'MPa','Mechanical properties — 0.2% minimum proof strength',[[68,210]],{valueBasis:'MANUFACTURER_MINIMUM'});
    p.ultimateStrength=point(p.density.sourceId,'MPa','Mechanical properties — 20°C tensile lower bound',[[68,515]],{valueBasis:'MANUFACTURER_MINIMUM'});
   }
   p.yieldStrength.points.push(...proof.map((v,j)=>[temp(50+50*j),v]));
   p.yieldStrength.locator='Mechanical properties — metric ambient and elevated 0.2% proof strength minima';
   if(i>=4)m.serviceAdvisory={aboveF:temp(i===6?250:280),message:'Manufacturer cautions about prolonged exposure and impact-strength reduction; property availability is not service approval.'};
  }else if(i===7||i===8){
   Object.assign(m.applicability,{minOdMm:6,maxOdMm:42,wallRangeMm:[.89,5]});
  }else{
   p.expansion.points.push([temp(400),15.1e-6*370],[temp(500),15.3e-6*470]);
   // Hot/cold finished strengths differ; ambiguous condition stays unassigned.
  }
 }
 return registry;
}
// Requested generic candidate identities remain a coverage register, not selectable fake values.
export const materialExpansionCoverage=[
 ...['A106 B','A106 C','A53 B','API 5L B','API 5L X42','API 5L X52','A333 6','A335 P11','A335 P22','A335 P5','A335 P9','A335 P91'].map(grade=>({grade,status:'SOURCE_PENDING',reason:'Exact grade/form/condition/edition physical and strength data not reconciled'})),
 ...[['A312 TP304','3R12'],['A312 TP304L','3R12'],['A312 TP316','3R60'],['A312 TP316L','3R60'],['A312 TP321','6R35'],['A312 TP347','8R40'],['A790 S31803','SAF 31803'],['A790 S32205','SAF 2205'],['A790 S32750','SAF 2507'],['UNS N06625','Sanicro 625'],['UNS N08825','Sanicro 41']].map(([grade,product])=>({grade,product,status:'MANUFACTURER_REFERENCE_ONLY',reason:'Select exact manufacturer record deliberately; generic code identity not certified'})),
 {grade:'A790 S32760',status:'SOURCE_PENDING',reason:'No reconciled exact source in this wave'}
];
export function addManufacturerRegistry(existing){
 const incoming=manufacturerMaterialRegistry();if(!existing)return incoming;
 const sources=new Map(existing.sources.map(s=>[s.id,s])),materials=new Map(existing.materials.map(m=>[m.id,m]));
 for(const s of incoming.sources){if(sources.has(s.id)&&JSON.stringify(sources.get(s.id))!==JSON.stringify(s))throw Error('Existing source ID has different content: '+s.id);sources.set(s.id,s);}
 for(const m of incoming.materials){if(materials.has(m.id)&&JSON.stringify(materials.get(m.id))!==JSON.stringify(m))throw Error('Existing material ID has different content: '+m.id);materials.set(m.id,m);}
 return {...existing,revision:existing.revision.includes(incoming.revision)?existing.revision:existing.revision+' + '+incoming.revision,sources:[...sources.values()],materials:[...materials.values()]};
}
