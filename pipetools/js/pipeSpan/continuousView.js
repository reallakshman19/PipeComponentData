import {recoverSectionStress,recoverSupportBearing} from './variableSections.js';
import {renderVariableSectionInputs,bindVariableSectionEvents} from './variableSectionView.js';
import { renderPhysicalBeamSvg } from '../svg/pipeSpanPhysical.js';
import { createDefaultEngine } from '../../../src/engine/index.js';
import { buildContinuousSpanModel, mapSectionLineToSpanPatch } from './continuousModel.js';
export { mapSectionLineToSpanPatch } from './continuousModel.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function renderContinuousSpanSection(state, pipeSpanResult) {
  const sdLines = state.sectionDesigner?.lines || [];
  const linkedId = state.spanInput?.linkedSectionLineId || '';
  const model=buildContinuousSpanModel(state.spanInput,pipeSpanResult,{pipeRows:state.pipeCatalogRows??[],componentRows:state.spanComponentRows??[]});
  const {spansCsv,overhangM,supports,sections,pointLoads,warnings}=model;
  const res=model.solverInput?engine.runSolver('continuous-span-lift-off',model.solverInput):{status:'UNDEFINED',results:{}};
  const r = res.results || {};
  const stresses=recoverSectionStress(model,r),peak=stresses.peakStress,governing=stresses.peakUtilization;
  const bendingMPa=peak?Math.abs(peak.stressMPa):null;
  const absDeflectionMm=r.maxDisplacement?Math.abs(r.maxDisplacement.displacementMm):null;
  const relSet = new Set(r.releasedSiteIds || []);
  const rows = supports.map((s) => {
    const val = r.reactionsBySiteId?.[s.siteId];
    const displacement = r.supportDisplacementsMm?.[s.siteId];
    const lifted = relSet.has(s.siteId);
    const bearing=recoverSupportBearing(model,s,val);
    return `<tr><td class="mono">${esc(s.siteId==='S1 (Anchor)'?'S1':s.siteId)}</td><td class="mono">${(s.chainageMm / 1000).toFixed(2)} m</td><td class="mono">${val != null ? val.toFixed(1) : '—'} N</td><td class="mono">${displacement != null ? displacement.toFixed(3) : '—'}</td><td><span class="chip">${lifted ? 'LIFT-OFF (0 N)' : val == null ? 'Not calculated' : s.twoWay ? '2-Way' : 'Bearing'}</span></td><td>${bearing==null?'—':bearing.stressMPa.toFixed(3)}${bearing&&bearing.stressMPa>bearing.allowableMPa?' ⚠':''}${bearing?.transition?' (worst adjacent side)':''}</td><td><input type="checkbox" data-support-id="${esc(s.siteId)}" data-support-field="twoWay" ${s.twoWay?'checked':''}></td><td><input type="checkbox" data-support-id="${esc(s.siteId)}" data-support-field="fixedRotation" ${s.fixedRotation?'checked':''}></td><td>${supportInput(s,'gapMm',s.gapMm??0)}</td><td>${supportInput(s,'settlementMm',s.settlementMm??0)}</td><td>${supportInput(s,'stiffnessNPerMm',s.stiffnessNPerMm??'','Rigid')}</td></tr>`;
  }).join('');

  const linkOpts = ['<option value="">Standalone Inputs</option>']
    .concat(sdLines.map((l) => `<option value="${esc(l.id)}" ${linkedId === l.id ? 'selected' : ''}>Sync ${esc(l.id)} (${esc(l.sizeNps)}&quot; ${esc(l.service)})</option>`)).join('');

  return `<section class="pipe-span-card" data-continuous-span="true">
    <div class="pipe-span-detail-head">
      <h4>Continuous Beam — Physical EI &amp; Lift-Off</h4>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <select id="span-section-sync" class="seg-select">${linkOpts}</select>
        <label>Spans (m)<input id="span-cont-csv" type="text" value="${esc(spansCsv)}" style="width:100px" /></label>
        <label>Overhang (m)<input id="span-cont-overhang" type="number" step="0.2" min="0" value="${esc(overhangM)}" style="width:70px" /></label>
        <label>Support chainages (m; optional)<input id="span-support-positions" type="text" value="${esc(model.supportPositionsCsv)}" placeholder="Span endpoints" /></label>
        <span class="chip">Solution: ${esc(res.status)} (${r.iterations ?? 0} iters)</span>
      </div>
    </div>
    <div class="pipe-span-physical-actions"><span>Actual calculated beam · independent vertical scales</span>${res.status==='CALCULATED'?'<button type="button" id="span-export-svg">Download engineering SVG</button>':''}</div>
    <div class="pipe-span-physical-drawing">${renderPhysicalBeamSvg(model,res,state.settings?.theme??'dark')}</div>
    <table class="pipe-span-table"><thead><tr><th>Support</th><th>Chainage</th><th>Reaction (N)</th><th>Vertical displacement (mm)</th><th>State</th><th>Local bearing estimate (MPa)</th><th>Two-way</th><th>Fix rotation</th><th>Gap (mm)</th><th>Settlement (mm)</th><th>Spring (N/mm)</th></tr></thead><tbody>${rows}</tbody></table>
    ${linkedId?'<p class="muted">Linked line geometry is transferred as a snapshot. Rack anchor bays are not physical support spacing; enter actual supports here.</p>':''}
    <p class="muted">Positive displacement/settlement is upward. Blank spring stiffness means a rigid vertical restraint. Positive force is downward. Local bearing estimate uses actual compression reaction and legacy indentation formula, not shell-code compliance. S1 is a two-way vertical support unless its rotational restraint is selected.</p>
    ${renderVariableSectionInputs(state,model,pipeSpanResult)}
    <details open><summary>Span stiffness and concentrated loads</summary>
      <table class="pipe-span-table"><thead><tr><th>Span</th><th>EI multiplier</th></tr></thead><tbody>${model.bays.map((s,i)=>`<tr><td>${i+1}</td><td><input type="number" min="0.000001" step="any" data-span-ei="${i}" value="${esc(s.factor)}"></td></tr>`).join('')}</tbody></table>
      <table class="pipe-span-table"><thead><tr><th>Chainage (m)</th><th>Force (N)</th><th></th></tr></thead><tbody>${pointLoads.map((p,i)=>`<tr><td><input type="number" step="any" data-point-index="${i}" data-point-field="chainageM" value="${esc(p.chainageM)}"></td><td><input type="number" step="any" data-point-index="${i}" data-point-field="forceN" value="${esc(p.forceN)}"></td><td><button type="button" data-point-delete="${i}">Remove</button></td></tr>`).join('')}</tbody></table>
      <button type="button" id="span-point-add">Add point load</button>
    </details>
    ${r.maxMoment && r.maxDisplacement ? `<p>Peak bending moment: ${(r.maxMoment.momentNmm / 1e6).toFixed(3)} kN·m at ${(r.maxMoment.chainageMm/1000).toFixed(3)} m · Peak displacement: ${r.maxDisplacement.displacementMm.toFixed(3)} mm at ${(r.maxDisplacement.chainageMm/1000).toFixed(3)} m</p><p>Peak section bending stress: ${bendingMPa==null?'—':bendingMPa.toFixed(3)} MPa at ${peak?(peak.chainageMm/1000).toFixed(3):'—'} m · Governing local stress utilization: ${governing?(100*governing.utilization).toFixed(1)+'% ('+governing.sectionId+')':'—'} · Absolute displacement: ${absDeflectionMm.toFixed(3)} mm / ${pipeSpanResult.constants.allowableDeflectionMm} mm · Force imbalance: ${r.forceResidualN?.toExponential(2)??'—'} N · Moment imbalance: ${r.unresolvedMomentNmm?.toExponential(2)??'—'} N·mm</p>${(governing?.utilization??0)>1||absDeflectionMm>pipeSpanResult.constants.allowableDeflectionMm?'<p class="warn">One or more selected bending / deflection limits exceeded.</p>':''}` : ''}
    ${(model.notices??[]).map(w=>`<p class="muted">${esc(w)}</p>`).join('')}
    ${(warnings??[]).map(w=>`<p class="warn">${esc(w)}</p>`).join('')}
    ${(r.warnings || []).map(w => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>`;
}

function supportInput(s,field,value,placeholder='') {
  return `<input type="number" step="any" data-support-id="${esc(s.siteId)}" data-support-field="${field}" value="${esc(value)}" placeholder="${esc(placeholder)}" style="width:95px">`;
}

export function bindContinuousSpanEvents(host, state, actions) {
  if (typeof host?.querySelector !== 'function') return;
  bindVariableSectionEvents(host,state,actions);
  host.querySelector('#span-support-positions')?.addEventListener('change',e=>actions.updateSpanInput({supportPositionsCsv:e.target.value}));
  host.querySelector('#span-export-svg')?.addEventListener('click',()=>{
    const source=host.querySelector('.pipe-span-physical-drawing svg');if(!source)return;
    const copy=source.cloneNode(true);copy.setAttribute('xmlns','http://www.w3.org/2000/svg');
    const href=URL.createObjectURL(new Blob([copy.outerHTML],{type:'image/svg+xml'}));
    const a=document.createElement('a');a.href=href;a.download='pipe-span-engineering.svg';a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
  });
  host.querySelectorAll?.('[data-support-field]').forEach(el=>el.addEventListener('change',()=>{
    const id=el.dataset.supportId,field=el.dataset.supportField;
    const value=el.type==='checkbox'?el.checked:el.value===''&&field==='stiffnessNPerMm'?null:el.value===''?null:Number(el.value);
    const old=state.spanInput?.supportOverrides||{};
    actions.updateSpanInput({supportOverrides:{...old,[id]:{...old[id],[field]:value}}});
  }));
  host.querySelectorAll?.('[data-span-ei]').forEach(el=>el.addEventListener('change',()=>{
    actions.updateSpanInput({spanEIOverrides:{...state.spanInput?.spanEIOverrides,[el.dataset.spanEi]:el.value===''?null:Number(el.value)}});
  }));
  host.querySelector('#span-point-add')?.addEventListener('click',()=>actions.updateSpanInput({pointLoads:[...(state.spanInput?.pointLoads||[]),{chainageM:0,forceN:0}]}));
  host.querySelectorAll?.('[data-point-delete]').forEach(el=>el.addEventListener('click',()=>actions.updateSpanInput({pointLoads:(state.spanInput?.pointLoads||[]).filter((_,i)=>i!==Number(el.dataset.pointDelete))})));
  host.querySelectorAll?.('[data-point-field]').forEach(el=>el.addEventListener('change',()=>actions.updateSpanInput({pointLoads:(state.spanInput?.pointLoads||[]).map((p,i)=>i===Number(el.dataset.pointIndex)?{...p,[el.dataset.pointField]:el.value===''?null:Number(el.value)}:p)})));
  host.querySelector('#span-section-sync')?.addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) { actions.updateSpanInput({ linkedSectionLineId: '' }); return; }
    const line = (state.sectionDesigner?.lines || []).find((l) => l.id === id);
    if (!line) return;
    actions.updateSpanInput(mapSectionLineToSpanPatch(line,state.sectionDesigner?.globalSettings,{pipeRows:state.pipeCatalogRows??[]}));
  });
  host.querySelector('#span-cont-csv')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ continuousSpansCsv: e.target.value });
  });
  host.querySelector('#span-cont-overhang')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ overhangM: e.target.value===''?null:Number(e.target.value) });
  });
}
