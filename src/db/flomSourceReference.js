// Explicit source-only rows, never merged with generic flange catalog identity.
import {splitCsvLine} from '../sourceParsers/csvCells.js';
export const flomDesignations=[150,300,400,600,900,1500,2500];
export function parseFlomReference(source,designation,text){
 const lines=text.trimEnd().split(/\r?\n/),header=splitCsvLine(lines[1]);
 if(header.length!==5||header[2].trim().toLowerCase()!=='od'||header[3].trim().toLowerCase()!=='len rf'||header[4].trim().toLowerCase()!=='len rtj')throw Error('Unrecognized FLOM reference '+source);
 const rows=lines.slice(2).flatMap((line,i)=>{
  const cells=splitCsvLine(line);
  if(cells.length!==5||!cells[0].trim()||!cells.slice(2).some(c=>Number(c)>0))return [];
  return [{sourceRowNumber:i+3,cells}];
 });
 return {id:'FLOM_FLG'+designation,family:'FLANGE',source,sourceDesignation:String(designation),header,rows};
}
