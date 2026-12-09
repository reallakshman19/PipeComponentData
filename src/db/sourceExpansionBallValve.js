import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const BALL_SOURCE_VERSION='pipedata-db/2026.12.db-b2b-ball';
const root='docs/Pipedata/Database/Vlfl/';
export const ballSources=Object.freeze(['150','300','600','900','1500','2500'].map(r=>root+'VLV3'+r+'.csv'));
export const legacyBallSource=row=>row.valveType==='BALL'&&/^docs\/Pipedata\/Database\/Vlfl\/VLV2(?:150|300|600|900|1500|2500)\.csv$/i.test(row.source??'');
const positive=s=>/^\d+(?:\.\d+)?$/.test(s??'')&&Number.isFinite(Number(s))&&Number(s)>0?Number(s):null;
const validNps=s=>/^(?:\d+|\d+\+\d+\/\d+)$/.test(s??'');
const headerTail=['Lever Length','Hand Wheel Spindle Height','Hand Wheel Diameter','Hand Wheel Spindle Length','Hand Wheel Spindle Offset','weight RF/RTJ','weight BW','RF-F/F Short Pattern','RTJ-F/F Sort Pattern','BW-F/F Short Pattern','RTJ Addition','RTJ Gap','Long Pattern','Short Pattern','Section - Full Bore Valve'];
function fact(h,c,i,unit){
 const value=positive(c[i]);
 return {value,unit,basis:value==null?'UNAVAILABLE':'SOURCE_VALUE',sourceColumn:h[i],sourceColumnNumber:i+1,sourceCell:c[i]??null,...(value==null&&c[i]!=null&&c[i]!==''?{sourceIssue:'NON_POSITIVE_OR_UNAVAILABLE_SOURCE_CELL'}:{})};
}
export function parseBallSource(source,text){
 if(!ballSources.includes(source))throw Error('Unmapped ball valve source '+source);
 const cls=source.slice(root.length+4,-4),lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/);
 const h=splitCsvLine(lines[1]).map(x=>x.trim());
 if(h.slice(0,5).join('|')!=='NPS|DN|RF-F/F|RTJ-F/F|BW-F/F'||!['Height','Lever Height'].includes(h[5])||h.slice(6).join('|')!==headerTail.join('|'))throw Error('Unexpected ball source schema '+source);
 return lines.slice(2).flatMap((line,i)=>{
  const c=splitCsvLine(line).map(x=>x.trim());if(!c.some(Boolean))return [];
  if(!validNps(c[0])||positive(c[1])==null){if(c.slice(2,18).some(x=>positive(x)!=null))throw Error('Invalid ball source size '+source+':'+(i+3));return [];}
  const sourceRowNumber=i+3;
  const dimensions={faceToFaceRfMm:fact(h,c,2,'mm'),faceToFaceRtjMm:fact(h,c,3,'mm'),buttWeldLengthMm:fact(h,c,4,'mm'),[h[5]==='Height'?'heightMm':'leverHeightMm']:fact(h,c,5,'mm'),leverLengthMm:fact(h,c,6,'mm'),handwheelSpindleHeightMm:fact(h,c,7,'mm'),handwheelDiaMm:fact(h,c,8,'mm'),handwheelSpindleLengthMm:fact(h,c,9,'mm'),handwheelSpindleOffsetMm:fact(h,c,10,'mm'),shortPatternRfMm:fact(h,c,13,'mm'),shortPatternRtjMm:fact(h,c,14,'mm'),shortPatternBwMm:fact(h,c,15,'mm'),rtjAddLengthMm:fact(h,c,16,'mm'),gapMm:fact(h,c,17,'mm')};
  const weights={rfRtjKg:fact(h,c,11,'kg'),buttWeldKg:fact(h,c,12,'kg')};
  const notes=['VLV3 identity reconciled with explicit Ball Valve header in VLV3400.csv and Vlfl3 native manifest. Long and short pattern columns remain separate; source mass is connection-specific, not certified for either pattern. No standard, bore size or actuator selection inferred.'];
  return [['FLANGED','RF',2,13],['FLANGED','RTJ',3,14],['BUTTWELD','NA',4,15]].flatMap(([endType,facing,base,short])=>{
   if(positive(c[base])==null&&positive(c[short])==null)return [];
   const id=['VALVE','BALL',endType,'NPS'+c[0],'CL'+cls,facing].join('|');
   return [{id,componentType:'VALVE',valveType:'BALL',endType,classRating:cls,facing,nps:c[0],dn:positive(c[1]),source,sourceRowNumber,datasetVersion:BALL_SOURCE_VERSION,dataStatus:'PARTIAL',dimensions,weights,provenance:{source,sourceRowNumber,datasetVersion:BALL_SOURCE_VERSION,dataStatus:'PARTIAL',notes},diagnostics:notes.map(message=>({code:'SOURCE_RECONCILIATION',severity:'WARNING',message}))}];
  });
 });
}
export function buildBallPack(read){
 const rows=ballSources.flatMap(p=>parseBallSource(p,read(p)));
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Duplicate ball identity');
 return {schema:'pipedata-normalized-valves/v1',metadata:{family:'VALVE',datasetVersion:BALL_SOURCE_VERSION,generationMode:'SOURCE_BACKED_DB_B2B_BALL',sourceFiles:[...ballSources],rowCount:rows.length,sampledRowCount:rows.length,sourceTableRows:new Set(rows.map(r=>r.source+'#'+r.sourceRowNumber)).size},rows};
}
