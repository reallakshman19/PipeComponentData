import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const api6bNote="Original API 6B-labelled CSV pressure series. Headers and row numbering are preserved exactly. Inch-based bolt length headings may not establish numeric units; no dimensional conversion, construction selection, or physical geometry is inferred.";
export const api6bSources=[1,2,3].map(n=>'docs/Pipedata/Database/Fl6b/FL6B'+n+'.csv');
export function parseApi6bReference(source,text){
 const rows=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/).map(splitCsvLine);
 const match=rows[1]?.[0]?.match(/API6b\s+(\d+)psi/i);
 if(!match||rows.some(r=>r.length!==43))throw Error('Unexpected API 6B source '+source);
 return {id:'API6B_'+match[1],family:'FLANGE',source,sourceDesignation:match[1]+' psi',sourceColumnNumberRow:rows[0],header:rows[1],rawHeader:true,rows:rows.slice(2).map((cells,j)=>({sourceRowNumber:j+3,cells}))};
}
export function buildApi6bReferences(read){return {schema:'api6b-source-reference/v1',note:api6bNote,tables:api6bSources.map(p=>parseApi6bReference(p,read(p)))};}
