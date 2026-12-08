import { resolveCatalogPipe } from '../../../src/engine/props/catalogBridge.js';
import { createDefaultEngine } from '../../../src/engine/index.js';

const engine = createDefaultEngine();
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

export function mapSectionLineToSpanPatch(line = {}, globalSettings = {}, assets={}) {
  const matShort = /stainless|austenitic|18\s*cr/i.test(line.material || '') ? 'SS' : 'CS';
  const svc = /water|liquid|condensate/i.test(line.service || '') ? 'WATER' : 'VAPOUR';
  const ins = Number(line.insulationThk || 0) > 0 ? 'INSULATED' : 'BARE';
  const sch = String(line.schedule || '40').startsWith('Sch') ? String(line.schedule) : `Sch ${line.schedule || '40'}`;
  const bays = Array.isArray(globalSettings.bays) && globalSettings.bays.length
    ? globalSettings.bays.map((b) => Math.max(2, Number(b.spanFt || 200) * 0.3048 * 0.1).toFixed(1))
    : ['6', '8', '4'];
  const pipe=resolveCatalogPipe(line.sizeNps,line.schedule,assets);
  const customRow=!pipe.missing?{nps:Number(line.sizeNps),schedule:String(line.schedule),odMm:pipe.odMm,thicknessMm:pipe.wallMm,insulationMm:line.insulationThk??0,sourceId:pipe.sourceId}:null;
  return {
    customRow,handoffSource:customRow?{id:pipe.sourceId,nps:line.sizeNps,schedule:line.schedule,odMm:pipe.odMm,wallMm:pipe.wallMm}:null,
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
  const spansCsv = state.spanInput?.continuousSpansCsv || '6,8,4';
  const overhangM = Number(state.spanInput?.overhangM ?? 2.2);
  const wNPerM = Number(pipeSpanResult?.totalWeightNPerM || 0);
  const tokens=spansCsv.trim().split(/[,\s]+/).filter(Boolean),spansM=tokens.map(Number);
  const invalid=!spansM.length||spansM.some(x=>!Number.isFinite(x)||x<=0)||!Number.isFinite(overhangM)||overhangM<0;
  const effectiveSpans=invalid?[]:spansM;

  let chain = 0;
  const supports = [{ siteId: 'S1 (Anchor)', chainageMm: 0, twoWay: true }];
  const loads = [];
  for (let i = 0; i < effectiveSpans.length; i += 1) {
    const Lmm = effectiveSpans[i] * 1000;
    loads.push({ startMm: chain, endMm: chain + Lmm, forceN: wNPerM * effectiveSpans[i] });
    chain += Lmm;
    supports.push({ siteId: `S${i + 2}`, chainageMm: chain, twoWay: false,gapMm:state.spanInput?.bearingGapsMm?.[i]??0 });
  }
  if (overhangM > 0) {
    loads.push({ startMm: chain, endMm: chain + overhangM * 1000, forceN: wNPerM * overhangM });
  }

  const EI=pipeSpanResult?.constants?.youngsModulusNmm2*pipeSpanResult?.momentOfInertiaCm4*10000;
  const res=invalid?{status:'INVALID_INPUT',warnings:['Enter positive spans and a nonnegative overhang.'],results:{}}:engine.runSolver('continuous-span-lift-off',{supports,loads:[...loads,...(state.spanInput?.pointLoads??[]).filter(p=>Number.isFinite(p.chainageMm)&&Number.isFinite(p.forceN))],liftOff:true,EINmm2:EI>0?EI:undefined});
  const r = res.results || {};
  const relSet = new Set(r.releasedSiteIds || []);
  const rows = supports.map((s) => {
    const val = r.reactionsBySiteId?.[s.siteId];
    const lifted = relSet.has(s.siteId);
    return `<tr><td class="mono">${esc(s.siteId)}</td><td class="mono">${(s.chainageMm / 1000).toFixed(2)} m</td><td class="mono">${val != null ? val.toFixed(1) : '—'} N</td><td>${s.twoWay?'—':`<input type="number" min="0" step="any" data-span-gap="${supports.indexOf(s)-1}" value="${esc(s.gapMm??0)}" style="width:70px">`}</td><td>${r.clearanceBySiteId?.[s.siteId]!=null?r.clearanceBySiteId[s.siteId].toFixed(3)+' mm':'—'}</td><td><span class="chip">${lifted ? 'LIFT-OFF (0 N)' : s.twoWay ? '2-Way Anchor' : 'Bearing'}</span></td></tr>`;
  }).join('');

  const linkOpts = ['<option value="">Standalone Inputs</option>']
    .concat(sdLines.map((l) => `<option value="${esc(l.id)}" ${linkedId === l.id ? 'selected' : ''}>Sync ${esc(l.id)} (${esc(l.sizeNps)}&quot; ${esc(l.service)})</option>`)).join('');

  return `<section class="pipe-span-card" data-continuous-span="true">
    <div class="pipe-span-detail-head">
      <h4>Continuous Beam Stiffness &amp; Lift-Off</h4>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <select id="span-section-sync" class="seg-select">${linkOpts}</select>
        <label>Spans (m)<input id="span-cont-csv" type="text" value="${esc(spansCsv)}" style="width:100px" /></label>
        <label>Overhang (m)<input id="span-cont-overhang" type="number" step="0.2" min="0" value="${esc(overhangM)}" style="width:70px" /></label>
        <span class="chip">KKT Status: ${esc(res.status)} (${r.iterations ?? 0} iters)</span>
      </div>
    </div>
    <table class="pipe-span-table"><thead><tr><th>Support</th><th>Chainage</th><th>Reaction (N)</th><th>Initial gap mm</th><th>Clearance</th><th>State</th></tr></thead><tbody>${rows}</tbody></table>
    <p>Peak moment: ${r.maxMomentNmm?.toFixed(1)??'—'} Nmm · Peak absolute deflection: ${r.maxDeflectionMm?.toFixed(3)??'—'} mm</p>
    ${(res.warnings??[]).map(w=>`<p class="warn">${esc(w)}</p>`).join('')}
    <h4>Concentrated loads</h4><table class="pipe-span-table"><thead><tr><th>Chainage (mm)</th><th>Downward force (N)</th><th></th></tr></thead><tbody>${(state.spanInput?.pointLoads??[]).map((p,i)=>`<tr data-span-point-row="${i}"><td><input type="number" step="any" data-span-point="chainageMm" value="${esc(p.chainageMm)}"></td><td><input type="number" step="any" data-span-point="forceN" value="${esc(p.forceN)}"></td><td><button type="button" data-span-remove-point="${i}">Remove</button></td></tr>`).join('')}</tbody></table><button type="button" data-span-add-point>Add point load</button>
  </section>`;
}

export function bindContinuousSpanEvents(host, state, actions) {
  if (typeof host?.querySelector !== 'function') return;
  const gaps=state.spanInput?.bearingGapsMm??[],points=state.spanInput?.pointLoads??[];
  host.querySelectorAll('[data-span-gap]').forEach(el=>el.addEventListener('change',()=>{const a=[...gaps];a[Number(el.dataset.spanGap)]=Number(el.value);actions.updateSpanInput({bearingGapsMm:a});}));
  host.querySelectorAll('[data-span-point]').forEach(el=>el.addEventListener('change',()=>{const i=Number(el.closest('[data-span-point-row]').dataset.spanPointRow);actions.updateSpanInput({pointLoads:points.map((p,j)=>i===j?{...p,[el.dataset.spanPoint]:el.value===''?null:Number(el.value)}:p)});}));
  host.querySelector('[data-span-add-point]')?.addEventListener('click',()=>actions.updateSpanInput({pointLoads:[...points,{chainageMm:null,forceN:null}]}));
  host.querySelectorAll('[data-span-remove-point]').forEach(el=>el.addEventListener('click',()=>actions.updateSpanInput({pointLoads:points.filter((_,i)=>i!==Number(el.dataset.spanRemovePoint))})));
  host.querySelector('#span-section-sync')?.addEventListener('change', (e) => {
    const id = e.target.value;
    if (!id) { actions.updateSpanInput({ linkedSectionLineId: '' }); return; }
    const line = (state.sectionDesigner?.lines || []).find((l) => l.id === id);
    if (!line) return;
    actions.updateSpanInput(mapSectionLineToSpanPatch(line, state.sectionDesigner?.globalSettings,{pipeRows:state.pipeCatalogRows}));
  });
  host.querySelector('#span-cont-csv')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ continuousSpansCsv: e.target.value });
  });
  host.querySelector('#span-cont-overhang')?.addEventListener('change', (e) => {
    actions.updateSpanInput({ overhangM: Number(e.target.value) });
  });
}
