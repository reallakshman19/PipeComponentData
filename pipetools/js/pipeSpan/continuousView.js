import { createDefaultEngine } from '../../../src/engine/index.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function mapSectionLineToSpanPatch(line = {}, globalSettings = {}) {
  const matShort = /stainless|austenitic|18\s*cr/i.test(line.material || '') ? 'SS' : 'CS';
  const svc = /water|liquid|condensate/i.test(line.service || '') ? 'WATER' : 'VAPOUR';
  const ins = Number(line.insulationThk || 0) > 0 ? 'INSULATED' : 'BARE';
  const sch = String(line.schedule || '40').startsWith('Sch') ? String(line.schedule) : `Sch ${line.schedule || '40'}`;
  const bays = Array.isArray(globalSettings.bays) && globalSettings.bays.length
    ? globalSettings.bays.map((b) => Math.max(2, Number(b.spanFt || 200) * 0.3048 * 0.1).toFixed(1))
    : ['6', '8', '4'];
  return {
    nps: Number(line.sizeNps) || 8,
    schedule: sch,
    material: matShort,
    service: svc,
    insulation: ins,
    linkedSectionLineId: line.id,
    continuousSpansCsv: bays.join(','),
  };
}

export function renderContinuousSpanSection(state, pipeSpanResult) {
  const sdLines = state.sectionDesigner?.lines || [];
  const linkedId = state.spanInput?.linkedSectionLineId || '';
  const spansCsv = state.spanInput?.continuousSpansCsv ?? '6,8,4';
  const overhangM = Number(state.spanInput?.overhangM ?? 2.2);
  const wNPerM = Number(pipeSpanResult?.totalWeightNPerM || 0);
  const spansM = spansCsv.split(/[,\s]+/).map(Number).filter((x) => Number.isFinite(x) && x > 0);
  const effectiveSpans = spansM;

  let chain = 0;
  const supports = [{ siteId: 'S1 (Anchor)', chainageMm: 0, twoWay: true }];
  const loads = [];
  const sections = [];
  for (let i = 0; i < effectiveSpans.length; i += 1) {
    const Lmm = effectiveSpans[i] * 1000;
    loads.push({ startMm: chain, endMm: chain + Lmm, forceN: wNPerM * effectiveSpans[i] });
    sections.push({ startMm: chain, endMm: chain + Lmm, factor: state.spanInput?.spanEIOverrides?.[i] ?? 1 });
    chain += Lmm;
    supports.push({ siteId: `S${i + 2}`, chainageMm: chain, twoWay: false });
  }
  if (overhangM > 0) {
    loads.push({ startMm: chain, endMm: chain + overhangM * 1000, forceN: wNPerM * overhangM });
  }

  const EI_Nmm2 = pipeSpanResult.constants.youngsModulusNmm2 * pipeSpanResult.momentOfInertiaCm4 * 10000;
  const overrides = state.spanInput?.supportOverrides || {};
  for (const support of supports) Object.assign(support, overrides[support.siteId] || {});
  const pointLoads = state.spanInput?.pointLoads || [];
  loads.push(...pointLoads.map(p => ({chainageMm:p.chainageM*1000,forceN:p.forceN})));
  const res = engine.runSolver('continuous-span-lift-off', { supports, loads, liftOff: true, EI_Nmm2,
    sections: sections.map(({startMm,endMm,factor}) => ({startMm,endMm,EI_Nmm2:EI_Nmm2*factor})) });
  const r = res.results || {};
  const relSet = new Set(r.releasedSiteIds || []);
  const rows = supports.map((s) => {
    const val = r.reactionsBySiteId?.[s.siteId];
    const displacement = r.supportDisplacementsMm?.[s.siteId];
    const lifted = relSet.has(s.siteId);
    return `<tr><td class="mono">${esc(s.siteId)}</td><td class="mono">${(s.chainageMm / 1000).toFixed(2)} m</td><td class="mono">${val != null ? val.toFixed(1) : '—'} N</td><td class="mono">${displacement != null ? displacement.toFixed(3) : '—'}</td><td><span class="chip">${lifted ? 'LIFT-OFF (0 N)' : val == null ? 'Not calculated' : s.twoWay ? '2-Way' : 'Bearing'}</span></td><td><input type="checkbox" data-support-id="${esc(s.siteId)}" data-support-field="twoWay" ${s.twoWay?'checked':''}></td><td><input type="checkbox" data-support-id="${esc(s.siteId)}" data-support-field="fixedRotation" ${s.fixedRotation?'checked':''}></td><td>${supportInput(s,'gapMm',s.gapMm??0)}</td><td>${supportInput(s,'settlementMm',s.settlementMm??0)}</td><td>${supportInput(s,'stiffnessNPerMm',s.stiffnessNPerMm??'','Rigid')}</td></tr>`;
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
        <span class="chip">KKT Status: ${esc(res.status)} (${r.iterations ?? 0} iters)</span>
      </div>
    </div>
    <table class="pipe-span-table"><thead><tr><th>Support</th><th>Chainage</th><th>Reaction (N)</th><th>Vertical displacement (mm)</th><th>State</th><th>Two-way</th><th>Fix rotation</th><th>Gap (mm)</th><th>Settlement (mm)</th><th>Spring (N/mm)</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="muted">Positive displacement/settlement is upward. Blank spring stiffness means a rigid vertical restraint. Positive force is downward.</p>
    <details><summary>Span stiffness and concentrated loads</summary>
      <table class="pipe-span-table"><thead><tr><th>Span</th><th>EI multiplier</th></tr></thead><tbody>${sections.map((s,i)=>`<tr><td>${i+1}</td><td><input type="number" min="0.000001" step="any" data-span-ei="${i}" value="${esc(s.factor)}"></td></tr>`).join('')}</tbody></table>
      <table class="pipe-span-table"><thead><tr><th>Chainage (m)</th><th>Force (N)</th><th></th></tr></thead><tbody>${pointLoads.map((p,i)=>`<tr><td><input type="number" step="any" data-point-index="${i}" data-point-field="chainageM" value="${esc(p.chainageM)}"></td><td><input type="number" step="any" data-point-index="${i}" data-point-field="forceN" value="${esc(p.forceN)}"></td><td><button type="button" data-point-delete="${i}">Remove</button></td></tr>`).join('')}</tbody></table>
      <button type="button" id="span-point-add">Add point load</button>
    </details>
    ${r.maxMoment ? `<p>Peak bending moment: ${(r.maxMoment.momentNmm / 1e6).toFixed(3)} kN·m · Peak displacement: ${r.maxDisplacement.displacementMm.toFixed(3)} mm</p>` : ''}
    ${(r.warnings || []).map(w => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>`;
}

function supportInput(s,field,value,placeholder='') {
  return `<input type="number" step="any" data-support-id="${esc(s.siteId)}" data-support-field="${field}" value="${esc(value)}" placeholder="${esc(placeholder)}" style="width:95px">`;
}

export function bindContinuousSpanEvents(host, state, actions) {
  if (typeof host?.querySelector !== 'function') return;
  host.querySelectorAll?.('[data-support-field]').forEach(el=>el.addEventListener('change',()=>{
    const id=el.dataset.supportId,field=el.dataset.supportField;
    const value=el.type==='checkbox'?el.checked:el.value===''&&field==='stiffnessNPerMm'?null:Number(el.value);
    const old=state.spanInput?.supportOverrides||{};
    actions.updateSpanInput({supportOverrides:{...old,[id]:{...old[id],[field]:value}}});
  }));
  host.querySelectorAll?.('[data-span-ei]').forEach(el=>el.addEventListener('change',()=>{
    actions.updateSpanInput({spanEIOverrides:{...state.spanInput?.spanEIOverrides,[el.dataset.spanEi]:Number(el.value)}});
  }));
  host.querySelector('#span-point-add')?.addEventListener('click',()=>actions.updateSpanInput({pointLoads:[...(state.spanInput?.pointLoads||[]),{chainageM:0,forceN:0}]}));
  host.querySelectorAll?.('[data-point-delete]').forEach(el=>el.addEventListener('click',()=>actions.updateSpanInput({pointLoads:(state.spanInput?.pointLoads||[]).filter((_,i)=>i!==Number(el.dataset.pointDelete))})));
  host.querySelectorAll?.('[data-point-field]').forEach(el=>el.addEventListener('change',()=>actions.updateSpanInput({pointLoads:(state.spanInput?.pointLoads||[]).map((p,i)=>i===Number(el.dataset.pointIndex)?{...p,[el.dataset.pointField]:Number(el.value)}:p)})));
  host.querySelector('#span-section-sync')?.addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) { actions.updateSpanInput({ linkedSectionLineId: '' }); return; }
    const line = (state.sectionDesigner?.lines || []).find((l) => l.id === id);
    if (!line) return;
    actions.updateSpanInput(mapSectionLineToSpanPatch(line, state.sectionDesigner?.globalSettings));
  });
  host.querySelector('#span-cont-csv')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ continuousSpansCsv: e.target.value });
  });
  host.querySelector('#span-cont-overhang')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ overhangM: Number(e.target.value) });
  });
}
