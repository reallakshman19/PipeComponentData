import { buildIsoOverlayLegend } from '../../../src/iso3d/isoOverlayModes.js';
import { dispatchIsoCanvasCommand } from './isoPlacementControls.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderIsoOverlayReadouts(iso) {
  if (!iso.doc.segments.length) return '';
  const mode = iso.overlay.colorMode ?? 'stress';
  const res = iso.job?.status==='DONE' && iso.job.result?.ok ? iso.job.result : null;
  const engineeringMap = ['stress','disp'].includes(mode);
  if (mode==='stress' && !iso.overlay.heatmap && !iso.overlay.displaced) return '';
  const legend = buildIsoOverlayLegend(iso.doc,res,mode,'',iso.solverConfig);
  const swatches = res || !engineeringMap
    ? legend.items.map(({label,color})=>`<span><i style="--iso-key-color:${esc(color)}" aria-hidden="true"></i>${esc(label)}</span>`).join('')
    : '<span>Run Check for results</span>';
  const peak = (kind,id,readout) => `<button type="button" class="iso-mini-btn" data-iso-peak="${kind}" data-iso-peak-id="${esc(id)}">${readout} · ${esc(id)}</button>`;
  const stress = res?.governingSegmentId && Number.isFinite(res.maxStressMPa) && mode==='stress' && iso.overlay.heatmap
    ? peak('stress',res.governingSegmentId,`Peak stress ${res.maxStressMPa.toFixed(1)} MPa`) : '';
  const disp = res?.maxDispNodeId && Number.isFinite(res.maxDispMm) && engineeringMap && iso.overlay.displaced
    ? peak('disp',res.maxDispNodeId,`Peak displacement ${res.maxDispMm.toFixed(2)} mm`) : '';
  return `<div class="iso-map-readouts">
    <div class="iso-map-key" data-iso-legend="${esc(mode)}" aria-label="${esc(legend.title)} legend"><strong>${esc(legend.title)}</strong>${swatches}</div>
    ${stress || disp ? `<div class="iso-map-peaks">${stress}${disp}</div>` : ''}
    ${disp ? '<small data-iso-deflection-scale></small>' : ''}
  </div>`;
}

export function bindIsoOverlayReadouts(host, state, rerender, view) {
  host.querySelectorAll('[data-iso-peak]').forEach(button=>{
    button.onclick = () => {
      const { isoPeak:mode, isoPeakId:id } = button.dataset;
      const doc = state.iso3d.doc;
      const seg = mode==='stress' && doc.segments.find(s=>s.id===id);
      const node = mode==='disp' && doc.nodes.find(n=>n.id===id);
      if (seg || node) dispatchIsoCanvasCommand(state,seg ? {kind:'result',seg,mode} : {kind:'nodeResult',node,mode},'result',view(),rerender);
    };
  });
}
