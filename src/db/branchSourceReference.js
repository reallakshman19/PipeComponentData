import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const branchSourceNote="Original Wbol/Wbpi CSV rows and headers, including blank, zero and N/A cells. Numeric sample witnesses are candidate source rows only; no standard, dimensional role, unit, connection or fabrication geometry inferred from file names. Not normalized component records.";
export function branchSourcePaths(inventory){
 return inventory.entries.filter(e=>e.disposition==='UNREFERENCED_COMPONENT'&&/\/(?:Wbol|Wbpi)\//.test(e.path)).map(e=>e.path).sort();
}
export function parseBranchReference(source,text){
 const rows=text.replace(/^\uFEFF/,'').split(/\r?\n/).flatMap((line,i)=>line.trim()?[{sourceRowNumber:i+1,cells:splitCsvLine(line)}]:[]);
 const candidates=rows.filter(row=>row.sourceRowNumber>1&&/^\d+(?:[+/]\d+)*(?:\.\d+)?$/.test(row.cells[0]?.trim())&&row.cells.slice(2).some(c=>c.trim()!==''&&Number.isFinite(Number(c))&&Number(c)>0));
 const witnesses=[...new Set([candidates[0]?.sourceRowNumber,candidates[Math.floor(candidates.length/2)]?.sourceRowNumber,candidates.at(-1)?.sourceRowNumber].filter(Boolean))];
 return {id:source.split('/').slice(-2).join('/').replace(/\.csv$/i,''),family:'OLET',source,rows,witnesses,dataCandidateCount:candidates.length};
}
export function buildBranchSourceReference(inventory,read){
 return {schema:'branch-source-reference/v1',note:branchSourceNote,tables:branchSourcePaths(inventory).map(p=>parseBranchReference(p,read(p)))};
}
