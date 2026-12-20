import { autoConnectIsoNodes } from '../../../src/iso3d/isoTopology.js';
import { ISO_ELBOW_REPAIR_TOLERANCE_MM,planIsoSourceElbowRepairs } from '../../../src/iso3d/isoSourceElbowRepair.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const planners={elbows:planIsoSourceElbowRepairs,ends:autoConnectIsoNodes};
const label={elbows:'Repair imported elbows',ends:'Connect nearby ends'};

export function renderIsoTopologyAudit(iso,topo) {
  const {doc,editMode} = iso;
  const preview=iso.topologyPreview?.doc===doc?iso.topologyPreview:null;
  const fields = [...(doc.sourceMap?['elbows']:[]),'ends'];
  const values={elbows:ISO_ELBOW_REPAIR_TOLERANCE_MM,...doc.topologyTolerances,...preview?.values};
  return `<div class="iso-edit-sec" data-iso-topology-audit><div class="iso-head-actions"><strong>Topology Audit</strong>
    <button type="button" class="iso-mini-btn" data-iso-bulk-open="topology">Preview bulk fixes</button></div>
    ${topo.issues.length ? `<div class="iso-warn-box">${topo.issues.map(i=>`<div>• [${esc(i.code)}] ${esc(i.message)}
      ${i.code==='MISSING_ELBOW'?`<button type="button" class="iso-mini-btn" data-iso-bulk-table="fittings" data-record="${esc(i.nodeId)}">Review ${esc(i.nodeId)}</button>`:''}</div>`).join('')}</div>`
      : '<div class="iso-pill is-ok">Clean connected topology (0 issues)</div>'}
    ${topo.keptCorners?.map(row=>`<div>${esc(row.nodeId)} · Kept as drawn <button type="button" class="iso-mini-btn"
       data-iso-bulk-table="fittings" data-record="${esc(row.nodeId)}">Review ${esc(row.nodeId)}</button></div>`).join('')??''}
    ${fields.map(key=>`<div class="iso-form-grid">
      <label>${key==='elbows'?'Elbow':'Connection'} tolerance (mm)<input type="number" min="0" max="500" step="any" inputmode="decimal" value="${esc(values[key])}" data-iso-topology-tolerance="${key}" ${editMode?'':'disabled'}></label>
      <button type="button" class="iso-mini-btn" data-iso-topology-preview="${key}" ${editMode?'':'disabled'}>${label[key]}</button></div>`).join('')}
    ${preview ? `<div data-iso-topology-plan>
      ${preview.result.error?`<small role="alert">${esc(preview.result.error)}</small>`:''}
      ${(preview.result.results ?? []).map(r=>`<label>${r.error?'':`<input type="checkbox" checked data-iso-topology-elbow="${esc(r.id)}"> `}
        ${esc(r.id)} · ${esc(r.error ?? r.detail)}</label>`).join('')}
      ${(preview.result.pairs ?? []).map(pair=>`<small>${esc(pair.from)} → ${esc(pair.to)} · ${Number(pair.distance.toFixed(3))} mm</small>`).join('')}
      ${preview.result.ok?'<button type="button" class="iso-apply-btn" data-iso-topology-apply>Apply repairs</button>':''}
    </div>`:''}</div>`;
}

export function bindIsoTopologyAudit(root,state,commit,rerender) {
  const audit=root.querySelector('[data-iso-topology-audit]');
  if (!audit) return;
  const inputs=[...audit.querySelectorAll('[data-iso-topology-tolerance]')];
  const values=()=>Object.fromEntries(inputs.map(el=>[el.dataset.isoTopologyTolerance,el.value]));
  for (const input of inputs) input.oninput=()=>{
    const iso=state.iso3d;
    if (!iso.topologyPreview) return;
    state.iso3d={...iso,topologyPreview:{doc:iso.doc,values:values(),result:{}}};
    audit.querySelector('[data-iso-topology-plan]')?.remove();
  };
  for (const button of audit.querySelectorAll('[data-iso-topology-preview]')) button.onclick=()=>{
    const iso=state.iso3d,key=button.dataset.isoTopologyPreview;
    if (!assertIsoEditMode(iso,label[key]).ok) return;
    const current=values(), result=planners[key](iso.doc,current[key]);
    state.iso3d={...iso,topologyPreview:{doc:iso.doc,key,values:current,result}};
    rerender();
  };
  const apply=audit.querySelector('[data-iso-topology-apply]');
  if (!apply) return;
  apply.onclick=()=>{
    const iso=state.iso3d,preview=iso.topologyPreview;
    if (preview?.doc!==iso.doc || !preview.result.ok || !assertIsoEditMode(iso,'apply topology repair').ok) return;
    const key=preview.key;
    const selected=[...audit.querySelectorAll('[data-iso-topology-elbow]:checked')].map(input=>input.dataset.isoTopologyElbow);
    const result=planners[key](iso.doc,values()[key],selected);
    if (!result.ok) {
      state.iso3d={...iso,topologyPreview:{...preview,result}};
      rerender();
      return;
    }
    const count=key==='elbows'?result.results.filter(row=>!row.error).length:result.pairs.length;
    state.iso3d={...iso,topologyPreview:null};
    const topologyTolerances={...iso.doc.topologyTolerances,[key]:Number(values()[key])};
    commit({...result.doc,topologyTolerances},key==='elbows'?`Repaired ${count} source elbow(s)`:`Connected ${count} pair(s) of pipe ends`);
  };
}
