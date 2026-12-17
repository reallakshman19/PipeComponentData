/** Common File and Check exchange route; expose semantic loss before user reopens. */
import {isoDocToPipingAdapterGraph,serializeIsoUxmlGraph} from '../../../src/iso3d/isoUxmlCodec.js';
export function buildIsoExchange(doc) {
 const graph=isoDocToPipingAdapterGraph(doc);
 const loss=(graph.lossContract??[]).filter(r=>r.code==='SOURCE_RECONSTRUCTION_LIMITED');
 return {xml:serializeIsoUxmlGraph(graph),warning:loss.length?
  'Exported editable geometry; some source physical identities were regenerated. See UXML LossContract ('+loss[0].affectedIds.length+' affected IDs).':null};
}
