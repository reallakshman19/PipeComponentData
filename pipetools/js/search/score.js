import { rowMatchesFilters } from '../pipespecFilters.js';
export { rowMatchesFilters };
const weights={component:100,valveType:100,flangeType:90,fittingType:90,reducerType:90,oletType:90,supportKind:90,gasketType:90,subtype:90,endType:60,facing:50,classRating:70,nps:80,dn:80,schedule:40};
export function scoreRow(row, filters) {
  let score=0;
  for(const [key,value] of Object.entries(filters)) {
    if(value!=null&&value!==''&&rowMatchesFilters(row,{[key]:value}))score+=weights[key]??0;
  }
  return score+((row.dataStatus??row.status)==='READY'?10:0);
}
