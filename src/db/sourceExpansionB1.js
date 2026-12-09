// Source-backed additions. Keep the original CSV column and row location on every fact.
// The source tables do not always identify construction/end/facing or dimensional standard.
// Do not invent them; the catalog remains usable with explicit partial records.
const version='pipedata-db/2026.12.db-b1';
const schedules=['40','80','160','XXS'];
const root='docs/Pipedata/Database/';
export const DB_B1_SOURCES=Object.freeze({
  FITTING:['Fswa/Fswa1_Metric.csv','Fswa/Fswa2_Metric.csv'],
  LINE_BLANK:['1_150','2_300','4_600','5_900','6_1500','7_2500'].map(s=>'Blnu/Blnu3_'+s+'_Millimetres.csv'),
  OLET:['Wbol/EOL6000.csv','Wbol/LOL3000.csv','Wbol/LOL6000.csv']
});
export const sourcePaths=family=>DB_B1_SOURCES[family].map(p=>root+p);
function sourceRows(text,splitCsvLine) {
  const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/);
  const headers=splitCsvLine(lines[1]??'').map(c=>c.trim());
  return {headers,rows:lines.slice(2).map((line,i)=>({cells:splitCsvLine(line).map(c=>c.trim()),sourceRowNumber:i+3})).filter(r=>r.cells.some(Boolean))};
}
const validNps=s=>/^(?:\d+|\d+\+\d+\/\d+|\d+\/\d+)$/.test(s??'');
function positive(cell) {
  if(!/^\d+(?:\.\d+)?$/.test(cell??''))return null;
  const n=Number(cell);
  return Number.isFinite(n)&&n>0?n:null;
}
function fact(headers,cells,i,unit,issue) {
  const value=positive(cells[i]);
  const sourceIssue=issue??(value===null&&cells[i]&& !/^(?:N\/A|N\/N|SPA)$/i.test(cells[i])?'NON_POSITIVE_OR_INVALID_SOURCE_VALUE':null);
  return {value:issue?null:value,basis:issue||value===null?'UNAVAILABLE':'SOURCE_VALUE',sourceColumn:headers[i]||('column '+(i+1)),sourceCell:cells[i]??null,unit,...(sourceIssue?{sourceIssue}:{})};
}
function rowIdentity(family,subtype,source,sourceRowNumber,fields,dimensions,weights,notes=[]) {
  const status='PARTIAL'; // source does not establish all identity/engineering fields
  return {...fields,componentType:family,subtype,source,sourceRowNumber,datasetVersion:version,dataStatus:status,dimensions,weights,
    provenance:{source,sourceRowNumber,datasetVersion:version,dataStatus:status,notes},
    ...(notes.length?{diagnostics:notes.map(message=>({code:'SOURCE_RECONCILIATION',severity:'WARNING',message}))}:{})};
}
function swage(headers,rows,source) {
  if(headers.slice(0,7).join('|')!=='NPS1|DN1|NPS2|DN2|ODL|ODS|E to E')throw Error('Unexpected swage source layout '+source);
  return rows.flatMap(({cells:c,sourceRowNumber})=>{
    if(!validNps(c[0])||!validNps(c[2])||!positive(c[4])||!positive(c[5])||!positive(c[6]))return [];
    return schedules.map((schedule,i)=>{
      const dim=(j,issue)=>fact(headers,c,j,'mm',issue);
      const badWall=(j,od)=>positive(c[j])!=null&&positive(c[j])*2>=od?'WALL_NOT_LESS_THAN_RADIUS':null;
      const dimensions={largeEndOdMm:dim(4),smallEndOdMm:dim(5),overallLengthMm:dim(6),
        largeWallMm:dim(7+i,badWall(7+i,positive(c[4]))),smallWallMm:dim(11+i,badWall(11+i,positive(c[5]))),sourceOffsetMm:dim(19)};
      const weights={weightKg:fact(headers,c,15+i,'kg')};
      return rowIdentity('FITTING','SWAGE_NIPPLE',source,sourceRowNumber,{
        id:'FITTING|SWAGE_NIPPLE|NPS'+c[0]+'x'+c[2]+'|SCH'+schedule+'|METRIC',
        nps:c[0]+'x'+c[2],largeNps:c[0],smallNps:c[2],dn:positive(c[1]),smallDn:positive(c[3]),schedule,unitSystem:'METRIC'
      },dimensions,weights,['Source table does not specify end connection or concentric/eccentric construction; offset is retained as a source parameter.']);
    });
  });
}
function nipple(headers,rows,source) {
  if(headers[0]!=='NPS'||headers[2]!=='L Closed Nipple'||headers[6]!=='kg/m Sch40/Std')throw Error('Unexpected nipple layout '+source);
  return rows.flatMap(({cells:c,sourceRowNumber})=>validNps(c[0])?schedules.map((schedule,i)=>rowIdentity('FITTING','NIPPLE',source,sourceRowNumber,{
    id:'FITTING|NIPPLE|NPS'+c[0]+'|SCH'+schedule+'|METRIC',nps:c[0],dn:positive(c[1]),schedule,unitSystem:'METRIC'
  },{closedLengthMm:fact(headers,c,2,'mm'),shortLengthMm:fact(headers,c,3,'mm'),minLongLengthMm:fact(headers,c,4,'mm'),maxLongLengthMm:fact(headers,c,5,'mm')},
  {weightKgPerM:fact(headers,c,6+i,'kg/m')},['Mass per unit length only; no selected nipple length or total mass inferred.'])):[]);
}
function paddle(headers,rows,source) {
  if(headers[4]!=='THK'||headers[11]!=='Blank kg'||headers[12]!=='Spacer kg')throw Error('Unexpected paddle layout '+source);
  const classRating=/_(\d+)_Millimetres\.csv$/.exec(source)?.[1];
  if(!classRating)throw Error('No source pressure class '+source);
  return rows.flatMap(({cells:c,sourceRowNumber})=>validNps(c[0])?['PADDLE_BLANK','PADDLE_SPACER'].flatMap((subtype,i)=>{
    if(!positive(c[11+i])||!positive(c[4])||c[13+i]?.replaceAll(' ','_')!==subtype)return [];
    const dimensions={thicknessMm:fact(headers,c,4,'mm'),webWidthMm:fact(headers,c,5,'mm'),webThicknessMm:fact(headers,c,6,'mm'),sourceCenterSpacingMm:fact(headers,c,3,'mm'),sourceOpeningReferenceMm:fact(headers,c,2,'mm'),indicatorHoleDiaMm:fact(headers,c,9,'mm')};
    return [rowIdentity('LINE_BLANK',subtype,source,sourceRowNumber,{id:'LINE_BLANK|'+subtype+'|NPS'+c[0]+'|CL'+classRating,nps:c[0],dn:positive(c[1]),classRating,unitSystem:'METRIC'},
      dimensions,{weightKg:fact(headers,c,11+i,'kg')},['The shared source ID and CRS are reference dimensions, not a fabricated blank bore or plate OD; facing unspecified.'])];
  }):[]);
}
function branch(headers,rows,source) {
  if(headers.slice(0,8).join('|')!=='NB inche|NB mm|Height A|OD|Hole|D|E|Kg')throw Error('Unexpected branch layout '+source);
  const match=/(EOL|LOL)(3000|6000)\.csv$/.exec(source);
  if(!match)throw Error('Unknown branch table '+source);
  const subtype=match[1]==='EOL'?'ELBOLET':'LATROLET',rating=match[2];
  return rows.flatMap(({cells:c,sourceRowNumber})=>{
    if(!validNps(c[0])||!positive(c[2])||!positive(c[3]))return [];
    const badHole=positive(c[4])>positive(c[3])?'HOLE_EXCEEDS_OD':null;
    const dimensions={heightAMm:fact(headers,c,2,'mm'),odMm:fact(headers,c,3,'mm'),holeMm:fact(headers,c,4,'mm',badHole),socketBoreMm:fact(headers,c,5,'mm'),socketDepthMm:fact(headers,c,6,'mm')};
    return [rowIdentity('OLET',subtype,source,sourceRowNumber,{id:'OLET|'+subtype+'|NPS'+c[0]+'|'+rating,oletType:subtype,nps:c[0],dn:positive(c[1]),scheduleOrRating:rating,unitSystem:'METRIC'},
      dimensions,{weightKg:fact(headers,c,7,'kg')},badHole?['Raw hole cell exceeds OD; retained in sourceCell, engineering value unavailable pending reconciliation.']:['Source branch table does not explicitly establish governing dimensional standard or connection.'])];
  });
}
export function parseDbB1Source(source,text,splitCsvLine) {
  const {headers,rows}=sourceRows(text,splitCsvLine);
  if(source===root+'Fswa/Fswa1_Metric.csv')return swage(headers,rows,source);
  if(source===root+'Fswa/Fswa2_Metric.csv')return nipple(headers,rows,source);
  if(sourcePaths('LINE_BLANK').includes(source))return paddle(headers,rows,source);
  if(sourcePaths('OLET').includes(source))return branch(headers,rows,source);
  throw Error('Unmapped source '+source);
}
export function buildDbB1Pack(family,read,splitCsvLine) {
  const sources=sourcePaths(family);
  const rows=sources.flatMap(source=>parseDbB1Source(source,read(source),splitCsvLine));
  const ids=new Set();
  for(const row of rows){if(ids.has(row.id))throw Error('Duplicate source identity '+row.id);ids.add(row.id);}
  return {schema:'pipedata-normalized-'+family.toLowerCase().replace('_','-')+'/v1',metadata:{family,datasetVersion:version,generationMode:'SOURCE_BACKED_DB_B1',sourceFiles:sources,rowCount:rows.length},rows};
}
