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
  for (let i = 0; i < effectiveSpans.length; i += 1) {
    const Lmm = effectiveSpans[i] * 1000;
    loads.push({ startMm: chain, endMm: chain + Lmm, forceN: wNPerM * effectiveSpans[i] });
    chain += Lmm;
    supports.push({ siteId: `S${i + 2}`, chainageMm: chain, twoWay: false });
  }
  if (overhangM > 0) {
    loads.push({ startMm: chain, endMm: chain + overhangM * 1000, forceN: wNPerM * overhangM });
  }

  const EI_Nmm2 = pipeSpanResult.constants.youngsModulusNmm2 * pipeSpanResult.momentOfInertiaCm4 * 10000;
  const res = engine.runSolver('continuous-span-lift-off', { supports, loads, liftOff: true, EI_Nmm2 });
  const r = res.results || {};
  const relSet = new Set(r.releasedSiteIds || []);
  const rows = supports.map((s) => {
    const val = r.reactionsBySiteId?.[s.siteId];
    const displacement = r.supportDisplacementsMm?.[s.siteId];
    const lifted = relSet.has(s.siteId);
    return `<tr><td class="mono">${esc(s.siteId)}</td><td class="mono">${(s.chainageMm / 1000).toFixed(2)} m</td><td class="mono">${val != null ? val.toFixed(1) : '—'} N</td><td class="mono">${displacement != null ? displacement.toFixed(3) : '—'}</td><td><span class="chip">${lifted ? 'LIFT-OFF (0 N)' : s.twoWay ? '2-Way Anchor' : 'Bearing'}</span></td></tr>`;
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
    <table class="pipe-span-table"><thead><tr><th>Support</th><th>Chainage</th><th>Reaction (N)</th><th>Vertical displacement (mm)</th><th>State</th></tr></thead><tbody>${rows}</tbody></table>
    ${r.maxMoment ? `<p>Peak bending moment: ${(r.maxMoment.momentNmm / 1e6).toFixed(3)} kN·m · Peak displacement: ${r.maxDisplacement.displacementMm.toFixed(3)} mm</p>` : ''}
    ${(r.warnings || []).map(w => `<p class="warn">${esc(w)}</p>`).join('')}
  </section>`;
}

export function bindContinuousSpanEvents(host, state, actions) {
  if (typeof host?.querySelector !== 'function') return;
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
