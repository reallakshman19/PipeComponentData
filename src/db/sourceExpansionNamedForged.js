import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const B2_NAMED_VERSION='pipedata-db/2026.12.db-b2b-named';
const root='docs/Pipedata/Database/Ftsc/';
const groups={
 9:['SQUARE_HEAD_PLUG','Square_Head_Plug',['Thread Length','Head Width','Head Length'],['threadLengthMm','headWidthMm','headLengthMm']],
 10:['HEX_HEAD_PLUG','Hex_Head_Plug',['Thread Length','Across Flats','Head Depth'],['threadLengthMm','acrossFlatsMm','headDepthMm']],
 11:['ROUND_HEAD_PLUG','Round_Head_Plug',['Thread Length','Diam','OA Length'],['threadLengthMm','headDiaMm','overallLengthMm']],
 12:['HEX_HEAD_BUSHING','Hex_Head_Bushing',['Thread Length','Across Flats','Head Depth'],['threadLengthMm','acrossFlatsMm','headDepthMm']],
 13:['FLUSH_BUSHING','Flush_Bushing',['Thread Length','Thread Length','Thread Length'],['sourceThreadLength1Mm','sourceThreadLength2Mm','sourceThreadLength3Mm']]
};
export const namedForgedSources=Object.freeze(Object.entries(groups).flatMap(([code,g])=>['3000','6000'].map(r=>root+'Ftsc'+code+'_Threaded_'+g[1]+'_'+r+'_Millimetres.csv')));
const positive=s=>/^\d+(?:\.\d+)?$/.test(s??'')&&Number.isFinite(Number(s))&&Number(s)>0?Number(s):null;
const size=s=>/^(?:\d+|\d+\+\d+\/\d+)$/.test(s??'');
function fact(h,c,i,unit){
 const value=positive(c[i]);
 return {value,unit,basis:value==null?'UNAVAILABLE':'SOURCE_VALUE',sourceColumn:h[i],sourceColumnNumber:i+1,sourceCell:c[i]??null,
 ...(value==null&&c[i]!=null&&c[i]!==''?{sourceIssue:'NON_POSITIVE_OR_UNAVAILABLE_SOURCE_CELL'}:{})};
}
export function parseNamedForged(source,text){
 if(!namedForgedSources.includes(source))throw Error('Unmapped named forged source '+source);
 const m=/Ftsc(\d+)_Threaded_.+_(3000|6000)_Millimetres\.csv$/.exec(source),g=groups[m[1]],schedule=m[2],subtype=g[0];
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/),h=splitCsvLine(lines[1]).map(x=>x.trim());
 if(h.join('|')!==['NB','DN',...g[2],'Kg'].join('|'))throw Error('Unexpected source headers '+source);
 return lines.slice(2).flatMap((line,i)=>{
  const c=splitCsvLine(line).map(x=>x.trim());if(!c.some(Boolean))return [];
  if(!size(c[0])||positive(c[1])==null)throw Error('Invalid size '+source+' row '+(i+3));
  if(!c.slice(2).some(x=>positive(x)!=null))return [];
  const sourceRowNumber=i+3,dimensions=Object.fromEntries(g[3].map((key,j)=>[key,fact(h,c,j+2,'mm')])),weights={weightKg:fact(h,c,5,'kg')};
  const notes=['Connection, subtype and class taken from explicit metric source filename; no governing standard inferred.'];
  if(subtype.includes('BUSHING'))notes.push('Source lists only one NPS; mating/reducing size is not specified. Do not treat as a complete reducing-pair catalog.');
  if(subtype==='FLUSH_BUSHING')notes.push('Three identically titled Thread Length columns retained by ordinal; internal/external roles are not inferred.');
  if(Object.values({...dimensions,...weights}).some(f=>f.value==null))notes.push('Nonpositive or unavailable source cell retained as unavailable, never a zero physical mass.');
  return [{id:'FITTING|'+subtype+'|THREADED|NPS'+c[0]+'|CL'+schedule+'|METRIC',componentType:'FITTING',subtype,endType:'THREADED',nps:c[0],dn:positive(c[1]),schedule,unitSystem:'METRIC',source,sourceRowNumber,datasetVersion:B2_NAMED_VERSION,dataStatus:'PARTIAL',dimensions,weights,provenance:{source,sourceRowNumber,datasetVersion:B2_NAMED_VERSION,dataStatus:'PARTIAL',notes},diagnostics:notes.map(message=>({code:'SOURCE_RECONCILIATION',severity:'WARNING',message}))}];
 });
}
export function buildNamedForgedPack(read){
 const rows=namedForgedSources.flatMap(p=>parseNamedForged(p,read(p)));
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate named forged identity');
 return {schema:'pipedata-normalized-fitting/v1',metadata:{family:'FITTING',datasetVersion:B2_NAMED_VERSION,generationMode:'SOURCE_BACKED_DB_B2B_NAMED',sourceFiles:[...namedForgedSources],rowCount:rows.length},rows};
}
