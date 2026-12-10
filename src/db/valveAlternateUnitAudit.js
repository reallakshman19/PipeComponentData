// Read-only comparison of original alternate-unit valve tables to their same-type/class metric counterparts.
// Diagnostic only: no inferred units, source overwrite or new catalog combinations.
import {splitCsvLine} from '../sourceParsers/csvCells.js';
const numeric=s=>/^\d+(?:\.\d+)?$/.test(s??'')&&Number(s)>0?Number(s):null;
const blank=s=>!String(s??'').trim()||/^(?:N\/?A|[-–—]|0(?:\.0+)?)$/i.test(String(s).trim());
const norm=s=>String(s??'').trim().toLowerCase().replace(/\s+/g,' ');
const nps=s=>/^(?:\d+(?:\+\d+\/\d+)?|\d+\/\d+)$/.test(s??'');
function parse(text){
 const lines=String(text).replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>splitCsvLine(l).map(s=>s.trim()));
 const first=lines.findIndex((r,i)=>i>=2&&nps(r[0])&&numeric(r[1])!=null);
 if(first<0)return {headers:[],rows:[],headerRows:0};
 const headers=lines[first-1].map(norm);
 const rows=lines.slice(first).flatMap((cells,i)=>nps(cells[0])&&numeric(cells[1])!=null?[{cells,line:first+i+1,key:cells[0]+'|'+cells[1]}]:[]);
 return {headers,rows,headerRows:first};
}
function usableHeader(h){return !!h&&!/^(?:n\/?a|\d+|[-–—])$/i.test(h)&&!/note|view looking|section plan|in header/i.test(h);}
function headerAlignment(m,a){
 const positions=new Map();
 a.forEach((h,i)=>{if(i>=2&&usableHeader(h)){const arr=positions.get(h)||[];arr.push(i);positions.set(h,arr);}});
 return m.flatMap((h,i)=>{
  if(i<2||!usableHeader(h)||m.filter(v=>v===h).length!==1)return [];
  const hits=positions.get(h)||[];
  return hits.length===1?[{m:i,a:hits[0],header:h}]:[];
 });
}
function ratioEvidence(values){
 const comparable=values.length;
 const within=(a,b,t)=>Math.abs(a-b)<=t;
 return {comparable,metricEqualsAlternate:values.filter(([m,a])=>within(m,a,Math.max(.001,Math.abs(m)*.0001))).length,
  consistentWithInchToMm:values.filter(([m,a])=>within(m,a*25.4,Math.max(1.6,Math.abs(m)*.015))).length};
}
export function auditAlternateValveTables(inventory,read){
 const files=inventory.entries.filter(x=>x.disposition==='UNREFERENCED_ALTERNATE_UNIT'&&/\/Vlfl\//.test(x.path));
 const byName=new Map(inventory.entries.map(e=>[e.path.toLowerCase(),e.path]));
 const entries=files.map(({path})=>{
  const metricKey=path.replace(/_Imperial_/i,'').toLowerCase();
  const metricPath=byName.get(metricKey)??null;
  const alt=parse(read(path));
  if(!metricPath)return {path,metricPath,status:'NO_METRIC_COUNTERPART',alternateRows:alt.rows.length,candidates:[],alternateOnly:alt.rows.map(r=>r.key)};
  const metric=parse(read(metricPath)),alignment=headerAlignment(metric.headers,alt.headers);
  const map=new Map(metric.rows.map(r=>[r.key,r]));
  const duplicateKeys=metric.rows.length-map.size;
  const duplicateAlternate=alt.rows.length-new Set(alt.rows.map(r=>r.key)).size;
  const matched=alt.rows.filter(r=>map.has(r.key)),candidates=[],columns=[];
  for(const col of alignment){
   const values=[];
   for(const a of matched){
    const m=map.get(a.key),mv=numeric(m.cells[col.m]),av=numeric(a.cells[col.a]);
    if(mv!=null&&av!=null)values.push([mv,av]);
    if(av!=null&&blank(m.cells[col.m]))candidates.push({key:a.key,metricLine:m.line,alternateLine:a.line,header:col.header,metricColumn:col.m+1,alternateColumn:col.a+1,metricCell:m.cells[col.m]??null,alternateCell:a.cells[col.a],disposition:'REVIEW_UNIT_AND_APPLICABILITY'});
   }
   columns.push({...col,...ratioEvidence(values)});
  }
  return {path,metricPath,status:duplicateKeys||duplicateAlternate?'AMBIGUOUS_IDENTITY':'COMPARED',alternateRows:alt.rows.length,metricRows:metric.rows.length,matchedRows:matched.length,duplicateKeys,duplicateAlternate,
   unmatchedMetric:metric.rows.filter(r=>!alt.rows.some(a=>a.key===r.key)).map(r=>r.key),alternateOnly:alt.rows.filter(r=>!map.has(r.key)).map(r=>r.key),
   unmatchedMetricHeaders:metric.headers.filter((h,i)=>i>=2&&usableHeader(h)&&!alignment.some(c=>c.m===i)),
   unmatchedAlternateHeaders:alt.headers.filter((h,i)=>i>=2&&usableHeader(h)&&!alignment.some(c=>c.a===i)),columns,candidates};
 });
 return {schema:'pipespec-alternate-valve-source-audit/v1',policy:'Original cells only; numeric comparison is evidence, not proof of units or applicability. No automatic imports.',summary:{files:entries.length,compared:entries.filter(e=>e.status==='COMPARED').length,alternateRows:entries.reduce((n,e)=>n+e.alternateRows,0),matchedRows:entries.reduce((n,e)=>n+(e.matchedRows??0),0),comparedCells:entries.reduce((n,e)=>n+(e.columns??[]).reduce((s,c)=>s+c.comparable,0),0),candidateCells:entries.reduce((n,e)=>n+e.candidates.length,0),alternateOnlyRows:entries.reduce((n,e)=>n+e.alternateOnly.length,0),promoted:0},entries};
}
