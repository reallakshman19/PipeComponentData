// All-column view: exact canonical property paths supplement curated columns.
import {componentPropertyFacts} from './componentSpecFacts.js';
import {makePropertyFact,propertyLabel} from './engineeringProperty.js';
export const exactFieldPrefix='fact:';
export function exactColumnFact(row,field){
 if(!field.startsWith(exactFieldPrefix))return null;
 const path=field.slice(exactFieldPrefix.length);
 const fact=makePropertyFact(row,path);
 if(!fact?.available)return null;
 return fact.sourceColumn==='SocketDia'?{...fact,label:'Socket bore (source)'}:fact;
}
export function exactColumnLabel(field){
 const path=field.slice(exactFieldPrefix.length);
 return propertyLabel(path.split('.').at(-1))+' ['+path+']';
}
// Retain separate paths when different rows select different curated aliases.
export function completeTableFields(rows,base,resolve){
 const additional=new Set();
 for(const row of rows){
  const shown=new Set(base.map(field=>resolve(row,field)?.path).filter(Boolean));
  for(const f of componentPropertyFacts(row)){
   if(f.available&&!shown.has(f.path))additional.add(exactFieldPrefix+f.path);
  }
 }
 return [...base,...[...additional].sort()];
}
