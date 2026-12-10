import {downloadCalculationFile} from '../network3d/calculationArchive.js';
import {csvChunks,resultBlob,jsonChunks} from '../network3d/resultSerialization.js';
const quote=v=>v==null?'':typeof v==='number'?Number.isFinite(v)?String(v):'':'"'+String(v).replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
const line=a=>a.map(quote).join(',');
export function governingReference(row,key){const d=row.decision??{};if(key==='stress'){const m=d.member;return {line:m?.lineId,id:m?.id??row.governingSegmentId,caseId:m?.caseId};}if(key==='force'||key==='anchor'){const s=d.support;return {line:s?.lineId,id:s?.id??s?.groupId,caseId:s?.caseId};}if(key==='clearance'){const c=d.clearance;return {line:c?[c.a,c.b].join(' / '):null,id:c?.criticalSegments?.join(' / '),caseId:c?.caseId};}if(key==='movement'){const m=d.movement;return {id:m?.groupId,caseId:m?.caseId};}return {};}
export function* comparisonCsvRows(r){
 yield line(['Source revision','Candidate','Screen','Trade-off','Objective','Unit','Baseline','Candidate value','Signed delta','Governing line or pair','Governing member or support','Governing case','Coordinated profile','Warnings']);
 for(const row of r.rows)for(const k of r.axes){const m=governingReference(row,k);yield line([r.sourceRevision,row.id,row.status,row.tradeoff?.status,k,r.units[k],r.baseline.metrics[k],row.metrics[k],row.tradeoff?.delta?.[k],m.line,m.id,m.caseId,row.patch?.coordinatedProfile,[...(row.violations??[]),...(row.unknown??[]),...(row.warnings??[])].join('; ')]);}
}
export function comparisonRecord(result,{kind,sourceRevision,units={},plan}={}){return {schema:'piping-design-comparison/v1',kind,sourceRevision,units,plan,axes:result.tradeoffs?.axes??[result.objective],baseline:result.baseline,rows:result.rows,tradeoffs:result.tradeoffs,refinement:result.refinement,search:result.search,plannedCount:result.plannedCount,screeningOnly:true};}
export function bindComparisonExport(root,result,context){
 for(const el of root.querySelectorAll('[data-design-comparison-export]'))el.addEventListener('click',()=>{const status=root.querySelector('[data-design-comparison-status]');try{if(!result)throw Error('No completed comparison');const r=comparisonRecord(result,context),csv=el.dataset.designComparisonExport==='csv';downloadCalculationFile('piping-design-comparison.'+(csv?'csv':'json'),resultBlob(csv?csvChunks(comparisonCsvRows(r)):jsonChunks(r),csv?'text/csv;charset=utf-8':'application/json'));if(status)status.textContent='Download requested; all candidates included.';}catch(e){if(status)status.textContent=e.message;}});
}
