// A source-fact sheet is NOT a drawing. No pressure-boundary or port geometry is inferred.
import {makePropertyFact} from '../engineeringProperty.js';
import {formatFact} from '../dimensionDisplay.js';
import {svgEscape} from './dimensionDrafting.js';
const fields=[['A outlet','dimensions.outletDimensionAMm'],['B inlet','dimensions.inletDimensionBMm'],['C (source)','dimensions.sourceDimensionCMm'],['Clearance','dimensions.sourceClearanceMm'],['Mass','weights.weightKg']];
export function psvSheetFacts(row){
 if(row?.componentType!=='VALVE'||row?.valveType!=='PRESSURE_SAFETY')return [];
 return fields.map(([label,path])=>({label,path,fact:makePropertyFact(row,path)}));
}
export function renderPsvSourceSheet(row){
 const facts=psvSheetFacts(row);
 if(!facts.length)return null;
 const e=svgEscape;
 const rows=facts.map(({label,path,fact},i)=>{
  const y=91+i*31;
  const value=fact?.available&&fact.basis==='SOURCE_VALUE'?formatFact(fact):'Unavailable';
  return `<g data-source-sheet-fact="${e(path)}"><title>${e(fact?.source??row.source)} · CSV row ${e(fact?.sourceRowNumber??row.sourceRowNumber)} · ${e(fact?.sourceColumn)}</title><text x="24" y="${y}" fill="#334155">${e(label)}</text><text x="386" y="${y}" text-anchor="end" fill="#172535" font-weight="600">${e(value)}</text><path d="M24 ${y+9} H386" stroke="#cbd5e1" stroke-width=".7"/></g>`;
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 274" role="img" aria-label="PSV source dimensions, geometry unavailable" data-psv-source-sheet="true"><g font-family="Arial, sans-serif" font-size="15"><text x="24" y="24" font-weight="600" fill="#172535">Source dimensions — geometry unavailable</text><text x="24" y="43" font-size="12" fill="#475569">Source labels retained; no physical endpoints inferred</text><text x="24" y="61" font-size="12" fill="#334155">Inlet ${e(row.inletNps)} · class ${e(row.inletClassRating)} / outlet ${e(row.outletNps)} · class ${e(row.outletClassRating)}</text>${rows}<text x="24" y="261" font-size="11" fill="#475569">PSV.csv · source row ${e(row.sourceRowNumber)} · not a fabrication drawing</text></g></svg>`;
}

export function renderSupportSourceSheet(row){
 if(String(row?.componentType??row?.componentFamily)!=='SUPPORT')return null;
 const entries=Object.entries(row.dimensionValues??{});
 const height=Math.max(252,104+entries.length*43);
 const e=svgEscape;
 const facts=entries.map(([key],i)=>{
  const f=makePropertyFact(row,'dimensionValues.'+key),y=76+i*43;
  return `<g ${f.available?'data-source-sheet-fact':'data-source-sheet-unavailable'}="${e(f.path)}"><text x="22" y="${y}" fill="#334155">${e(f.label)}</text><text x="388" y="${y}" text-anchor="end" font-weight="600" fill="#172535">${e(f.available?formatFact(f):'Unavailable')}</text><text x="22" y="${y+15}" font-size="11" fill="#925416">${e(f.basis||'Source basis unspecified')}</text></g>`;
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 ${height}" role="img" aria-label="Support project data, geometry unavailable" data-support-source-sheet="true"><g font-family="Arial, sans-serif" font-size="15"><text x="22" y="24" font-weight="600" fill="#172535">Project support data — no source drawing</text><text x="22" y="43" font-size="12" fill="#925416">Not manufacturer or standards-based dimensions</text>${facts}<text x="22" y="${height-15}" font-size="11" fill="#475569">${e(row.provenance?.source??row.source??'Source unspecified')}</text></g></svg>`;
}
