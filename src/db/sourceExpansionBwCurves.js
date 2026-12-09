import {splitCsvLine} from '../sourceParsers/csvCells.js';

export const BW_CURVE_VERSION='pipedata-db/2026.12.db-b2a-curves';
const root='docs/Pipedata/Database/Ftbw/';
const schedules=['10','100','10S','120','140','160','20','30','40','40S','5S','60','80','80S','STD','XS','XXS'];
export const BW_CURVE_GROUPS=Object.freeze({
 ELBOW_90_SR:{prefix:'90ShortRadiusElbow',headers:['NB','NB','OD','','Ctr to End','wt'],pack:'fittings-bw-elbow-sr-expanded.json'},
 RETURN_180_LR:{prefix:'Return',headers:['NB','NB','OD','flat to back','Ctr to End','total','wt'],pack:'fittings-bw-return-lr-expanded.json'},
 RETURN_180_SR:{prefix:'ShortRadiusReturn',headers:['NB','NB','OD','flat to back','Ctr to End','total','wt'],pack:'fittings-bw-return-sr-expanded.json'}
});
export const curveSourcePaths=type=>schedules.map(s=>root+BW_CURVE_GROUPS[type].prefix+s+'.csv');
const positive=s=>/^\d+(?:\.\d+)?$/.test(s??'')&&Number.isFinite(Number(s))&&Number(s)>0?Number(s):null;
const validNps=s=>/^(?:\d+|\d+\+\d+\/\d+)$/.test(s??'');
function fact(h,c,i,unit){
 const value=positive(c[i]);
 const raw=c[i]??null;
 return {value,unit,basis:value==null?'UNAVAILABLE':'SOURCE_VALUE',sourceColumn:h[i],sourceColumnNumber:i+1,sourceCell:raw,
  ...(value==null&&raw&&!/^(?:N\/A|N\/N|X|SPA)$/i.test(raw)?{sourceIssue:'NON_POSITIVE_OR_INVALID_SOURCE_VALUE'}:{})};
}
export function parseCurveSource(type,source,text){
 const spec=BW_CURVE_GROUPS[type];
 if(!spec||!curveSourcePaths(type).includes(source))throw Error('Unmapped curve source '+source);
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/),h=splitCsvLine(lines[1]??'').map(c=>c.trim());
 if(h.map(s=>s.toLowerCase()).join('|')!==spec.headers.map(s=>s.toLowerCase()).join('|'))throw Error('Unexpected source layout '+source+' '+h.join('|'));
 const schedule=source.slice(root.length+spec.prefix.length,-4),isReturn=type!=='ELBOW_90_SR';
 return lines.slice(2).flatMap((line,i)=>{
  const c=splitCsvLine(line).map(s=>s.trim());
  if(!c.some(Boolean))return [];
  if(!validNps(c[0])||positive(c[1])==null)throw Error('Unrecognized source size '+source+':'+(i+3));
  if(![2,4,...(isReturn?[3,5,6]:[5])].some(j=>positive(c[j])!=null))return [];
  const sourceRowNumber=i+3,dimensions={odMm:fact(h,c,2,'mm'),centerToEndMm:fact(h,c,4,'mm')};
  if(isReturn){dimensions.flatToBackMm=fact(h,c,3,'mm');dimensions.sourceTotalMm=fact(h,c,5,'mm');}
  const weights={weightKg:fact(h,c,isReturn?6:5,'kg')};
  const notes=['Source dimensions and mass retained as listed; no wall thickness, governing standard or geometric radius inferred.'];
  if(isReturn)notes.push('Source total dimension is retained under its original role, not reinterpreted as developed length.');
  else notes.push('Unlabeled source column is not assigned an engineering meaning.');
  if(isReturn&&dimensions.centerToEndMm.value!=null&&dimensions.sourceTotalMm.value!=null&&Math.abs(dimensions.sourceTotalMm.value-2*dimensions.centerToEndMm.value)>1)notes.push('Source total differs from twice center-to-end by more than 1 mm; verify dimensional convention.');
  if(isReturn&&dimensions.flatToBackMm.value!=null&&dimensions.centerToEndMm.value!=null&&dimensions.flatToBackMm.value<=dimensions.centerToEndMm.value)notes.push('Source flat-to-back does not exceed center-to-end; verify physical dimensions.');
  const dataStatus='PARTIAL';
  return [{id:'FITTING|'+type+'|NPS'+c[0]+'|SCH'+schedule+'|METRIC',componentType:'FITTING',subtype:type,endType:'BUTTWELD',nps:c[0],dn:positive(c[1]),schedule,unitSystem:'METRIC',source,sourceRowNumber,datasetVersion:BW_CURVE_VERSION,dataStatus,dimensions,weights,provenance:{source,sourceRowNumber,datasetVersion:BW_CURVE_VERSION,dataStatus,...(!isReturn?{unlabeledSourceCell:{columnNumber:4,raw:c[3]??null}}:{}),notes},diagnostics:notes.map(message=>({code:'SOURCE_RECONCILIATION',severity:'WARNING',message}))}];
 });
}
export function buildCurvePack(type,read){
 const sources=curveSourcePaths(type),rows=sources.flatMap(p=>parseCurveSource(type,p,read(p)));
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate curve identity '+type);
 return {schema:'pipedata-normalized-fitting/v1',metadata:{family:'FITTING',datasetVersion:BW_CURVE_VERSION,generationMode:'SOURCE_BACKED_DB_B2A_CURVES',sourceFiles:sources,rowCount:rows.length},rows};
}
