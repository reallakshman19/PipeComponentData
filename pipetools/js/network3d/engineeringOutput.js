import {calculationRecord} from '../../../src/engine/frame/calculationRecord.js';
import {saveCalculationRecord,listCalculationRecords,loadCalculationRecord,downloadCalculationFile} from './calculationArchive.js';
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
 return `<details class="bundle-card" data-n3-section="engineering-record"><summary><strong>Signed engineering results and calculation record</strong></summary><button type="button" data-engineering-export="json" title="Download calculation record">↓ Calculation JSON</button> <button type="button" data-engineering-export="csv">↓ Signed reactions CSV</button> <button type="button" data-engineering-archive="save">Save calculation history</button> <button type="button" data-engineering-archive="list">History</button><div data-engineering-history role="status"></div><p>Pipe-on-support loads: N and Nmm; moments about listed node.</p>${table(['Case','Node','XYZ mm','Fx/Fy/Fz N','Mx/My/Mz Nmm','Status'],loads)}${stresses.length?'<h5>Stress and range assessments</h5>'+table(['Case/range','Member','Screen MPa','Screen ratio','Code eq. MPa','Code ratio','Status'],stresses):''}<h5>Equipment nozzle loads</h5>${table(['Connection','Combination','Global N','Global Nmm','Local N','Local Nmm','Interaction','Status / warnings'],nozzles)}${[...issues,...(output.equipment?.warnings??[])].map(w=>'<p>'+esc(w)+'</p>').join('')}</details>`;
}
export function downloadEngineeringRecord(kind,details,output){
 const csv=kind==='csv',content=csv?signedReactionCsv(output.reactions):JSON.stringify(calculationRecord({...details,outputs:output}),null,2);
 const url=URL.createObjectURL(new Blob([content],{type:csv?'text/csv;charset=utf-8':'application/json'})),a=document.createElement('a');
 a.href=url;a.download=csv?'piping-signed-reactions.csv':'piping-calculation-record.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function bindEngineeringOutput(host,getDetails){
 host.querySelectorAll('[data-engineering-export]').forEach(el=>el.addEventListener('click',()=>{const {details,output}=getDetails();if(output)downloadEngineeringRecord(el.dataset.engineeringExport,details,output);}));
 const status=host.querySelector('[data-engineering-history]');
 host.querySelectorAll('[data-engineering-archive]').forEach(el=>el.addEventListener('click',async()=>{try{const {details,output}=getDetails(),projectId=JSON.stringify([details.workspace,details.sourceId??null]);if(el.dataset.engineeringArchive==='save'){if(!output)throw Error('No calculation to archive.');const id=globalThis.crypto.randomUUID(),record={...calculationRecord({...details,outputs:output}),id,projectId,projectRevision:details.projectRevision??null,createdAt:new Date().toISOString()};await saveCalculationRecord(record);if(status)status.textContent='Saved '+id;return;}const legacyId=details.workspace+':'+(details.sourceId??'current'),rows=[...await listCalculationRecords(projectId),...await listCalculationRecords(legacyId)].sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));if(!status)return;status.replaceChildren();for(const row of rows){const button=document.createElement('button');button.type='button';button.textContent=row.createdAt+' · '+(row.result?.status??'unknown');button.addEventListener('click',async()=>{try{const record=await loadCalculationRecord(row.id);if(record)downloadCalculationFile('piping-calculation-'+row.id+'.json',JSON.stringify(record,null,2),'application/json');}catch(e){status.textContent=e.message;}});status.append(button);}if(!rows.length)status.textContent='No saved calculations for this source.';}catch(e){if(status)status.textContent='Calculation history unavailable: '+e.message+'. JSON and CSV exports remain available.';}}));
}
