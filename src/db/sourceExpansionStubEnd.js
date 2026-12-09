import {splitCsvLine} from '../sourceParsers/csvCells.js';

export const STUB_END_VERSION='pipedata-db/2026.12.db-b2a-stub';
export const STUB_END_SOURCES=Object.freeze(['5S','10S','40S'].map(s=>'docs/Pipedata/Database/Ftbw/StubEnd'+s+'.csv'));
const positive=s=>/^\d+(?:\.\d+)?$/.test(s??'')&&Number(s)>0?Number(s):null;
const npsValid=s=>/^(?:\d+|\d+\+\d+\/\d+)$/.test(s??'');
function fact(headers,cells,i,unit,issue){
 const value=positive(cells[i]);
 return {value:issue?null:value,unit,basis:!issue&&value!=null?'SOURCE_VALUE':'UNAVAILABLE',sourceColumn:headers[i],sourceColumnNumber:i+1,sourceCell:cells[i]??null,...(issue?{sourceIssue:issue}:{})};
}
export function parseStubEndSource(source,text){
 if(!STUB_END_SOURCES.includes(source))throw Error('Unmapped stub-end source '+source);
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/);
 const h=splitCsvLine(lines[1]??'').map(c=>c.trim());
 if(h.length!==15||h[0]!=='nb'||h[1]!=='nb'||!['od','do'].includes(h[2])||h.slice(3,12).join('|')!=='X|Stub len sht|Stub len lg|OD|od min|od max|radius|wt short|wt long'||h[13]!=='Short Pattern'||h[14]!=='Long Pattern (Standard)')throw Error('Unexpected stub-end source layout '+source);
 const schedule=/StubEnd(5S|10S|40S)\.csv$/.exec(source)[1];
 return lines.slice(2).flatMap((line,i)=>{
  const c=splitCsvLine(line).map(s=>s.trim());
  if(!c.some(Boolean))return [];
  if(!npsValid(c[0])||positive(c[1])==null)throw Error('Unrecognized stub-end size row '+source+':'+(i+3));
  const sourceRowNumber=i+3;
  return ['SHORT','LONG'].flatMap((pattern,j)=>{
   const length=4+j,weight=10+j;
   if(positive(c[length])==null&&positive(c[weight])==null)return [];
   const subtype='STUB_END_'+pattern;
   const od=positive(c[2]),min=positive(c[7]),max=positive(c[8]),lap=positive(c[6]);
   const badRange=min!=null&&max!=null&&min>max?'MIN_OD_EXCEEDS_MAX_OD':null;
   const badOd=od!=null&&((min!=null&&od<min)||(max!=null&&od>max))?'OD_OUTSIDE_SOURCE_RANGE':null;
   const badLap=lap!=null&&od!=null&&lap<=od?'LAP_OD_NOT_GREATER_THAN_END_OD':null;
   const notes=['Source short/long length and corresponding weight retained separately; no wall thickness, governing standard or facing inferred.'];
   const dimensions={odMm:fact(h,c,2,'mm',badOd),overallLengthMm:fact(h,c,length,'mm'),lapOdMm:fact(h,c,6,'mm',badLap),minEndOdMm:fact(h,c,7,'mm',badRange),maxEndOdMm:fact(h,c,8,'mm',badRange),lapRadiusMm:fact(h,c,9,'mm')};
   const weights={weightKg:fact(h,c,weight,'kg')};
   return [{id:'FITTING|'+subtype+'|NPS'+c[0]+'|SCH'+schedule+'|METRIC',componentType:'FITTING',subtype,endType:'BUTTWELD',nps:c[0],dn:positive(c[1]),schedule,unitSystem:'METRIC',source,sourceRowNumber,datasetVersion:STUB_END_VERSION,dataStatus:'PARTIAL',dimensions,weights,provenance:{source,sourceRowNumber,datasetVersion:STUB_END_VERSION,dataStatus:'PARTIAL',notes},diagnostics:notes.map(message=>({code:'SOURCE_RECONCILIATION',severity:'WARNING',message}))}];
  });
 });
}
export function buildStubEndPack(read){
 const rows=STUB_END_SOURCES.flatMap(p=>parseStubEndSource(p,read(p)));
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate stub-end identity');
 return {schema:'pipedata-normalized-fitting/v1',metadata:{family:'FITTING',datasetVersion:STUB_END_VERSION,generationMode:'SOURCE_BACKED_DB_B2A_STUB',sourceFiles:[...STUB_END_SOURCES],rowCount:rows.length},rows};
}
