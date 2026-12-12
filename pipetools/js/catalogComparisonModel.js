// Compare exact catalogue facts, retaining source units and applicability.
import {componentIdentityFacts,componentPropertyFacts} from './componentSpecFacts.js';
import {formatFact} from './dimensionDisplay.js';
import {displaySourceText,propertyTitle} from './engineeringProperty.js';
export const propertyGroups=['Identity','Connection geometry','Dimensions','Weights','Alternatives'];
export function factGroup(f){
 if(f.applicability==='ALTERNATIVE')return 'Alternatives';
 if(f.category==='identity')return 'Identity';
 if(f.category==='weight')return 'Weights';
 if(/(?:faceToFace|endToEnd|centerToEnd|flange|bolt|pitch|bore|wall|endOd|thread|socket|weld|facing)/i.test(f.path))return 'Connection geometry';
 return 'Dimensions';
}
export function comparisonFacts(row){
 const identity=componentIdentityFacts(row).map(f=>({...f,category:'identity',available:true,rawValue:f.value,applicability:'COMMON',source:row.source??row.provenance?.source,sourceRowNumber:row.sourceRowNumber??row.provenance?.sourceRowNumber}));
 return [...identity,...componentPropertyFacts(row)].map(f=>({...f,group:factGroup(f),display:f.available?f.category==='identity'?String(f.value):formatFact(f):'Unavailable',provenance:propertyTitle(f)}));
}
const keyOf=f=>JSON.stringify([f.path,f.unit??'',f.applicability==='ALTERNATIVE'?'alternative':'active']);
export function comparisonMatrix(rows){
 const maps=rows.map(r=>new Map(comparisonFacts(r).map(f=>[keyOf(f),f])));
 const keys=new Set(maps.flatMap(m=>[...m.keys()]));
 return [...keys].map(key=>{
  const cells=maps.map(m=>m.get(key)??null),first=cells.find(Boolean);
  const signatures=new Set(cells.map(c=>c?JSON.stringify([c.available,c.rawValue,c.unit,c.applicability]):'not-present'));
  return {key,path:first.path,label:first.label,group:first.group,unit:first.unit,cells,different:signatures.size>1};
 }).sort((a,b)=>propertyGroups.indexOf(a.group)-propertyGroups.indexOf(b.group)||a.label.localeCompare(b.label)||a.path.localeCompare(b.path));
}
const csvCell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
// Formula-like text is escaped for spreadsheet use; numeric facts remain numeric.
const safe=v=>typeof v==='string'&&/^[\s]*[=+@-]/.test(v)?"'"+v:v;
export const exportHeader=['Record ID','Group','Property path','Property','Value','Unit','Availability','Applicability','Basis','Source file','Source row','Source column','Source cell'];
export function exportRecordLines(row){
 return comparisonFacts(row).map(f=>[row.id,f.group,f.path,f.label,f.available?f.rawValue:'',f.unit,f.available?'AVAILABLE':'UNAVAILABLE',f.applicability,f.basis,displaySourceText(f.source),f.sourceRowNumber,f.sourceColumn,f.sourceCell].map(v=>csvCell(safe(v))).join(','));
}
export async function catalogCsv(rows,onProgress=()=>{}){
 const chunks=[exportHeader.map(csvCell).join(',')];
 for(let i=0;i<rows.length;i++){
  chunks.push(...exportRecordLines(rows[i]));
  if((i+1)%100===0){onProgress(i+1,rows.length);await new Promise(resolve=>setTimeout(resolve,0));}
 }
 onProgress(rows.length,rows.length);
 return chunks.join('\r\n')+'\r\n';
}
