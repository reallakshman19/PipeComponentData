import {splitCsvLine} from '../sourceParsers/csvCells.js';
import {buildBs10References} from './bs10SourceReference.js';
import {buildApi6bReferences} from './api6bSourceReference.js';
const VERSION="pipedata-db/2026.12.r05f-specialty-flanges";
const compactSources=["docs/Pipedata/Database/Flco/FlcFlg300.csv","docs/Pipedata/Database/Flco/FlcFlg600.csv","docs/Pipedata/Database/Flco/FlcFlg900.csv","docs/Pipedata/Database/Flco/FlcFlg1500.csv","docs/Pipedata/Database/Flco/FlcFlg2500.csv"];
function positive(cell){const s=String(cell??"").trim();return /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)&&Number.isFinite(Number(s))&&Number(s)>0?Number(s):null}
function validSize(v){return /^(?:\d+(?:\.\d+)?|\d+\+\d+\/\d+|\d+\/\d+)$/.test(String(v??"").trim())}
function numericFact(h,c,i,unit,issue){const value=positive(c[i]);return {value,unit,basis:value==null?"UNAVAILABLE":"SOURCE_VALUE",sourceColumn:h[i]??"",sourceColumnNumber:i+1,sourceCell:c[i]??null,...(issue?{sourceIssue:issue}:{})}}
function textFact(h,c,i,issue){const raw=c[i]??null,value=raw!=null&&String(raw).trim()&&!/^(?:N\/A|N\/N|SPA|-|0)$/i.test(String(raw).trim())?String(raw).trim():null;return {value,unit:"",basis:value==null?"UNAVAILABLE":"SOURCE_VALUE",sourceColumn:h[i]??"",sourceColumnNumber:i+1,sourceCell:raw,...(issue?{sourceIssue:issue}:{})}}
function rowBase(table,record,series,subtype,designation,notes,fields={}){
 const c=record.cells,source=table.source,sourceRowNumber=record.sourceRowNumber,dataStatus="PARTIAL";
 return {id:["FLANGE",series,designation,subtype,"NB"+c[0].trim(),"ROW"+sourceRowNumber].join("|"),componentType:"FLANGE",subtype,sourceSeries:series,sourceDesignation:designation,nps:c[0].trim(),...fields,source,sourceRowNumber,datasetVersion:VERSION,dataStatus,provenance:{source,sourceRowNumber,datasetVersion:VERSION,dataStatus,notes},diagnostics:notes.map(message=>({code:"SOURCE_RECONCILIATION",severity:"WARNING",message}))};
}
function parseCompact(source,text){
 const rows=text.replace(/^\uFEFF/,"").split(/\r?\n/).map(splitCsvLine),h=rows[2],group=rows[1];
 if(h?.length!==18||h[3]!=="Weight (kg)2"||h[4]!=="Weight (kg)2"||h[12]!=="No."||h[16]!=="Size (mm)")throw Error("Unexpected compact source "+source);
 const code=/FlcFlg(\d+)\.csv$/.exec(source)?.[1],m=/^(\d+)\s+ANSI$/i.exec(group[0]?.trim()??"");
 if(!code||m&&m[1]!==code)throw Error("Compact designation disagreement "+source);
 return {source,header:h,group,designation:"COMPACT_"+code,classRating:m?.[1]??null,rows:rows.slice(3).flatMap((cells,i)=>cells.length===18&&validSize(cells[0])?[{sourceRowNumber:i+4,cells}]:[])};
}
export function buildSpecialtyFlangePack(bs,api,compact){
 const rows=[];
 for(const t of bs.tables)for(const rec of t.rows){
  const c=rec.cells,h=t.header;if(!validSize(c[0]))continue;
  const m1=positive(c[11]),m2=positive(c[19]),count=positive(c[8]);if(m1==null&&m2==null&&!(Number.isInteger(count)&&count>0))continue;
  const notes=["BS 10 source table designation retained; material, flange construction and dimensional units are not established by these headers. Source dimensions are not mapped to mm. Duplicate mass columns are kept separate."];
  const dims={sourceNominalColumn2:textFact(h,c,1,"SOURCE_SIZE_ROLE_UNSPECIFIED"),sourceOd:numericFact(h,c,2,"","UNIT_UNSPECIFIED"),sourceThicknessCI:numericFact(h,c,3,"","UNIT_UNSPECIFIED"),sourceThicknessCo:numericFact(h,c,4,"","UNIT_UNSPECIFIED"),sourceThicknessSt:numericFact(h,c,5,"","UNIT_UNSPECIFIED"),sourcePcd:numericFact(h,c,7,"","UNIT_UNSPECIFIED"),sourceBoltHoleDia:numericFact(h,c,14,"","UNIT_UNSPECIFIED"),sourceBoltSize:textFact(h,c,9,"SOURCE_UNIT_UNSPECIFIED")};
  if(Number.isInteger(count))dims.boltCount=numericFact(h,c,8,"bolts");
  const weights={sourceWeightColumn12Kg:numericFact(h,c,11,"kg"),sourceWeightColumn20Kg:numericFact(h,c,19,"kg")};
  if(m1!=null&&m1===m2)weights.weightKg=numericFact(h,c,11,"kg");
  else if(m1!=null&&m2!=null)notes.push("Two source mass columns disagree; no primary component mass is assigned.");
  rows.push({...rowBase(t,rec,"BS10","BS10_TABLE",t.sourceDesignation,notes,{standard:t.sourceDesignation}),dimensions:dims,weights});
 }
 for(const t of api.tables)for(const rec of t.rows){
  const c=rec.cells,h=t.header;if(!validSize(c[0]))continue;
  for(const [subtype,col] of [["API6B_WN",37],["API6B_THREADED",38],["API6B_BLIND",39]]){
   if(positive(c[col])==null)continue;
   const notes=["API 6B nominal flange size and pressure series are source identities, not ASME class ratings. Variant is taken from its explicit mass header. Unspecified dimension units and ring alternatives remain source-labelled; no fabrication dimensions inferred."];
   const dims={sourceNominalColumn2:textFact(h,c,1,"SOURCE_SIZE_ROLE_UNSPECIFIED"),sourceOd:numericFact(h,c,3,"","UNIT_UNSPECIFIED"),sourcePcd:numericFact(h,c,10,"","UNIT_UNSPECIFIED"),sourceBoltHoleDia:numericFact(h,c,13,"","UNIT_UNSPECIFIED"),sourceTotalThickness:numericFact(h,c,7,"","UNIT_UNSPECIFIED"),sourceRingAlternatives:textFact(h,c,16),boltLengthMm:numericFact(h,c,33,"mm")};
   if(Number.isInteger(positive(c[11])))dims.boltCount=numericFact(h,c,11,"bolts");
   if(subtype==="API6B_WN")dims.sourceWnHubLength=numericFact(h,c,20,"","UNIT_UNSPECIFIED");
   if(subtype==="API6B_THREADED"){dims.sourceThreadedPipeHubLength=numericFact(h,c,17,"","UNIT_UNSPECIFIED");dims.sourceThreadedCasingHubLength=numericFact(h,c,18,"","UNIT_UNSPECIFIED");dims.sourceTubingHubLength=numericFact(h,c,19,"","UNIT_UNSPECIFIED");}
   rows.push({...rowBase(t,rec,"API6B",subtype,t.sourceDesignation,notes,{standard:"API 6B",pressureRating:t.sourceDesignation,nominalSizeKind:"API_FLANGE_NOMINAL_BORE"}),dimensions:dims,weights:{weightKg:numericFact(h,c,col,"kg")}});
  }
 }
 for(const t of compact)for(const rec of t.rows){
  const c=rec.cells,h=t.header;if(!positive(c[3])&&!positive(c[4]))continue;
  const notes=["Compact flange source designation and size code retained. Two mass columns remain separate unless the selected construction is explicit; no governing standard or unclear dimensional role is inferred."];
  if(!t.classRating)notes.push("ANSI class is not explicit in the source header; filename series is retained without an assigned class.");
  const dims={sourceNominalColumn2:textFact(h,c,1,"SOURCE_SIZE_ROLE_UNSPECIFIED"),sourceSizeCode:textFact(h,c,2),sourceDimensionA:numericFact(h,c,5,"","UNIT_UNSPECIFIED"),sourceDimensionC:numericFact(h,c,6,"","UNIT_UNSPECIFIED"),sourceDimensionD:numericFact(h,c,7,t.group[7]==="Dimensions (mm)"?"mm":"","DIMENSION_ENDPOINTS_UNRESOLVED"),sourcePcd:numericFact(h,c,15,"","UNIT_UNSPECIFIED"),boltSizeMetric:numericFact(h,c,16,"mm")};
  if(Number.isInteger(positive(c[12])))dims.boltCount=numericFact(h,c,12,"bolts");
  const weights={sourceWeightColumn4Kg:numericFact(h,c,3,"kg"),sourceWeightColumn5Kg:numericFact(h,c,4,"kg")};
  rows.push({...rowBase(t,rec,"COMPACT","COMPACT_SOURCE",t.designation,notes,t.classRating?{classRating:t.classRating}:{}),dimensions:dims,weights});
 }
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error("Duplicate specialty flange source identity");
 return {schema:"pipedata-normalized-flange/v1",metadata:{family:"FLANGE",datasetVersion:VERSION,generationMode:"SOURCE_BACKED_R05F_SPECIALTY",sourceFiles:[...bs.tables,...api.tables,...compact].map(t=>t.source),rowCount:rows.length},rows};
}
export function buildSpecialtyFlanges(read){return buildSpecialtyFlangePack(buildBs10References(read),buildApi6bReferences(read),compactSources.map(p=>parseCompact(p,read(p))));}
