import { splitSegmentAtFraction } from '../../../src/iso3d/isoRouteModel.js';
import { applyNodeSupport } from '../../../src/iso3d/isoSupportModel.js';
import { assertIsoEditMode } from '../../../src/iso3d/isoEditGuard.js';
import { bindIsoGapControls, gapRowsForPreset } from './isoGapControls.js';
import { selectIsoCanvasTarget } from './isoCanvasGestureActions.js';

export function bindIsoSupportActions(host, state, onMutateDoc, rerender) {
  const supEl = host.querySelector('[data-iso-support-sheet]');
  if (supEl) {
    const nodeId = supEl.dataset.isoSupportSheet;
    supEl.querySelector('[data-iso-cancel-support-proposal]')?.addEventListener('click',()=>{state.iso3d={...state.iso3d,supportProposal:null};rerender();});
    supEl.querySelector('[data-iso-sup-node]')?.addEventListener('change', event => {
      const nid = event.target.value;
      const node = state.iso3d.doc.nodes.find(item => item.id === nid);
      if (node) state.iso3d = selectIsoCanvasTarget(state.iso3d,{kind:'node',node});
      rerender();
    });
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
        onMutateDoc({ ...res.doc, activeNodeId:res.splitNodeId, selectedNodeId:res.splitNodeId, selectedSegmentId:null }, `Split ${sid} at ${res.splitNodeId} for support`);
      } catch (err) { state.iso3d = { ...state.iso3d, errorBanner: err.message }; rerender(); }
    });
    const apply = (preset, label = preset) => {
      const g = assertIsoEditMode(state.iso3d, 'assign support');
      if (!g.ok) { state.iso3d = { ...state.iso3d, errorBanner: g.error }; return rerender(); }
      const read = (k) => supEl.querySelector(`[data-sup="${k}"]`)?.value;
      const proposal=state.iso3d.supportProposal;
      let doc=state.iso3d.doc,target=nodeId;
      if(proposal?.segments===doc.segments){
        if(preset==='FREE'){state.iso3d={...state.iso3d,supportProposal:null};return rerender();}
        try{const split=splitSegmentAtFraction(doc,proposal.segmentId,proposal.fraction,{virtualStation:true});doc=split.doc;target=split.splitNodeId;}catch(err){state.iso3d={...state.iso3d,errorBanner:err.message};return rerender();}
      }
      const existing = doc.nodes.find(n => n.id === target)?.meta?.isoSupport;
      const tangentAxis = existing?.preset === preset ? existing.tangentAxis ?? supEl.dataset.tangentAxis : supEl.dataset.tangentAxis;
      const clearances = gapRowsForPreset(supEl, preset, tangentAxis);
      const pending = existing?.preset === preset ? existing.unconfirmedGaps?.filter(gap =>
        !clearances?.some(row => row.role === gap.role && row.neg !== null && row.pos !== null && (row.neg !== 'free' || row.pos !== 'free'))) : null;
      const res = applyNodeSupport(doc, target, {
        preset, tangentAxis, clearances, unconfirmedGaps:pending,
        stiffnessNPerMm: read('stiffnessNPerMm'),
        gapMm: read('gapMm'),
        frictionCoefficient: read('frictionCoefficient'),
        normalStiffnessNPerMm: read('normalStiffnessNPerMm'),
        supportCatalogId: read('supportCatalogId') || null, supportLabel:existing?.supportLabel,
      });
      if (!res.ok) { state.iso3d = { ...state.iso3d, errorBanner: res.error }; rerender(); return; }
      if(proposal?.segments===state.iso3d.doc.segments)res.doc.history=doc.history;
      onMutateDoc({ ...res.doc, activeNodeId:target, selectedNodeId:target, selectedSegmentId:null }, `Updated ${label} at ${target}`);
    };
    bindIsoGapControls(supEl, state, apply);
    supEl.querySelectorAll('[data-iso-support-preset]').forEach(btn => btn.addEventListener('click', () => apply(btn.dataset.isoSupportPreset, btn.getAttribute('aria-label'))));
  }
}
