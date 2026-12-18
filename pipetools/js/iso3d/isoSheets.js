/** Long-press Process Properties sheet & Support Assignment sheet for 3D Iso Draw. */
import { splitSegmentAtFraction } from '../../../src/iso3d/isoRouteModel.js';
import { PRESSURE_AXIAL_BASIS_OPTIONS, SUPPORT_PRESET_TYPES, applySegmentProcessProperties, applyNodeSupport, resolveNodeDominantAxis } from '../../../src/iso3d/isoProcessAndSupportModel.js';
import {isoProcessDisplay,convertIsoProcessDraft,getIsoProcessDraft,setIsoProcessDraft} from './isoProcessDraft.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const valOf = (v) => v == null ? '' : String(v);
const SUP_MARK = { ANCHOR: '▲', PIN: '▲', VERTICAL: '▬', GUIDE: '▢', STOP: '▢', SPRING: '∿', FRICTION: '⊟' };
const supBadge = (restraint) => {
  const key = Object.keys(SUP_MARK).find((k) => String(restraint ?? '').toUpperCase().startsWith(k));
  return key ? ` ${SUP_MARK[key]}` : '';
};
export function renderProcessSheetHtml(iso) {
  const segId = iso.processTargetSegId ?? iso.doc.selectedSegmentId ?? iso.doc.segments.at(-1)?.id;
  const seg = iso.doc.segments.find((s) => s.id === segId);
  if (!seg) return `<div class="iso-drawer-empty">Draw a segment first, then set process properties.</div>`;
  const m = seg.meta ?? {};
  const tUnit = iso.solverConfig?.tempUnit ?? 'F';
  const pUnit = iso.solverConfig?.pressureUnit ?? 'MPa';
  const draft=getIsoProcessDraft(iso,seg.id), display=key=>Object.hasOwn(draft,key)?draft[key]:isoProcessDisplay(key,m[key],{tempUnit:tUnit,pressureUnit:pUnit});
  const sec = iso.procSection ?? 'pt';
  const dis = iso.editMode === true ? '' : 'disabled';
  return `<div class="iso-sheet" data-iso-process-sheet="${esc(seg.id)}">
    <div class="iso-drawer-head">
      <div><strong>Process · ${esc(seg.id)}</strong> <span class="iso-pill">${iso.cascadeDownstream ? 'Cascade ON' : 'Single'}</span></div>
      <div class="iso-head-actions">
        <button type="button" class="iso-mini-btn ${iso.cascadeDownstream ? 'is-on' : ''}" data-iso-toggle-cascade>${iso.cascadeDownstream ? 'Cascade*' : 'Single'}</button>
        <button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button>
      </div>
    </div>
    <div class="iso-subtabs">
      <button type="button" class="iso-ax-btn ${sec === 'pt' ? 'active' : ''}" data-iso-proc-sec="pt">P &amp; T</button>
      <button type="button" class="iso-ax-btn ${sec === 'fluid' ? 'active' : ''}" data-iso-proc-sec="fluid">Fluid &amp; Insul</button>
      <button type="button" class="iso-ax-btn ${sec === 'wall' ? 'active' : ''}" data-iso-proc-sec="wall">Code Wall</button>
      <button type="button" class="iso-mini-btn" data-iso-unit="temp">°${esc(tUnit)}</button>
      <button type="button" class="iso-mini-btn" data-iso-unit="pressure">${esc(pUnit)}</button>
    </div>
    <div class="iso-form-grid">
      <label data-sec="pt" ${sec !== 'pt' ? 'hidden' : ''}>T Operate (°${esc(tUnit)})<input type="number" step="any" data-proc="tOperate" value="${esc(valOf(display('tOperate')))}" placeholder="350"></label>
      <label data-sec="pt" ${sec !== 'pt' ? 'hidden' : ''}>T Install (°${esc(tUnit)})<input type="number" step="any" data-proc="tInstall" value="${esc(valOf(display('tInstall')))}" placeholder="70"></label>
      <label data-sec="pt" ${sec !== 'pt' ? 'hidden' : ''}>P Internal (${esc(pUnit)})<input type="number" step="any" min="0" data-proc="internalMPa" value="${esc(valOf(display('internalMPa')))}" placeholder="1.5"></label>
      <label data-sec="pt" ${sec !== 'pt' ? 'hidden' : ''}>Allowable (MPa)<input type="number" step="any" min="0.1" data-proc="allowableMPa" value="${esc(valOf(display('allowableMPa')))}" placeholder="137.9"></label>
      <label data-sec="fluid" ${sec !== 'fluid' ? 'hidden' : ''}>Fluid kg/m³<input type="number" step="any" min="0" data-proc="fluidDensityKgM3" value="${esc(valOf(display('fluidDensityKgM3')))}" placeholder="1000"></label>
      <label data-sec="fluid" ${sec !== 'fluid' ? 'hidden' : ''}>Insul (mm)<input type="number" step="any" min="0" data-proc="insulationMm" value="${esc(valOf(display('insulationMm')))}" placeholder="50"></label>
      <label data-sec="fluid" ${sec !== 'fluid' ? 'hidden' : ''}>Insul kg/m³<input type="number" step="any" min="0" data-proc="insulationDensityKgM3" value="${esc(valOf(display('insulationDensityKgM3')))}" placeholder="120"></label>
      <label data-sec="fluid" ${sec !== 'fluid' ? 'hidden' : ''}>P Ext (${esc(pUnit)})<input type="number" step="any" min="0" data-proc="externalMPa" value="${esc(valOf(display('externalMPa')))}" placeholder="0"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Axial Basis<select data-proc="axialBasis">${PRESSURE_AXIAL_BASIS_OPTIONS.map((k) => `<option value="${k}" ${(display('axialBasis') || 'UNSPECIFIED') === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Corrosion (mm)<input type="number" step="any" min="0" data-proc="corrosionMm" value="${esc(valOf(display('corrosionMm')))}" placeholder="1.5"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Mill Tol (%)<input type="number" step="any" min="0" max="99" data-proc="millTolerance" value="${esc(valOf(display('millTolerance')))}" placeholder="12.5"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Quality Ej<input type="number" step="0.01" min="0.01" max="1" data-proc="qualityFactor" value="${esc(valOf(display('qualityFactor')))}" placeholder="1.0"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Weld W<input type="number" step="0.01" min="0.01" max="1" data-proc="weldStrengthFactor" value="${esc(valOf(display('weldStrengthFactor')))}" placeholder="1.0"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Coeff Y<input type="number" step="0.05" min="0.01" max="1" data-proc="coefficientY" value="${esc(valOf(display('coefficientY')))}" placeholder="0.4"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Pressure basis / code edition<input type="text" data-proc="source" value="${esc(valOf(display('source')))}" placeholder="Allowable and factors reference"></label>
      <label data-sec="wall" ${sec !== 'wall' ? 'hidden' : ''}>Material<select data-proc="material">
        <option value="" ${!(draft.material??seg.material)?'selected':''}>Unassigned</option>
        <option value="Carbon Steel" ${(draft.material??seg.material) === 'Carbon Steel' ? 'selected' : ''}>Carbon Steel</option>
        <option value="Austenitic Stainless Steel 18 Cr 8 Ni" ${String(draft.material??seg.material??'').includes('Stainless') ? 'selected' : ''}>Stainless 18Cr-8Ni</option>
      </select></label>
    </div>
    <div class="iso-sheet-foot">
      <button type="button" class="iso-apply-btn" data-iso-apply-process ${dis}>Apply Process${iso.cascadeDownstream ? ' &amp; Cascade Downstream' : ''}</button>
    </div>
  </div>`;
}
export function renderSupportSheetHtml(iso) {
  const nodeId = iso.supportTargetNodeId ?? iso.doc.selectedNodeId ?? iso.doc.activeNodeId;
  const node = iso.doc.nodes.find((n) => n.id === nodeId) ?? iso.doc.nodes[0];
  if (!node) return `<div class="iso-drawer-empty">No node selected for support assignment.</div>`;
  const proposal=iso.supportProposal?.segments===iso.doc.segments?iso.supportProposal:null;
  const propSeg=proposal&&iso.doc.segments.find(s=>s.id===proposal.segmentId),a=propSeg&&iso.doc.nodes.find(n=>n.id===propSeg.startNodeId),b=propSeg&&iso.doc.nodes.find(n=>n.id===propSeg.endNodeId);
  const deltas=a&&b?[Math.abs(a.x-b.x),Math.abs(a.y-b.y),Math.abs(a.z-b.z)]:null;
  const tangentAxis=deltas?['X','Y','Z'][deltas.indexOf(Math.max(...deltas))]:resolveNodeDominantAxis(iso.doc,node.id);
  const currentPreset = node.meta?.isoSupport?.preset ?? (node.restraint && node.restraint !== 'FREE' ? node.restraint.split('_')[0] : 'FREE');
  const springK = proposal?'':node.meta?.springs?.z ?? '';
  const unresolvedSpring = !proposal && node.meta?.unresolvedSourceSpring;
  const contact0 = proposal?{}:node.meta?.contacts?.[0] ?? {};
  const supRows = iso.catalog.supportRows ?? [];
  const pipeSegs = iso.doc.segments.filter((s) => s.type !== 'VALVE' && s.type !== 'FLANGE');
  const splitTargetId = iso.doc.selectedSegmentId && pipeSegs.some((s) => s.id === iso.doc.selectedSegmentId) ? iso.doc.selectedSegmentId : pipeSegs.at(-1)?.id;
  const fracPct = Math.round((iso.splitFraction ?? 0.5) * 100);
  const dis = iso.editMode === true ? '' : 'disabled';
  return `<div class="iso-sheet" data-iso-support-sheet="${esc(node.id)}">
    <div class="iso-drawer-head">
      <div><strong>Support · ${esc(node.id)}</strong> <span class="iso-pill">${tangentAxis}-axis</span> <span class="iso-pill">${esc(node.meta?.isoSupport?.tag ?? node.restraint ?? 'FREE')}</span></div>
      <button type="button" class="iso-mini-btn" data-iso-close-drawer>✕</button>
    </div>
    ${proposal?`<div role="status">Proposed support at ${esc(proposal.segmentId)} · ${Math.round(proposal.fraction*100)}%. Select a preset to apply; <button type="button" class="iso-mini-btn" data-iso-cancel-support-proposal>Cancel</button></div>`:''}
    ${unresolvedSpring?`<div role="status">${esc(unresolvedSpring.id)} · UXML spring · ${esc(unresolvedSpring.direction)} direction · ${springK === '' ? 'Stiffness missing' : 'Stiffness entered for this sketch'}</div>`:''}
    <div class="iso-node-rail" role="group" aria-label="Select route node">
      ${iso.doc.nodes.map((n) => `<button type="button" class="iso-ax-btn ${n.id === node.id ? 'active' : ''}" data-iso-sup-node="${esc(n.id)}">${esc(n.id)}${esc(supBadge(n.restraint))}</button>`).join('')}
    </div>
    <div class="iso-preset-grid">
      ${SUPPORT_PRESET_TYPES.map((p) => {
        const lbl = p === 'GUIDE' ? `GUIDE_${tangentAxis}` : p === 'STOP' ? `STOP_${tangentAxis}` : p === 'FRICTION_SHOE' ? 'FRICTION SHOE' : p === 'VERTICAL' ? 'REST (Vert)' : p;
        return `<button type="button" class="iso-preset-btn ${currentPreset === p ? 'is-active' : ''}" data-iso-support-preset="${p}" ${dis}>${esc(lbl)}</button>`;
      }).join('')}
    </div>
    ${pipeSegs.length ? `<div class="iso-slider-row">
      <select data-iso-split-seg aria-label="Segment to split">${pipeSegs.map((s) => `<option value="${esc(s.id)}" ${s.id === splitTargetId ? 'selected' : ''}>Split ${esc(s.id)}</option>`).join('')}</select>
      <input type="range" min="20" max="80" step="10" value="${fracPct}" data-iso-split-frac aria-label="Split fraction percent">
      <button type="button" class="iso-mini-btn" data-iso-apply-split ${dis}>+ @ ${fracPct}%</button>
    </div>` : ''}
    <div class="iso-form-grid">
      <label>Spring k (N/mm)<input type="number" step="any" min="0.1" data-sup="stiffnessNPerMm" value="${esc(springK)}"></label>
      <label>Gap (mm)<input type="number" step="any" min="0" data-sup="gapMm" value="${esc(contact0.gapMm ?? '')}"></label>
      <label>Friction μ<input type="number" step="any" min="0" data-sup="frictionCoefficient" value="${esc(contact0.frictionCoefficient ?? '')}"></label>
      <label>Normal k (N/mm)<input type="number" step="any" min="1" data-sup="normalStiffnessNPerMm" value="${esc(contact0.normalStiffnessNPerMm ?? '')}"></label>
      ${supRows.length ? `<label>PipeSpec Support<select data-sup="supportCatalogId"><option value="">Custom Preset</option>${supRows.map((r) => `<option value="${esc(r.id)}">${esc(r.supportKind ?? r.id)}</option>`).join('')}</select></label>` : ''}
    </div>
  </div>`;
}
export function bindIsoSheets(host, state, onMutateDoc, rerender) {
  const procEl = host.querySelector('[data-iso-process-sheet]');
  if (procEl) {
    const segId = procEl.dataset.isoProcessSheet;
    procEl.querySelectorAll('[data-iso-proc-sec]').forEach((b) => b.addEventListener('click', () => {
      const nextSec = b.dataset.isoProcSec;
      state.iso3d = { ...state.iso3d, procSection: nextSec };
      procEl.querySelectorAll('[data-iso-proc-sec]').forEach((t) => t.classList.toggle('active', t.dataset.isoProcSec === nextSec));
      procEl.querySelectorAll('.iso-form-grid label[data-sec]').forEach((lbl) => { lbl.hidden = lbl.dataset.sec !== nextSec; });
    }));
    procEl.querySelectorAll('[data-proc]').forEach(el=>el.addEventListener('input',()=>setIsoProcessDraft(state,segId,{...getIsoProcessDraft(state.iso3d,segId),[el.dataset.proc]:el.value})));
    procEl.querySelectorAll('[data-iso-unit]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.isoUnit, sc = state.iso3d.solverConfig ?? {};
      const next = k === 'temp' ? { tempUnit: sc.tempUnit === 'C' ? 'F' : 'C' }
        : { pressureUnit: sc.pressureUnit === 'MPa' ? 'bar' : sc.pressureUnit === 'bar' ? 'psi' : 'MPa' };
      const newUnits={...sc,...next};
      setIsoProcessDraft(state,segId,convertIsoProcessDraft(getIsoProcessDraft(state.iso3d,segId),sc,newUnits));
      state.iso3d = { ...state.iso3d, solverConfig:newUnits };
      rerender();
    }));
    procEl.querySelector('[data-iso-toggle-cascade]')?.addEventListener('click', () => { state.iso3d = { ...state.iso3d, cascadeDownstream: !state.iso3d.cascadeDownstream }; rerender(); });
    procEl.querySelector('[data-iso-apply-process]')?.addEventListener('click', () => {
      const g = assertIsoEditMode(state.iso3d, 'update process properties');
      if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
      const payload=getIsoProcessDraft(state.iso3d,segId);
      if(!Object.keys(payload).length)return;
      const res = applySegmentProcessProperties(state.iso3d.doc, segId, payload, {
        cascade: state.iso3d.cascadeDownstream,
        units: { temp: state.iso3d.solverConfig?.tempUnit ?? 'F', pressure: state.iso3d.solverConfig?.pressureUnit ?? 'MPa' },
      });
      if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
      state.iso3d={...state.iso3d,processDraft:null};
      onMutateDoc(res.doc, `Updated process on ${res.processUpdatedIds.join(', ')}`);
    });
  }
  const supEl = host.querySelector('[data-iso-support-sheet]');
  if (supEl) {
    const nodeId = supEl.dataset.isoSupportSheet;
    supEl.querySelector('[data-iso-cancel-support-proposal]')?.addEventListener('click',()=>{state.iso3d={...state.iso3d,supportProposal:null};rerender();});
    supEl.querySelectorAll('[data-iso-sup-node]').forEach((b) => b.addEventListener('click', () => {
      const nid = b.dataset.isoSupNode;
      state.iso3d = { ...state.iso3d, supportTargetNodeId: nid, supportProposal:null, doc: { ...state.iso3d.doc, selectedNodeId: nid } };
      rerender();
    }));
    supEl.querySelector('[data-iso-split-frac]')?.addEventListener('input', (e) => {
      state.iso3d.splitFraction = Number(e.target.value) / 100;
      const btn = supEl.querySelector('[data-iso-apply-split]');
      if (btn) btn.textContent = `+ @ ${e.target.value}%`;
    });
    supEl.querySelector('[data-iso-apply-split]')?.addEventListener('click', () => {
      const g = assertIsoEditMode(state.iso3d, 'split pipe segment');
      if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
      const sid = supEl.querySelector('[data-iso-split-seg]')?.value;
      if (!sid) return;
      try {
        const res = splitSegmentAtFraction(state.iso3d.doc, sid, state.iso3d.splitFraction ?? 0.5);
        state.iso3d = { ...state.iso3d, supportTargetNodeId: res.splitNodeId };
        onMutateDoc(res.doc, `Split ${sid} at ${res.splitNodeId} for support`);
      } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message }; rerender(); }
    });
    supEl.querySelectorAll('[data-iso-support-preset]').forEach((btn) => btn.addEventListener('click', () => {
      const g = assertIsoEditMode(state.iso3d, 'assign support');
      if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
      const read = (k) => supEl.querySelector(`[data-sup="${k}"]`)?.value;
      const proposal=state.iso3d.supportProposal;
      let doc=state.iso3d.doc,target=nodeId;
      if(proposal?.segments===doc.segments){
        if(btn.dataset.isoSupportPreset==='FREE'){state.iso3d={...state.iso3d,supportProposal:null};return rerender();}
        try{const split=splitSegmentAtFraction(doc,proposal.segmentId,proposal.fraction,{virtualStation:true});doc=split.doc;target=split.splitNodeId;}catch(err){state.iso3d={...state.iso3d,errorBanner:err.message};return rerender();}
      }
      const res = applyNodeSupport(doc, target, {
        preset: btn.dataset.isoSupportPreset,
        stiffnessNPerMm: read('stiffnessNPerMm'),
        gapMm: read('gapMm'),
        frictionCoefficient: read('frictionCoefficient'),
        normalStiffnessNPerMm: read('normalStiffnessNPerMm'),
        supportCatalogId: read('supportCatalogId') || null,
      });
      if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
      if(proposal?.segments===state.iso3d.doc.segments)res.doc.history=doc.history;
      state.iso3d={...state.iso3d,supportProposal:null,supportTargetNodeId:target};
      onMutateDoc(res.doc, `Assigned ${btn.textContent} support at ${target}`);
    }));
  }
}
