import { dimensionFacts, weightFacts } from './dimensionDisplay.js';
const ids=[['NPS','nps'],['DN','dn'],['Large NPS','largeNps'],['Small NPS','smallNps'],['Branch NPS','branchNps'],['Schedule','schedule'],['Large schedule','largeSchedule'],['Small schedule','smallSchedule'],['Class','classRating'],['Facing','facing'],['End type','endType'],['Subtype','subtype'],['Valve type','valveType'],['Reducer type','reducerType'],['Olet type','oletType'],['Schedule / rating','scheduleOrRating'],['Support kind','supportKind'],['Attachment','attachmentRule'],['Standard','standard']];
const known={smallEndOdMm:'Small OD',ringNo:'Ring no.',boltSizeUnc:'Bolt size UNC',momentOfInertiaSource:'Moment of inertia (source)',boltCount:'Bolt count'};
const read=(row,path)=>path.split('.').reduce((o,k)=>o?.[k],row);
const valueOf=v=>v&&typeof v==='object'&&'value' in v?v.value:v;
const unitOf=k=>/KgPerM$/i.test(k)?'kg/m':/Kg$/i.test(k)?'kg':/Mm$/i.test(k)?'mm':/Deg$/i.test(k)?'deg':'';
const labelOf=k=>known[k]||k.replace(/(?:KgPerM|Kg|Mm|Deg)$/i,'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/^./,x=>x.toUpperCase());
function provenanceOf(row,path){const raw=read(row,path);return {sourceColumn:raw?.sourceColumn||'',sourceRowNumber:raw && Object.hasOwn(raw,'sourceRowNumber')?raw.sourceRowNumber:row.sourceRowNumber??row.provenance?.sourceRow??null,sourceCell:raw?.sourceCell??null,sourceIssue:raw?.sourceIssue??null};}
function basisOf(row,path){const raw=read(row,path);return raw?.basis||raw?.valueBasis||row.valueBasis?.[path]||row.valueBasis?.[path.split('.').at(-1)]||'';}
export function componentIdentityFacts(row={}){
 return ids.flatMap(([label,path])=>{let v=valueOf(read(row,path));if(v==null||v==='')return [];if(/NPS/.test(label))v=String(v).replace(/^0\+/,'').replace('+',' ');return [{label,path,value:v,unit:''}];});
}
export function componentPropertyFacts(row={}){
 const mapped=[...dimensionFacts(row),...weightFacts(row)];
 const used=new Set(mapped.map(f=>f.path));
 const result=mapped.map(f=>({...f,label:f.path.endsWith('.faceToFaceMm')||f.path==='faceToFaceMm'?'F2F':f.label,basis:basisOf(row,f.path),...provenanceOf(row,f.path),unit:read(row,f.path)?.unit||f.unit}));
 function add(path,key,raw){
  if(used.has(path))return;const value=valueOf(raw);
  if(value!=null&&!['number','string','boolean'].includes(typeof value))return;
  if(result.some(f=>f.path.split('.').at(-1)===key&&f.value===value))return;
  used.add(path);result.push({path,label:labelOf(key),value:value??null,unit:raw?.unit||unitOf(key),basis:basisOf(row,path),...provenanceOf(row,path)});
 }
 for(const [key,raw] of Object.entries(row))if(unitOf(key)||Object.hasOwn(known,key))add(key,key,raw);
 for(const container of ['dimensions','weights','dimensionValues','bolting'])for(const [key,raw] of Object.entries(row[container]||{}))add(container+'.'+key,key,raw);
 return result;
}
