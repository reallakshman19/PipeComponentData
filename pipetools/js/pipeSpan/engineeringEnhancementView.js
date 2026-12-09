import {escapeSvgText as esc} from '../svg/safe.js';
import {LOAD_CASES,LOAD_OWNERS} from './distributedLoads.js';
import {newPhysicalUid} from './physicalIdentity.js';
const fmt=x=>Number.isFinite(x)?Number(x.toFixed(4)):'—';
const opts=(values,value)=>values.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('');
export function renderLateralDeclaration(s){
 return '<label>Lateral restraint<select data-support-id="'+esc(s.siteId)+'" data-support-field="lateralRestraint">'+opts([['','Not declared'],['PIN','Rigid translation restraint'],['FREE','Free lateral translation']],s.lateralRestraint??'')+'</select></label>';
}
export function renderDistributedLoadInputs(rows){
 const input=(r,i,key,label,type='number')=>'<label>'+label+'<input type="'+type+'" step="any" data-distributed-index="'+i+'" data-distributed-field="'+key+'" value="'+esc(r[key]??'')+'"></label>';
 const select=(r,i,key,label,values)=>'<label>'+label+'<select data-distributed-index="'+i+'" data-distributed-field="'+key+'">'+opts([['','Select'],...values.map(v=>[v,v.replaceAll('_',' ')])],r[key]??'')+'</select></label>';
 return '<div class="span-region-head"><h4>Distributed load regions</h4><button type="button" id="span-distributed-add">+ Region</button></div><p class="span-small">Positive N/m acts downward. Attached weight contributes modal mass; external force does not. Incomplete regions are omitted with advisory notice.</p>'+rows.map((r,i)=>'<section class="span-section-record" data-distributed-record="'+i+'"><div class="span-region-head"><strong>Region '+(i+1)+'</strong><button type="button" data-distributed-delete="'+i+'">Remove</button></div><div class="span-fields">'+input(r,i,'label','Label','text')+input(r,i,'startM','Start m')+input(r,i,'endM','End m')+input(r,i,'forceNPerM','Force N/m')+select(r,i,'caseName','Case',LOAD_CASES)+select(r,i,'ownership','Ownership',LOAD_OWNERS)+'</div></section>').join('');
}
export function bindDistributedLoadInputs(host,input,actions){
 const rows=()=>input.distributedLoads??[];
 host.querySelector('#span-distributed-add')?.addEventListener('click',()=>actions.updateSpanInput({distributedLoads:[...rows(),{physicalUid:newPhysicalUid('distributed'),startM:null,endM:null,forceNPerM:null,caseName:'',ownership:''}]}));
 host.querySelectorAll('[data-distributed-delete]').forEach(el=>el.addEventListener('click',()=>actions.updateSpanInput({distributedLoads:rows().filter((_,i)=>i!==Number(el.dataset.distributedDelete))})));
 host.querySelectorAll('[data-distributed-field]').forEach(el=>el.addEventListener('change',()=>actions.updateSpanInput({distributedLoads:rows().map((r,i)=>i===Number(el.dataset.distributedIndex)?{...r,[el.dataset.distributedField]:el.type==='number'?(el.value===''?null:Number(el.value)):el.value}:r)})));
}
export function renderStabilityResults(s){
 if(!s||s.status==='NOT_APPLICABLE')return '';
 return '<h4>Compression stability screen</h4><p class="span-small">'+esc(s.status)+' · Governing Euler ratio '+fmt(s.governing?.utilization)+' · pinned boundary idealization, not coupled buckling analysis.</p><div class="span-table-scroll"><table class="pipe-span-table"><thead><tr><th>Plane</th><th>From–to m</th><th>Compression kN</th><th>Euler load kN</th><th>Ratio</th><th>Status</th></tr></thead><tbody>'+s.rows.map(r=>'<tr>'+[r.plane,fmt(r.startMm/1000)+'–'+fmt(r.endMm/1000),fmt(r.compressionN/1000),fmt(r.criticalN==null?null:r.criticalN/1000),fmt(r.utilization),r.status].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+s.warnings.map(w=>'<p class="span-warning">'+esc(w)+'</p>').join('');
}
