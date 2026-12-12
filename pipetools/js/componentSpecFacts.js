import { dimensionFacts, weightFacts } from './dimensionDisplay.js';
import { makePropertyFact, readPropertyPath, unwrapProperty, propertyUnit } from './engineeringProperty.js';
const ids=[['Source designation','sourceDesignation'],['Pressure','pressureRating'],['NPS','nps'],['Inlet NPS','inletNps'],['Outlet NPS','outletNps'],['Inlet class','inletClassRating'],['Outlet class','outletClassRating'],['DN','dn'],['Large NPS','largeNps'],['Small NPS','smallNps'],['Branch NPS','branchNps'],['Schedule','schedule'],['Large schedule','largeSchedule'],['Small schedule','smallSchedule'],['Class','classRating'],['Facing','facing'],['End type','endType'],['Subtype','subtype'],['Valve type','valveType'],['Reducer type','reducerType'],['Olet type','oletType'],['Schedule / rating','scheduleOrRating'],['Support kind','supportKind'],['Attachment','attachmentRule'],['Standard','standard']];
const read=readPropertyPath;
const valueOf=unwrapProperty;
const known=new Set(['ringNo','boltSizeUnc','boltDiaUnc','momentOfInertiaSource','boltCount']);
export function componentIdentityFacts(row={}){
 return ids.flatMap(([label,path])=>{if(path==='valveType'&&String(row.componentType??row.component??'').toUpperCase()!=='VALVE')return [];let v=valueOf(read(row,path));if(v==null||v==='')return [];if(/NPS/.test(label))v=String(v).replace(/^0\+/,'').replace('+',' ');return [{label:path==='nps'&&row.sourceSeries?(row.sourceSeries==='API6B'?'API nominal size':'Source NB'):label,path,value:v,unit:''}];});
}
export function componentPropertyFacts(row={}) {
 const mapped=[...dimensionFacts(row),...weightFacts(row)];
 const used=new Set(mapped.map(f=>f.path));
 const result=[...mapped];
 function add(path,key,raw) {
  if(used.has(path))return;
  const fact=makePropertyFact(row,path);
  if(!fact)return;
  // Only collapse a genuinely identical repeated leaf; distinct engineering
  // paths (e.g. flange OD vs pipe OD) always remain separate.
  if(result.some(f=>f.path.split('.').at(-1)===key&&f.rawValue===fact.rawValue&&f.unit===fact.unit&&f.sourceColumn===fact.sourceColumn&&f.basis===fact.basis&&f.source===fact.source&&f.sourceRowNumber===fact.sourceRowNumber&&f.sourceCell===fact.sourceCell))return;
  used.add(path);result.push(fact);
 }
 for(const [key,raw] of Object.entries(row))if(propertyUnit(key,raw)||known.has(key))add(key,key,raw);
 for(const container of ['dimensions','weights','dimensionValues','bolting'])for(const [key,raw] of Object.entries(row[container]||{}))add(container+'.'+key,key,raw);
 return result;
}
