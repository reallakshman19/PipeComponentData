import {calculationRecord} from '../../../src/engine/frame/calculationRecord.js';
import {reactionSchedule,equipmentSchedule,signedReactionCsv} from '../../../src/engine/frame/staticResults.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—',vec=v=>v?.map(num).join(' / ')??'—';
export function engineeringOutput(geometry,frames,definitions=[],calculation=null){
 return {reactions:reactionSchedule(geometry,frames),equipment:calculation?.results?.equipment??equipmentSchedule(geometry,frames,definitions),cases:calculation?.results?.cases??{},ranges:calculation?.results?.ranges??{}};
}
const table=(headers,rows)=>'<div class="bundle-table-scroll"><table class="bundle-table"><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
export function renderEngineeringOutput(output){
 const cases=[...Object.values(output.cases??{}),...Object.values(output.ranges??{})];
 const stresses=cases.flatMap(c=>Object.entries(c.members??{}).map(([id,m])=>[c.id,id,num(m.stressMPa),num(m.ratio),num(m.codeStress?.stressMPa),num(m.codeStress?.ratio),m.codeStress?.status??m.status]));
 const issues=cases.flatMap(c=>(c.warnings??[]).map(w=>c.id+': '+w));
 const loads=output.reactions.map(r=>[r.caseId,r.nodeId,vec(r.pointMm),vec(r.forceN),vec(r.momentNmm),r.status]);
 const nozzles=(output.equipment?.rows??[]).map(r=>[r.id,r.combinationId,vec(r.wrench?.forceN),vec(r.wrench?.momentNmm),vec(r.local?.forceN),vec(r.local?.momentNmm),num(r.vendor?.ratio),[r.status,...r.warnings].join('; ')]);
 return `<details class="bundle-card" data-n3-section="engineering-record"><summary><strong>Signed engineering results and calculation record</strong></summary><button type="button" data-engineering-export="json" title="Download calculation record">↓ Calculation JSON</button> <button type="button" data-engineering-export="csv">↓ Signed reactions CSV</button><p>Pipe-on-support loads: N and Nmm; moments about listed node.</p>${table(['Case','Node','XYZ mm','Fx/Fy/Fz N','Mx/My/Mz Nmm','Status'],loads)}${stresses.length?'<h5>Stress and range assessments</h5>'+table(['Case/range','Member','Screen MPa','Screen ratio','Code eq. MPa','Code ratio','Status'],stresses):''}<h5>Equipment nozzle loads</h5>${table(['Connection','Combination','Global N','Global Nmm','Local N','Local Nmm','Interaction','Status / warnings'],nozzles)}${[...issues,...(output.equipment?.warnings??[])].map(w=>'<p>'+esc(w)+'</p>').join('')}</details>`;
}
export function downloadEngineeringRecord(kind,details,output){
 const csv=kind==='csv',content=csv?signedReactionCsv(output.reactions):JSON.stringify(calculationRecord({...details,outputs:output}),null,2);
 const url=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'})),a=document.createElement('a');
 a.href=url;a.download=csv?'piping-signed-reactions.csv':'piping-calculation-record.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function bindEngineeringOutput(host,getDetails){
 host.querySelectorAll('[data-engineering-export]').forEach(el=>el.addEventListener('click',()=>{const {details,output}=getDetails();if(output)downloadEngineeringRecord(el.dataset.engineeringExport,details,output);}));
}
