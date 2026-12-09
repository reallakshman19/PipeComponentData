import {springCaseStudy} from '../../../src/engine/frame/supportEngineering.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),num=v=>Number.isFinite(v)?v.toPrecision(6):'—';
const option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
export function renderSupportEngineering(rows=[]){
 if(!rows.length)return '';
 const springs=[...new Set(rows.flatMap(r=>r.elastic.map(s=>JSON.stringify([r.nodeId,s.dof]))))],cases=[...new Set(rows.map(r=>r.caseId))];
 return '<details class="bundle-card" data-n3-section="support-engineering"><summary><strong>Support states and spring travel study</strong></summary><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Case</th><th>Support</th><th>Source preset</th><th>Fixed DOFs</th><th>Contact mode</th><th>Elastic DOFs / signed loads</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+[r.caseId,r.nodeId,r.kind,r.fixed.join(', '),r.contact.map(c=>c.id+': '+c.mode).join(', '),r.elastic.map(s=>s.dof+': '+num(s.pipeOnSpring)+(s.dof.startsWith('r')?' Nmm':' N')).join(', ')].map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(springs.length?'<div class="bundle-form-grid"><label>Spring<select data-spring-node>'+option('','Select spring')+springs.map(s=>option(s,JSON.parse(s).join(' / '))).join('')+'</select></label><label>Cold case<select data-spring-cold>'+option('','Select case')+cases.map(c=>option(c,c)).join('')+'</select></label><label>Hot case<select data-spring-hot>'+option('','Select case')+cases.map(c=>option(c,c)).join('')+'</select></label><label>Target hot load (N or Nmm)<input type="number" min="0" step="any" data-spring-target></label><label>Allowable variation (%)<input type="number" min="0" step="any" data-spring-limit></label></div><p data-spring-study role="status">Select actual cold and hot cases. No assumed preload.</p>':'')+'</details>';
}
export function bindSupportEngineering(host,rows){
 const panel=host.querySelector('[data-n3-section="support-engineering"]'),output=panel?.querySelector('[data-spring-study]');if(!output)return;
 const val=k=>panel.querySelector('[data-spring-'+k+']').value;
 const update=()=>{if(!val('node')||!val('cold')||!val('hot'))return;const [nodeId,dof]=JSON.parse(val('node')),r=springCaseStudy(rows,{nodeId,dof,coldCaseId:val('cold'),hotCaseId:val('hot'),designHotLoad:val('target')===''?null:Number(val('target')),allowableVariabilityPct:val('limit')===''?null:Number(val('limit'))});
 output.textContent=r.status==='UNAVAILABLE'?r.warnings.join(' '):'Cold '+num(r.coldLoad)+' · Hot '+num(r.hotLoad)+' · Travel '+num(r.travel)+(dof.startsWith('r')?' rad':' mm')+' · Variation '+num(r.variabilityPct)+'% · Maximum candidate rate '+num(r.maximumRateAtSpecifiedTravel)+(dof.startsWith('r')?' Nmm/rad':' N/mm')+'. '+r.warnings.join(' ');};
 panel.querySelectorAll('select,input').forEach(el=>el.addEventListener('change',update));
}
