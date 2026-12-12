import { esc } from './bundleForm.js';
import { COMPONENT_TABLE } from './componentRouteModel.js';

export function screeningMethodOptions(mode,hasRack) {
  const methods=[['L_SHAPE','L-shape thermal bend'],['Z_SHAPE','Z-shape thermal offset'],['CANTILEVER_END_LOAD','Cantilever with end load'],
    ['SIMPLE_SPAN_DISTRIBUTED','Simple span with distributed load'],[COMPONENT_TABLE,'Component table'],
    ['RACK_LINKED_STATIC',hasRack?'Linked rack static case':'Linked rack static case · Add a line in Section Designer']];
  if(!methods.some(([id])=>id===mode))methods.push([mode,mode+' · unavailable']);
  return methods.map(([id,label])=>`<option value="${esc(id)}"${mode===id?' selected':''}${id==='RACK_LINKED_STATIC'&&!hasRack&&mode!==id?' disabled':''}>${esc(label)}</option>`).join('');
}
