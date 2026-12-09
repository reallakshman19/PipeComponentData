// One projection of the actual rack solution for the legacy and Network views.
import {rackScheduleRows,rackScheduleCsv} from '../../../src/engine/frame/staticResults.js';
import {supportExtremaCsv} from '../../../src/engine/frame/supportExtrema.js';
import {formatKnownValue} from '../../../src/engine/frame/resultMeaning.js';
import {downloadCalculationFile} from '../network3d/calculationArchive.js';
const esc=v=>String(v??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'Unavailable',vec=v=>Array.isArray(v)?v.map(num).join(' / '):'Unavailable';
const table=(h,rows)=>'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr>'+h.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function rackResultProjection(result){
 const r=result?.results??{},rows=rackScheduleRows({...r,status:result?.status});
 return {status:result?.status??'UNDEFINED',methodId:result?.methodId??null,rows,extrema:r.signedSupportExtrema??[],meaning:r.resultMeaning??null,envelope:r.envelope??null,clearances:(r.clearancePairs??[]).map(p=>({...p,caseId:'BASE'})),caseClearances:Object.values(r.caseSet?.cases??{}).flatMap(c=>(c.clearancePairs??[]).map(p=>({...p,caseId:c.id,status:c.status}))),governingClearance:r.caseSet?.clearanceEnvelope??[],cases:Object.values(r.caseSet?.cases??{}).flatMap(c=>Object.entries(c.lineSummary??{}).map(([lineId,l])=>({caseId:c.id,lineId,...l}))),warnings:result?.warnings??[]};
}
export function rackExportData(result,kind){
 const p=rackResultProjection(result);
 if(kind==='schedule')return {filename:'rack-support-loads.csv',content:rackScheduleCsv(p.rows),type:'text/csv;charset=utf-8'};
 if(kind==='extrema')return {filename:'rack-support-extrema.csv',content:supportExtremaCsv(p.extrema),type:'text/csv;charset=utf-8'};
 return {filename:'rack-engineering-results.json',content:JSON.stringify({schema:'rack-engineering-results/v1',units:{force:'N',moment:'Nmm',length:'mm',mass:'kg'},signConvention:'PIPE_ON_RACK',...p},null,2),type:'application/json'};
}
export function renderRackResults(result){
 const p=rackResultProjection(result),m=p.meaning,clearance=[...p.clearances,...p.caseClearances],extrema=p.extrema.flatMap(g=>Object.entries(g.axes).flatMap(([axis,v])=>['min','max'].flatMap(k=>{const e=v[k];return e?[[g.id,axis+' '+k,num(e.value),e.case.caseId,vec(e.case.forceN),vec(e.case.momentNmm),e.case.status]]:[];})));
 return '<section class="bundle-card" data-rack-shared-results><h4>Whole rack engineering results</h4><p>'+esc(p.methodId)+' · '+esc(p.status)+' · Mass: '+esc(formatKnownValue(m?.mass.knownMassKg,m?.mass.state,'kg',3))+' · Flange envelope: '+esc(num(p.envelope?.requiredCenteredWidthMm))+' mm</p><p>Pipe-on-rack wrenches about the listed bent reference (X, 0, Z). Numerical results may represent known contributions only; no coupled steel or pipe-to-pipe contact analysis.</p><button data-rack-shared-export="schedule">Export signed load schedule CSV</button> <button data-rack-shared-export="extrema">Export signed extrema CSV</button> <button data-rack-shared-export="json">Export rack results JSON</button>'+table(['Case','Group','X mm','Z mm','Fx / Fy / Fz N','Mx / My / Mz Nmm','Status','Contributors'],p.rows.map(r=>[r.caseId,r.groupId,num(r.stationMm),num(r.elevationMm),vec(r.forceN),vec(r.momentNmm),r.status,r.contributors]))+
 '<details><summary>Signed support extrema — simultaneous vectors</summary>'+table(['Group','Axis','Value N/Nmm','Case','Force N','Moment Nmm','Status'],extrema)+'</details><details><summary>Rack line load cases</summary>'+table(['Case','Line','Status','Known mass','Nominal MPa'],p.cases.map(c=>[c.caseId,c.lineId,c.status,formatKnownValue(c.massKg,c.massCoverage?.state,'kg',3),num(c.peakNominalStressMPa)]))+'</details><details open><summary>Static / displaced pipe clearance</summary>'+table(['Case','Line pair','Minimum mm','State','Requested mm'],clearance.map(c=>[c.caseId,c.a+' / '+c.b,num(c.minimumClearanceMm),c.governingState??c.status??'Sampled case',num(c.requestedClearanceMm)]))+'<p>Displaced clearance is sampled, not a conservative continuous minimum or swept collision check.</p></details><details><summary>Governing case clearance</summary>'+table(['Pair','Case','Minimum mm'],p.governingClearance.map(c=>[c.a+' / '+c.b,c.caseId,num(c.minimumClearanceMm)]))+'</details>'+(p.warnings.length?'<details><summary>Rack warnings ('+p.warnings.length+')</summary>'+p.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'</details>':'')+'</section>';
}
export function bindRackResults(host,getResult){
 host.querySelectorAll('[data-rack-shared-export]').forEach(el=>el.addEventListener('click',()=>{const result=getResult();if(!result)return;const d=rackExportData(result,el.dataset.rackSharedExport);downloadCalculationFile(d.filename,d.content,d.type);}));
}
