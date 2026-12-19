/** Common File and Check exchange route; expose semantic loss before user reopens. */
import {isoDocToPipingAdapterGraph,serializeIsoUxmlGraph} from '../../../src/iso3d/isoUxmlCodec.js';
export function buildIsoExchange(doc) {
 const graph=isoDocToPipingAdapterGraph(doc);
 const loss=(graph.lossContract??[]).filter(r=>r.code==='SOURCE_RECONSTRUCTION_LIMITED');
 return {xml:serializeIsoUxmlGraph(graph),warning:loss.length?
  'Exported editable geometry; some source physical identities were regenerated. See UXML LossContract ('+loss[0].affectedIds.length+' affected IDs).':null};
}

export function downloadIsoExchange(state,downloadText,rerender) {
  const iso=state.iso3d;
  try {
    const exchange=buildIsoExchange(iso.doc);
    downloadText('pipetools-3d-iso.uxml.xml',exchange.xml,'application/xml');
    state.iso3d={ ...iso,errorBanner:exchange.warning,infoBanner:`Exported UXML WT01 format (${iso.doc.nodes.length} nodes, ${iso.doc.segments.length} seg)` };
  } catch (err) {
    state.iso3d={ ...iso,errorBanner:err.message,infoBanner:null };
  }
  rerender();
}
