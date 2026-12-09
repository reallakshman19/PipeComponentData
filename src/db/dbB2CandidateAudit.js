import {splitCsvLine} from '../sourceParsers/csvCells.js';
// Each candidate is examined as stored, without treating a positive cell as
// proof of physical identity. Header, availability and raw row witnesses remain auditable.
const numeric=s=>/^[-+]?\d+(?:\.\d+)?$/.test(s??'')&&Number.isFinite(Number(s));
function disposition(path,headers,positiveRows){
 const f=path.split('/').at(-1),folder=path.split('/').at(-2);
 if(/^Ftsc\d+_Threaded_/.test(f)||/^VLV3(?:150|300|600|900|1500|2500)\.csv$/.test(f)||f==='PSV.csv')return ['PROMOTED_RUNTIME','Explicit named component/port schema and source-backed normalized records.'];
 if(f==='FswaPipeTable.csv')return ['AUXILIARY_SIZE_REFERENCE','NPS/DN map, not an independent fitting.'];
 if(/^VLV[1-6]400\.csv$/.test(f)&&positiveRows===0)return ['NO_NUMERIC_COMPONENT_DATA','Class 400 source contains no positive engineering facts; VLV1/2 headings also disagree with sibling code identity.'];
 if(f==='Vlfl9.csv')return ['REFERENCE_CLASS_UNSPECIFIED','Control valve header is explicit but no pressure class is established; do not borrow Class 150 by filename or matching size.'];
 if(/Screw Thread Details/i.test(headers.join(' ')))return ['THREAD_DIMENSION_REFERENCE','Thread reference dimensions, not a separate pressure-rated component.'];
 if(/Socket Details/i.test(headers.join(' ')))return ['SOCKET_DIMENSION_REFERENCE','Socket reference geometry, not independent fitting identity.'];
 if(/ - Copy\.csv$/.test(f))return ['DUPLICATE_CANDIDATE','Copy-named source; exact equivalence must be checked before promotion.'];
 if(folder==='Vlsc'||folder==='Vlsw')return ['SMALL_BORE_VALVE_IDENTITY_REVIEW','Connection family and source class code are evident; construction subtype/port geometry not established by generic labels.'];
 if(/Red_Cplg/i.test(f)||/^FTSW8(?:30|60)\.csv$/.test(f))return ['REDUCING_COUPLING_MATRIX_REVIEW','Pair ownership and repeated embedded header groups require separate source-specific extraction.'];
 if(/Socketwelded_90_Deg_Elbow_2000/.test(f))return ['EXPLICIT_VARIANT_UNIT_ROLE_REVIEW','Filename labels SW Class 2000; A/H/G/B/L2 source field roles differ from existing rated elbow packs and governing rating not established.'];
 return ['CODED_FORGED_GEOMETRY_REVIEW','Source code/header cannot independently establish complete component identity and field roles; retain original numeric cells, no invented mapping.'];
}
export function auditDbB2Source(path,text){
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/),headers=splitCsvLine(lines[1]??'').map(s=>s.trim());
 const offset=path.endsWith('/PSV.csv')?4:2,counts=headers.map((header,i)=>({column:i+1,header,numeric:0,positive:0,zero:0,negative:0,nonNumeric:0,blank:0}));
 let rows=0,positiveRows=0;const examples=[];
 for(let i=2;i<lines.length;i++){
  const c=splitCsvLine(lines[i]).map(s=>s.trim());if(!c.some(Boolean))continue;rows++;
  if(c.slice(offset).some(s=>numeric(s)&&Number(s)>0)){positiveRows++;if(examples.length<3)examples.push({sourceRowNumber:i+1,cells:c});}
  for(let j=0;j<headers.length;j++){const s=c[j]??'',k=counts[j];if(!s)k.blank++;else if(numeric(s)){k.numeric++;if(Number(s)>0)k.positive++;else if(Number(s)<0)k.negative++;else k.zero++;}else k.nonNumeric++;}
 }
 const [status,reason]=disposition(path,headers,positiveRows);
 return {path,status,reason,headers,rows,positiveRows,columns:counts,examples};
}
