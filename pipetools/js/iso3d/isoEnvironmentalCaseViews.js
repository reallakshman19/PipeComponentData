import { ISO_ENVIRONMENTAL_SCHEMA, readIsoEnvironmentalProfiles } from '../../../src/iso3d/isoEnvironmentalCases.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options=(rows,chosen)=>'<option value="">Choose explicitly</option>'+rows.map(([v,l])=>`<option value="${esc(v)}" ${v===chosen?'selected':''}>${esc(l)}</option>`).join('');
const input=(label,name,value)=>`<label>${esc(label)}<input name="${name}" value="${esc(value)}"></label>`;
const select=(label,name,rows,value)=>`<label>${esc(label)}<select name="${name}">${options(rows,value)}</select></label>`;
export function renderIsoEnvironmentalCaseViews(iso){
 const saved=iso.doc.caseInputs?.environmental?.cases??[],v=iso.environmentalCaseDraft?.values??{},dis=iso.editMode?'':'disabled';
 const rows=Array.isArray(saved)?saved:[];
 return `<details data-iso-case-detail="environmental"><summary>Wind / seismic concurrent cases · ${rows.length}</summary>
 <p>Explicit project inputs on the OPE1 operating state. Signed source axes are Z-up. Straight pipe, reviewed complete mass/exposure and linear supports only; no contact-history, code or response-spectrum assessment. Named result is absolute OPE1 plus environmental load, not a reaction range.</p>
 ${rows.map(c=>`<div class="iso-case-check">${esc(c.id)} · ${esc(c.hazard)} · ${esc(c.direction)} · ${esc(c.load_level)} <button type="button" class="iso-mini-btn" data-iso-env-remove="${esc(c.id)}" ${dis}>Remove case</button></div>`).join('')}
 <form data-iso-environmental-case-form><fieldset ${dis}><div class="iso-form-grid">
 ${select('Hazard','hazard',[['WIND','Wind'],['SEISMIC','Equivalent-static seismic']],v.hazard)}
 ${input('Unique case suffix','suffix',v.suffix)}
 ${select('Signed applied direction (Z vertical)','direction',['+X','-X','+Y','-Y','+Z','-Z'].map(s=>[s,s]),v.direction)}
 ${select('Approved input load level','load_level',[['SERVICE','Service'],['CHARACTERISTIC','Characteristic'],['STRENGTH','Strength'],['PROJECT_DEFINED','Project-defined']],v.load_level)}
 ${input('Approved pressure or acceleration magnitude','magnitude',v.magnitude)}
 ${select('Input unit','unit',[['Pa','Pa'],['kPa','kPa'],['m/s²','m/s²'],['g','g (reviewed gravity)']],v.unit)}
 ${input('Reviewed pipe drag coefficient (wind only)','drag',v.drag)}
 ${input('Physical input authority/source','source_ref',v.source_ref)}
 ${input('OPE1 operating state reference','operating_state_ref',v.operating_state_ref)}
 ${input('Engineering review note','review_note',v.review_note)}
 </div><label class="iso-case-check"><input name="confirmed" type="checkbox" ${v.confirmed?'checked':''}> Confirm reviewed complete pipe geometry/mass and named absolute concurrent action, not code qualification.</label>
 <button type="button" class="iso-mini-btn" data-iso-env-preview>Preview named case</button>
 <button type="submit" class="iso-mini-btn" data-iso-env-apply disabled>Apply reviewed case</button>
 <button type="button" class="iso-mini-btn" data-iso-env-discard>Discard draft</button>
 <output data-iso-env-feedback role="alert"></output></fieldset></form></details>`;
}
export function bindIsoEnvironmentalCaseViews(host,state,rerender,apply){
 const form=host.querySelector('[data-iso-environmental-case-form]');if(!form)return;
 const feedback=form.querySelector('[data-iso-env-feedback]'),button=form.querySelector('[data-iso-env-apply]');let preview=null;
 const values=()=>{const v=Object.fromEntries(new FormData(form));v.confirmed=v.confirmed==='on';return v;};
 const remember=()=>{const iso=state.iso3d;state.iso3d={...iso,environmentalCaseDraft:{values:values(),nodes:iso.doc.nodes,segments:iso.doc.segments}};preview=null;button.disabled=true;feedback.textContent='Draft changed; preview before Apply.';};
 const number=s=>{if(typeof s!=="string"||!s.trim()||!/^\+?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][-+]?\d+)?$/.test(s.trim())||!Number.isFinite(Number(s)))throw Error("Enter an explicit finite nonnegative magnitude.");const n=Number(s);if(n===0&&/[1-9]/.test(s.trim().split(/[eE]/)[0]))throw Error("Magnitude outside representable range.");return n;};
 function proposed(){
  const iso=state.iso3d,v=values(),wind=v.hazard==='WIND',suffix=v.suffix?.trim();
  if(!/^[A-Za-z0-9_]{1,32}$/.test(suffix??''))throw Error('Enter a unique case suffix (letters, digits, underscore).');
  const c={id:(wind?'ENV_W_':'ENV_Q_')+suffix,hazard:v.hazard,base_case:'OPE1',load_level:v.load_level,source_ref:v.source_ref?.trim(),operating_state_ref:v.operating_state_ref?.trim(),direction:v.direction,review_note:v.review_note?.trim(),confirmed:v.confirmed,physical_input:wind?{pressure:number(v.magnitude),unit:v.unit,drag_coefficient:number(v.drag)}:{acceleration:number(v.magnitude),unit:v.unit}};
  const old=iso.doc.caseInputs?.environmental?.cases??[];
  if(!Array.isArray(old)||old.some(r=>r.id===c.id))throw Error('Duplicate or invalid saved case ID; remove old case before replacing.');
  return readIsoEnvironmentalProfiles({schema:ISO_ENVIRONMENTAL_SCHEMA,cases:[...old,c]});
 }
 form.oninput=form.onchange=remember;
 form.querySelector('[data-iso-env-preview]').onclick=()=>{try{const register=proposed(),c=register.cases.at(-1);preview={register,doc:state.iso3d.doc};button.disabled=false;feedback.textContent=c.id+' · '+c.direction+' · '+c.load_level+' · absolute OPE1 plus '+JSON.stringify(c.physical_input)+' · source '+c.source_ref+' (preview only).';}catch(e){preview=null;button.disabled=true;feedback.textContent=e.message;}};
 form.onsubmit=e=>{e.preventDefault();try{if(!preview||preview.doc!==state.iso3d.doc||JSON.stringify(proposed())!==JSON.stringify(preview.register))throw Error('Current reviewed preview required.');apply('environmental',preview.register,feedback);}catch(err){feedback.textContent=err.message;}};
 form.querySelector('[data-iso-env-discard]').onclick=()=>{state.iso3d={...state.iso3d,environmentalCaseDraft:null};rerender();};
 for(const b of host.querySelectorAll('[data-iso-env-remove]'))b.onclick=()=>{try{const iso=state.iso3d,old=iso.doc.caseInputs?.environmental?.cases??[];apply('environmental',readIsoEnvironmentalProfiles({schema:ISO_ENVIRONMENTAL_SCHEMA,cases:old.filter(c=>c.id!==b.dataset.isoEnvRemove)}),feedback);}catch(e){feedback.textContent=e.message;}};
}
