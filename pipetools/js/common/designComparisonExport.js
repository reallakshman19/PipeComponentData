import {downloadCalculationFile} from '../network3d/calculationArchive.js';
import {csvChunks,resultBlob,jsonChunks} from '../network3d/resultSerialization.js';
const quote=v=>v==null?'':typeof v==='number'?Number.isFinite(v)?String(v):'':'"'+String(v).replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
const line=a=>a.map(quote).join(',');
export function* comparisonCsvRows(r){
 yield line(['Source revision','Candidate','Screen','Trade-off','Objective','Unit','Baseline','Candidate value','Signed delta','Governing line','Governing member','Governing case','Warnings']);
 for(const row of r.rows)for(const k of r.axes){const m=row.decision?.member;yield line([r.sourceRevision,row.id,row.status,row.tradeoff?.status,k,r.units[k],r.baseline.metrics[k],row.metrics[k],row.tradeoff?.delta?.[k],m?.lineId,m?.id??row.governingSegmentId,m?.caseId??(r.kind==='loop'?'THERMAL_SCREEN':null),[...(row.violations??[]),...(row.unknown??[]),...(row.warnings??[])].join('; ')]);}
}
export function comparisonRecord(result,{kind,sourceRevision,units={},plan}={}){return {schema:'piping-design-comparison/v1',kind,sourceRevision,units,plan,axes:result.tradeoffs?.axes??[result.objective],baseline:result.baseline,rows:result.rows,tradeoffs:result.tradeoffs,screeningOnly:true};}
export function bindComparisonExport(root,result,context){
 for(const el of root.querySelectorAll('[data-design-comparison-export]'))el.addEventListener('click',()=>{const status=root.querySelector('[data-design-comparison-status]');try{if(!result)throw Error('No completed comparison');const r=comparisonRecord(result,context),csv=el.dataset.designComparisonExport==='csv';downloadCalculationFile('piping-design-comparison.'+(csv?'csv':'json'),resultBlob(csv?csvChunks(comparisonCsvRows(r)):jsonChunks(r),csv?'text/csv;charset=utf-8':'application/json'));if(status)status.textContent='Download requested; all candidates included.';}catch(e){if(status)status.textContent=e.message;}});
}
