import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const bs10Note="Original BS 10 table designations and all 23 CSV columns preserved, including material-dependent thickness, duplicate weight/bolt-length headings, zero, blank and N/A. No dimensional conversion, material selection or pressure class inferred; conflicting source values remain distinct.";
export const bs10Sources=['A','D','E','F','H','J','K','R','S','T'].map(n=>'docs/Pipedata/Database/Flbs/Fla'+n+'.csv');
export function parseBs10Reference(source,text){
 const rows=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/).map(splitCsvLine);
 const m=rows[1]?.[0]?.match(/BS\s*10\s+Table\s+([A-Z])/i);
 if(!m||rows.some(r=>r.length!==23))throw Error('Unexpected BS 10 source '+source);
 return {id:'BS10_'+m[1],family:'FLANGE',source,sourceDesignation:'BS 10 Table '+m[1],sourceColumnNumberRow:rows[0],header:rows[1],rawHeader:true,rows:rows.slice(2).map((cells,j)=>({sourceRowNumber:j+3,cells}))};
}
export function buildBs10References(read){return {schema:'bs10-source-reference/v1',note:bs10Note,tables:bs10Sources.map(p=>parseBs10Reference(p,read(p)))};}
// Source positions, not header text alone, distinguish duplicate or alternative columns.
export function bs10ColumnEvidence(table){
 return table.header.map((label,i)=>({column:i+1,label,unit:/\bkg\b/i.test(label)?'kg':null,role:[3,4,5].includes(i)?'material-specific thickness':label.toLowerCase()==='wt kg'?'source mass, alternative unresolved':i===13||i===21?'source bolt length, alternative unresolved':null,duplicateColumns:table.header.flatMap((v,j)=>j!==i&&v.trim().toLowerCase()===label.trim().toLowerCase()?[j+1]:[])}));
}
