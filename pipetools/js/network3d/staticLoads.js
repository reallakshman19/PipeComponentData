import {evaluateReactionCombination} from '../../../src/engine/frame/staticResults.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number.isFinite(v)?v.toFixed(3):'—';
const keys=['F_r','F_l','F_c','M_r','M_l','M_c'];
const opts=(rows,v)=>rows.map(x=>`<option value="${esc(x)}" ${x===v?'selected':''}>${esc(x)}</option>`).join('');
const inp=(key,v)=>`<input type="number" step="any" data-static-field="${key}" value="${esc(v)}">`;
export function staticFrameMap(solverId,res,caseId='BASE'){
 if(['piping-load-cases','physical-flexibility-cases'].includes(solverId))return Object.fromEntries(Object.entries(res?.results?.cases??{}).filter(([,c])=>c.frame).map(([id,c])=>[id,c.frame]));
 if(solverId==='contact-history')return Object.fromEntries((res?.results?.steps??[]).filter(s=>s.frame?.results?.nodeResults).map(s=>[s.id,s.frame]));
 return ['spatial-frame-3d','modal-frame-3d','response-spectrum-3d'].includes(solverId)&&res?.results?.nodeResults?{[caseId]:res}:{};
}
export function renderStaticLoads(n3,geometry,frames){
 const ids=Object.keys(frames),cfg=n3.staticLoads??{},terms=cfg.terms??[],nodeId=cfg.nodeId??'',orientation=cfg.nozzleEnabled?{radial:['rx','ry','rz'].map(k=>cfg[k]),longitudinal:['lx','ly','lz'].map(k=>cfg[k])}:null;
 const point=['px','py','pz'].map(k=>cfg[k]);const anyPoint=point.some(v=>v!=null);
 let r;try{r=evaluateReactionCombination({geometry,frames,nodeId,terms,pointMm:anyPoint?point:undefined,orientation,allowables:cfg.allowables});}catch(e){r={status:'UNDEFINED',warnings:[e.message]};}
 return `<details class="bundle-card" data-n3-section="static-loads"><summary><strong>Support load combination / equipment nozzle</strong></summary><p>Uses existing solved cases. Signed force and moment arithmetic, not combined scalar stresses or a new equilibrium solution.</p><label>Connection node <select data-static-field="nodeId">${opts(['',...(geometry.nodes??[]).map(n=>n.id)],nodeId)}</select></label><table class="bundle-table"><thead><tr><th>Case</th><th>Factor</th><th></th></tr></thead><tbody>${terms.map((t,i)=>`<tr data-static-term="${i}"><td><select data-static-term-field="caseId">${opts([...new Set(['',...ids,t.caseId])],t.caseId)}</select></td><td><input type="number" step="any" data-static-term-field="factor" value="${esc(t.factor)}"></td><td><button type="button" data-static-remove="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button type="button" data-static-add>Add case term</button><div class="bundle-form-grid">${['px','py','pz'].map((k,i)=>`<label>Reference ${'XYZ'[i]} mm ${inp(k,cfg[k])}</label>`).join('')}</div><p>Leave all reference coordinates blank to use the connection node.</p><label><input type="checkbox" data-static-field="nozzleEnabled" ${cfg.nozzleEnabled?'checked':''}>Resolve into nozzle coordinates</label>${cfg.nozzleEnabled?`<div class="bundle-form-grid">${['rx','ry','rz','lx','ly','lz'].map(k=>`<label>${k[0]==='r'?'Radial':'Longitudinal'} ${k[1].toUpperCase()} ${inp(k,cfg[k])}</label>`).join('')}${keys.map(k=>`<label>Allowable ${k} ${k[0]==='F'?'N':'Nmm'} <input type="number" step="any" data-static-allow="${k}" value="${esc(cfg.allowables?.[k])}"></label>`).join('')}</div>`:''}<p>Status: ${esc(r.status)}</p>${r.wrench?`<p>Pipe-on-support force N: ${r.wrench.forceN.map(num).join(' / ')} · Moment Nm: ${r.wrench.momentNmm.map(v=>num(v/1000)).join(' / ')}</p>`:''}${r.local?`<p>Local nozzle force N: ${r.local.forceN.map(num).join(' / ')} · Moment Nm: ${r.local.momentNmm.map(v=>num(v/1000)).join(' / ')} · Vendor screen ratio: ${num(r.vendor?.ratio)}</p>`:''}${(r.warnings??[]).map(w=>'<p class="muted">'+esc(w)+'</p>').join('')}</details>`;
}
export function bindStaticLoads(host,n3,actions){
 const cfg=n3.staticLoads??{},terms=cfg.terms??[],patch=p=>actions.updateNetwork3d?.({staticLoads:{...cfg,...p}}),val=el=>el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
 host.querySelectorAll('[data-static-field]').forEach(el=>el.addEventListener('change',()=>patch({[el.dataset.staticField]:val(el)})));
 host.querySelectorAll('[data-static-allow]').forEach(el=>el.addEventListener('change',()=>patch({allowables:{...cfg.allowables,[el.dataset.staticAllow]:val(el)}})));
 host.querySelectorAll('[data-static-term-field]').forEach(el=>el.addEventListener('change',()=>{const i=Number(el.closest('[data-static-term]').dataset.staticTerm);patch({terms:terms.map((t,j)=>i===j?{...t,[el.dataset.staticTermField]:val(el)}:t)});}));
 host.querySelector('[data-static-add]')?.addEventListener('click',()=>patch({terms:[...terms,{caseId:'',factor:1}]}));
 host.querySelectorAll('[data-static-remove]').forEach(el=>el.addEventListener('click',()=>patch({terms:terms.filter((_,i)=>i!==Number(el.dataset.staticRemove))})));
}
