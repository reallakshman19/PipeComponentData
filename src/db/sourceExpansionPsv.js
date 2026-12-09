import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const PSV_SOURCE='docs/Pipedata/Database/Vlfl/PSV.csv';
export const PSV_VERSION='pipedata-db/2026.12.db-b2b-psv';
const nps=s=>/^(?:\d+|\d+\+\d+\/\d+)$/.test(s??'');
const rating=s=>/^(\d+)#$/.exec(s??'')?.[1]??null;
const positive=s=>/^\d+(?:\.\d+)?$/.test(s??'')&&Number(s)>0?Number(s):null;
export function buildPsvPack(text){
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/),h=splitCsvLine(lines[1]).map(s=>s.trim());
 if(h.join('|')!=='Inlet Size|Inlet Class|Outlet Size|Outlet Class|A outlet|B inlet|C|Wt|clear')throw Error('Unexpected PSV source layout');
 const rows=lines.slice(2).flatMap((line,i)=>{
  const c=splitCsvLine(line).map(s=>s.trim());if(!c.some(Boolean))return [];
  const [inletNps,ic,outletNps,oc]=c,inletClassRating=rating(ic),outletClassRating=rating(oc);
  if(!c.slice(4).some(x=>positive(x)!=null))return [];
  if(!nps(inletNps)||!nps(outletNps)||!inletClassRating||!outletClassRating)throw Error('PSV size/class identity missing at row '+(i+3));
  const sourceRowNumber=i+3,source=PSV_SOURCE;
  const fact=(j,unit)=>({value:positive(c[j]),unit,basis:positive(c[j])==null?'UNAVAILABLE':'SOURCE_VALUE',sourceColumn:h[j],sourceColumnNumber:j+1,sourceCell:c[j]??null});
  const notes=['NPS pair is inlet x outlet, not large x small. Class facet is inlet class; outlet class is separately retained. A outlet, B inlet, C and clear retain source labels. Connection, facing, bore and standard are not inferred.'];
  return [{id:['VALVE','PRESSURE_SAFETY','INLET'+inletNps,'CL'+inletClassRating,'OUTLET'+outletNps,'CL'+outletClassRating].join('|'),componentType:'VALVE',valveType:'PRESSURE_SAFETY',nps:inletNps+'x'+outletNps,inletNps,outletNps,inletClassRating,outletClassRating,classRating:inletClassRating,source,sourceRowNumber,datasetVersion:PSV_VERSION,dataStatus:'PARTIAL',dimensions:{outletDimensionAMm:fact(4,'mm'),inletDimensionBMm:fact(5,'mm'),sourceDimensionCMm:fact(6,'mm'),sourceClearanceMm:fact(8,'mm')},weights:{weightKg:fact(7,'kg')},provenance:{source,sourceRowNumber,datasetVersion:PSV_VERSION,dataStatus:'PARTIAL',notes},diagnostics:notes.map(message=>({code:'SOURCE_RECONCILIATION',severity:'WARNING',message}))}];
 });
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate PSV port identity');
 return {schema:'pipedata-normalized-valves/v1',metadata:{family:'VALVE',datasetVersion:PSV_VERSION,generationMode:'SOURCE_BACKED_DB_B2B_PSV',sourceFiles:[PSV_SOURCE],rowCount:rows.length},rows};
}
