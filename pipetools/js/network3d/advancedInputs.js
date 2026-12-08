const esc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=(v,d=3)=>Number.isFinite(v)?v.toFixed(d):'—';
const keys=['X','Y','Z','RX','RY','RZ'];
const options=(items,value)=>items.map(([id,label])=>`<option value="${esc(id)}" ${String(id)===String(value)?'selected':''}>${esc(label)}</option>`).join('');
const select=(attr,items,v)=>`<select ${attr}>${options(items,v)}</select>`;
const inp=(attr,v)=>`<input type="number" step="any" ${attr} value="${esc(v)}">`;
const finite=Number.isFinite;
export function applyJunctionEdits(geometry,n3={}){
 const usedPorts=new Set();
 const nodes=[...(geometry.nodes??[])],segments=(geometry.segments??[]).map(s=>({...s})),junctions=[...(geometry.junctions??[])],warnings=[...(geometry.warnings??[])];
 for(const j of n3.junctionEdits??[]){
  const s=segments.find(s=>s.id===j.segmentId),id=j.id;
  const K=j.stiffness,diagonal=Array.isArray(K)&&K.length===6&&K.every(finite);
  if(!s||!['START','END'].includes(j.end)||!diagonal){warnings.push(id+': incomplete junction input; original connection retained.');continue;}
  const port=j.segmentId+':'+j.end;
  if(usedPorts.has(port)){warnings.push(id+': duplicate junction at the same member port; first complete definition retained.');continue;}
  const end=j.end==='START'?'startNodeId':'endNodeId',other=j.end==='START'?'endNodeId':'startNodeId',a=nodes.find(n=>n.id===s[end]),b=nodes.find(n=>n.id===s[other]),nodeId=id+':member-side';
  if(!a||!b||nodes.some(n=>n.id===nodeId)||junctions.some(x=>x.id===id)){warnings.push(id+': junction endpoint or ID conflict; original connection retained.');continue;}
  const axis=[b.x-a.x,b.y-a.y,b.z-a.z];
  if(!(Math.hypot(...axis)>0)){warnings.push(id+': zero member direction; original connection retained.');continue;}
  nodes.push({id:nodeId,x:a.x,y:a.y,z:a.z,restraint:'FREE',meta:{sourceJunctionId:id}});
  s[end]=nodeId;usedPorts.add(port);
  const hotspot=j.hotspotCoefficients;
  junctions.push({id,startNodeId:a.id,endNodeId:nodeId,axis,stiffness:K,source:j.source,hotspots:Array.isArray(hotspot)&&hotspot.length===6&&hotspot.every(finite)?[{id:'H1',stressCoefficients:hotspot,source:j.source}]:[]});
  if(hotspot?.some(finite)&&!(hotspot.length===6&&hotspot.every(finite)))warnings.push(id+': incomplete hotspot coefficients; local stress unavailable.');
 }
 return {...geometry,nodes,segments,junctions,warnings};
}
export function advancedSolverInput(n3,caseSpec,settings,geometry,solverId){
 if(n3.wind)settings={...settings,wind:n3.wind.enabled===true?n3.wind:{enabled:false}};
 if(solverId==='piping-load-cases')return {...caseSpec,baseSettings:settings};
 if(solverId==='contact-history'){
  const steps=(n3.historySteps??[]).map((s,i)=>{const c=caseSpec.cases.find(c=>c.id===s.caseId);return c?{...c,id:s.id??'STEP'+(i+1)}:{id:s.id??'STEP'+(i+1),unresolvedCaseId:s.caseId??''};});
  return {geometry,baseSettings:settings,steps};
 }
 if(solverId==='modal-frame-3d'||solverId==='response-spectrum-3d')return {geometry,settings:{...settings,modalAnalysis:{count:n3.modalCount??6,maxDof:n3.modalMaxDof??180,algorithm:n3.modalAlgorithm??'auto',maxIterations:n3.modalIterations??100},...(solverId==='response-spectrum-3d'?{responseSpectrum:{axis:'X',method:'SRSS',...n3.responseSpectrum}}:{})}};
 return {geometry,unit:'mm',nodes:geometry.nodes,segments:geometry.segments,settings};
}
export function renderAdvancedInputs(n3,geometry,cases){
 const junctions=n3.junctionEdits??[],steps=n3.historySteps??[];
 const jrows=junctions.map((j,i)=>`<section data-n3-junction-row="${i}"><div class="bundle-form-grid"><strong>${esc(j.id)}</strong><label>Member ${select('data-n3-junction="segmentId"',[['','Select member'],...(geometry.segments??[]).map(s=>[s.id,s.id])],j.segmentId)}</label><label>Port ${select('data-n3-junction="end"',[['START','Start'],['END','End']],j.end)}</label><label>Source <input data-n3-junction="source" value="${esc(j.source)}"></label><button type="button" data-n3-remove-junction="${i}">Remove</button></div><table class="bundle-table"><thead><tr><th>Local DOF</th><th>Stiffness</th><th>Signed hotspot coefficient</th></tr></thead><tbody>${keys.map((k,d)=>`<tr><td>${k}</td><td>${inp('data-n3-junction-k="'+d+'"',j.stiffness?.[d])} ${d<3?'N/mm':'Nmm/rad'}</td><td>${inp('data-n3-junction-h="'+d+'"',j.hotspotCoefficients?.[d])} ${d<3?'MPa/N':'MPa/Nmm'}</td></tr>`).join('')}</tbody></table></section>`).join('');
 return `<details class="bundle-card" data-n3-section="advanced"><summary><strong>Junction compliance, load history and modes</strong></summary><h4>Local junction flexibility</h4><p class="muted">Split the selected member port from its existing joint using six supplied stiffnesses. Zero means released; blank means incomplete. Optional signed influence coefficients require all six entries. Full coupled matrices remain supported in imported geometry.</p>${jrows}<button type="button" data-n3-add-junction>Add junction</button><h4>Ordered contact history</h4><p class="muted">Select existing load cases in physical order; a case may be repeated. Select Contact history as solver. Each step uses the previous converged displacement reference.</p><table class="bundle-table"><thead><tr><th>Step</th><th>Load case</th><th></th></tr></thead><tbody>${steps.map((s,i)=>`<tr><td>${esc(s.id)}</td><td>${select('data-n3-history="'+i+'"',[['','Select case'],...cases.map(c=>[c.id,c.id+' — '+c.category])],s.caseId)}</td><td><button type="button" data-n3-remove-history="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button type="button" data-n3-add-history>Add step</button><h4>Modal analysis</h4><div class="bundle-form-grid"><label>Requested modes ${inp('data-n3-advanced="modalCount"',n3.modalCount??6)}</label><label>Algorithm ${select('data-n3-advanced="modalAlgorithm"',[['auto','Auto'],['dense','Dense'],['sparse','Sparse subspace']],n3.modalAlgorithm??'auto')}</label><label>Dense crossover DOF ${inp('data-n3-advanced="modalMaxDof"',n3.modalMaxDof??180)}</label><label>Maximum sparse iterations ${inp('data-n3-advanced="modalIterations"',n3.modalIterations??100)}</label></div><p class="muted">Select Modal analysis as solver. Modes use the solved restraint/contact state; no geometric prestress or dynamic friction tangent.</p></details>`;
}
export function bindAdvancedInputs(host,n3,actions){
 const patch=p=>actions.updateNetwork3d?.(p),val=el=>el.type==='number'?(el.value===''?null:Number(el.value)):el.value;
 const junctions=n3.junctionEdits??[],steps=n3.historySteps??[],unique=(prefix,rows)=>{let i=1;while(rows.some(r=>r.id===prefix+i))i++;return prefix+i;};
 const update=(el,fn)=>{const i=Number(el.closest('[data-n3-junction-row]').dataset.n3JunctionRow);patch({junctionEdits:junctions.map((j,k)=>k===i?fn(j):j)});};
 host.querySelectorAll('[data-n3-junction]').forEach(el=>el.addEventListener('change',()=>update(el,j=>({...j,[el.dataset.n3Junction]:val(el)}))));
 for(const [attr,key] of [['k','stiffness'],['h','hotspotCoefficients']])host.querySelectorAll('[data-n3-junction-'+attr+']').forEach(el=>el.addEventListener('change',()=>update(el,j=>{const a=Array.from({length:6},(_,i)=>j[key]?.[i]??null);a[Number(el.getAttribute('data-n3-junction-'+attr))]=val(el);return {...j,[key]:a};})));
 host.querySelector('[data-n3-add-junction]')?.addEventListener('click',()=>patch({junctionEdits:[...junctions,{id:unique('J',junctions),segmentId:'',end:'START',stiffness:Array(6).fill(null)}]}));
 host.querySelectorAll('[data-n3-remove-junction]').forEach(el=>el.addEventListener('click',()=>patch({junctionEdits:junctions.filter((_,i)=>i!==Number(el.dataset.n3RemoveJunction))})));
 host.querySelectorAll('[data-n3-history]').forEach(el=>el.addEventListener('change',()=>patch({historySteps:steps.map((s,i)=>i===Number(el.dataset.n3History)?{...s,caseId:el.value}:s)})));
 host.querySelector('[data-n3-add-history]')?.addEventListener('click',()=>patch({historySteps:[...steps,{id:unique('STEP',steps),caseId:''}]}));
 host.querySelectorAll('[data-n3-remove-history]').forEach(el=>el.addEventListener('click',()=>patch({historySteps:steps.filter((_,i)=>i!==Number(el.dataset.n3RemoveHistory))})));
 host.querySelectorAll('[data-n3-advanced]').forEach(el=>el.addEventListener('change',()=>patch({[el.dataset.n3Advanced]:val(el)})));
}
export function renderAdvancedResults(result){
 const modal=result?.modal,junctions=Object.values(result?.junctionResults??{}),history=result?.steps??[];
 const modeRows=(modal?.modes??[]).map(m=>`<tr><td>${m.mode}</td><td>${num(m.frequencyHz,6)}</td><td>${num(m.periodSec,6)}</td><td>${num(m.residual,9)}</td><td>${esc(m.participation.map(p=>num(p.effectiveMassKg)).join(' / '))}</td></tr>`).join('');
 return `${modal?`<h4>Natural frequencies — ${esc(modal.status)}</h4><div class="bundle-table-scroll"><table class="bundle-table"><thead><tr><th>Mode</th><th>Hz</th><th>Period s</th><th>Eigen residual</th><th>Effective mass X/Y/Z kg</th></tr></thead><tbody>${modeRows}</tbody></table></div>${(modal.warnings??[]).map(w=>`<p class="muted">${esc(w)}</p>`).join('')}`:''}
 ${junctions.length?`<h4>Junction response</h4><table class="bundle-table"><thead><tr><th>Joint</th><th>Relative DOF mm/rad</th><th>Local wrench N/Nmm</th><th>Hotspot MPa</th></tr></thead><tbody>${junctions.map(j=>`<tr><td>${esc(j.id)}</td><td>${esc(j.relativeLocalDof.map(v=>num(v,6)).join(' / '))}</td><td>${esc(j.localWrench.map(v=>num(v)).join(' / '))}</td><td>${num(j.peakAbsoluteHotspotMPa)}</td></tr>`).join('')}</tbody></table>`:''}
 ${history.length?`<h4>Contact history</h4><table class="bundle-table"><thead><tr><th>Step</th><th>Node</th><th>Transition</th><th>Normal N</th><th>Friction X/Y/Z N</th><th>Work Nmm</th></tr></thead><tbody>${history.flatMap(s=>s.transitions?.length?s.transitions.map(t=>`<tr><td>${esc(s.id)}</td><td>${esc(t.nodeId)}</td><td>${esc(t.from)} → ${esc(t.to)}</td><td>${num(t.normalReactionN)}</td><td>${esc(t.frictionGlobalN.map(v=>num(v)).join(' / '))}</td><td>${num(t.incrementalDissipationNmm,6)}</td></tr>`):[`<tr><td>${esc(s.id)}</td><td colspan="5">${esc(s.status)} ${esc((s.warnings??[]).join('; '))}</td></tr>`]).join('')}</tbody></table><p>Total dissipated work: ${num(result.totalDissipationNmm,6)} Nmm. Last converged step: ${esc(result.lastConvergedStep)}</p>`:''}`;
}
